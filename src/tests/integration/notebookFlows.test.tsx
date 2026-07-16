import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import App from '../../app/App'
import { createBookDocument } from '../../domain'
import {
  handWriterDb,
  listBooks,
  loadBookDocument,
  saveBookDocument,
} from '../../db'
import { BookEditor } from '../../features/editor/BookEditor'
import { editorStore } from '../../stores'

const TIMESTAMP = '2026-07-16T12:00:00.000Z'

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.setAttribute('open', '')
    },
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.removeAttribute('open')
    },
  })
  Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', {
    configurable: true,
    value: () => undefined,
  })

  if (typeof window.PointerEvent === 'undefined') {
    class TestPointerEvent extends MouseEvent {
      readonly pointerId: number
      readonly pointerType: string

      constructor(type: string, init: PointerEventInit = {}) {
        super(type, init)
        this.pointerId = init.pointerId ?? 0
        this.pointerType = init.pointerType ?? 'mouse'
      }
    }

    Object.defineProperty(window, 'PointerEvent', {
      configurable: true,
      value: TestPointerEvent,
    })
  }
})

beforeEach(async () => {
  await editorStore.getState().flushSaves()
  await clearDatabase()
})

afterEach(async () => {
  cleanup()
  await editorStore.getState().flushSaves()
  await clearDatabase()
  vi.restoreAllMocks()
})

