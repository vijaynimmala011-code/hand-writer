import Dexie, { type Table } from 'dexie'
import type { Book, BookDocument, Page } from '../domain/models'

export const DATABASE_NAME = 'hand-writer'

export class HandWriterDatabase extends Dexie {
  books!: Table<Book, string>
  pages!: Table<Page, string>

  constructor(name = DATABASE_NAME) {
    super(name)

    this.version(1).stores({
      books: 'id, updatedAt, title',
      pages: 'id, bookId, [bookId+order], updatedAt',
    })
  }
}

export const handWriterDb = new HandWriterDatabase()

function assertDocumentIntegrity(document: BookDocument): void {
  if (document.pages.length === 0) {
    throw new RangeError('A book document must contain at least one page')
  }

  const pageIds = new Set<string>()
  const ordered = [...document.pages].sort((left, right) => left.order - right.order)

  ordered.forEach((page, index) => {
    if (page.bookId !== document.book.id) {
      throw new TypeError(`Page ${page.id} does not belong to book ${document.book.id}`)
    }
    if (pageIds.has(page.id)) {
      throw new TypeError(`Duplicate page ID: ${page.id}`)
    }
    if (page.order !== index) {
      throw new RangeError('Page order values must be contiguous and zero-based')
    }
    pageIds.add(page.id)
  })

  if (
    document.book.lastOpenedPageId !== null &&
    !pageIds.has(document.book.lastOpenedPageId)
  ) {
    throw new RangeError('lastOpenedPageId must reference a page in the book')
  }
}

export async function listBooks(
  database: HandWriterDatabase = handWriterDb,
): Promise<Book[]> {
  return database.books.orderBy('updatedAt').reverse().toArray()
}

export async function loadBookDocument(
  bookId: string,
  database: HandWriterDatabase = handWriterDb,
): Promise<BookDocument | undefined> {
  return database.transaction('r', database.books, database.pages, async () => {
    const book = await database.books.get(bookId)
    if (!book) {
      return undefined
    }

    const pages = await database.pages.where('bookId').equals(bookId).sortBy('order')
    return { book, pages }
  })
}

export async function saveBookDocument(
  document: BookDocument,
  database: HandWriterDatabase = handWriterDb,
): Promise<void> {
  assertDocumentIntegrity(document)

  await database.transaction('rw', database.books, database.pages, async () => {
    const persistedPageIds = await database.pages
      .where('bookId')
      .equals(document.book.id)
      .primaryKeys()
    const nextPageIds = new Set(document.pages.map((page) => page.id))
    const removedPageIds = persistedPageIds.filter(
      (pageId) => !nextPageIds.has(String(pageId)),
    )

    await database.books.put(document.book)
    if (removedPageIds.length > 0) {
      await database.pages.bulkDelete(removedPageIds.map(String))
    }
    await database.pages.bulkPut(document.pages)
  })
}

export async function saveBook(
  book: Book,
  database: HandWriterDatabase = handWriterDb,
): Promise<void> {
  await database.transaction('rw', database.books, async () => {
    await database.books.put(book)
  })
}

export async function savePage(
  page: Page,
  database: HandWriterDatabase = handWriterDb,
): Promise<void> {
  await database.transaction('rw', database.books, database.pages, async () => {
    const book = await database.books.get(page.bookId)
    if (!book) {
      throw new RangeError(`Cannot save page for unknown book: ${page.bookId}`)
    }

    await database.pages.put(page)
    if (page.updatedAt > book.updatedAt) {
      await database.books.put({ ...book, updatedAt: page.updatedAt })
    }
  })
}

export async function savePages(
  pages: readonly Page[],
  database: HandWriterDatabase = handWriterDb,
): Promise<void> {
  if (pages.length === 0) {
    return
  }

  await database.transaction('rw', database.books, database.pages, async () => {
    const pagesByBook = new Map<string, Page[]>()
    pages.forEach((page) => {
      const bookPages = pagesByBook.get(page.bookId) ?? []
      bookPages.push(page)
      pagesByBook.set(page.bookId, bookPages)
    })

    for (const [bookId, bookPages] of pagesByBook) {
      const book = await database.books.get(bookId)
      if (!book) {
        throw new RangeError(`Cannot save pages for unknown book: ${bookId}`)
      }
      const latestUpdatedAt = bookPages.reduce(
        (latest, page) => (page.updatedAt > latest ? page.updatedAt : latest),
        book.updatedAt,
      )
      if (latestUpdatedAt !== book.updatedAt) {
        await database.books.put({ ...book, updatedAt: latestUpdatedAt })
      }
    }

    await database.pages.bulkPut([...pages])
  })
}

export async function deleteBook(
  bookId: string,
  database: HandWriterDatabase = handWriterDb,
): Promise<void> {
  await database.transaction('rw', database.books, database.pages, async () => {
    await database.pages.where('bookId').equals(bookId).delete()
    await database.books.delete(bookId)
  })
}
