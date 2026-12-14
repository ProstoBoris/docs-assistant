import { describe, expect, it } from 'vitest'
import { isIndexing, type DocumentItem, type DocumentStatus } from './documents'

function documentWith(status: DocumentStatus): DocumentItem {
  return {
    id: status,
    filename: 'notes.txt',
    contentType: 'text/plain',
    sizeBytes: 10,
    status,
    failureReason: null,
    createdAt: '2026-12-14T12:00:00.000Z',
  }
}

describe('isIndexing', () => {
  it.each<[DocumentStatus[], boolean]>([
    [[], false],
    [['ready', 'failed'], false],
    [['ready', 'uploaded'], true],
    [['processing'], true],
  ])('is %j → %s', (statuses, expected) => {
    expect(isIndexing(statuses.map(documentWith))).toBe(expected)
  })

  it('is false before the list has loaded', () => {
    expect(isIndexing(undefined)).toBe(false)
  })
})
