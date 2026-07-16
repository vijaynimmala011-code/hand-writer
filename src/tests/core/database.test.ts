import {
  createBookDocument,
  createPage,
  insertPageAfter,
} from '../../domain'
import {
  deleteBook,
  HandWriterDatabase,
  listBooks,
  loadBookDocument,
  saveBookDocument,
  savePage,
} from '../../db'

const timestamp = '2026-07-16T12:00:00.000Z'

describe('Dexie book persistence', () => {
  let database: HandWriterDatabase

  beforeEach(() => {
    database = new HandWriterDatabase(`hand-writer-test-${crypto.randomUUID()}`)
  })

  afterEach(async () => {
    await database.delete()
  })

  it('round-trips a complete book document', async () => {
    const document = createBookDocument({
      bookId: 'book-1',
      pageId: 'page-1',
      title: 'My Journal',
      timestamp,
    })
    const inserted = insertPageAfter(document.pages, 'page-1', {
      id: 'page-2',
      timestamp: '2026-07-16T12:01:00.000Z',
    })
    const updatedDocument = {
      book: { ...document.book, updatedAt: '2026-07-16T12:01:00.000Z' },
      pages: inserted.pages,
    }

    await saveBookDocument(updatedDocument, database)

    expect(await loadBookDocument(document.book.id, database)).toEqual(
      updatedDocument,
    )
    expect(await listBooks(database)).toEqual([updatedDocument.book])
  })

  it('atomically replaces removed pages and cascades book deletion', async () => {
    const document = createBookDocument({
      bookId: 'book-1',
      pageId: 'page-1',
      title: 'My Journal',
      timestamp,
    })
    const page2 = createPage({
      id: 'page-2',
      bookId: document.book.id,
      order: 1,
      timestamp,
    })
    await saveBookDocument(
      { book: document.book, pages: [...document.pages, page2] },
      database,
    )

    await saveBookDocument(document, database)
    expect((await loadBookDocument(document.book.id, database))?.pages).toEqual(
      document.pages,
    )
    expect(await database.pages.get(page2.id)).toBeUndefined()

    await deleteBook(document.book.id, database)
    expect(await loadBookDocument(document.book.id, database)).toBeUndefined()
    expect(await database.pages.where('bookId').equals(document.book.id).count()).toBe(0)
  })

  it('rejects orphan pages without losing the in-memory value', async () => {
    const orphan = createPage({
      id: 'orphan-page',
      bookId: 'missing-book',
      order: 0,
      timestamp,
    })

    await expect(savePage(orphan, database)).rejects.toThrow('unknown book')
    expect(orphan).toMatchObject({ id: 'orphan-page', bookId: 'missing-book' })
    expect(await database.pages.get(orphan.id)).toBeUndefined()
  })
})
