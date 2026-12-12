import { useCallback, useEffect, useMemo, useState } from 'react'
import { deleteContour, listContours, saveContour, segmentScan } from '../services/api'
import { ORGAN_IDS } from '../types'
import type { OrganId, Polygon, Scan, Segmentation, SegmentationStatus, SliceContours } from '../types'
import { cloneSlices } from '../utils/geometry'
import { getErrorMessage } from '../utils/errors'

interface OrganState {
  status: SegmentationStatus
  seg: Segmentation | null
  /** untouched AI result, used by "Reset contour" */
  original: SliceContours | null
  error: string | null
}

const emptyState = (): OrganState => ({ status: 'idle', seg: null, original: null, error: null })

const initialStates = () =>
  Object.fromEntries(ORGAN_IDS.map((id) => [id, emptyState()])) as Record<OrganId, OrganState>

/**
 * All segmentation workflow state for one scan: generate -> (edit) -> accept / reject,
 * plus the list of results saved on the backend. One result per organ.
 */
export function useSegmentation(scan: Scan) {
  const [organ, setOrgan] = useState<OrganId>('left_lung')
  const [states, setStates] = useState<Record<OrganId, OrganState>>(initialStates)
  const [saved, setSaved] = useState<Segmentation[]>([])
  const [savedError, setSavedError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const patch = useCallback((id: OrganId, p: Partial<OrganState>) => {
    setStates((prev) => ({ ...prev, [id]: { ...prev[id], ...p } }))
  }, [])

  const refreshSaved = useCallback(async () => {
    try {
      setSaved(await listContours(scan.scanId))
      setSavedError(null)
    } catch (e) {
      setSavedError(getErrorMessage(e))
    }
  }, [scan.scanId])

  useEffect(() => {
    let alive = true
    listContours(scan.scanId)
      .then((list) => alive && (setSaved(list), setSavedError(null)))
      .catch((e) => alive && setSavedError(getErrorMessage(e)))
    return () => {
      alive = false
    }
  }, [scan.scanId])

  const current = states[organ]

  const generate = useCallback(async () => {
    patch(organ, { status: 'processing', error: null })
    try {
      const seg = await segmentScan(scan.scanId, organ, {
        rows: scan.geometry.rows,
        columns: scan.geometry.columns,
        sliceCount: scan.slices.length,
      })
      patch(organ, { status: 'ready', seg, original: cloneSlices(seg.slices), error: null })
    } catch (e) {
      patch(organ, { status: 'error', error: getErrorMessage(e) })
    }
  }, [organ, patch, scan])

  const startEdit = useCallback(() => {
    if (current.seg) patch(organ, { status: 'editing' })
  }, [current.seg, organ, patch])

  const stopEdit = useCallback(() => {
    if (current.status === 'editing') patch(organ, { status: 'ready' })
  }, [current.status, organ, patch])

  const setSlicePolygons = useCallback(
    (sliceIndex: number, polygons: Polygon[]) => {
      setStates((prev) => {
        const st = prev[organ]
        if (!st.seg) return prev
        return { ...prev, [organ]: { ...st, seg: { ...st.seg, slices: { ...st.seg.slices, [sliceIndex]: polygons } } } }
      })
    },
    [organ],
  )

  const resetContour = useCallback(() => {
    if (!current.seg || !current.original) return
    patch(organ, { seg: { ...current.seg, slices: cloneSlices(current.original) } })
  }, [current.original, current.seg, organ, patch])

  const decide = useCallback(
    async (decision: 'accepted' | 'rejected') => {
      if (!current.seg) return
      setBusy(true)
      try {
        const result = await saveContour({ ...current.seg, status: decision })
        patch(organ, { seg: result, status: decision, error: null })
        await refreshSaved()
      } catch (e) {
        patch(organ, { error: getErrorMessage(e) })
      } finally {
        setBusy(false)
      }
    },
    [current.seg, organ, patch, refreshSaved],
  )

  const loadSaved = useCallback(
    (seg: Segmentation) => {
      const status: SegmentationStatus =
        seg.status === 'accepted' ? 'accepted' : seg.status === 'rejected' ? 'rejected' : 'ready'
      patch(seg.organ, { seg, original: cloneSlices(seg.slices), status, error: null })
      setOrgan(seg.organ)
    },
    [patch],
  )

  const removeSaved = useCallback(
    async (seg: Segmentation) => {
      if (!seg.id) return
      setBusy(true)
      try {
        await deleteContour(seg.id, scan.scanId)
        setStates((prev) => (prev[seg.organ].seg?.id === seg.id ? { ...prev, [seg.organ]: emptyState() } : prev))
        await refreshSaved()
      } catch (e) {
        setSavedError(getErrorMessage(e))
      } finally {
        setBusy(false)
      }
    },
    [refreshSaved, scan.scanId],
  )

  /** organs that currently have a result (for the dots in the organ list) */
  const organStatuses = useMemo(
    () => Object.fromEntries(ORGAN_IDS.map((id) => [id, states[id].status])) as Record<OrganId, SegmentationStatus>,
    [states],
  )

  return {
    organ,
    setOrgan,
    status: current.status,
    segmentation: current.seg,
    error: current.error,
    organStatuses,
    saved,
    savedError,
    busy,
    generate,
    startEdit,
    stopEdit,
    setSlicePolygons,
    resetContour,
    accept: () => decide('accepted'),
    reject: () => decide('rejected'),
    loadSaved,
    removeSaved,
  }
}
