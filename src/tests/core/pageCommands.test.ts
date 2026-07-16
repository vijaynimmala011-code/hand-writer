import {
  changePageStyle,
  changeTextBlockStyle,
  createPage,
  createStroke,
  createTextBlock,
  deletePage,
  getPageNumber,
  getPageNumberMap,
  insertPageAfter,
  insertPageBefore,
  movePage,
  reorderPages,
  type Page,
} from '../../domain'

const createdAt = '2026-07-16T12:00:00.000Z'
const changedAt = '2026-07-16T12:01:00.000Z'

function makePage(id: string, order: number): Page {
  return createPage({ id, bookId: 'book-1', order, timestamp: createdAt })
}

function makeContentPage(): Page {
  const page = {
    ...makePage('page-1', 0),
    paperColor: 'pale-yellow' as const,
    ruling: 'lined' as const,
    textBlocks: [
      createTextBlock({
        id: 'text-1',
        x: 300,
        y: 400,
        text: 'This text belongs in the middle.',
      }),
    ],
    strokes: [
      createStroke({
        id: 'stroke-1',
        tool: 'pen',
        color: 'blue',
        points: [
          { x: 300, y: 500, pressure: 0.5 },
          { x: 500, y: 500, pressure: 0.7 },
        ],
      }),
    ],
  }
  return page
}

describe('page structural commands', () => {
  it('inserts before while preserving the active page identity and content', () => {
    const original = makeContentPage()
    const result = insertPageBefore([original], original.id, {
      id: 'page-new',
      timestamp: changedAt,
    })

    expect(result.activePageId).toBe(original.id)
    expect(result.pages.map((page) => [page.id, page.order])).toEqual([
      ['page-new', 0],
      ['page-1', 1],
    ])
    expect(result.pages[1]?.textBlocks).toEqual(original.textBlocks)
    expect(result.pages[1]?.strokes).toEqual(original.strokes)
    expect(result.pages[0]).toMatchObject({
      paperColor: 'pale-yellow',
      ruling: 'lined',
      textBlocks: [],
      strokes: [],
    })
    expect(getPageNumber(result.pages, original.id)).toBe(2)
  })

  it('inserts after the active page and inherits only its paper style', () => {
    const original = makeContentPage()
    const result = insertPageAfter([original], original.id, {
      id: 'page-new',
      timestamp: changedAt,
    })

    expect(result.pages.map((page) => page.id)).toEqual(['page-1', 'page-new'])
    expect(result.pages[1]).toMatchObject({
      paperColor: 'pale-yellow',
      ruling: 'lined',
      textBlocks: [],
      strokes: [],
    })
  })

  it('deletes a page, chooses a nearby active page, and always keeps one', () => {
    const pages = [makePage('page-1', 0), makePage('page-2', 1), makePage('page-3', 2)]
    const deleted = deletePage(pages, 'page-2', changedAt)

    expect(deleted.pages.map((page) => [page.id, page.order])).toEqual([
      ['page-1', 0],
      ['page-3', 1],
    ])
    expect(deleted.activePageId).toBe('page-3')

    const onlyPage = makeContentPage()
    const retained = deletePage([onlyPage], onlyPage.id, changedAt)
    expect(retained).toEqual({ pages: [onlyPage], activePageId: onlyPage.id })
  })

  it('moves and explicitly reorders pages with contiguous automatic numbering', () => {
    const pages = [makePage('page-1', 0), makePage('page-2', 1), makePage('page-3', 2)]
    const moved = movePage(pages, 'page-3', 0, changedAt)

    expect(moved.pages.map((page) => page.id)).toEqual([
      'page-3',
      'page-1',
      'page-2',
    ])
    expect([...getPageNumberMap(moved.pages)]).toEqual([
      ['page-3', 1],
      ['page-1', 2],
      ['page-2', 3],
    ])

    const reordered = reorderPages(
      moved.pages,
      ['page-2', 'page-3', 'page-1'],
      changedAt,
    )
    expect(reordered.map((page) => page.order)).toEqual([0, 1, 2])
    expect(getPageNumber(reordered, 'page-1')).toBe(3)
  })
})

describe('content-preserving style commands', () => {
  it('changes paper style without recreating or shifting content', () => {
    const page = makeContentPage()
    const changed = changePageStyle(
      page,
      { paperColor: 'white', ruling: 'blank' },
      changedAt,
    )

    expect(changed).not.toBe(page)
    expect(changed.textBlocks).toBe(page.textBlocks)
    expect(changed.strokes).toBe(page.strokes)
    expect(changed.textBlocks[0]).toMatchObject({ x: 300, y: 400 })
    expect(changed).toMatchObject({ paperColor: 'white', ruling: 'blank' })
  })

  it('formats a text block while preserving its text and placement', () => {
    const page = makeContentPage()
    const changed = changeTextBlockStyle(
      page,
      'text-1',
      { fontFamily: 'handwriting', fontWeight: 700, color: 'red' },
      changedAt,
    )

    expect(changed.textBlocks[0]).toMatchObject({
      text: 'This text belongs in the middle.',
      x: 300,
      y: 400,
      fontFamily: 'handwriting',
      fontWeight: 700,
      color: 'red',
    })
    expect(changed.strokes).toBe(page.strokes)
  })
})
