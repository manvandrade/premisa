export type ItemRow = {
  id: string
  type: 'BR' | 'AR' | 'DT' | 'HR'
  title: string
  status: 'propuesto' | 'confirmado'
  source: string
}

export type ItemIssue = {
  file: string
  line: number
  code: string
  message: string
}

export type Summary = {
  byType: Record<ItemRow['type'], number>
  byStatus: Record<ItemRow['status'], number>
}

export type BoardData = {
  items: ItemRow[]
  issues: ItemIssue[]
  summary: Summary
}
