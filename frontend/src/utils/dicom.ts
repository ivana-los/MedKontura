import dicomParser from 'dicom-parser'
import { wadouri } from '@cornerstonejs/dicom-image-loader'
import type { PatientMeta, Scan, ScanGeometry, ScanMeta, SliceInfo } from '../types'

interface ParsedFile {
  file: File
  seriesUid: string
  sopUid: string
  rows: number
  columns: number
  instanceNumber: number
  z: number | null
  pixelSpacing: [number, number] | null
  sliceThickness: number | null
  patient: PatientMeta
  meta: ScanMeta
}

export type ParsedSeries = Omit<Scan, 'scanId' | 'sliceMap'> & { skipped: number }

const clean = (s: string | undefined) => (s ?? '').replace(/\^/g, ' ').trim()

/** Reads only the DICOM header (stops before the pixel data) - cheap even for big series. */
async function readHeader(file: File): Promise<ParsedFile | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const ds = dicomParser.parseDicom(bytes, { untilTag: 'x7fe00010' })
    const sopUid = ds.string('x00080018')?.trim()
    if (!sopUid) return null
    const rows = ds.uint16('x00280010')
    const columns = ds.uint16('x00280011')
    if (!rows || !columns) return null

    const rowSp = ds.floatString('x00280030', 0) ?? ds.floatString('x00181164', 0)
    const colSp = ds.floatString('x00280030', 1) ?? ds.floatString('x00181164', 1)
    const hasPos = ds.elements['x00200032'] !== undefined

    return {
      file,
      seriesUid: ds.string('x0020000e') ?? 'unknown',
      sopUid,
      rows,
      columns,
      instanceNumber: Number(ds.intString('x00200013') ?? 0),
      z: hasPos ? (ds.floatString('x00200032', 2) ?? null) : null,
      pixelSpacing: rowSp && colSp ? [rowSp, colSp] : null,
      sliceThickness: ds.floatString('x00180050') ?? null,
      patient: {
        name: clean(ds.string('x00100010')) || 'Unknown',
        id: ds.string('x00100020')?.trim() || '-',
        sex: ds.string('x00100040')?.trim() || '-',
        birthDate: ds.string('x00100030')?.trim() || '-',
      },
      meta: {
        modality: ds.string('x00080060')?.trim() || '-',
        studyDate: ds.string('x00080020')?.trim() || '-',
        studyDescription: clean(ds.string('x00081030')) || '-',
        seriesDescription: clean(ds.string('x0008103e')) || '-',
      },
    }
  } catch {
    return null // not a (readable) DICOM file
  }
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

/**
 * Parses the selected files locally: validates them, picks the largest series, sorts the slices
 * and registers each file with the Cornerstone loader (-> imageIds). The same files are sent
 * to the backend separately; nothing is displayed from the backend.
 */
export async function parseDicomFiles(files: File[]): Promise<ParsedSeries> {
  const headers: ParsedFile[] = []
  for (let i = 0; i < files.length; i += 16) {
    const batch = await Promise.all(files.slice(i, i + 16).map(readHeader))
    for (const h of batch) if (h) headers.push(h)
  }
  if (headers.length === 0) throw new Error('None of the selected files is a readable DICOM image.')

  // keep only the largest series with matching image size (ignores scouts / other series in the folder)
  const bySeries = new Map<string, ParsedFile[]>()
  for (const h of headers) {
    const key = `${h.seriesUid}|${h.rows}x${h.columns}`
    bySeries.set(key, [...(bySeries.get(key) ?? []), h])
  }
  const series = [...bySeries.values()].sort((a, b) => b.length - a.length)[0]

  const allHaveZ = series.every((s) => s.z !== null)
  series.sort((a, b) => (allHaveZ ? (a.z as number) - (b.z as number) : a.instanceNumber - b.instanceNumber))

  const first = series[0]
  let sliceSpacing = first.sliceThickness ?? 1
  if (allHaveZ && series.length > 1) {
    const diffs = series.slice(1).map((s, i) => Math.abs((s.z as number) - (series[i].z as number)))
    const m = median(diffs)
    if (m > 0) sliceSpacing = m
  }

  const geometry: ScanGeometry = {
    rows: first.rows,
    columns: first.columns,
    pixelSpacing: first.pixelSpacing ?? [1, 1],
    sliceSpacing,
  }

  const slices: SliceInfo[] = series.map((s) => ({
    file: s.file,
    imageId: wadouri.fileManager.add(s.file),
    instanceNumber: s.instanceNumber,
    z: s.z,
    sopUid: s.sopUid,
  }))

  return {
    slices,
    patient: first.patient,
    meta: first.meta,
    geometry,
    skipped: files.length - series.length,
  }
}
