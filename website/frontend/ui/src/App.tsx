import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"
import { Shell } from "@/components/Shell"
import { AppDataProvider } from "@/context/AppData"
import { AboutPage } from "@/pages/AboutPage"
import { BulkPage } from "@/pages/BulkPage"
import { DatasetsPage } from "@/pages/DatasetsPage"
import { ExplainPage } from "@/pages/ExplainPage"
import { HelpPage } from "@/pages/HelpPage"
import { HistoryPage } from "@/pages/HistoryPage"
import { HomePage } from "@/pages/HomePage"
import { TablePage } from "@/pages/TablePage"
import { TrackerPage } from "@/pages/TrackerPage"

export function App() {
  return (
    <AppDataProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/demo" element={<HomePage demoMode />} />
            <Route path="/explain" element={<ExplainPage />} />
            <Route path="/tracker" element={<TrackerPage />} />
            <Route path="/table" element={<TablePage />} />
            <Route path="/bulk" element={<BulkPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/help" element={<HelpPage />} />
            <Route path="/datasets" element={<DatasetsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppDataProvider>
  )
}

export default App
