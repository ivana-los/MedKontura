import type { OrganId } from '../types'

export interface OrganDef {
  id: OrganId
  label: string
  color: string
  description: string
}

export const ORGANS: OrganDef[] = [
  { id: 'left_lung', label: 'Лево бело дробно крило', color: '#38bdf8', description: 'Лево на пациентот (десно на сликата)' },
  { id: 'right_lung', label: 'Десно бело дробно крило', color: '#34d399', description: 'Десно на пациентот (лево на сликата)' },
  { id: 'heart', label: 'Срце', color: '#f43f5e', description: 'Срцева сенка' },
  { id: 'esophagus', label: 'Хранопровод', color: '#fbbf24', description: 'Тенка цевчеста структура' },
  { id: 'spinal_cord', label: 'Рбетен мозок', color: '#a78bfa', description: 'Во ’рбетниот канал' },
  { id: 'brain', label: 'Мозок', color: '#e879f9', description: 'Во черепот (потребна е снимка што ја опфаќа главата)' },
  { id: 'kidney_left', label: 'Лев бубрег', color: '#f97316', description: 'Лево на пациентот (десно на сликата)' },
  { id: 'kidney_right', label: 'Десен бубрег', color: '#84cc16', description: 'Десно на пациентот (лево на сликата)' },
]

export const getOrgan = (id: OrganId): OrganDef => ORGANS.find((o) => o.id === id) ?? ORGANS[0]
