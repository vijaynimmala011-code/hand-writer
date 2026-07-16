import { createBook, createPage, createTextBlock, type BookDocument } from '../../domain'
import {
  createEditorStore,
  shouldHandleEditorShortcut,
} from '../../stores/editorStore'

const TIMESTAMP = '2026-07-16T12:00:00.000Z'

function createFixture() {
  const page = createPage({
    bookId: 'book-1',
    id: 'page-1',
    order: 0,
    timestamp: TIMESTAMP,
  })
  const book = createBook({
    firstPageId: page.id,
    id: 'book-1',
    timestamp: TIMESTAMP,
    title: 'Journal',
  })
  return { book, page }
}

describe('editor store history', () => {
  it('undoes and redoes a meaningful document action', async () => {
    const { book, page } = createFixture()
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])

    const block = createTextBlock({ id: 'text-1', x: 240, y: 320 })
    store.getState().upsertTextBlock(page.id, block)

    expect(store.getState().pages[0]?.textBlocks).toEqual([block])
    expect(store.getState().canUndo).toBe(true)
    expect(store.getState().historyDepth).toBe(1)

    store.getState().undo()
    expect(store.getState().pages[0]?.textBlocks).toEqual([])
    expect(store.getState().canRedo).toBe(true)

    store.getState().redo()
    expect(store.getState().pages[0]?.textBlocks).toEqual([block])
    expect(store.getState().canUndo).toBe(true)

    await store.getState().destroy()
  })

  it('groups continuous typing into one history entry', async () => {
    const { book, page } = createFixture()
    const block = createTextBlock({ id: 'text-1', x: 100, y: 140 })
    page.textBlocks.push(block)
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])

    store.getState().beginInteraction('typing')
    store.getState().updateTextBlock(page.id, block.id, { text: 'H' })
    store.getState().updateTextBlock(page.id, block.id, { text: 'He' })
    store.getState().updateTextBlock(page.id, block.id, { text: 'Hello' })

    expect(store.getState().historyDepth).toBe(0)
    expect(store.getState().interactionKind).toBe('typing')

    store.getState().endInteraction()
    expect(store.getState().historyDepth).toBe(1)
    expect(store.getState().pages[0]?.textBlocks[0]?.text).toBe('Hello')

    store.getState().undo()
    expect(store.getState().pages[0]?.textBlocks[0]?.text).toBe('')

    store.getState().redo()
    expect(store.getState().pages[0]?.textBlocks[0]?.text).toBe('Hello')

    await store.getState().destroy()
  })

  it('automatically closes a typing group when editing ends', async () => {
    const { book, page } = createFixture()
    const block = createTextBlock({ id: 'text-1', x: 100, y: 140 })
    page.textBlocks.push(block)
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])

    store.getState().setEditingTextBlock(block.id)
    store.getState().updateTextBlock(page.id, block.id, { text: 'One' })
    store.getState().updateTextBlock(page.id, block.id, { text: 'One grouped edit' })
    store.getState().setEditingTextBlock(null)

    expect(store.getState().interactionKind).toBeNull()
    expect(store.getState().historyDepth).toBe(1)
    store.getState().undo()
    expect(store.getState().pages[0]?.textBlocks[0]?.text).toBe('')

    await store.getState().destroy()
  })

  it('starts a durable write while text editing is still focused', async () => {
    const { book, page } = createFixture()
    const block = createTextBlock({ id: 'text-1', x: 100, y: 140 })
    page.textBlocks.push(block)
    const persisted: BookDocument[] = []
    const persist = vi.fn((document: BookDocument) => {
      persisted.push(structuredClone(document))
      return Promise.resolve()
    })
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist,
    })
    await store.getState().hydrate(book, [page])

    store.getState().setEditingTextBlock(block.id)
    store.getState().updateTextBlock(page.id, block.id, { text: 'Durable draft' })

    await vi.waitFor(() => expect(persist).toHaveBeenCalled())
    expect(persisted.at(-1)?.pages[0]?.textBlocks[0]?.text).toBe(
      'Durable draft',
    )

    await store.getState().destroy()
  })

  it('commits typing before a different interaction or tool begins', async () => {
    const { book, page } = createFixture()
    const block = createTextBlock({ id: 'text-1', x: 100, y: 140 })
    page.textBlocks.push(block)
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])

    store.getState().setEditingTextBlock(block.id)
    store.getState().updateTextBlock(page.id, block.id, { text: 'Saved before moving' })
    store.getState().beginInteraction('move')

    expect(store.getState().historyDepth).toBe(1)
    expect(store.getState().interactionKind).toBe('move')
    expect(store.getState().isTyping).toBe(false)

    store.getState().endInteraction()
    store.getState().setTool('pen')
    store.getState().undo()
    expect(store.getState().pages[0]?.textBlocks[0]?.text).toBe('')

    await store.getState().destroy()
  })

  it('commits active typing when the selected tool changes', async () => {
    const { book, page } = createFixture()
    const block = createTextBlock({ id: 'text-1', x: 100, y: 140 })
    page.textBlocks.push(block)
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])
    store.getState().setTool('text')

    store.getState().setEditingTextBlock(block.id)
    store.getState().updateTextBlock(page.id, block.id, { text: 'Committed text' })
    store.getState().setTool('pen')

    expect(store.getState()).toMatchObject({
      editingTextBlockId: null,
      historyDepth: 1,
      interactionKind: null,
      isTyping: false,
      tool: 'pen',
    })
    store.getState().undo()
    expect(store.getState().pages[0]?.textBlocks[0]?.text).toBe('')

    await store.getState().destroy()
  })

  it('restores the initial snapshot when an interaction is cancelled', async () => {
    const { book, page } = createFixture()
    const block = createTextBlock({ id: 'text-1', x: 100, y: 140 })
    page.textBlocks.push(block)
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])

    store.getState().beginInteraction('move')
    store.getState().updateTextBlock(page.id, block.id, { x: 500, y: 600 })
    store.getState().cancelInteraction()

    expect(store.getState().pages[0]?.textBlocks[0]).toMatchObject({ x: 100, y: 140 })
    expect(store.getState().historyDepth).toBe(0)
    expect(store.getState().interactionKind).toBeNull()

    await store.getState().destroy()
  })

  it('keeps only the most recent 50 history snapshots', async () => {
    const { book, page } = createFixture()
    const store = createEditorStore({
      debounceMs: 60_000,
      now: () => TIMESTAMP,
      persist: vi.fn().mockResolvedValue(undefined),
    })
    await store.getState().hydrate(book, [page])

    for (let index = 1; index <= 55; index += 1) {
      store.getState().renameBook(`Journal ${index}`)
    }

    expect(store.getState().historyDepth).toBe(50)
    for (let index = 0; index < 50; index += 1) store.getState().undo()
    expect(store.getState().book?.title).toBe('Journal 5')
    expect(store.getState().canUndo).toBe(false)

    await store.getState().destroy()
  })
})

