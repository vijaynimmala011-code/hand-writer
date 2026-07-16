import {
  createBookDocument,
  createStroke,
  createTextBlock,
} from '../../domain'
import {
  BackupValidationError,
  BOOK_BACKUP_FORMAT,
  BOOK_BACKUP_VERSION,
  exportBookBackup,
  importBookBackupAsNew,
  parseBookBackup,
} from '../../db'
import type { IdGenerator } from '../../utilities'

const timestamp = '2026-07-16T12:00:00.000Z'

function makeDocument() {
  const document = createBookDocument({
    bookId: 'book-original',
    pageId: 'page-original',
    title: 'My Journal',
    timestamp,
  })
  document.pages[0] = {
    ...document.pages[0],
    paperColor: 'pale-yellow',
    ruling: 'lined',
    textBlocks: [
      createTextBlock({
        id: 'text-original',
        x: 300,
        y: 400,
        text: '<b>stored as plain text</b>',
        fontFamily: 'handwriting',
        fontWeight: 700,
      }),
    ],
    strokes: [
      createStroke({
        id: 'stroke-original',
        tool: 'pen',
        color: 'blue',
        width: 8,
        points: [
          { x: 10, y: 20, pressure: 0.4 },
          { x: 30, y: 50, pressure: 0.8 },
        ],
      }),
    ],
  }
  return document
}

describe('versioned book backups', () => {
  it('serializes and validates all book/page content', () => {
    const source = makeDocument()
    const serialized = exportBookBackup(source)
    const parsed = parseBookBackup(serialized)

    expect(parsed).toMatchObject({
      format: BOOK_BACKUP_FORMAT,
      version: BOOK_BACKUP_VERSION,
      book: source.book,
      pages: source.pages,
    })
    expect(parsed.pages[0]?.textBlocks[0]?.text).toBe(
      '<b>stored as plain text</b>',
    )
  })

  it('rejects malformed JSON, unsupported versions, and invalid tool constraints', () => {
    expect(() => parseBookBackup('{not json')).toThrow(BackupValidationError)

    const unsupported = JSON.parse(exportBookBackup(makeDocument())) as {
      version: number
    }
    unsupported.version = 99
    expect(() => parseBookBackup(unsupported)).toThrow('not a supported book backup')

    const invalidPencil = JSON.parse(exportBookBackup(makeDocument())) as {
      pages: Array<{ strokes: Array<Record<string, unknown>> }>
    }
    invalidPencil.pages[0].strokes[0] = {
      ...invalidPencil.pages[0].strokes[0],
      tool: 'pencil',
      color: 'red',
      width: 8,
      opacity: 1,
    }
    expect(() => parseBookBackup(invalidPencil)).toThrow(BackupValidationError)
  })

  it('rejects text blocks that extend beyond the canonical page', () => {
    const invalid = JSON.parse(exportBookBackup(makeDocument())) as {
      pages: Array<{
        textBlocks: Array<{ height: number; width: number; x: number; y: number }>
      }>
    }
    invalid.pages[0].textBlocks[0] = {
      ...invalid.pages[0].textBlocks[0],
      width: 100,
      x: 800,
    }

    expect(() => parseBookBackup(invalid)).toThrow('fit within the page width')
  })

  it('imports as a new book and regenerates book, page, and content IDs', () => {
    let nextId = 0
    const idGenerator: IdGenerator = (prefix = 'id') => {
      nextId += 1
      return `${prefix}-new-${nextId}`
    }
    const source = makeDocument()
    const imported = importBookBackupAsNew(exportBookBackup(source), {
      idGenerator,
      timestamp: '2026-07-16T13:00:00.000Z',
    })

    expect(imported.book.id).not.toBe(source.book.id)
    expect(imported.book.title).toBe('My Journal (Imported)')
    expect(imported.pages[0]?.id).not.toBe(source.pages[0]?.id)
    expect(imported.pages[0]?.bookId).toBe(imported.book.id)
    expect(imported.pages[0]?.textBlocks[0]?.id).not.toBe(
      source.pages[0]?.textBlocks[0]?.id,
    )
    expect(imported.pages[0]?.strokes[0]?.id).not.toBe(
      source.pages[0]?.strokes[0]?.id,
    )
    expect(imported.pages[0]).toMatchObject({
      order: 0,
      paperColor: 'pale-yellow',
      ruling: 'lined',
    })
    expect(imported.pages[0]?.textBlocks[0]).toMatchObject({
      x: 300,
      y: 400,
      text: '<b>stored as plain text</b>',
    })
    expect(imported.pages[0]?.strokes[0]?.points).toEqual(
      source.pages[0]?.strokes[0]?.points,
    )
    expect(imported.book.lastOpenedPageId).toBe(imported.pages[0]?.id)
  })

  it('keeps the imported suffix within the persistent title limit', () => {
    const source = makeDocument()
    source.book.title = 'A'.repeat(120)

    const imported = importBookBackupAsNew(exportBookBackup(source))

    expect(imported.book.title).toHaveLength(120)
    expect(imported.book.title).toMatch(/ \(Imported\)$/)
    expect(() => exportBookBackup(imported)).not.toThrow()
  })
})
