import type { ItemType } from '@/lib/types'

export type TypeProgress = Record<ItemType, { confirmed: number; total: number }>

export type ScreenName = 'board' | 'add' | 'review' | 'generate' | 'settings' | 'item' | ItemType

export type ProjectSnapshot = {
  confirmed: number
  proposed: number
  errors: number
  layers: string[]
  missing: boolean
}