describe('editor shortcut gating', () => {
  it('gates editor shortcuts for text controls and active text editing', () => {
    const textarea = document.createElement('textarea')
    const button = document.createElement('button')

    expect(shouldHandleEditorShortcut(textarea, null)).toBe(false)
    expect(shouldHandleEditorShortcut(button, 'text-1')).toBe(false)
    expect(shouldHandleEditorShortcut(button, null)).toBe(true)
  })
})

describe('editor hydration ordering', () => {
  it('lets the newest requested document win after a pending save', async () => {
    const first = createFixture()
    const secondPage = createPage({
      bookId: 'book-2',
      id: 'page-2',
      order: 0,
      timestamp: TIMESTAMP,
    })
    const secondBook = createBook({
      firstPageId: secondPage.id,
      id: 'book-2',
      timestamp: TIMESTAMP,
      title: 'Second',
    })
    const thirdPage = createPage({
      bookId: 'book-3',
      id: 'page-3',
      order: 0,
      timestamp: TIMESTAMP,
    })
    const thirdBook = createBook({
      firstPageId: thirdPage.id,
      id: 'book-3',
      timestamp: TIMESTAMP,
      title: 'Third',
    })
    let releaseSave: (() => void) | undefined
    const store = createEditorStore({
      persist: () => new Promise<void>((resolve) => {
        releaseSave = resolve
      }),
    })
    await store.getState().hydrate(first.book, [first.page])
    store.getState().renameBook('First changed')

    const secondHydration = store.getState().hydrate(secondBook, [secondPage])
    const thirdHydration = store.getState().hydrate(thirdBook, [thirdPage])
    releaseSave?.()
    await Promise.all([secondHydration, thirdHydration])

    expect(store.getState().book?.id).toBe(thirdBook.id)
    expect(store.getState().pages[0]?.id).toBe(thirdPage.id)

    await store.getState().destroy()
  })
})
