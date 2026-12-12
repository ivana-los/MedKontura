import { useCallback, useEffect, useMemo, useState } from 'react'
import { approveSegmentation, deleteSegmentation, listContours, segmentScan } from '../services/api'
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
      setSaved(await listContours(scan))
      setSavedError(null)
    } catch (e) {
      setSavedError(getErrorMessage(e))
    }
  }, [scan])

  useEffect(() => {
    let alive = true
    listContours(scan)
      .then((list) => alive && (setSaved(list), setSavedError(null)))
      .catch((e) => alive && setSavedError(getErrorMessage(e)))
    return () => {
      alive = false
    }
  }, [scan])

  const current = states[organ]

  const generate = useCallback(async () => {
    patch(organ, { status: 'processing', error: null })
    try {
      const seg = await segmentScan(scan, organ)
      patch(organ, { status: 'ready', seg, original: cloneSlices(seg.slices), error: null })
    } catch (e) {
      patch(organ, { status: 'error', error: getErrorMessage(e) })
    }
  }, [organ, patch, scan])

  const generateMany = useCallback(
    async (ids: OrganId[]) => {
      setBusy(true)
      for (const id of ids) {
        patch(id, { status: 'processing', error: null })
        try {
          const seg = await segmentScan(scan, id)
          patch(id, { status: 'ready', seg, original: cloneSlices(seg.slices) })
        } catch (e) {
          patch(id, { status: 'error', error: getErrorMessage(e) })
        }
      }
      setBusy(false)
    },
    [patch, scan],
  )

  const saveDraft = useCallback(async () => {
    if (!current.seg) return false
    setBusy(true)
    try {
      await approveSegmentation(current.seg, scan, 'edited')
      const list = await listContours(scan)
      setSaved(list)
      const fresh = list.find((s) => s.organ === organ)
      if (fresh) patch(organ, { seg: fresh, status: fresh.status === 'accepted' ? 'accepted' : 'ready', error: null })
      return true
    } catch (e) {
      patch(organ, { error: getErrorMessage(e) })
      return false
    } finally {
      setBusy(false)
    }
  }, [current.seg, organ, patch, scan])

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
      if (decision === 'rejected') {
        // The backend has no "rejected" state, so this only discards the result in the UI.
        patch(organ, { seg: { ...current.seg, status: 'rejected' }, status: 'rejected', error: null })
        return
      }
      setBusy(true)
      try {
        await approveSegmentation(current.seg, scan)
        const list = await listContours(scan) // fresh contour ids + statuses
        setSaved(list)
        const fresh = list.find((s) => s.organ === organ)
        patch(organ, {
          seg: fresh ?? { ...current.seg, status: 'accepted', slices: {}, remote: {} },
          original: fresh ? cloneSlices(fresh.slices) : null,
          status: 'accepted',
          error: null,
        })
      } catch (e) {
        patch(organ, { error: getErrorMessage(e) })
      } finally {
        setBusy(false)
      }
    },
    [current.seg, organ, patch, scan],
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
      setBusy(true)
      try {
        await deleteSegmentation(seg)
        setStates((prev) => ({ ...prev, [seg.organ]: emptyState() }))
        await refreshSaved()
      } catch (e) {
        setSavedError(getErrorMessage(e))
      } finally {
        setBusy(false)
      }
    },
    [refreshSaved],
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
    states,
    generateMany,
    saveDraft,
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
