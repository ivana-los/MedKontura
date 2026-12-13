import { useRef, useState } from 'react'
import { AlertCircle, FileUp, FolderOpen, Loader2, Upload, X } from 'lucide-react'
import type { Scan } from '../types'
import { fetchSliceMap, uploadScan } from '../services/api'
import { parseDicomFiles, type ParsedSeries } from '../utils/dicom'
import { getErrorMessage } from '../utils/errors'

interface Props {
  onUploaded: (scan: Scan) => void
}

/** Reads every file of a dropped folder (recursive); plain files are returned as they are. */
async function collectDroppedFiles(dt: DataTransfer): Promise<File[]> {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e)
  if (entries.length === 0) return [...dt.files]

  const walk = async (entry: FileSystemEntry): Promise<File[]> => {
    if (entry.isFile) {
      return [await new Promise<File>((res, rej) => (entry as FileSystemFileEntry).file(res, rej))]
    }
    const reader = (entry as FileSystemDirectoryEntry).createReader()
    const all: FileSystemEntry[] = []
    // readEntries returns results in chunks; keep calling until it returns nothing
    for (;;) {
      const chunk = await new Promise<FileSystemEntry[]>((res, rej) => reader.readEntries(res, rej))
      if (chunk.length === 0) break
      all.push(...chunk)
    }
    return (await Promise.all(all.map(walk))).flat()
  }
  return (await Promise.all(entries.map(walk))).flat()
}

type Phase = 'idle' | 'reading' | 'ready' | 'uploading'

/**
 * Upload step: pick / drop DICOM files (or a whole folder), check them locally, then send them to
 * the backend (progress bar) to obtain the scan_id.
 */
export default function FileUpload({ onUploaded }: Props) {
  const filesInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [drag, setDrag] = useState(false)
  const [files, setFiles] = useState<File[]>([])
  const [series, setSeries] = useState<ParsedSeries | null>(null)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setPhase('idle')
    setFiles([])
    setSeries(null)
    setProgress(0)
    setError(null)
    if (filesInput.current) filesInput.current.value = ''
    if (folderInput.current) folderInput.current.value = ''
  }

  const handleFiles = async (picked: File[]) => {
    if (picked.length === 0) return
    setError(null)
    setPhase('reading')
    try {
      const parsed = await parseDicomFiles(picked)
      setFiles(parsed.slices.map((s) => s.file)) // only the files that belong to the displayed series
      setSeries(parsed)
      setPhase('ready')
    } catch (e) {
      setError(getErrorMessage(e))
      setPhase('idle')
    }
  }

  const upload = async () => {
    if (!series) return
    setError(null)
    setPhase('uploading')
    setProgress(0)
    try {
      const scanId = await uploadScan(files, setProgress)
      const sliceMap = await fetchSliceMap(scanId, series.slices)
      const { skipped: _skipped, ...rest } = series
      onUploaded({ ...rest, scanId, sliceMap })
    } catch (e) {
      setError(getErrorMessage(e))
      setPhase('ready')
    }
  }

  const busy = phase === 'reading' || phase === 'uploading'

  return (
    <div className="w-full max-w-xl">
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={async (e) => {
          e.preventDefault()
          setDrag(false)
          if (busy) return
          void handleFiles(await collectDroppedFiles(e.dataTransfer))
        }}
        className={`rounded-2xl border-[1.5px] border-dashed p-8 text-center transition-colors ${
          drag ? 'border-accent bg-accent/5' : 'border-line-strong bg-panel'
        }`}
      >
        {phase === 'idle' && (
          <div className="flex flex-col items-center gap-3">
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-line bg-panel-2 text-accent">
              <FileUp className="h-7 w-7" />
            </div>
            <div className="font-semibold">Повлечете DICOM фајлови или папка тука</div>
            <div className="text-[13px] text-muted">CT серија (.dcm), повеќе фајлови.</div>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button className="btn btn-primary" onClick={() => filesInput.current?.click()}>
                <FileUp className="h-4 w-4" /> Избери фајлови
              </button>
              <button className="btn" onClick={() => folderInput.current?.click()}>
                <FolderOpen className="h-4 w-4" /> Избери папка
              </button>
            </div>
          </div>
        )}

        {phase === 'reading' && (
          <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> Се читаат DICOM податоците…
          </div>
        )}

        {(phase === 'ready' || phase === 'uploading') && series && (
          <div className="text-left">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold">{series.patient.name}</div>
                <div className="text-[13px] text-muted">
                  {series.meta.modality} · {series.meta.seriesDescription !== '-' ? series.meta.seriesDescription : series.meta.studyDescription}
                </div>
              </div>
              {phase === 'ready' && (
                <button className="text-muted hover:text-ink" onClick={reset} aria-label="Отстрани фајлови">
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
            <dl className="mb-5 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg border border-line bg-panel-2 p-2.5">
                <dd className="font-mono text-base">{series.slices.length}</dd>
                <dt className="text-[11px] text-muted">слајдови</dt>
              </div>
              <div className="rounded-lg border border-line bg-panel-2 p-2.5">
                <dd className="font-mono text-base">
                  {series.geometry.columns}×{series.geometry.rows}
                </dd>
                <dt className="text-[11px] text-muted">димензии</dt>
              </div>
              <div className="rounded-lg border border-line bg-panel-2 p-2.5">
                <dd className="font-mono text-base">{series.geometry.sliceSpacing.toFixed(1)} mm</dd>
                <dt className="text-[11px] text-muted">дебелина на слајд</dt>
              </div>
            </dl>
            {series.issues.duplicatesRemoved > 0 && (
              <p className="mb-2 text-[12.5px] text-warn">
                {series.issues.duplicatesRemoved} дупликат слајс(ови) се отстранети и нема да се качат.
              </p>
            )}
            {series.issues.missingSlices > 0 && (
              <p className="mb-2 text-[12.5px] text-warn">
                Недостасуваат околу {series.issues.missingSlices} слајс(ови) на {series.issues.gaps.length} место(а). Можете да продолжите:
                волуменот ги премостува празнините, а тие се означени на лентата со слајдови.
              </p>
            )}
            {series.skipped > 0 && (
              <p className="mb-4 text-[12.5px] text-warn">{series.skipped} фајл(ови) се занемарени (не се DICOM или се од друга серија).</p>
            )}

            {phase === 'uploading' ? (
              <div>
                <div className="mb-1.5 flex justify-between font-mono text-xs text-muted">
                  <span>Се качува…</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-bg">
                  <div className="h-full rounded-full bg-gradient-to-r from-accent to-accent-2 transition-[width]" style={{ width: `${progress}%` }} />
                </div>
              </div>
            ) : (
              <button className="btn btn-primary w-full py-2.5" onClick={upload}>
                <Upload className="h-4 w-4" /> Качи и отвори
              </button>
            )}
          </div>
        )}

        <input ref={filesInput} type="file" multiple hidden onChange={(e) => void handleFiles([...(e.target.files ?? [])])} />
        {/* webkitdirectory is non-standard, so it is set as a raw attribute */}
        <input
          ref={(el) => {
            folderInput.current = el
            el?.setAttribute('webkitdirectory', '')
          }}
          type="file"
          hidden
          onChange={(e) => void handleFiles([...(e.target.files ?? [])])}
        />
      </div>

      {error && (
        <div className="mt-4 flex gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-[13px] text-danger" role="alert">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}
    </div>
  )
}
