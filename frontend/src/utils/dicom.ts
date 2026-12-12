import dicomParser from 'dicom-parser'
import { wadouri } from '@cornerstonejs/dicom-image-loader'
import type { PatientMeta, Scan, ScanGeometry, ScanMeta, SeriesIssues, SliceGap, SliceInfo } from '../types'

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

/** slices closer than this (mm) are the same position */
const Z_EPS = 0.05
/** a step this many times the typical spacing counts as a hole */
const GAP_RATIO = 1.5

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

  const bySeriesCount = series.length
  const allHaveZ = series.every((s) => s.z !== null)
  series.sort((a, b) => (allHaveZ ? (a.z as number) - (b.z as number) : a.instanceNumber - b.instanceNumber))

  // ---- duplicates: same SOP UID, or (same position / same instance number) ----
  const kept: ParsedFile[] = []
  const seenSop = new Set<string>()
  for (const s of series) {
    if (seenSop.has(s.sopUid)) continue
    const prev = kept[kept.length - 1]
    if (prev) {
      const samePos = allHaveZ
        ? Math.abs((s.z as number) - (prev.z as number)) < Z_EPS
        : s.instanceNumber > 0 && s.instanceNumber === prev.instanceNumber
      if (samePos) continue
    }
    seenSop.add(s.sopUid)
    kept.push(s)
  }
  const duplicatesRemoved = series.length - kept.length

  const first = kept[0]
  let sliceSpacing = first.sliceThickness ?? 1
  if (kept.length > 1) {
    const diffs = kept.slice(1).map((s, i) =>
      allHaveZ ? Math.abs((s.z as number) - (kept[i].z as number)) : Math.abs(s.instanceNumber - kept[i].instanceNumber),
    )
    const m = median(diffs)
    if (allHaveZ && m > 0) sliceSpacing = m
  }

  // ---- missing slices: any step clearly larger than the typical spacing ----
  const gaps: SliceGap[] = []
  if (kept.length > 1) {
    for (let i = 0; i < kept.length - 1; i++) {
      const missing = allHaveZ
        ? Math.round(Math.abs((kept[i + 1].z as number) - (kept[i].z as number)) / sliceSpacing) - 1
        : kept[i + 1].instanceNumber - kept[i].instanceNumber - 1
      const step = allHaveZ ? Math.abs((kept[i + 1].z as number) - (kept[i].z as number)) : 0
      if (missing >= 1 && (!allHaveZ || step > sliceSpacing * GAP_RATIO)) gaps.push({ after: i, missing })
    }
  }
  const issues: SeriesIssues = {
    duplicatesRemoved,
    gaps,
    missingSlices: gaps.reduce((n, g) => n + g.missing, 0),
  }

  const geometry: ScanGeometry = {
    rows: first.rows,
    columns: first.columns,
    pixelSpacing: first.pixelSpacing ?? [1, 1],
    sliceSpacing,
    sliceZ: kept.map((s, i) => (allHaveZ ? (s.z as number) : i * sliceSpacing)),
  }

  const slices: SliceInfo[] = kept.map((s) => ({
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
    issues,
    skipped: files.length - bySeriesCount,
  }
}
