import { User, ScanLine } from 'lucide-react'
import type { Scan } from '../types'

const Row = ({ k, v }: { k: string; v: string }) => (
  <div className="flex justify-between gap-3 py-1 text-[12.5px]">
    <dt className="text-muted">{k}</dt>
    <dd className="truncate text-right text-slate-200" title={v}>
      {v}
    </dd>
  </div>
)

/** Left sidebar: patient and scan information taken from the DICOM headers. */
export default function PatientInfo({ scan }: { scan: Scan }) {
  const { patient, meta, geometry, slices } = scan
  return (
    <div className="space-y-5">
      <section>
        <h3 className="section-title flex items-center gap-1.5">
          <User className="h-3.5 w-3.5" /> Patient
        </h3>
        <dl>
          <Row k="Name" v={patient.name} />
          <Row k="ID" v={patient.id} />
          <Row k="Sex" v={patient.sex} />
          <Row k="Birth date" v={patient.birthDate} />
        </dl>
      </section>

      <section>
        <h3 className="section-title flex items-center gap-1.5">
          <ScanLine className="h-3.5 w-3.5" /> Scan
        </h3>
        <dl>
          <Row k="Modality" v={meta.modality} />
          <Row k="Study date" v={meta.studyDate} />
          <Row k="Study" v={meta.studyDescription} />
          <Row k="Series" v={meta.seriesDescription} />
          <Row k="Slices" v={String(slices.length)} />
          <Row k="Matrix" v={`${geometry.columns} × ${geometry.rows}`} />
          <Row k="Pixel spacing" v={`${geometry.pixelSpacing[1].toFixed(2)} × ${geometry.pixelSpacing[0].toFixed(2)} mm`} />
          <Row k="Slice spacing" v={`${geometry.sliceSpacing.toFixed(2)} mm`} />
          <Row k="Scan ID" v={scan.scanId} />
        </dl>
      </section>
    </div>
  )
}
