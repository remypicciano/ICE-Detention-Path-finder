/* Movement flow tracker: aggregated transfers between detention centers.
   Reads /api/tracker (flows.json) and /us-states.json, draws a dark Albers map
   on canvas, and animates a current along flows. Thickness, brightness, and
   speed grow with the recorded move count. No line is ever drawn per person. */
(() => {
  'use strict';

  const canvas = document.getElementById('tracker-canvas');
  if (!canvas) return;

  const $ = (sel) => document.querySelector(sel);
  const tooltip = $('#tracker-tooltip');
  const empty = $('#tracker-empty');
  const statsEl = $('#tracker-stats');
  const routesEl = $('#tracker-routes');
  const noteEl = $('#tracker-note');
  const topInput = $('#tracker-top');
  const topValue = $('#tracker-top-value');
  const pauseBtn = $('#tracker-pause');
  const clearBtn = $('#tracker-clear');
  const wrap = canvas.parentElement;
  const ctx = canvas.getContext('2d');
  const reduced = typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Lower-48 window. Non-contiguous centers are counted but not drawn.
  const LON_MIN = -125, LON_MAX = -66, LAT_MIN = 24, LAT_MAX = 50;
  const EXCLUDED = new Set(['Alaska', 'Hawaii', 'Puerto Rico']);

  // Albers equal-area conic, lower 48.
  const RAD = Math.PI / 180;
  const PHI1 = 29.5 * RAD, PHI2 = 45.5 * RAD, LAM0 = -96 * RAD, PHI0 = 38 * RAD;
  const N = (Math.sin(PHI1) + Math.sin(PHI2)) / 2;
  const C = Math.cos(PHI1) ** 2 + 2 * N * Math.sin(PHI1);
  const RHO0 = Math.sqrt(C - 2 * N * Math.sin(PHI0)) / N;
  function albers(lon, lat) {
    const theta = N * (lon * RAD - LAM0);
    const rho = Math.sqrt(Math.max(C - 2 * N * Math.sin(lat * RAD), 0)) / N;
    return [rho * Math.sin(theta), RHO0 - rho * Math.cos(theta)];
  }

  let flows = null;
  let states = [];
  let nodes = [];
  let nodeByCode = new Map();
  let displayed = [];
  let filterCode = '';
  let hover = null;
  let pinnedEdge = '';
  let topN = Number(topInput?.value || 220);
  let paused = reduced;
  let timeSec = 0;
  let lastTs = 0;
  let dirty = true;
  let width = 0, height = 0, dpr = 1;
  let proj = null;
  let baseLayer = null;
  let maxMoves = 1, maxPeople = 1;

  const style = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const ACCENT = style('--accent') || '#d96a5a';
  const INK = style('--ink') || '#dbe3e4';
  const BG = '#0e1417';
  function hexRgb(hex, fallback) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [n >> 16 & 255, n >> 8 & 255, n & 255];
  }
  const RGB = hexRgb(ACCENT, [217, 106, 90]);
  const LIGHT_RGB = RGB.map((v) => Math.round(v + (255 - v) * 0.45));
  const rgba = (rgb, a) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;

  function fmt(n) { return Number(n || 0).toLocaleString(); }
  function byCode(code) { return nodeByCode.get(code) || null; }
  function edgeKey(e) { return `${e.from}>${e.to}`; }
  function intensity(moves) {
    return Math.max(0.04, Math.min(1, Math.log(moves + 1) / Math.log(maxMoves + 1)));
  }
  function nodeRadius(people) {
    return 2.6 + 10.5 * Math.sqrt(people / maxPeople);
  }

  async function load() {
    const [flowsRes, statesRes] = await Promise.all([
      fetch('/api/tracker', { headers: { accept: 'application/json' }, credentials: 'same-origin' }),
      fetch('/us-states.json', { credentials: 'same-origin' }).catch(() => null),
    ]);
    if (!flowsRes.ok) {
      let message = 'The flow map has not been built for this release yet.';
      try { const j = await flowsRes.json(); if (j && j.error) message = j.error; } catch (_e) { /* */ }
      showEmpty(`${message} Build it with <code>python -m website.offline.build_tracker</code> and upload the build to R2.`);
      if (noteEl) noteEl.textContent = 'Tracker data is not available yet.';
      return;
    }
    flows = await flowsRes.json();
    if (statesRes && statesRes.ok) {
      try { states = (await statesRes.json()).features || []; } catch (_e) { states = []; }
    }
    nodes = Array.isArray(flows.nodes) ? flows.nodes.slice() : [];
    if (!nodes.length) {
      showEmpty('This release has no detention centers with map coordinates.');
      if (noteEl) noteEl.textContent = 'No drawable facilities.';
      return;
    }
    maxMoves = Math.max(1, ...(flows.edges || []).map((e) => e.moves), 1);
    maxPeople = Math.max(1, ...nodes.map((n) => n.people), 1);
    nodeByCode = new Map(nodes.map((n) => [n.code, n]));
    renderStats();
    renderRoutes();
    resize();
    updateNote();
  }

  function showEmpty(html) {
    if (!empty) return;
    empty.innerHTML = html;
    empty.hidden = false;
    canvas.style.visibility = 'hidden';
  }

  function renderStats() {
    if (!statsEl) return;
    const t = flows.totals || {};
    const items = [
      ['People', t.people],
      ['Stays', t.stays],
      ['Stints', t.stints],
      ['Recorded moves', t.moves],
      ['Centers drawn', nodes.length],
    ];
    statsEl.replaceChildren();
    for (const [label, value] of items) {
      const div = document.createElement('div');
      div.className = 'tracker-stat';
      const strong = document.createElement('strong');
      strong.textContent = fmt(value);
      const span = document.createElement('span');
      span.textContent = label;
      div.append(strong, span);
      statsEl.appendChild(div);
    }
  }

  function renderRoutes() {
    if (!routesEl) return;
    routesEl.replaceChildren();
    const top = (flows.edges || []).slice(0, 16);
    for (const edge of top) {
      const a = byCode(edge.from), b = byCode(edge.to);
      if (!a || !b) continue;
      const li = document.createElement('li');
      li.className = 'tracker-route';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = `${a.name} → ${b.name}: ${fmt(edge.moves)} recorded moves`;
      const name = document.createElement('span');
      name.className = 'route-name';
      name.textContent = `${a.name} → ${b.name}`;
      const count = document.createElement('span');
      count.className = 'route-count';
      count.textContent = fmt(edge.moves);
      btn.append(name, count);
      const key = edgeKey(edge);
      btn.addEventListener('mouseenter', () => { pinnedEdge = key; dirty = true; });
      btn.addEventListener('mouseleave', () => { pinnedEdge = ''; dirty = true; });
      btn.addEventListener('focus', () => { pinnedEdge = key; dirty = true; });
      btn.addEventListener('blur', () => { pinnedEdge = ''; dirty = true; });
      li.appendChild(btn);
      routesEl.appendChild(li);
    }
  }

  function updateNote() {
    if (!noteEl || !flows) return;
    const t = flows.totals || {};
    const shown = displayed.length;
    const totalEdges = t.edges != null ? t.edges : (flows.edges || []).length;
    const offMap = nodes.filter((n) => !n.onMap).length;
    const noCoords = t.facilities_without_coordinates || 0;
    const parts = [];
    if (flows.watermark) parts.push(flows.watermark);
    parts.push(`${fmt(shown)} of ${fmt(totalEdges)} route pairs shown`);
    if (offMap) parts.push(`${fmt(offMap)} centers outside the lower 48 not drawn`);
    if (noCoords) parts.push(`${fmt(noCoords)} centers lack coordinates`);
    parts.push('Lower 48 only. Recorded history, not confirmed outcomes.');
    noteEl.textContent = parts.join(' · ');
  }

  // ---------------------------------------------------------------- sizing --

  function resize() {
    const rect = wrap.getBoundingClientRect();
    width = Math.max(320, Math.floor(rect.width));
    height = Math.max(360, Math.floor(canvas.getBoundingClientRect().height || 520));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildProjection();
    rebuildDisplay();
  }

  function buildProjection() {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const add = (lon, lat) => {
      const [x, y] = albers(lon, lat);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    for (const feature of states) {
      if (EXCLUDED.has(feature.properties && feature.properties.name)) continue;
      const g = feature.geometry;
      if (!g) continue;
      if (g.type === 'Polygon') {
        for (const ring of g.coordinates) for (const [lon, lat] of ring) add(lon, lat);
      } else if (g.type === 'MultiPolygon') {
        for (const poly of g.coordinates) for (const ring of poly) for (const [lon, lat] of ring) add(lon, lat);
      }
    }
    if (!Number.isFinite(minX)) {
      add(LON_MIN, LAT_MIN); add(LON_MAX, LAT_MAX);
    }
    const pad = 20;
    const scale = Math.min((width - pad * 2) / (maxX - minX), (height - pad * 2) / (maxY - minY));
    const offX = (width - (maxX - minX) * scale) / 2;
    const offY = (height - (maxY - minY) * scale) / 2;
    proj = {
      point(lon, lat) {
        const [x, y] = albers(lon, lat);
        return [offX + (x - minX) * scale, offY + (maxY - y) * scale];
      },
    };
    for (const n of nodes) {
      const onMap = n.lng >= LON_MIN && n.lng <= LON_MAX && n.lat >= LAT_MIN && n.lat <= LAT_MAX;
      n.onMap = onMap;
      if (onMap) {
        const [px, py] = proj.point(n.lng, n.lat);
        n.px = px; n.py = py;
      } else {
        n.px = null; n.py = null;
      }
    }
  }

  // ---------------------------------------------------------- edge geometry --

  function makeEdge(edge, index) {
    const a = byCode(edge.from), b = byCode(edge.to);
    if (!a || !b || !a.onMap || !b.onMap) return null;
    const dx = b.px - a.px, dy = b.py - a.py;
    const dist = Math.hypot(dx, dy) || 1;
    const curve = Math.min(80, Math.max(10, dist * 0.14));
    const nx = -dy / dist, ny = dx / dist;
    const cx = (a.px + b.px) / 2 + nx * curve;
    const cy = (a.py + b.py) / 2 + ny * curve;
    const t = intensity(edge.moves);
    const samples = [];
    for (let i = 0; i <= 14; i += 1) {
      const u = i / 14, v = 1 - u;
      samples.push([v * v * a.px + 2 * v * u * cx + u * u * b.px, v * v * a.py + 2 * v * u * cy + u * u * b.py]);
    }
    return {
      ...edge, key: edgeKey(edge), a, b, cx, cy, t, samples,
      dash: 4 + 9 * t, gap: 13 + 22 * (1 - t), speed: 14 + 105 * t,
      phase: (index * 11) % 29,
    };
  }

  function curvePath(e) {
    ctx.beginPath();
    ctx.moveTo(e.a.px, e.a.py);
    ctx.quadraticCurveTo(e.cx, e.cy, e.b.px, e.b.py);
  }

  function rebuildDisplay() {
    if (!flows || !proj) return;
    const all = (flows.edges || []).filter((e) => byCode(e.from)?.onMap && byCode(e.to)?.onMap);
    const source = filterCode
      ? all.filter((e) => e.from === filterCode || e.to === filterCode)
      : all.slice(0, topN);
    displayed = [];
    source.forEach((edge, i) => {
      const made = makeEdge(edge, i);
      if (made) displayed.push(made);
    });
    if (clearBtn) clearBtn.hidden = !filterCode;
    if (hover && hover.type === 'edge' && !displayed.some((e) => e.key === hover.key)) hover = null;
    drawBase();
    updateNote();
    dirty = true;
  }

  // ------------------------------------------------------------- base layer --

  function drawBase() {
    if (!baseLayer) baseLayer = document.createElement('canvas');
    baseLayer.width = canvas.width;
    baseLayer.height = canvas.height;
    const bctx = baseLayer.getContext('2d');
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bctx.fillStyle = BG;
    bctx.fillRect(0, 0, width, height);

    // State outlines.
    bctx.lineWidth = 1;
    bctx.strokeStyle = 'rgba(152, 164, 167, 0.20)';
    bctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
    for (const feature of states) {
      if (EXCLUDED.has(feature.properties && feature.properties.name)) continue;
      const g = feature.geometry;
      if (!g) continue;
      const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      bctx.beginPath();
      for (const poly of polys) {
        for (const ring of poly) {
          ring.forEach(([lon, lat], i) => {
            const [x, y] = proj.point(lon, lat);
            if (i === 0) bctx.moveTo(x, y); else bctx.lineTo(x, y);
          });
          bctx.closePath();
        }
      }
      bctx.fill();
      bctx.stroke();
    }

    // Static base arcs under the animated current.
    for (const e of displayed) {
      const active = e.key === pinnedEdge || (hover && hover.type === 'edge' && hover.key === e.key);
      bctx.beginPath();
      bctx.moveTo(e.a.px, e.a.py);
      bctx.quadraticCurveTo(e.cx, e.cy, e.b.px, e.b.py);
      bctx.lineWidth = 0.7 + 2.4 * e.t + (active ? 1.6 : 0);
      bctx.strokeStyle = rgba(RGB, active ? 0.8 : 0.08 + 0.18 * e.t);
      bctx.stroke();
    }
  }

  // -------------------------------------------------------------- animation --

  function draw() {
    if (!flows || !proj) return;
    ctx.clearRect(0, 0, width, height);
    if (baseLayer) ctx.drawImage(baseLayer, 0, 0, width, height);

    // Moving current along each flow.
    for (const e of displayed) {
      const active = e.key === pinnedEdge || (hover && hover.type === 'edge' && hover.key === e.key);
      curvePath(e);
      const span = e.dash + e.gap;
      ctx.setLineDash([e.dash, e.gap]);
      ctx.lineDashOffset = -((timeSec * e.speed + e.phase) % span);
      ctx.lineWidth = 1.0 + 2.0 * e.t + (active ? 1.4 : 0);
      ctx.strokeStyle = active ? '#ffffff' : rgba(LIGHT_RGB, 0.24 + 0.52 * e.t);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Centers.
    for (const n of nodes) {
      if (!n.onMap) continue;
      const r = nodeRadius(n.people);
      const active = n.code === filterCode || (hover && hover.type === 'node' && hover.code === n.code);
      ctx.beginPath();
      ctx.arc(n.px, n.py, r + (active ? 1.5 : 0), 0, Math.PI * 2);
      ctx.fillStyle = active ? ACCENT : rgba([219, 227, 228], 0.82);
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = active ? '#ffffff' : rgba(RGB, 0.6);
      ctx.stroke();
    }

    // Labels for the biggest centers and the hovered one.
    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textBaseline = 'middle';
    const labelled = new Set();
    if (flows && flows.totals) {
      const top = nodes.filter((n) => n.onMap).slice().sort((a, b) => b.people - a.people).slice(0, 10);
      for (const n of top) labelled.add(n.code);
    }
    if (hover && hover.type === 'node') labelled.add(hover.code);
    if (filterCode) labelled.add(filterCode);
    const placed = [];
    for (const n of nodes) {
      if (!n.onMap || !labelled.has(n.code)) continue;
      const r = nodeRadius(n.people);
      const text = n.name.length > 28 ? `${n.name.slice(0, 27)}…` : n.name;
      const tw = ctx.measureText(text).width;
      let x = n.px + r + 5;
      if (x + tw > width - 4) x = n.px - r - 5 - tw;
      if (x < 4) x = 4;
      const y = n.py;
      if (placed.some(([px, py]) => Math.abs(px - x) < 80 && Math.abs(py - y) < 13)) continue;
      placed.push([x, y]);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(14, 20, 23, 0.9)';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = 'rgba(219, 227, 228, 0.92)';
      ctx.fillText(text, x, y);
    }
  }

  function frame(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
    lastTs = ts;
    if (!paused) timeSec += dt;
    if (!paused || dirty) {
      dirty = false;
      draw();
    }
    window.requestAnimationFrame(frame);
  }

  // ----------------------------------------------------------- interaction --

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return [event.clientX - rect.left, event.clientY - rect.top];
  }

  function hitTest(x, y) {
    for (let i = nodes.length - 1; i >= 0; i -= 1) {
      const n = nodes[i];
      if (!n.onMap) continue;
      const r = nodeRadius(n.people) + 5;
      if (Math.hypot(x - n.px, y - n.py) <= r) return { type: 'node', code: n.code };
    }
    let best = null, bestDist = 6;
    for (const e of displayed) {
      if (e.t < 0.12 && displayed.length > 120) continue;
      for (const [sx, sy] of e.samples) {
        const d = Math.hypot(x - sx, y - sy);
        if (d < bestDist) { bestDist = d; best = e; }
      }
    }
    return best ? { type: 'edge', key: best.key, from: best.from, to: best.to } : null;
  }

  function showTooltip(hit, x, y) {
    if (!tooltip) return;
    if (!hit) { tooltip.hidden = true; return; }
    if (hit.type === 'node') {
      const n = byCode(hit.code);
      if (!n) return;
      tooltip.innerHTML = `<strong>${escapeText(n.name)}</strong>` +
        `<span class="tt-meta">${escapeText([n.city, n.state].filter(Boolean).join(', ') || 'Location not listed')} · ${escapeText(n.code)}</span><br>` +
        `<span class="tt-meta">${fmt(n.people)} people · ${fmt(n.stints)} stints</span>`;
    } else {
      const e = displayed.find((item) => item.key === hit.key);
      if (!e) return;
      tooltip.innerHTML = `<strong>${escapeText(e.a.name)} <span class="tt-arrow">→</span> ${escapeText(e.b.name)}</strong>` +
        `<span class="tt-meta">${fmt(e.moves)} recorded moves · ${fmt(e.people)} people</span>`;
    }
    tooltip.hidden = false;
    const tw = tooltip.offsetWidth || 200, th = tooltip.offsetHeight || 60;
    tooltip.style.left = `${Math.max(6, Math.min(width - tw - 6, x + 12))}px`;
    tooltip.style.top = `${Math.max(6, Math.min(height - th - 6, y + 12))}px`;
  }

  function escapeText(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  canvas.addEventListener('pointermove', (event) => {
    if (!flows || !proj) return;
    const [x, y] = canvasPoint(event);
    hover = hitTest(x, y);
    canvas.style.cursor = hover ? 'pointer' : 'default';
    showTooltip(hover, x, y);
    dirty = true;
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    if (tooltip) tooltip.hidden = true;
    dirty = true;
  });
  canvas.addEventListener('click', (event) => {
    if (!flows || !proj) return;
    const [x, y] = canvasPoint(event);
    const hit = hitTest(x, y);
    if (!hit) return;
    if (hit.type === 'node') {
      filterCode = filterCode === hit.code ? '' : hit.code;
      rebuildDisplay();
    } else if (hit.type === 'edge') {
      pinnedEdge = pinnedEdge === hit.key ? '' : hit.key;
      dirty = true;
    }
  });

  topInput?.addEventListener('input', () => {
    topN = Number(topInput.value);
    if (topValue) topValue.textContent = String(topN);
    rebuildDisplay();
  });
  pauseBtn?.addEventListener('click', () => {
    paused = !paused;
    pauseBtn.textContent = paused ? 'Play flow' : 'Pause flow';
    dirty = true;
  });
  clearBtn?.addEventListener('click', () => {
    filterCode = '';
    rebuildDisplay();
  });

  if (reduced && pauseBtn) pauseBtn.textContent = 'Play flow';

  if (typeof ResizeObserver === 'function') {
    let scheduled = 0;
    new ResizeObserver(() => {
      window.cancelAnimationFrame(scheduled);
      scheduled = window.requestAnimationFrame(() => { if (flows) resize(); });
    }).observe(wrap);
  } else {
    window.addEventListener('resize', () => { if (flows) resize(); });
  }

  load().then(() => {
    if (flows && proj) window.requestAnimationFrame(frame);
  }).catch((error) => {
    showEmpty(`Could not load the flow map: ${escapeText(error && error.message)}.`);
  });
})();
