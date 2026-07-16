import { useStore } from 'zustand'
import { createStore, type StoreApi } from 'zustand/vanilla'

import {
  deletePage as deletePageCommand,
  insertPageAfter as insertPageAfterCommand,
  insertPageBefore as insertPageBeforeCommand,
  movePageEarlier as movePageEarlierCommand,
  movePageLater as movePageLaterCommand,
  renameBook as renameBookCommand,
  type Book,
  type BookDocument,
  type FontFamily,
  type InkColor,
  type Page,
  type PageRuling,
  type PaperColor,
  type PencilWidth,
  type PenWidth,
  type Stroke,
  type TextBlock,
} from '../domain'
import { saveBookDocument } from '../db'
import {
  createSaveCoordinator,
  type SaveState,
  type SaveStatus,
} from './saveCoordinator'

const HISTORY_LIMIT = 50
const MIN_ZOOM = 0.5
const MAX_ZOOM = 1.5

export type EditorTool = 'select' | 'text' | 'pen' | 'pencil' | 'eraser'
export type InteractionKind = 'typing' | 'move' | 'resize' | 'drawing' | 'erasing' | 'other'

export interface TextSettings {
  color: InkColor
  fontFamily: FontFamily
  fontSize: number
  fontStyle: TextBlock['fontStyle']
  fontWeight: TextBlock['fontWeight']
  lineHeight: number
}

export interface EditorDocumentSnapshot extends BookDocument {
  activePageId: string | null
}

interface HistoryState {
  future: EditorDocumentSnapshot[]
  past: EditorDocumentSnapshot[]
}

interface GroupedInteraction {
  before: EditorDocumentSnapshot
  changed: boolean
  kind: InteractionKind
}

export interface EditorStoreOptions {
  createId?: () => string
  debounceMs?: number
  now?: () => string
  persist?: (document: BookDocument) => Promise<void>
}

export interface EditorStoreState {
  activePageId: string | null
  addTextBlock: (pageId: string, textBlock: TextBlock) => void
  beginInteraction: (kind: InteractionKind) => void
  book: Book | null
  canRedo: boolean
  canUndo: boolean
  cancelInteraction: () => void
  clearDocument: () => Promise<void>
  clearSelection: () => void
  deletePage: (pageId?: string) => void
  deleteTextBlock: (pageId: string, textBlockId: string) => void
  destroy: () => Promise<SaveState>
  editingTextBlockId: string | null
  endInteraction: () => void
  eraseStrokes: (pageId: string, strokeIds: readonly string[]) => void
  flushSaves: () => Promise<SaveState>
  formatTextBlock: (
    pageId: string,
    textBlockId: string,
    changes: Partial<
      Pick<
        TextBlock,
        | 'color'
        | 'fontFamily'
        | 'fontSize'
        | 'fontStyle'
        | 'fontWeight'
        | 'lineHeight'
        | 'textAlign'
      >
    >,
  ) => void
  historyDepth: number
  hydrate: (book: Book, pages: readonly Page[], activePageId?: string | null) => Promise<void>
  inkColor: InkColor
  insertPageAfter: (pageId?: string) => void
  insertPageBefore: (pageId?: string) => void
  interactionKind: InteractionKind | null
  isTyping: boolean
  movePageEarlier: (pageId: string) => void
  movePageLater: (pageId: string) => void
  pages: Page[]
  pencilWidth: PencilWidth
  penWidth: PenWidth
  redo: () => void
  renameBook: (title: string) => void
  retrySave: () => Promise<SaveState>
  saveError: string | null
  saveStatus: SaveStatus
  selectedTextBlockId: string | null
  setActivePage: (pageId: string) => void
  setEditingTextBlock: (textBlockId: string | null) => void
  setInkColor: (color: InkColor) => void
  setPageStyle: (
    pageId: string,
    style: Partial<Pick<Page, 'paperColor' | 'ruling'>>,
  ) => void
  setPencilWidth: (width: PencilWidth) => void
  setPenWidth: (width: PenWidth) => void
  setSelectedTextBlock: (textBlockId: string | null) => void
  setShowPageNumbers: (showPageNumbers: boolean) => void
  setTextSettings: (settings: Partial<TextSettings>) => void
  setTool: (tool: EditorTool) => void
  setZoom: (zoom: number) => void
  textSettings: TextSettings
  tool: EditorTool
  undo: () => void
  updateTextBlock: (
    pageId: string,
    textBlockId: string,
    changes: Partial<Omit<TextBlock, 'id'>>,
  ) => void
  upsertTextBlock: (pageId: string, textBlock: TextBlock) => void
  addStroke: (pageId: string, stroke: Stroke) => void
  zoom: number
}

