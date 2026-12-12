import { useState } from 'react'
import { ChevronDown, FileText, User, ScanLine } from 'lucide-react'
import type { Scan } from '../types'

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3 py-1 text-[12.5px]">
    <dt className="text-muted">{k}</dt>
    <dd className="truncate text-right text-ink" title={v}>
      {v}
    </dd>
  </div>
)

/** Left sidebar: patient and scan information taken from the DICOM headers. */
export default function PatientInfo({ scan }: { scan: Scan }) {
  const { patient, meta, geometry, slices } = scan
  const [open, setOpen] = useState(false) // collapsed by default
  return (
    <section>
      <button
        type="button"
        className="flex w-full items-center gap-2 rounded-lg border border-line bg-panel-2 px-3 py-2.5 text-left text-[13px] font-semibold hover:border-line-strong"
        aria-expanded={open}
        aria-controls="scan-info-panel"
        onClick={() => setOpen((v) => !v)}
      >
        <FileText className="h-4 w-4 text-muted" />
        <span className="flex-1">Податоци за снимката</span>
        <ChevronDown className={`h-4 w-4 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id="scan-info-panel" className="mt-4 space-y-5">
      <section>
        <h3 className="section-title flex items-center gap-1.5">
          <User className="h-3.5 w-3.5" /> Пациент
        </h3>
        <dl>
          <Row k="Име" v={patient.name} />
          <Row k="ID" v={patient.id} />
          <Row k="Пол" v={patient.sex} />
          <Row k="Датум на раѓање" v={patient.birthDate} />
        </dl>
      </section>

      <section>
        <h3 className="section-title flex items-center gap-1.5">
          <ScanLine className="h-3.5 w-3.5" /> Снимка
        </h3>
        <dl>
          <Row k="Модалитет" v={meta.modality} />
          <Row k="Датум на студија" v={meta.studyDate} />
          <Row k="Студија" v={meta.studyDescription} />
          <Row k="Серија" v={meta.seriesDescription} />
          <Row k="Слајдови" v={String(slices.length)} />
          <Row k="Матрица" v={`${geometry.columns} × ${geometry.rows}`} />
          <Row k="Растојание на пиксели" v={`${geometry.pixelSpacing[1].toFixed(2)} × ${geometry.pixelSpacing[0].toFixed(2)} mm`} />
          <Row k="Растојание на слајдови" v={`${geometry.sliceSpacing.toFixed(2)} mm`} />
          <Row k="ID на снимка" v={scan.scanId} />
        </dl>
      </section>
        </div>
      )}
    </section>
  )
}
