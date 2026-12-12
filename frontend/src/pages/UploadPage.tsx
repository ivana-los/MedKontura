import { Activity } from 'lucide-react'
import FileUpload from '../components/FileUpload'
import ThemeToggle from '../components/ThemeToggle'
import type { Scan } from '../types'

export default function UploadPage({ onUploaded }: { onUploaded: (scan: Scan) => void }) {
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center gap-8 bg-[radial-gradient(900px_500px_at_85%_-10%,rgba(45,212,191,0.08),transparent_60%),radial-gradient(700px_400px_at_-10%_110%,rgba(56,189,248,0.07),transparent_60%)] px-6 py-12">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="text-center">
        <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-accent to-accent-2 text-on-accent">
          <Activity className="h-6 w-6" />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">MedContour AI</h1>
        <p className="mt-2 max-w-md text-muted">Качете CT снимка, генерирајте контури со AI, па проверете и поправете ги.</p>
      </div>

      <FileUpload onUploaded={onUploaded} />

      <p className="max-w-md text-center text-[11.5px] leading-relaxed text-muted">
        Хакатонски прототип. Не е медицинско средство и не е за дијагноза или терапија.
      </p>
    </div>
  )
}
