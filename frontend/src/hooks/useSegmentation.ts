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
  /** undo / redo history of the doctor's edits (snapshots of all slices) */
  past: SliceContours[]
  future: SliceContours[]
  /** edited (or freshly generated) since the last save / approval */
  dirty: boolean
}

const HISTORY_LIMIT = 60

const emptyState = (): OrganState => ({ status: 'idle', seg: null, original: null, error: null, past: [], future: [], dirty: false })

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
      patch(organ, { status: 'ready', seg, original: cloneSlices(seg.slices), error: null, past: [], future: [], dirty: false })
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
          patch(id, { status: 'ready', seg, original: cloneSlices(seg.slices), past: [], future: [], dirty: false })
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
      if (fresh) patch(organ, { seg: fresh, status: fresh.status === 'accepted' ? 'accepted' : 'ready', error: null, dirty: false })
      else patch(organ, { dirty: false })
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
        return { ...prev, [organ]: { ...st, dirty: true, seg: { ...st.seg, slices: { ...st.seg.slices, [sliceIndex]: polygons } } } }
      })
    },
    [organ],
  )

  /** Remembers the current contours so the next change can be undone (call right BEFORE changing them). */
  const snapshot = useCallback(() => {
    setStates((prev) => {
      const st = prev[organ]
      if (!st.seg) return prev
      const past = [...st.past, cloneSlices(st.seg.slices)].slice(-HISTORY_LIMIT)
      return { ...prev, [organ]: { ...st, past, future: [] } }
    })
  }, [organ])

  const undo = useCallback(() => {
    setStates((prev) => {
      const st = prev[organ]
      if (!st.seg || st.past.length === 0) return prev
      const past = st.past.slice(0, -1)
      const slices = st.past[st.past.length - 1]
      return { ...prev, [organ]: { ...st, past, future: [...st.future, cloneSlices(st.seg.slices)], dirty: true, seg: { ...st.seg, slices } } }
    })
  }, [organ])

  const redo = useCallback(() => {
    setStates((prev) => {
      const st = prev[organ]
      if (!st.seg || st.future.length === 0) return prev
      const future = st.future.slice(0, -1)
      const slices = st.future[st.future.length - 1]
      return { ...prev, [organ]: { ...st, future, past: [...st.past, cloneSlices(st.seg.slices)], dirty: true, seg: { ...st.seg, slices } } }
    })
  }, [organ])

  /** Back to the untouched AI result (undoable). */
  const resetContour = useCallback(() => {
    setStates((prev) => {
      const st = prev[organ]
      if (!st.seg || !st.original) return prev
      const past = [...st.past, cloneSlices(st.seg.slices)].slice(-HISTORY_LIMIT)
      return { ...prev, [organ]: { ...st, past, future: [], dirty: true, seg: { ...st.seg, slices: cloneSlices(st.original!) } } }
    })
  }, [organ])

  const decide = useCallback(
    async (decision: 'accepted' | 'rejected'): Promise<boolean> => {
      if (!current.seg) return false
      if (decision === 'rejected') {
        // The backend has no "rejected" state, so this only discards the result in the UI.
        patch(organ, { seg: { ...current.seg, status: 'rejected' }, status: 'rejected', error: null })
        return true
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
          past: [],
          future: [],
          dirty: false,
        })
        return true
      } catch (e) {
        patch(organ, { error: getErrorMessage(e) })
        return false
      } finally {
        setBusy(false)
      }
    },
    [current.seg, organ, patch, scan],
  )

  /** Undo a reject: bring the discarded result back for review. */
  const restoreRejected = useCallback(
    (id: OrganId) => {
      setStates((prev) => {
        const st = prev[id]
        if (!st.seg || st.status !== 'rejected') return prev
        return { ...prev, [id]: { ...st, status: 'ready', seg: { ...st.seg, status: 'pending' } } }
      })
    },
    [],
  )

  const loadSaved = useCallback(
    (seg: Segmentation) => {
      const status: SegmentationStatus =
        seg.status === 'accepted' ? 'accepted' : seg.status === 'rejected' ? 'rejected' : 'ready'
      patch(seg.organ, { seg, original: cloneSlices(seg.slices), status, error: null, past: [], future: [], dirty: false })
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

  const anyDirty = useMemo(() => ORGAN_IDS.some((id) => states[id].dirty && states[id].status !== 'rejected'), [states])

  return {
    organ,
    setOrgan,
    canUndo: current.past.length > 0,
    canRedo: current.future.length > 0,
    dirty: current.dirty,
    anyDirty,
    snapshot,
    undo,
    redo,
    restoreRejected,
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
