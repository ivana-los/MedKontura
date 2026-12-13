import { useState } from 'react'
import { ToastProvider } from './components/ui/Toast'
import UploadPage from './pages/UploadPage'
import ViewerPage from './pages/ViewerPage'
import type { Scan } from './types'

/** Two screens, no router needed: upload -> viewer. */
export default function App() {
  const [scan, setScan] = useState<Scan | null>(null)

  return (
    <ToastProvider>
      {!scan ? (
        <UploadPage onUploaded={setScan} />
      ) : (
        // key = scanId so all viewer state resets when a new scan is opened
        <ViewerPage key={scan.scanId} scan={scan} onNewScan={() => setScan(null)} />
      )}
    </ToastProvider>
  )
}