describe('notebook integration flows', () => {
  it('creates a one-page book, returns to the library, and opens it again', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )

    await screen.findByRole('heading', { name: 'Your shelf is ready.' })
    await user.click(screen.getByRole('button', { name: 'Create your first book' }))

    const createDialog = screen.getByRole('dialog', { name: 'Create a new book' })
    await user.type(within(createDialog).getByLabelText('Book title'), 'My Journal')
    await user.click(within(createDialog).getByRole('button', { name: 'Create book' }))

    await screen.findByRole('region', {
      name: 'Page 1 of 1, white blank paper',
    })
    expect(screen.getByRole('textbox', { name: 'Book title' })).toHaveValue('My Journal')

    const createdBooks = await listBooks()
    expect(createdBooks).toHaveLength(1)
    const createdDocument = await loadBookDocument(createdBooks[0].id)
    expect(createdDocument).toMatchObject({
      book: {
        id: createdBooks[0].id,
        lastOpenedPageId: createdDocument?.pages[0]?.id,
        title: 'My Journal',
      },
      pages: [
        {
          order: 0,
          paperColor: 'white',
          ruling: 'blank',
          strokes: [],
          textBlocks: [],
        },
      ],
    })

    await user.click(screen.getByRole('button', { name: 'Back to library' }))
    await screen.findByRole('heading', { name: 'Your books' })

    const openButton = await screen.findByRole('button', { name: 'Open My Journal' })
    expect(openButton).toHaveTextContent('1 page')
    await user.click(openButton)

    await screen.findByRole('region', {
      name: 'Page 1 of 1, white blank paper',
    })
    expect(screen.getByRole('textbox', { name: 'Book title' })).toHaveValue('My Journal')
  }, 15_000)

  it('places, edits, formats, and moves text while styles and page insertion preserve content', async () => {
    const document = createBookDocument({
      bookId: 'book-integration',
      pageId: 'page-original',
      timestamp: TIMESTAMP,
      title: 'Integration Journal',
    })
    await saveBookDocument(document)

    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/book/book-integration']}>
        <Routes>
          <Route path="/book/:bookId" element={<BookEditor />} />
        </Routes>
      </MemoryRouter>,
    )

    await screen.findByRole('region', {
      name: 'Page 1 of 1, white blank paper',
    })
    expect(screen.getByTestId('page-surface')).toHaveAttribute('data-paper-color', 'white')
    expect(screen.getByTestId('page-surface')).toHaveAttribute('data-ruling', 'blank')

    await user.click(screen.getByRole('button', { name: 'Text tool (T)' }))

    const surface = screen.getByTestId('page-surface')
    vi.spyOn(surface, 'getBoundingClientRect').mockReturnValue({
      bottom: 578,
      height: 528,
      left: 100,
      right: 508,
      top: 50,
      width: 408,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    })

    fireEvent.doubleClick(surface, { clientX: 304, clientY: 314 })

    const editor = await screen.findByRole('textbox', { name: 'Edit text block' })
    expect(editor).toHaveFocus()
    await user.type(editor, 'This text belongs{Enter}in the middle.')

    await waitFor(() => {
      expect(editorStore.getState().pages[0]?.textBlocks[0]).toMatchObject({
        text: 'This text belongs\nin the middle.',
        x: 408,
        y: 528,
      })
    })

    await user.keyboard('{Escape}')
    expect(screen.getByRole('textbox', { name: 'Text block 1' })).toHaveTextContent(
      'This text belongs in the middle.',
    )
    expect(editorStore.getState().editingTextBlockId).toBeNull()

    await user.selectOptions(screen.getByLabelText('Font family'), 'handwriting')
    await user.selectOptions(screen.getByLabelText('Font size'), '32')
    await user.click(screen.getByRole('button', { name: 'Bold' }))
    await user.click(screen.getByRole('button', { name: 'Italic' }))
    await user.click(screen.getByRole('button', { name: 'Blue text' }))

    expect(editorStore.getState().pages[0]?.textBlocks[0]).toMatchObject({
      color: 'blue',
      fontFamily: 'handwriting',
      fontSize: 32,
      fontStyle: 'italic',
      fontWeight: 700,
      text: 'This text belongs\nin the middle.',
      x: 408,
      y: 528,
    })

    const scale = Number(
      screen.getByLabelText('Zoom level').textContent?.replace('%', ''),
    ) / 100
    const moveHandle = screen.getByRole('button', { name: 'Move text block' })
    fireEvent.pointerDown(moveHandle, {
      clientX: 200,
      clientY: 200,
      pointerId: 7,
    })
    fireEvent.pointerMove(moveHandle, {
      clientX: 260,
      clientY: 230,
      pointerId: 7,
    })
    fireEvent.pointerUp(moveHandle, {
      clientX: 260,
      clientY: 230,
      pointerId: 7,
    })

    const movedBlock = editorStore.getState().pages[0]?.textBlocks[0]
    expect(movedBlock?.x).toBeCloseTo(408 + 60 / scale)
    expect(movedBlock?.y).toBeCloseTo(528 + 30 / scale)

    const preservedTextBlocks = structuredClone(
      editorStore.getState().pages[0].textBlocks,
    )
    const preservedStrokes = structuredClone(editorStore.getState().pages[0].strokes)

    await user.click(screen.getByRole('button', { name: 'Pale yellow paper' }))
    await user.click(screen.getByRole('button', { name: 'Lined paper' }))

    expect(screen.getByTestId('page-surface')).toHaveAttribute(
      'data-paper-color',
      'yellow',
    )
    expect(screen.getByTestId('page-surface')).toHaveAttribute('data-ruling', 'lined')
    expect(editorStore.getState().pages[0]).toMatchObject({
      id: 'page-original',
      paperColor: 'pale-yellow',
      ruling: 'lined',
      strokes: preservedStrokes,
      textBlocks: preservedTextBlocks,
    })

    await user.click(screen.getByRole('button', { name: 'Insert page before' }))

    const current = editorStore.getState()
    const orderedPages = [...current.pages].sort((left, right) => left.order - right.order)
    expect(current.activePageId).toBe('page-original')
    expect(orderedPages).toHaveLength(2)
    expect(orderedPages[0]).toMatchObject({
      order: 0,
      paperColor: 'pale-yellow',
      ruling: 'lined',
      strokes: [],
      textBlocks: [],
    })
    expect(orderedPages[0]?.id).not.toBe('page-original')
    expect(orderedPages[1]).toMatchObject({
      id: 'page-original',
      order: 1,
      paperColor: 'pale-yellow',
      ruling: 'lined',
      strokes: preservedStrokes,
      textBlocks: preservedTextBlocks,
    })
    expect(screen.getByLabelText('Page 2 of 2')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Text block 1' })).toHaveTextContent(
      'This text belongs in the middle.',
    )

    await user.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(screen.queryByRole('textbox', { name: 'Text block 1' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Page 1 of 2')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByRole('textbox', { name: 'Text block 1' })).toHaveTextContent(
      'This text belongs in the middle.',
    )
    expect(editorStore.getState().activePageId).toBe('page-original')

    await act(async () => {
      const result = await editorStore.getState().flushSaves()
      expect(result.status).toBe('saved')
    })

    const persisted = await loadBookDocument('book-integration')
    const persistedOriginal = persisted?.pages.find((page) => page.id === 'page-original')
    expect(persisted?.pages).toHaveLength(2)
    expect(persistedOriginal).toMatchObject({
      order: 1,
      paperColor: 'pale-yellow',
      ruling: 'lined',
      strokes: preservedStrokes,
      textBlocks: preservedTextBlocks,
    })
  }, 20_000)
})

async function clearDatabase() {
  await handWriterDb.transaction(
    'rw',
    handWriterDb.books,
    handWriterDb.pages,
    async () => {
      await handWriterDb.pages.clear()
      await handWriterDb.books.clear()
    },
  )
}
