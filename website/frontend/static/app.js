(() => {
  'use strict';

  const body = document.body;
  const base = body.dataset.base || '';
  const HISTORY_KEY = 'bronx.history.v1';
  const HISTORY_LIMIT = 5000;
  const LOOKUP_CACHE_KEY = 'bronx.lookup-cache.v1';
  const LOOKUP_CACHE_LIMIT = 100;
  const PEOPLE_KEY = 'bronx.persons.v1';
  const lookupMemory = new Map();
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------------- storage ----------------
  function readJSON(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || ''); return v == null ? fallback : v; } catch (_e) { return fallback; } }
  function writeJSON(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_e) { /* private/full */ } }
  function readHistory() { const v = readJSON(HISTORY_KEY, []); return Array.isArray(v) ? v : []; }
  function writeHistory(entries) { writeJSON(HISTORY_KEY, entries.slice(-HISTORY_LIMIT)); }
  function addHistory(entry) { if (!entry || !entry.identifier) return; const e = readHistory().filter((i) => i.identifier !== entry.identifier); e.push(entry); writeHistory(e); }

  // feature 23: offline-safe cached result reopen (persistent localStorage)
  function readCache(key) { if (lookupMemory.has(key)) return lookupMemory.get(key); const stored = readJSON(LOOKUP_CACHE_KEY, {}); return stored[key] || null; }
  function writeCache(key, payload) {
    lookupMemory.set(key, payload);
    const stored = readJSON(LOOKUP_CACHE_KEY, {}); stored[key] = payload;
    const keys = Object.keys(stored); if (keys.length > LOOKUP_CACHE_LIMIT) keys.slice(0, keys.length - LOOKUP_CACHE_LIMIT).forEach((k) => delete stored[k]);
    writeJSON(LOOKUP_CACHE_KEY, stored);
  }

  // feature 3: per-person record saved locally, nested sections
  function readPeople() { const v = readJSON(PEOPLE_KEY, {}); return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function readPerson(id) { return readPeople()[id] || null; }
  function savePerson(payload, entered, release) {
    if (!entered || entered === 'UFAKE-0001') return;
    const id = (payload.historyEntry && payload.historyEntry.identifier) || entered;
    const people = readPeople(); const prev = people[id] || {};
    people[id] = {
      identifier: id, release: release || prev.release || '',
      searched_at: (payload.historyEntry && payload.historyEntry.searched_at) || new Date().toISOString(),
      n_stays: payload.stays ?? (payload.historyEntry && payload.historyEntry.n_stays) ?? prev.n_stays ?? 0,
      n_rows: payload.rows ?? (payload.historyEntry && payload.historyEntry.n_rows) ?? prev.n_rows ?? 0,
      sections: {
        full: payload.text || (prev.sections && prev.sections.full) || '',
        simple: Array.isArray(payload.facilities) ? payload.facilities : (prev.sections && prev.sections.simple) || [],
        table: (prev.sections && prev.sections.table) || null,
      },
      overrides: payload.overrides || {},
    };
    writeJSON(PEOPLE_KEY, people);
  }

  // ---------------- proof-of-work counter (lines pulled across all lookups) ----------------
  function renderCounter(stats) {
    if (!stats) return;
    const lines = Number(stats.lines || 0);
    const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    $$('[data-line-counter]').forEach((el) => {
      const v = el.querySelector('.js-line-counter-value');
      const text = lines.toLocaleString();
      const prev = el.dataset.shown;
      if (!el.hidden && prev && prev !== String(lines) && !reduced) {
        el.classList.remove('is-flipping'); void el.offsetWidth; el.classList.add('is-flipping');
        window.setTimeout(() => { if (v) v.textContent = text; }, 190);
        window.setTimeout(() => el.classList.remove('is-flipping'), 430);
      } else if (v) v.textContent = text;
      el.dataset.shown = String(lines);
      el.hidden = false;
    });
  }
  async function loadCounter() {
    try {
      const r = await fetch('/api/stats', { headers: { accept: 'application/json' }, credentials: 'same-origin' });
      if (!r.ok) return;
      renderCounter(await r.json());
    } catch (_e) { /* counter is optional */ }
  }

  // ---------------- helpers ----------------
  function formatWhen(v) { if (!v) return ''; const d = new Date(v); return isNaN(d.getTime()) ? v : d.toLocaleString(); }
  function setHidden(id, value) { const f = $(id); if (f) f.value = value; }
  function readFacilities(raw) { try { const v = JSON.parse(raw || '[]'); return Array.isArray(v) ? v.filter((c) => c && typeof c.name === 'string').map((c) => ({ name: c.name, currentlyThere: Boolean(c.currentlyThere), ...(c.code ? { code: c.code } : {}) })) : []; } catch (_e) { return []; } }
  function currentIdentifier() { return (($('#table-identifier') && $('#table-identifier').value) || ($('#identifier') && $('#identifier').value) || '').trim(); }
  function currentRelease() { return ($('#table-release') && $('#table-release').value) || ($('#release') && $('#release').value) || ''; }
  function currentOverrides() { return ($('#overrides-input') && $('#overrides-input').value) || '{}'; }
  function currentPersonId() { const id = currentIdentifier(); if (id) return id; try { const e = JSON.parse(body.dataset.historyEntry || 'null'); if (e && e.identifier) return e.identifier; } catch (_e) { /* */ } return ''; }
  function escapeHtml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

  // ---------------- sidebar people (feature 3 nested + saved locally) ----------------
  function renderPeople() {
    const list = $('#people-list'); const empty = $('#people-empty'); if (!list) return;
    const current = currentPersonId();
    const entries = readHistory().slice().reverse();
    if (current && !entries.some((h) => h.identifier === current)) entries.unshift({ identifier: current, n_stays: Number(body.dataset.stayCount || 0), searched_at: null });
    list.replaceChildren();
    entries.slice(0, 60).forEach((entry) => {
      const isCurrent = entry.identifier === current;
      const li = document.createElement('li'); li.className = 'person-item' + (isCurrent ? ' current' : '');
      const a = document.createElement('a'); a.className = 'person-link'; a.href = `${base}/?q=${encodeURIComponent(entry.identifier)}`;
      if (isCurrent) a.setAttribute('aria-current', 'page');
      const name = document.createElement('span'); name.className = 'person-name-label'; name.textContent = entry.identifier;
      const meta = document.createElement('span'); meta.className = 'person-meta'; meta.textContent = entry.n_stays != null ? `${entry.n_stays} stay${entry.n_stays === 1 ? '' : 's'}` : '';
      a.append(name, meta); li.appendChild(a);
      // nested per-person sections (saved locally)
      const saved = readPerson(entry.identifier);
      const kids = [
        ['Full path', `${base}/?q=${encodeURIComponent(entry.identifier)}#full-pathway`],
        ['Simple', `${base}/?q=${encodeURIComponent(entry.identifier)}#simple-version`],
        ['Table', `${base}/table?q=${encodeURIComponent(entry.identifier)}`],
      ];
      const ul = document.createElement('ul'); ul.className = 'person-children';
      kids.forEach(([label, href]) => { const c = document.createElement('li'); const ca = document.createElement('a'); ca.className = 'person-child'; ca.href = href; ca.textContent = label; c.appendChild(ca); ul.appendChild(c); });
      if (saved && saved.sections && saved.sections.simple && saved.sections.simple.length) { const info = document.createElement('li'); info.className = 'person-child muted'; info.textContent = `${saved.sections.simple.length} detention centers saved`; ul.appendChild(info); }
      li.appendChild(ul); list.appendChild(li);
    });
    if (empty) empty.hidden = entries.length > 0;
  }

  // ---------------- clipboard ----------------
  async function copyText(text, message) {
    let ok = false;
    if (navigator.clipboard && navigator.clipboard.writeText) { try { await navigator.clipboard.writeText(text); ok = true; } catch (_e) { ok = false; } }
    if (!ok) { try { const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch (_e) { ok = false; } }
    const status = $('#status-line'); if (status) { const m = ok ? message : 'Copy failed.'; if (!status.textContent.includes(m)) status.textContent = `${status.textContent} ${m}`; }
    return ok;
  }
  async function copyTimeline(append) { // feature: FULL path always copied, nothing trimmed
    const rt = $('#result-text'); if (!rt || !rt.value) return;
    const full = rt.value; let ok = false;
    if (navigator.clipboard && navigator.clipboard.writeText) { try { await navigator.clipboard.writeText(full); ok = true; } catch (_e) { ok = false; } }
    if (!ok) { try { rt.focus(); rt.select(); ok = document.execCommand('copy'); } catch (_e) { ok = false; } }
    const status = $('#status-line'); if (!status) return; const m = ok ? 'Full pathway copied to clipboard.' : 'Copy failed; select and copy manually.';
    if (!append) status.textContent = m; else if (!status.textContent.includes(m)) status.textContent = `${status.textContent} ${m}`;
    return ok;
  }
  function copySimple() { // feature 7
    const list = $$('#simple-version-list .center-name').map((n) => n.textContent.trim());
    return copyText(list.map((name, i) => `${i + 1}. ${name}`).join('\n') || 'No detention centers recorded.', 'Simple detention path copied to clipboard.');
  }
  function copyLink() { return copyText(new URL(window.location.href).href, 'Shareable link copied to clipboard.'); } // feature 8

  // ---------------- feature 17: watermark + edited summary ----------------
  function syncWatermark() { const wm = $('#watermark'); const first = (($('#result-text') || {}).value || '').split('\n')[0] || ''; if (wm && first.indexOf('dataset-') === 0) wm.textContent = first; }
  function syncEdited() { const el = $('#edited-summary'); if (!el) return; const lines = (($('#result-text') || {}).value || '').split('\n'); let line = ''; for (let i = 0; i < lines.length; i++) { if (lines[i].indexOf('edited-manual=') === 0) { line = lines[i]; break; } } el.textContent = line ? ('· ' + line) : '· source data (no manual entries)'; }

  // ---------------- feature 14: view toggle Full ↔ Simple ↔ Table (no re-cache) ----------------
  function setupViewToggle() {
    const tabs = $$('.view-tab'); if (!tabs.length) return;
    const setView = (view) => {
      tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.view === view)));
      if (view === 'table') { const l = $('#table-link'); if (l) l.click(); return; }
      const full = $('#full-pathway'); const simple = $('#simple-version');
      if (full) full.hidden = view !== 'full'; if (simple) simple.hidden = view !== 'simple';
    };
    tabs.forEach((t) => t.addEventListener('click', () => setView(t.dataset.view)));
  }

  // ---------------- facility detail (detention center sheet) ----------------
  let facilityDetail = null;
  async function loadFacilityDetail() { if (facilityDetail) return facilityDetail; try { const r = await fetch('/facility-detail.json'); facilityDetail = await r.json(); } catch (_e) { facilityDetail = {}; } return facilityDetail; }
  function centerCode(name) { const t = String(name || ''); const i = t.lastIndexOf(':'); return (i >= 0 ? t.slice(i + 1) : t).trim().toUpperCase(); }
  function openCenterPanel(center, number) {
    const panel = $('#center-panel'); if (!panel) return;
    const title = $('#center-panel-title'); const bodyEl = $('#center-panel-body');
    if (title) title.textContent = `${number}. ${center.name}`;
    if (bodyEl) {
      bodyEl.replaceChildren();
      [[ 'Status', center.currentlyThere ? 'Currently there (no book-out)' : 'Released'], ['Detention center', center.name]].forEach(([k, v]) => { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; bodyEl.appendChild(dt); bodyEl.appendChild(dd); });
      void (async () => {
        const detail = (await loadFacilityDetail())[(center.code || centerCode(center.name)).toUpperCase()] || null; if (!detail) return;
        [[ 'Code', detail.code], ['Address', detail.addressFull || detail.address], ['City', detail.city], ['State', detail.state], ['ZIP', detail.zip], ['County', detail.county], ['Field office', detail.fieldOffice], ['Court', detail.courtDistrict], ['Court circuit', detail.courtCircuit], ['Metro area', detail.cbsa], ['Coordinates', (typeof detail.lat === 'number' && typeof detail.lng === 'number') ? `${detail.lat}, ${detail.lng}` : null]].forEach(([k, v]) => { if (v == null || v === '') return; const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = String(v); bodyEl.appendChild(dt); bodyEl.appendChild(dd); });
      })();
    }
    panel.classList.toggle('currently-there', Boolean(center.currentlyThere));
    if (typeof panel.showModal === 'function') panel.showModal(); else panel.setAttribute('open', '');
  }

  let facilities = [];
  function renderSimpleVersion() {
    const list = $('#simple-version-list'); const empty = $('#simple-version-empty'); const section = $('#simple-version'); if (!list) return;
    list.replaceChildren();
    facilities.forEach((center, index) => {
      const item = document.createElement('li'); item.className = 'center' + (center.currentlyThere ? ' currently-there' : ''); if (center.currentlyThere) item.setAttribute('data-currently-there', 'true');
      const button = document.createElement('button'); button.type = 'button'; button.className = 'center-button';
      const num = document.createElement('span'); num.className = 'num'; num.setAttribute('aria-hidden', 'true'); num.textContent = `${index + 1}.`;
      const label = document.createElement('span'); label.className = 'center-name'; label.textContent = center.name;
      button.appendChild(num); button.appendChild(label); button.addEventListener('click', () => openCenterPanel(center, index + 1)); item.appendChild(button); list.appendChild(item);
    });
    if (empty) empty.hidden = facilities.length > 0; if (section) section.hidden = !(($('#result-text') || {}).value) && facilities.length === 0;
  }
  function wireServerSimpleVersion() {
    $$('#simple-version-list .center-button').forEach((btn, index) => { if (btn.dataset.wired === '1') return; btn.dataset.wired = '1'; btn.addEventListener('click', () => { const li = btn.closest('li'); const c = { name: btn.getAttribute('data-center-name') || '', currentlyThere: li ? li.hasAttribute('data-currently-there') : false, ...(btn.getAttribute('data-center-code') ? { code: btn.getAttribute('data-center-code') } : {}) }; openCenterPanel(c, index + 1); }); });
  }
  function syncSimpleVersion() { const section = $('#simple-version'); const hasOutput = !!(($('#result-text') || {}).value); if (section) section.hidden = !hasOutput; if (facilities.length) renderSimpleVersion(); else wireServerSimpleVersion(); }

  // ---------------- export ----------------
  function exportCurrent() { const rt = $('#result-text'); const id = currentIdentifier(); if (!rt || !rt.value || id === 'UFAKE-0001') return; setHidden('#export-identifier', id); setHidden('#export-release', currentRelease()); const f = $('#export-form'); if (f) f.submit(); }

  // ---------------- main person page ----------------
  function setupMainPage() {
    const resultText = $('#result-text'); const identifier = $('#identifier'); const statusLine = $('#status-line');
    const dialog = $('#manual-dialog'); const manualButton = $('#manual-button');
    const editable = JSON.parse(body.dataset.editableFields || '[]'); const inline = body.dataset.inlineSearch === '1';
    const cacheVersion = body.dataset.indexBuild || '0'; let stayCount = Number(body.dataset.stayCount || 0); let overrides = JSON.parse(body.dataset.overrides || '{}'); let pending = false;
    try { facilities = readFacilities(body.dataset.facilities); } catch (_e) { facilities = []; }
    const cacheKey = (entered, release, o) => [cacheVersion, release, entered, o].join('|');

    const preset = new URLSearchParams(window.location.search).get('q'); if (preset && identifier) identifier.value = preset;
    const presetForm = $('#search-form'); if (inline && preset && presetForm && !(resultText && resultText.value)) void submitLookup(presetForm, preset, currentRelease(), currentOverrides());

    if (resultText && resultText.value) {
      let entry = null; try { entry = JSON.parse(body.dataset.historyEntry || 'null'); } catch (_e) { /* */ }
      if (entry && entry.identifier && entry.identifier !== 'UFAKE-0001') { addHistory(entry); void copyTimeline(true); }
    }

    renderPeople(); syncSimpleVersion(); syncWatermark(); syncEdited();
    const rd = $('#result-dialog'); if (resultText && resultText.value && rd && typeof rd.showModal === 'function' && !rd.open) { try { rd.showModal(); } catch (_e) { rd.setAttribute('open', ''); } }
    // save server-rendered person locally too
    if (resultText && resultText.value) { try { const e = JSON.parse(body.dataset.historyEntry || 'null'); savePerson({ text: resultText.value, facilities, overrides, historyEntry: e, stays: stayCount, rows: e ? e.n_rows : 0 }, currentPersonId(), currentRelease()); } catch (_e) { /* */ } renderPeople(); }

    $('#copy-button') && $('#copy-button').addEventListener('click', () => void copyTimeline(false));
    const cs = $('#copy-simple'); if (cs) cs.addEventListener('click', () => void copySimple());
    const cl = $('#copy-link'); if (cl) cl.addEventListener('click', () => void copyLink());
    const eb = $('#export-button'); if (eb) eb.addEventListener('click', exportCurrent);
    const ub = $('#update-button'); if (ub) ub.addEventListener('click', () => { setHidden('#update-identifier', currentIdentifier()); setHidden('#update-release', currentRelease()); setHidden('#update-overrides', currentOverrides()); const f = $('#update-form'); if (f) f.submit(); });
    const cc = $('#center-panel-close'); if (cc) cc.addEventListener('click', () => { const p = $('#center-panel'); if (p) p.close(); });
    const rc = $('#result-close'); if (rc) rc.addEventListener('click', () => { const p = $('#result-dialog'); if (p) p.close(); });
    setupViewToggle();

    function applyLookup(payload, entered, release) {
      if (!resultText || !identifier) return;
      const overrideText = JSON.stringify(payload.overrides || {});
      identifier.value = entered; resultText.value = payload.text || '';
      if (statusLine) statusLine.textContent = payload.status || '';
      stayCount = Number(payload.stays || 0); overrides = payload.overrides || {};
      body.dataset.stayCount = String(stayCount); body.dataset.overrides = overrideText;
      if (payload.historyEntry) body.dataset.historyEntry = JSON.stringify(payload.historyEntry); else delete body.dataset.historyEntry;
      body.dataset.facilities = JSON.stringify(Array.isArray(payload.facilities) ? payload.facilities : []);
      setHidden('#overrides-input', overrideText); setHidden('#manual-identifier', entered); setHidden('#manual-release', release); setHidden('#manual-overrides', overrideText);
      setHidden('#export-identifier', entered); setHidden('#export-release', release); setHidden('#update-identifier', entered); setHidden('#update-release', release); setHidden('#update-overrides', overrideText);
      if (payload.historyEntry) addHistory(payload.historyEntry);
      facilities = Array.isArray(payload.facilities) ? payload.facilities.filter((c) => c && typeof c.name === 'string').map((c) => ({ name: c.name, currentlyThere: Boolean(c.currentlyThere), ...(c.code ? { code: c.code } : {}) })) : [];
      if (manualButton) manualButton.disabled = !resultText.value || entered === 'UFAKE-0001';
      const url = new URL(window.location.href); url.searchParams.set('q', entered); url.searchParams.set('release', release); window.history.replaceState(null, '', url);
      const tableLink = $('#table-link'); if (tableLink) { const tu = new URL('/table', window.location.origin); tu.searchParams.set('q', entered); tu.searchParams.set('release', release); if (overrideText !== '{}') tu.searchParams.set('overrides', overrideText); tableLink.href = `${tu.pathname}${tu.search}`; }
      // order: render simple, then sync watermark + edited, then save person
      syncSimpleVersion(); syncWatermark(); syncEdited(); savePerson(payload, entered, release); renderPeople(); renderCounter(payload.stats);
      const t = $('#result-title'); if (t) t.textContent = entered || 'Pathway';
      const dlg = $('#result-dialog'); if (dlg && resultText.value && typeof dlg.showModal === 'function' && !dlg.open) dlg.showModal();
      if (resultText.value) void copyTimeline(true);
    }

    function applyLookupError(message) {
      if (resultText) resultText.value = ''; if (statusLine) statusLine.textContent = message;
      body.dataset.stayCount = '0'; body.dataset.overrides = '{}'; body.dataset.facilities = '[]'; delete body.dataset.historyEntry;
      facilities = []; syncSimpleVersion(); setHidden('#overrides-input', '{}'); overrides = {}; stayCount = 0; if (manualButton) manualButton.disabled = true; renderPeople();
    }

    async function submitLookup(form, entered, release, overrideText) {
      if (!entered) { if (statusLine) statusLine.textContent = 'Enter an identifier first.'; return; }
      if (pending) return;
      const key = cacheKey(entered, release, overrideText); const cached = readCache(key); if (cached) { applyLookup(cached, entered, release); return; }
      pending = true; if (statusLine) statusLine.textContent = 'Searching…';
      try {
        const response = await fetch('/api/lookup', { method: 'POST', body: new FormData(form), headers: { accept: 'application/json' }, credentials: 'same-origin' });
        const payload = await response.json().catch(() => ({ error: `Search failed: HTTP ${response.status}` }));
        if (!response.ok || payload.error) { applyLookupError(payload.error || `Search failed: HTTP ${response.status}`); return; }
        writeCache(key, payload); applyLookup(payload, entered, release);
      } catch (error) { applyLookupError(`Search failed: ${error.message}`); } finally { pending = false; }
    }

    const sf = $('#search-form'); if (sf) sf.addEventListener('submit', (event) => { if (!inline) return; event.preventDefault(); void submitLookup(event.currentTarget, (identifier && identifier.value) || '', currentRelease(), currentOverrides()); });
    if (manualButton && (!resultText || !resultText.value || (identifier && identifier.value === 'UFAKE-0001'))) manualButton.disabled = true;

    function buildManualFields() {
      const host = $('#manual-fields'); if (!host) return; host.replaceChildren();
      const scopes = [{ label: 'All stays', prefix: '' }]; for (let n = 1; n <= stayCount; n++) scopes.push({ label: `STAY ${n} of ${stayCount}`, prefix: `stay-${n}/` });
      scopes.forEach((scope) => { const group = document.createElement('section'); group.className = 'manual-group'; const h = document.createElement('h3'); h.textContent = scope.label; group.appendChild(h); const grid = document.createElement('div'); grid.className = 'manual-grid'; editable.forEach((field) => { const key = scope.prefix + field; const id = `manual-${key.replace(/[^A-Za-z0-9]+/g, '-')}`; const label = document.createElement('label'); label.htmlFor = id; label.textContent = field; const input = document.createElement('input'); input.type = 'text'; input.id = id; input.dataset.key = key; input.maxLength = 200; input.value = overrides[key] || ''; grid.append(label, input); }); group.appendChild(grid); host.appendChild(group); });
    }
    if (manualButton) manualButton.addEventListener('click', () => { buildManualFields(); setHidden('#manual-identifier', currentIdentifier()); setHidden('#manual-release', currentRelease()); setHidden('#manual-overrides', currentOverrides()); if (dialog) dialog.showModal(); });
    const mc = $('#manual-cancel'); if (mc) mc.addEventListener('click', () => { if (dialog) dialog.close(); });
    const mcl = $('#manual-clear'); if (mcl) mcl.addEventListener('click', () => { $$('#manual-fields input[data-key]').forEach((i) => { i.value = ''; }); });
    const mf = $('#manual-form'); if (mf) mf.addEventListener('submit', (event) => { const values = {}; $$('#manual-fields input[data-key]').forEach((i) => { const v = i.value.trim(); if (v) values[i.dataset.key] = v; }); const overrideText = JSON.stringify(values); setHidden('#manual-overrides', overrideText); if (!inline) return; event.preventDefault(); if (dialog) dialog.close(); void submitLookup(mf, currentIdentifier(), currentRelease(), overrideText); });
  }

  // ---------------- bulk ----------------
  function setupBulkPage() {
    const data = $('#bulk-results-data'); if (!data) return; let results = []; try { results = JSON.parse(data.dataset.results || '[]'); } catch (_e) { results = []; }
    results.forEach((r) => addHistory(r.history_entry)); renderPeople(); const detail = $('#bulk-detail');
    $$('#bulk-table tr[data-detail-index]').forEach((row) => row.addEventListener('click', () => { const r = results[Number(row.dataset.detailIndex)]; if (!r || !detail) return; detail.value = r.status === 'ok' ? (r.text || '(no pathway)') : `ERROR: ${r.error || r.detail || r.status}`; }));
  }

  // ---------------- history (feature 20: filter + clear + CSV + nested saved) ----------------
  function renderHistory() {
    const tbody = $('#history-table tbody'); if (!tbody) return;
    const filter = (($('#history-filter') || {}).value || '').trim().toLowerCase();
    const entries = readHistory().slice().reverse().filter((e) => !filter || `${e.identifier} ${e.label || ''}`.toLowerCase().includes(filter));
    tbody.replaceChildren();
    entries.forEach((entry) => {
      const row = document.createElement('tr'); row.className = 'clickable';
      [formatWhen(entry.searched_at), entry.identifier || '', String(entry.n_stays ?? ''), String(entry.n_rows ?? ''), entry.label || ''].forEach((t) => { const c = document.createElement('td'); c.textContent = t; row.appendChild(c); });
      row.addEventListener('click', () => { const params = new URLSearchParams({ q: entry.identifier }); window.location.href = `${base}/?${params}`; });
      tbody.appendChild(row);
      const saved = readPerson(entry.identifier); if (saved && saved.sections) {
        const nested = document.createElement('tr'); nested.className = 'nested-row'; const cell = document.createElement('td'); cell.colSpan = 5;
        const details = document.createElement('details'); details.className = 'person-nested'; const summary = document.createElement('summary'); summary.textContent = 'Saved sections (this browser)'; details.appendChild(summary);
        const simple = saved.sections.simple || []; const simpleHtml = simple.length ? `<ol class="simple-version-list mini">${simple.map((c, i) => `<li class="center${c.currentlyThere ? ' currently-there' : ''}"><span class="num">${i + 1}.</span><span class="center-name">${escapeHtml(c.name || '')}</span></li>`).join('')}</ol>` : '<p class="hint">No detention centers saved.</p>';
        const inner = document.createElement('div'); inner.className = 'nested-body'; inner.innerHTML = `<div class="nested-grid"><div><h4>Simple detention path</h4>${simpleHtml}</div><div><h4>Full path</h4><pre class="nested-pre">${escapeHtml(saved.sections.full || '')}</pre></div></div>`;
        details.appendChild(inner); cell.appendChild(details); nested.appendChild(cell); tbody.appendChild(nested);
      }
    });
    const empty = $('#history-empty'); if (empty) empty.hidden = entries.length > 0;
  }
  function csvCell(v) { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }
  function exportHistoryCsv() { const rows = readHistory().slice().reverse().map((e) => [e.searched_at, e.identifier, e.n_stays, e.n_rows, e.label].map(csvCell).join(',')); const csv = [['searched_at', 'identifier', 'n_stays', 'n_rows', 'label'].join(','), ...rows].join('\n') + '\n'; const blob = new Blob([csv], { type: 'text/csv' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'past-lookups.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  function clearHistory() { try { localStorage.removeItem(HISTORY_KEY); } catch (_e) { /* */ } renderHistory(); renderPeople(); }

  // ---------------- sidebar toggle ----------------
  function setupSidebar() {
    const app = $('#app'); const toggle = $('#sidebar-toggle'); const scrim = $('#sidebar-scrim'); if (!app || !toggle) return;
    const close = () => { app.classList.remove('sidebar-open'); toggle.setAttribute('aria-expanded', 'false'); if (scrim) scrim.hidden = true; };
    toggle.addEventListener('click', () => { const open = app.classList.toggle('sidebar-open'); toggle.setAttribute('aria-expanded', String(open)); if (scrim) scrim.hidden = !open; });
    if (scrim) scrim.addEventListener('click', close);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }


  function setupHistoryButton() {
    const btn = $('#history-button'); const dialog = $('#history-dialog'); const list = $('#history-list'); const empty = $('#history-dialog-empty');
    if (!btn || !dialog || !list) return;
    function render() {
      const entries = readHistory().slice().reverse(); list.replaceChildren();
      entries.forEach((entry) => {
        const li = document.createElement('li');
        const b = document.createElement('button'); b.type = 'button'; b.className = 'history-item';
        const id = document.createElement('span'); id.className = 'history-id'; id.textContent = entry.identifier || '';
        const meta = document.createElement('span'); meta.className = 'history-meta'; meta.textContent = `${entry.n_stays ?? 0} stay${(entry.n_stays ?? 0) === 1 ? '' : 's'} · ${formatWhen(entry.searched_at)}`;
        b.append(id, meta);
        b.addEventListener('click', () => { dialog.close(); const identifier = $('#identifier'); if (identifier) identifier.value = entry.identifier; const form = $('#search-form'); if (form) form.requestSubmit(); });
        li.appendChild(b); list.appendChild(li);
      });
      if (empty) empty.hidden = entries.length > 0;
    }
    btn.addEventListener('click', () => { render(); if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', ''); });
    const close = $('#history-close'); if (close) close.addEventListener('click', () => dialog.close());
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && dialog.open) dialog.close(); });
  }

  setupHistoryButton();
  void loadCounter();
  setupMainPage();
  setupBulkPage();
  // history page
  const ht = $('#history-table tbody'); if (ht) { renderHistory(); const hf = $('#history-filter'); if (hf) hf.addEventListener('input', renderHistory); const ch = $('#clear-history'); if (ch) ch.addEventListener('click', clearHistory); const ec = $('#export-csv'); if (ec) ec.addEventListener('click', exportHistoryCsv); }
  setupSidebar();
})();
