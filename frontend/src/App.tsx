import { useState } from 'react'
import UploadPage from './pages/UploadPage'
import ViewerPage from './pages/ViewerPage'
import type { Scan } from './types'

/** Two screens, no router needed: upload -> viewer. */
export default function App() {
  const [scan, setScan] = useState<Scan | null>(null)

  if (!scan) return <UploadPage onUploaded={setScan} />
  // key = scanId so all viewer state resets when a new scan is opened
  return <ViewerPage key={scan.scanId} scan={scan} onNewScan={() => setScan(null)} />
}