const clone = <T,>(value: T): T => structuredClone(value)

const snapshotsEqual = (
  left: EditorDocumentSnapshot,
  right: EditorDocumentSnapshot,
): boolean => JSON.stringify(left) === JSON.stringify(right)

const clampZoom = (zoom: number): number => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))

const defaultCreateId = (): string => crypto.randomUUID()

const defaultTextSettings: TextSettings = {
  color: 'black',
  fontFamily: 'sans',
  fontSize: 18,
  fontStyle: 'normal',
  fontWeight: 400,
  lineHeight: 1.4,
}

const takeLast = <T,>(items: readonly T[], limit = HISTORY_LIMIT): T[] =>
  items.slice(Math.max(0, items.length - limit))

const isEditableElement = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement
}

/** UI keyboard handlers should return early when this reports false. */
export const shouldHandleEditorShortcut = (
  target: EventTarget | null,
  editingTextBlockId: string | null,
): boolean => editingTextBlockId === null && !isEditableElement(target)

const toDocument = (snapshot: EditorDocumentSnapshot): BookDocument => ({
  book: clone(snapshot.book),
  pages: clone(snapshot.pages),
})

export function createEditorStore(
  options: EditorStoreOptions = {},
): StoreApi<EditorStoreState> {
  const createId = options.createId ?? defaultCreateId
  const now = options.now ?? (() => new Date().toISOString())
  const persist = options.persist ?? saveBookDocument
  const saveCoordinator = createSaveCoordinator<BookDocument>({
    debounceMs: options.debounceMs,
    persist,
  })

  let documentRevision = 0
  let hydrationRevision = 0
  let scheduledRevision = 0
  let interaction: GroupedInteraction | null = null
  let history: HistoryState = { future: [], past: [] }
  let unsubscribeFromSave: () => void = () => undefined

  const store = createStore<EditorStoreState>()((set, get) => {
    const captureSnapshot = (): EditorDocumentSnapshot | null => {
      const state = get()
      if (state.book === null) return null
      return clone({
        activePageId: state.activePageId,
        book: state.book,
        pages: state.pages,
      })
    }

    const updateHistoryIndicators = () => {
      set({
        canRedo: history.future.length > 0,
        canUndo: history.past.length > 0,
        historyDepth: history.past.length,
      })
    }

    const scheduleCurrentDocument = () => {
      const snapshot = captureSnapshot()
      if (snapshot === null || scheduledRevision >= documentRevision) return
      scheduledRevision = documentRevision
      saveCoordinator.schedule(toDocument(snapshot))
    }

    const markChanged = (scheduleDuringInteraction = false) => {
      documentRevision += 1
      if (interaction !== null) {
        interaction.changed = true
        if (scheduleDuringInteraction || interaction.kind === 'typing') {
          scheduleCurrentDocument()
          // Start the durable write while the input event is still active. The
          // coordinator serializes and coalesces newer snapshots, while this
          // protects focused text from an immediate refresh or tab close.
          if (interaction.kind === 'typing') void saveCoordinator.flush()
        }
      } else {
        scheduleCurrentDocument()
        void saveCoordinator.flush()
      }
    }

    const commit = (
      update: (snapshot: EditorDocumentSnapshot) => EditorDocumentSnapshot | null,
      scheduleDuringInteraction = false,
    ) => {
      const before = captureSnapshot()
      if (before === null) return
      const after = update(before)
      if (after === null || snapshotsEqual(before, after)) return

      if (interaction === null) {
        history = {
          future: [],
          past: takeLast([...history.past, before]),
        }
      }

      set({
        activePageId: after.activePageId,
        book: after.book,
        canRedo: history.future.length > 0,
        canUndo: history.past.length > 0,
        historyDepth: history.past.length,
        pages: after.pages,
      })
      markChanged(scheduleDuringInteraction)
    }

    const updateBookTimestamp = (book: Book, timestamp: string): Book => ({
      ...book,
      updatedAt: timestamp,
    })

    const updatePage = (
      snapshot: EditorDocumentSnapshot,
      pageId: string,
      updater: (page: Page) => Page | null,
    ): EditorDocumentSnapshot | null => {
      let changed = false
      const pages = snapshot.pages.map((page) => {
        if (page.id !== pageId) return page
        const nextPage = updater(page)
        if (nextPage === null) return page
        changed = true
        return nextPage
      })
      if (!changed) return null
      return {
        ...snapshot,
        book: updateBookTimestamp(snapshot.book, now()),
        pages,
      }
    }

    const initialState: EditorStoreState = {
      activePageId: null,
      addTextBlock: (pageId, textBlock) => {
        const page = get().pages.find((candidate) => candidate.id === pageId)
        if (page?.textBlocks.some((candidate) => candidate.id === textBlock.id)) return
        get().upsertTextBlock(pageId, textBlock)
      },
      addStroke: (pageId, stroke) => {
        commit((snapshot) =>
          updatePage(snapshot, pageId, (page) => {
            if (page.strokes.some((candidate) => candidate.id === stroke.id)) return null
            return {
              ...page,
              strokes: [...page.strokes, clone(stroke)],
              updatedAt: now(),
            }
          }),
        )
      },
      beginInteraction: (kind) => {
        if (interaction?.kind === kind) return
        const previousKind = interaction?.kind
        if (interaction !== null) get().endInteraction()
        if (previousKind === 'typing' && kind !== 'typing') {
          set({ editingTextBlockId: null, isTyping: false })
        }
        const before = captureSnapshot()
        if (before === null) return
        interaction = { before, changed: false, kind }
        set({ interactionKind: kind })
      },
      book: null,
      canRedo: false,
      canUndo: false,
      cancelInteraction: () => {
        if (interaction === null) return
        const currentInteraction = interaction
        interaction = null
        if (currentInteraction.changed) {
          set({
            activePageId: currentInteraction.before.activePageId,
            book: clone(currentInteraction.before.book),
            pages: clone(currentInteraction.before.pages),
          })
          documentRevision += 1
          scheduleCurrentDocument()
          void saveCoordinator.flush()
        }
        set({ interactionKind: null })
      },
      clearDocument: async () => {
        if (interaction !== null) get().endInteraction()
        const result = await initialState.flushSaves()
        if (result.status === 'error') {
          throw result.error ?? new Error('Unable to save the current book')
        }
        interaction = null
        history = { future: [], past: [] }
        documentRevision = 0
        scheduledRevision = 0
        set({
          activePageId: null,
          book: null,
          canRedo: false,
          canUndo: false,
          editingTextBlockId: null,
          historyDepth: 0,
          interactionKind: null,
          isTyping: false,
          pages: [],
          selectedTextBlockId: null,
        })
      },
      clearSelection: () => {
        if (interaction !== null) get().endInteraction()
        set({ editingTextBlockId: null, isTyping: false, selectedTextBlockId: null })
      },
      deletePage: (pageId) => {
        if (interaction !== null) get().endInteraction()
        const targetId = pageId ?? get().activePageId
        if (targetId === null) return
        commit((snapshot) => {
          const result = deletePageCommand(snapshot.pages, targetId, now())
          if (result.pages.length === snapshot.pages.length) return null
          const nextActiveId =
            result.pages.some((page) => page.id === snapshot.activePageId)
              ? snapshot.activePageId
              : result.activePageId
          return {
            activePageId: nextActiveId,
            book: {
              ...updateBookTimestamp(snapshot.book, now()),
              lastOpenedPageId: nextActiveId,
            },
            pages: result.pages,
          }
        })
        set({ editingTextBlockId: null, isTyping: false, selectedTextBlockId: null })
      },
      deleteTextBlock: (pageId, textBlockId) => {
        if (get().editingTextBlockId === textBlockId && interaction !== null) {
          get().endInteraction()
        }
        commit((snapshot) =>
          updatePage(snapshot, pageId, (page) => {
            const textBlocks = page.textBlocks.filter((block) => block.id !== textBlockId)
            if (textBlocks.length === page.textBlocks.length) return null
            return { ...page, textBlocks, updatedAt: now() }
          }),
        )
        if (get().selectedTextBlockId === textBlockId || get().editingTextBlockId === textBlockId) {
          set({ editingTextBlockId: null, isTyping: false, selectedTextBlockId: null })
        }
      },
      destroy: async () => {
        if (interaction !== null) get().endInteraction()
        const result = await get().flushSaves()
        if (result.status !== 'error') {
          unsubscribeFromSave()
          saveCoordinator.destroy()
        }
        return result
      },
      editingTextBlockId: null,
      endInteraction: () => {
        if (interaction === null) return
        const completed = interaction
        interaction = null
        set({ interactionKind: null })
        if (!completed.changed) return
        history = {
          future: [],
          past: takeLast([...history.past, completed.before]),
        }
        updateHistoryIndicators()
        scheduleCurrentDocument()
        void saveCoordinator.flush()
      },
      eraseStrokes: (pageId, strokeIds) => {
        const ids = new Set(strokeIds)
        if (ids.size === 0) return
        commit((snapshot) =>
          updatePage(snapshot, pageId, (page) => {
            const strokes = page.strokes.filter((stroke) => !ids.has(stroke.id))
            if (strokes.length === page.strokes.length) return null
            return { ...page, strokes, updatedAt: now() }
          }),
        )
      },
      flushSaves: async () => {
        if (documentRevision > scheduledRevision) scheduleCurrentDocument()
        return saveCoordinator.flush()
      },
      formatTextBlock: (pageId, textBlockId, changes) => {
        get().updateTextBlock(pageId, textBlockId, changes)
      },
      historyDepth: 0,
      hydrate: async (book, pages, activePageId) => {
        const requestedHydration = ++hydrationRevision
        if (get().book !== null) {
          const saveState = await initialState.flushSaves()
          if (saveState.status === 'error') {
            throw saveState.error ?? new Error('Unable to save the current book')
          }
        }
        if (requestedHydration !== hydrationRevision) return

        const sortedPages = clone([...pages]).sort((left, right) => left.order - right.order)
        const requestedPageId = activePageId ?? book.lastOpenedPageId
        const nextActivePageId = sortedPages.some((page) => page.id === requestedPageId)
          ? requestedPageId
          : (sortedPages[0]?.id ?? null)

        interaction = null
        history = { future: [], past: [] }
        documentRevision = 0
        scheduledRevision = 0
        set({
          activePageId: nextActivePageId,
          book: clone(book),
          canRedo: false,
          canUndo: false,
          editingTextBlockId: null,
          historyDepth: 0,
          interactionKind: null,
          isTyping: false,
          pages: sortedPages,
          saveError: null,
          saveStatus: 'saved',
          selectedTextBlockId: null,
        })
      },
      inkColor: 'black',
      insertPageAfter: (pageId) => {
        if (interaction !== null) get().endInteraction()
        const targetId = pageId ?? get().activePageId
        if (targetId === null) return
        commit((snapshot) => {
          const result = insertPageAfterCommand(snapshot.pages, targetId, {
            id: createId(),
            timestamp: now(),
          })
          return {
            ...snapshot,
            activePageId: result.activePageId,
            book: updateBookTimestamp(snapshot.book, now()),
            pages: result.pages,
          }
        })
      },
      insertPageBefore: (pageId) => {
        if (interaction !== null) get().endInteraction()
        const targetId = pageId ?? get().activePageId
        if (targetId === null) return
        commit((snapshot) => {
          const result = insertPageBeforeCommand(snapshot.pages, targetId, {
            id: createId(),
            timestamp: now(),
          })
          return {
            ...snapshot,
            activePageId: result.activePageId,
            book: updateBookTimestamp(snapshot.book, now()),
            pages: result.pages,
          }
        })
      },
      interactionKind: null,
      isTyping: false,
      movePageEarlier: (pageId) => {
        if (interaction !== null) get().endInteraction()
        commit((snapshot) => {
          const result = movePageEarlierCommand(snapshot.pages, pageId, now())
          return snapshotsEqual(snapshot, { ...snapshot, pages: result.pages })
            ? null
            : {
                ...snapshot,
                book: updateBookTimestamp(snapshot.book, now()),
                pages: result.pages,
              }
        })
      },
      movePageLater: (pageId) => {
        if (interaction !== null) get().endInteraction()
        commit((snapshot) => {
          const result = movePageLaterCommand(snapshot.pages, pageId, now())
          return snapshotsEqual(snapshot, { ...snapshot, pages: result.pages })
            ? null
            : {
                ...snapshot,
                book: updateBookTimestamp(snapshot.book, now()),
                pages: result.pages,
              }
        })
      },
      pages: [],
      pencilWidth: 2,
      penWidth: 4,
      redo: () => {
        const next = history.future.at(-1)
        const current = captureSnapshot()
        if (next === undefined || current === null || interaction !== null) return
        history = {
          future: history.future.slice(0, -1),
          past: takeLast([...history.past, current]),
        }
        set({
          activePageId: next.activePageId,
          book: clone(next.book),
          editingTextBlockId: null,
          isTyping: false,
          pages: clone(next.pages),
          selectedTextBlockId: null,
        })
        updateHistoryIndicators()
        markChanged()
      },
      renameBook: (title) => {
        commit((snapshot) => {
          const renamed = renameBookCommand(snapshot.book, title, now())
          if (snapshot.book.title === renamed.title) return null
          return {
            ...snapshot,
            book: renamed,
          }
        })
      },
      retrySave: async () => {
        if (documentRevision > scheduledRevision) scheduleCurrentDocument()
        return saveCoordinator.retry()
      },
      saveError: null,
      saveStatus: 'idle',
      selectedTextBlockId: null,
      setActivePage: (pageId) => {
        const current = get()
        if (current.book === null || current.activePageId === pageId) return
        if (!current.pages.some((page) => page.id === pageId)) return
        if (interaction !== null) get().endInteraction()
        interaction = null
        documentRevision += 1
        set({
          activePageId: pageId,
          book: { ...current.book, lastOpenedPageId: pageId },
          editingTextBlockId: null,
          interactionKind: null,
          isTyping: false,
          selectedTextBlockId: null,
        })
        scheduleCurrentDocument()
        void saveCoordinator.flush()
      },
      setEditingTextBlock: (textBlockId) => {
        if (textBlockId === null && interaction?.kind === 'typing') {
          get().endInteraction()
        } else if (
          textBlockId !== null &&
          interaction?.kind === 'typing' &&
          get().editingTextBlockId !== null &&
          get().editingTextBlockId !== textBlockId
        ) {
          get().endInteraction()
          get().beginInteraction('typing')
        } else if (textBlockId !== null && interaction === null) {
          get().beginInteraction('typing')
        }
        set({
          editingTextBlockId: textBlockId,
          isTyping: textBlockId !== null,
          selectedTextBlockId: textBlockId ?? get().selectedTextBlockId,
        })
      },
      setInkColor: (color) => set({ inkColor: color }),
      setPageStyle: (pageId, style) => {
        if (interaction !== null) get().endInteraction()
        commit((snapshot) =>
          updatePage(snapshot, pageId, (page) => {
            const paperColor: PaperColor = style.paperColor ?? page.paperColor
            const ruling: PageRuling = style.ruling ?? page.ruling
            if (paperColor === page.paperColor && ruling === page.ruling) return null
            return { ...page, paperColor, ruling, updatedAt: now() }
          }),
        )
      },
      setPencilWidth: (width) => set({ pencilWidth: width }),
      setPenWidth: (width) => set({ penWidth: width }),
      setSelectedTextBlock: (textBlockId) => {
        set({ selectedTextBlockId: textBlockId })
      },
      setShowPageNumbers: (showPageNumbers) => {
        if (interaction !== null) get().endInteraction()
        commit((snapshot) => {
          if (snapshot.book.showPageNumbers === showPageNumbers) return null
          return {
            ...snapshot,
            book: { ...snapshot.book, showPageNumbers, updatedAt: now() },
          }
        })
      },
      setTextSettings: (settings) => {
        set((state) => ({ textSettings: { ...state.textSettings, ...settings } }))
      },
      setTool: (tool) => {
        if (get().tool === tool) return
        if (interaction !== null) get().endInteraction()
        set({
          editingTextBlockId: null,
          isTyping: false,
          tool,
        })
      },
      setZoom: (zoom) => set({ zoom: clampZoom(zoom) }),
      textSettings: defaultTextSettings,
      tool: 'select',
      undo: () => {
        const previous = history.past.at(-1)
        const current = captureSnapshot()
        if (previous === undefined || current === null || interaction !== null) return
        history = {
          future: takeLast([...history.future, current]),
          past: history.past.slice(0, -1),
        }
        set({
          activePageId: previous.activePageId,
          book: clone(previous.book),
          editingTextBlockId: null,
          isTyping: false,
          pages: clone(previous.pages),
          selectedTextBlockId: null,
        })
        updateHistoryIndicators()
        markChanged()
      },
      updateTextBlock: (pageId, textBlockId, changes) => {
        commit((snapshot) =>
          updatePage(snapshot, pageId, (page) => {
            let changed = false
            const textBlocks = page.textBlocks.map((block) => {
              if (block.id !== textBlockId) return block
              const candidate = { ...block, ...changes }
              if (JSON.stringify(candidate) === JSON.stringify(block)) return block
              changed = true
              return candidate
            })
            if (!changed) return null
            return { ...page, textBlocks, updatedAt: now() }
          }),
        )
      },
      upsertTextBlock: (pageId, textBlock) => {
        commit((snapshot) =>
          updatePage(snapshot, pageId, (page) => {
            const existingIndex = page.textBlocks.findIndex((block) => block.id === textBlock.id)
            if (existingIndex < 0) {
              return {
                ...page,
                textBlocks: [...page.textBlocks, clone(textBlock)],
                updatedAt: now(),
              }
            }
            const textBlocks = [...page.textBlocks]
            textBlocks[existingIndex] = clone(textBlock)
            return { ...page, textBlocks, updatedAt: now() }
          }),
        )
      },
      zoom: 1,
    }

    unsubscribeFromSave = saveCoordinator.subscribe((saveState) => {
      set({
        saveError: saveState.error?.message ?? null,
        saveStatus: saveState.status,
      })
    })

    return initialState
  })

  return store
}

export const editorStore = createEditorStore()

export function useEditorStore<T>(selector: (state: EditorStoreState) => T): T {
  return useStore(editorStore, selector)
}

export const attachEditorPersistenceLifecycle = (
  store: StoreApi<EditorStoreState> = editorStore,
): (() => void) => {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => undefined

  const flush = () => {
    void store.getState().flushSaves()
  }
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flush()
  }

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('pagehide', flush)
  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
    window.removeEventListener('pagehide', flush)
  }
}
