import type { OrganId } from '../types'

export interface OrganDef {
  id: OrganId
  label: string
  color: string
  description: string
}

export const ORGANS: OrganDef[] = [
  { id: 'left_lung', label: 'Left lung', color: '#38bdf8', description: 'Patient left (image right)' },
  { id: 'right_lung', label: 'Right lung', color: '#34d399', description: 'Patient right (image left)' },
  { id: 'heart', label: 'Heart', color: '#f43f5e', description: 'Cardiac silhouette' },
  { id: 'esophagus', label: 'Esophagus', color: '#fbbf24', description: 'Thin tubular structure' },
  { id: 'spinal_cord', label: 'Spinal cord', color: '#a78bfa', description: 'Within the spinal canal' },
]

export const getOrgan = (id: OrganId): OrganDef => ORGANS.find((o) => o.id === id) ?? ORGANS[0]
