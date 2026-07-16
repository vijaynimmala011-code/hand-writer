import {
  createBook,
  createPage,
  type Book,
  type BookDocument,
  type FontFamily,
  type FontStyle,
  type FontWeight,
  type Page,
  type PageRuling,
  type PaperColor,
  type TextAlign,
  type TextBlock,
  type TextColor,
  MAX_BOOK_TITLE_LENGTH,
} from './models'

export interface PageMutationResult {
  pages: Page[]
  activePageId: string
}

export interface NewPageIdentity {
  id: string
  timestamp: string
}

export interface NewBookDocumentInput {
  bookId: string
  pageId: string
  title: string
  timestamp: string
  showPageNumbers?: boolean
}

export type PageStylePatch = Partial<Pick<Page, 'paperColor' | 'ruling'>>

export type TextBlockStylePatch = Partial<
  Pick<
    TextBlock,
    | 'fontFamily'
    | 'fontSize'
    | 'fontWeight'
    | 'fontStyle'
    | 'color'
    | 'lineHeight'
    | 'textAlign'
  >
>

function orderedPages(pages: readonly Page[]): Page[] {
  return [...pages].sort(
    (left, right) => left.order - right.order || left.id.localeCompare(right.id),
  )
}

function findPageIndex(pages: readonly Page[], pageId: string): number {
  const index = pages.findIndex((page) => page.id === pageId)
  if (index === -1) {
    throw new RangeError(`Unknown page ID: ${pageId}`)
  }
  return index
}

function assertSingleBook(pages: readonly Page[]): void {
  const firstBookId = pages[0]?.bookId
  if (firstBookId === undefined) {
    throw new RangeError('A book must contain at least one page')
  }

  if (pages.some((page) => page.bookId !== firstBookId)) {
    throw new TypeError('All pages in a page command must belong to one book')
  }
}

export function createBookDocument(input: NewBookDocumentInput): BookDocument {
  const page = createPage({
    id: input.pageId,
    bookId: input.bookId,
    order: 0,
    timestamp: input.timestamp,
  })
  const book = createBook({
    id: input.bookId,
    title: input.title,
    timestamp: input.timestamp,
    firstPageId: page.id,
    showPageNumbers: input.showPageNumbers,
  })

  return { book, pages: [page] }
}

export function renumberPages(
  pages: readonly Page[],
  timestamp?: string,
): Page[] {
  return assignContiguousOrders(orderedPages(pages), timestamp)
}

function assignContiguousOrders(
  pages: readonly Page[],
  timestamp?: string,
): Page[] {
  return pages.map((page, order) =>
    page.order === order
      ? page
      : {
          ...page,
          order,
          updatedAt: timestamp ?? page.updatedAt,
        },
  )
}

function insertPage(
  pages: readonly Page[],
  activePageId: string,
  identity: NewPageIdentity,
  offset: 0 | 1,
): PageMutationResult {
  assertSingleBook(pages)
  if (pages.some((page) => page.id === identity.id)) {
    throw new TypeError(`Duplicate page ID: ${identity.id}`)
  }

  const ordered = orderedPages(pages)
  const activeIndex = findPageIndex(ordered, activePageId)
  const activePage = ordered[activeIndex]
  const insertionIndex = activeIndex + offset
  const insertedPage = createPage({
    id: identity.id,
    bookId: activePage.bookId,
    order: insertionIndex,
    timestamp: identity.timestamp,
    paperColor: activePage.paperColor,
    ruling: activePage.ruling,
  })

  const nextPages = [...ordered]
  nextPages.splice(insertionIndex, 0, insertedPage)

  return {
    pages: assignContiguousOrders(nextPages, identity.timestamp),
    activePageId,
  }
}

export function insertPageBefore(
  pages: readonly Page[],
  activePageId: string,
  identity: NewPageIdentity,
): PageMutationResult {
  return insertPage(pages, activePageId, identity, 0)
}

export function insertPageAfter(
  pages: readonly Page[],
  activePageId: string,
  identity: NewPageIdentity,
): PageMutationResult {
  return insertPage(pages, activePageId, identity, 1)
}

export function deletePage(
  pages: readonly Page[],
  activePageId: string,
  timestamp: string,
): PageMutationResult {
  assertSingleBook(pages)
  const ordered = orderedPages(pages)
  const activeIndex = findPageIndex(ordered, activePageId)

  if (ordered.length === 1) {
    return { pages: ordered, activePageId }
  }

  const remaining = ordered.filter((page) => page.id !== activePageId)
  const nextActivePage = remaining[Math.min(activeIndex, remaining.length - 1)]

  return {
    pages: assignContiguousOrders(remaining, timestamp),
    activePageId: nextActivePage.id,
  }
}

