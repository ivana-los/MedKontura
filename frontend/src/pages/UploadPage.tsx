import { FileUp, ScanSearch, ShieldCheck, Sparkles } from 'lucide-react'
import FileUpload from '../components/FileUpload'
import Logo from '../components/Logo'
import ThemeToggle from '../components/ThemeToggle'
import type { Scan } from '../types'

export default function UploadPage({ onUploaded }: { onUploaded: (scan: Scan) => void }) {
  return (
    <div className="relative flex min-h-full flex-col items-center justify-center gap-8 bg-[radial-gradient(900px_500px_at_85%_-10%,rgba(45,212,191,0.08),transparent_60%),radial-gradient(700px_400px_at_-10%_110%,rgba(56,189,248,0.07),transparent_60%)] px-6 py-12">
      <ThemeToggle className="absolute right-4 top-4" />
      <div className="text-center">
        <Logo className="mx-auto h-24" />
        <p className="mt-2 max-w-md text-muted">Качете CT снимка, генерирајте контури со AI, па проверете и поправете ги.</p>
      </div>

      <ol className="grid w-full max-w-xl grid-cols-3 gap-2 text-center text-[12px] text-ink-2" aria-label="Чекори">
        {[
          { Icon: FileUp, n: 1, t: 'Качете CT снимка' },
          { Icon: Sparkles, n: 2, t: 'AI предлага контури' },
          { Icon: ScanSearch, n: 3, t: 'Проверете и одобрете' },
        ].map(({ Icon, n, t }) => (
          <li key={n} className="flex flex-col items-center gap-1.5 rounded-xl border border-line bg-panel px-2 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-accent/12 text-accent"><Icon className="h-4 w-4" /></span>
            <span><span className="font-mono text-muted">{n}.</span> {t}</span>
          </li>
        ))}
      </ol>

      <FileUpload onUploaded={onUploaded} />

      <p className="max-w-md text-center text-[11.5px] leading-relaxed text-muted">
        <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
        Хакатонски прототип. Не е медицинско средство и не е за дијагноза или терапија.
      </p>
    </div>
  )
}
