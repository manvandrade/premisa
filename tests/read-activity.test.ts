import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseActivity, readActivity } from '../src/core/read-activity'

describe('parseActivity', () => {
  it('turns git name-status into a sentence of ids', () => {
    const raw = [
      '\x1emanu\x1f2026-12-07T23:06:18-03:00',
      'A\ttests/fixtures/test-project/.context/items/DT-003.md',
      'A\ttests/fixtures/test-project/.context/items/BR-003.md',
      'A\ttests/fixtures/test-project/.context/items/README.txt',
      '\x1emanu\x1f2026-12-08T10:00:00-03:00',
      'M\t.context/items/HR-007.md',
    ].join('\n')

    expect(parseActivity(raw)).toEqual([
      {
        author: 'manu',
        at: '2026-12-07T23:06:18-03:00',
        summary: 'manu agregó BR-003 y DT-003',
      },
      {
        author: 'manu',
        at: '2026-12-08T10:00:00-03:00',
        summary: 'manu editó HR-007',
      },
    ])
  })

  it('returns no activity when the directory is not a git repository', () => {
    expect(readActivity(mkdtempSync(path.join(tmpdir(), 'premisa-activity-')))).toEqual([])
  })
})