export function movePage(
  pages: readonly Page[],
  pageId: string,
  toIndex: number,
  timestamp: string,
): PageMutationResult {
  assertSingleBook(pages)
  if (!Number.isInteger(toIndex)) {
    throw new TypeError('Page destination must be an integer index')
  }

  const ordered = orderedPages(pages)
  const fromIndex = findPageIndex(ordered, pageId)
  const destination = Math.min(Math.max(toIndex, 0), ordered.length - 1)
  const nextPages = [...ordered]
  const [movedPage] = nextPages.splice(fromIndex, 1)
  nextPages.splice(destination, 0, movedPage)

  return {
    pages: assignContiguousOrders(nextPages, timestamp),
    activePageId: pageId,
  }
}

export function movePageEarlier(
  pages: readonly Page[],
  pageId: string,
  timestamp: string,
): PageMutationResult {
  const ordered = orderedPages(pages)
  const currentIndex = findPageIndex(ordered, pageId)
  return movePage(ordered, pageId, currentIndex - 1, timestamp)
}

export function movePageLater(
  pages: readonly Page[],
  pageId: string,
  timestamp: string,
): PageMutationResult {
  const ordered = orderedPages(pages)
  const currentIndex = findPageIndex(ordered, pageId)
  return movePage(ordered, pageId, currentIndex + 1, timestamp)
}

export function reorderPages(
  pages: readonly Page[],
  orderedPageIds: readonly string[],
  timestamp: string,
): Page[] {
  assertSingleBook(pages)
  if (
    orderedPageIds.length !== pages.length ||
    new Set(orderedPageIds).size !== pages.length
  ) {
    throw new TypeError('Page reorder must contain every page ID exactly once')
  }

  const pagesById = new Map(pages.map((page) => [page.id, page]))
  const reordered = orderedPageIds.map((pageId) => {
    const page = pagesById.get(pageId)
    if (!page) {
      throw new RangeError(`Unknown page ID in reorder: ${pageId}`)
    }
    return page
  })

  return reordered.map((page, order) =>
    page.order === order ? page : { ...page, order, updatedAt: timestamp },
  )
}

export function getPageNumber(
  pages: readonly Page[],
  pageId: string,
): number {
  return findPageIndex(orderedPages(pages), pageId) + 1
}

export function getPageNumberMap(
  pages: readonly Page[],
): ReadonlyMap<string, number> {
  return new Map(
    orderedPages(pages).map((page, index) => [page.id, index + 1]),
  )
}

export function changePageStyle(
  page: Page,
  patch: PageStylePatch,
  timestamp: string,
): Page {
  return {
    ...page,
    ...patch,
    textBlocks: page.textBlocks,
    strokes: page.strokes,
    updatedAt: timestamp,
  }
}

export function changeTextBlockStyle(
  page: Page,
  textBlockId: string,
  patch: TextBlockStylePatch,
  timestamp: string,
): Page {
  const textBlockIndex = page.textBlocks.findIndex(
    (textBlock) => textBlock.id === textBlockId,
  )
  if (textBlockIndex === -1) {
    throw new RangeError(`Unknown text block ID: ${textBlockId}`)
  }

  const nextTextBlocks = [...page.textBlocks]
  nextTextBlocks[textBlockIndex] = {
    ...nextTextBlocks[textBlockIndex],
    ...patch,
  }

  return {
    ...page,
    textBlocks: nextTextBlocks,
    strokes: page.strokes,
    updatedAt: timestamp,
  }
}

export function renameBook(book: Book, title: string, timestamp: string): Book {
  return {
    ...book,
    title: (title.trim() || 'Untitled book').slice(0, MAX_BOOK_TITLE_LENGTH),
    updatedAt: timestamp,
  }
}

export function setLastOpenedPage(
  book: Book,
  pageId: string,
  timestamp: string,
): Book {
  return {
    ...book,
    lastOpenedPageId: pageId,
    updatedAt: timestamp,
  }
}

export function setShowPageNumbers(
  book: Book,
  showPageNumbers: boolean,
  timestamp: string,
): Book {
  return { ...book, showPageNumbers, updatedAt: timestamp }
}

export type {
  FontFamily,
  FontStyle,
  FontWeight,
  PageRuling,
  PaperColor,
  TextAlign,
  TextColor,
}
