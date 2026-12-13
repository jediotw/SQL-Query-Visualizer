import { describe, expect, it } from 'vitest'
import { rowsInRelation } from './TransformationSummary'

describe('transformation relation previews', () => {
  it('omits rejected and duplicate decision rows but retains all output row kinds', () => {
    const rows = [
      { id: 'kept', status: 'kept' },
      { id: 'rejected', status: 'rejected' },
      { id: 'duplicate', status: 'duplicate' },
      { id: 'matched', status: 'matched' },
      { id: 'null-extended', status: 'null-extended' },
    ] as const

    expect(rowsInRelation(rows).map((row) => row.id)).toEqual([
      'kept',
      'matched',
      'null-extended',
    ])
  })
})
