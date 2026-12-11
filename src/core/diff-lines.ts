export type DiffKind = 'same' | 'add' | 'del'

export type DiffLine = {
  kind: DiffKind
  text: string
}

export function diffLines(before: string, after: string): DiffLine[] {
  const left = linesOf(before)
  const right = linesOf(after)
  const next = lcs(left, right)
  const lines: DiffLine[] = []
  let leftIndex = 0
  let rightIndex = 0

  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      lines.push({ kind: 'same', text: left[leftIndex] })
      leftIndex += 1
      rightIndex += 1
      continue
    }
    if (next[leftIndex + 1][rightIndex] >= next[leftIndex][rightIndex + 1]) {
      lines.push({ kind: 'del', text: left[leftIndex] })
      leftIndex += 1
      continue
    }
    lines.push({ kind: 'add', text: right[rightIndex] })
    rightIndex += 1
  }

  while (leftIndex < left.length) {
    lines.push({ kind: 'del', text: left[leftIndex] })
    leftIndex += 1
  }
  while (rightIndex < right.length) {
    lines.push({ kind: 'add', text: right[rightIndex] })
    rightIndex += 1
  }
  return lines
}

export function diffCounts(lines: readonly DiffLine[]): { added: number; removed: number } {
  return {
    added: lines.filter((line) => line.kind === 'add').length,
    removed: lines.filter((line) => line.kind === 'del').length,
  }
}

function linesOf(text: string): string[] {
  if (text === '') return []
  const normalized = text.replace(/\r\n/g, '\n')
  const stripped = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized
  return stripped.split('\n')
}

function lcs(left: readonly string[], right: readonly string[]): number[][] {
  const scores = Array.from({ length: left.length + 1 }, () => new Array<number>(right.length + 1).fill(0))
  for (let leftIndex = left.length - 1; leftIndex >= 0; leftIndex -= 1) {
    for (let rightIndex = right.length - 1; rightIndex >= 0; rightIndex -= 1) {
      scores[leftIndex][rightIndex] =
        left[leftIndex] === right[rightIndex]
          ? scores[leftIndex + 1][rightIndex + 1] + 1
          : Math.max(scores[leftIndex + 1][rightIndex], scores[leftIndex][rightIndex + 1])
    }
  }
  return scores
}
