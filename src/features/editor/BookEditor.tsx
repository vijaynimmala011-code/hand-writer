import {
  AlertTriangle,
  ArrowLeft,
  Download,
  LoaderCircle,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Dialog } from '../../components/Dialog'
import {
  CANONICAL_PAGE_HEIGHT,
  CANONICAL_PAGE_WIDTH,
  createStroke,
  createTextBlock,
  type InkColor,
  type Page,
  type PencilWidth,
  type PenWidth,
  type Stroke,
  type TextBlock,
} from '../../domain'
import { exportBookBackup, loadBookDocument } from '../../db'
import {
  editorStore,
  shouldHandleEditorShortcut,
  useEditorStore,
  type TextSettings,
} from '../../stores'
import { createStableId } from '../../utilities'
import { EditorAppBar } from './EditorAppBar'
import { EditorToolbar } from './EditorToolbar'
import type { StrokeDraftUi } from './InkLayer'
import { PageNavDock } from './PageNavDock'
import { PageSidebar } from './PageSidebar'
import { PageSurface } from './PageSurface'
import type {
  DrawingSettingsUi,
  PageUi,
  TextBlockUi,
  TextSettingsUi,
  ToolMode,
} from './editorUiTypes'

export function BookEditor() {
  const { bookId } = useParams<{ bookId: string }>()
  const navigate = useNavigate()
  const state = useEditorStore((current) => current)
  const [loadResult, setLoadResult] = useState<{
    bookId: string
    error: string | null
  } | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 1180px)').matches,
  )
  const [fitMode, setFitMode] = useState(true)
  const [fitScale, setFitScale] = useState(0.75)
  const [pendingDeletePageId, setPendingDeletePageId] = useState<string | null>(null)
  const workspaceRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    if (!bookId) return

    void (async () => {
      const current = editorStore.getState()
      if (current.book !== null) {
        const saveResult = await current.flushSaves()
        if (cancelled) return
        if (saveResult.status === 'error') {
          if (current.book.id === bookId) {
            setLoadResult({ bookId, error: null })
            return
          }
          throw saveResult.error ?? new Error('The open book could not be saved.')
        }
      }

      const document = await loadBookDocument(bookId)
      if (cancelled) return
      if (!document) {
        setLoadResult({
          bookId,
          error: 'This book is no longer in your local library.',
        })
        return
      }
      await editorStore.getState().hydrate(
        document.book,
        document.pages,
        document.book.lastOpenedPageId,
      )
      if (!cancelled) setLoadResult({ bookId, error: null })
    })()
      .catch((cause: unknown) => {
        if (cancelled) return
        setLoadResult({
          bookId,
          error: messageFrom(cause, 'The book could not be opened.'),
        })
      })

    return () => {
      cancelled = true
      void editorStore.getState().flushSaves()
    }
  }, [bookId])

  const loading = Boolean(bookId) && (
    loadResult?.bookId !== bookId ||
    (loadResult?.error === null && state.book?.id !== bookId)
  )
  const loadError = !bookId
    ? 'This book link is incomplete.'
    : loadResult?.bookId === bookId
      ? loadResult.error
      : null

  useEffect(() => {
    const workspace = workspaceRef.current
    if (!workspace || typeof ResizeObserver === 'undefined') return

    const updateFit = () => {
      const bounds = workspace.getBoundingClientRect()
      const availableWidth = Math.max(260, bounds.width - (bounds.width < 640 ? 24 : 64))
      const availableHeight = Math.max(320, bounds.height - 112)
      setFitScale(Math.min(1, availableWidth / CANONICAL_PAGE_WIDTH, availableHeight / CANONICAL_PAGE_HEIGHT))
    }
    const observer = new ResizeObserver(updateFit)
    observer.observe(workspace)
    updateFit()
    return () => observer.disconnect()
  }, [loading])

  const orderedPages = useMemo(
    () => [...state.pages].sort((left, right) => left.order - right.order),
    [state.pages],
  )
  const pagesUi = useMemo(() => orderedPages.map(toPageUi), [orderedPages])
  const activeIndex = orderedPages.findIndex((page) => page.id === state.activePageId)
  const activePage = activeIndex >= 0 ? orderedPages[activeIndex] : undefined
  const activePageUi = activeIndex >= 0 ? pagesUi[activeIndex] : undefined
  const selectedTextBlock = activePage?.textBlocks.find(
    (block) => block.id === state.selectedTextBlockId,
  )
  const effectiveTextSettings = selectedTextBlock
    ? textBlockToSettings(selectedTextBlock)
    : textSettingsToUi(state.textSettings)
  const drawingSettings: DrawingSettingsUi = {
    color: state.inkColor,
    penWidth: state.penWidth,
    pencilWidth: state.pencilWidth,
  }
  const effectiveScale = fitMode ? fitScale : state.zoom

  const finishEditing = useCallback(() => {
    const current = editorStore.getState()
    const editingId = current.editingTextBlockId
    const pageId = current.activePageId
    if (!editingId || !pageId) return
    const page = current.pages.find((candidate) => candidate.id === pageId)
    const block = page?.textBlocks.find((candidate) => candidate.id === editingId)
    if (block && block.text.trim().length === 0) current.deleteTextBlock(pageId, editingId)
    current.setEditingTextBlock(null)
    current.endInteraction()
  }, [])

  const goToPage = useCallback((pageId: string) => {
    finishEditing()
    editorStore.getState().setActivePage(pageId)
  }, [finishEditing])

  const requestDeletePage = useCallback((pageId: string) => {
    const current = editorStore.getState()
    if (current.pages.length <= 1) return
    const page = current.pages.find((candidate) => candidate.id === pageId)
    if (!page) return
    if (page.textBlocks.length > 0 || page.strokes.length > 0) {
      setPendingDeletePageId(pageId)
      return
    }
    finishEditing()
    current.deletePage(pageId)
  }, [finishEditing])

  const exportCurrentBook = useCallback(() => {
    const current = editorStore.getState()
    if (!current.book || current.pages.length === 0) return
    const json = exportBookBackup({ book: current.book, pages: current.pages })
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${safeFilename(current.book.title)}.hand-writer.json`
    document.body.append(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }, [])

  const returnToLibrary = useCallback(async () => {
    finishEditing()
    const result = await editorStore.getState().flushSaves()
    if (result.status === 'error') return
    void navigate('/')
  }, [finishEditing, navigate])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const current = editorStore.getState()
      if (document.querySelector('dialog[open]')) return
      if (!shouldHandleEditorShortcut(event.target, current.editingTextBlockId)) return
      const modifier = event.ctrlKey || event.metaKey
      const key = event.key.toLowerCase()

      if (modifier && key === 'z') {
        event.preventDefault()
        if (event.shiftKey) current.redo()
        else current.undo()
        return
      }
      if (modifier && key === 'y') {
        event.preventDefault()
        current.redo()
        return
      }
      if (!modifier && !event.altKey && key === 'v') current.setTool('select')
      else if (!modifier && !event.altKey && key === 't') current.setTool('text')
      else if (!modifier && !event.altKey && key === 'p') current.setTool('pen')
      else if (!modifier && !event.altKey && key === 'e') current.setTool('eraser')
      else if (event.key === 'Escape') current.clearSelection()
      else if ((event.key === 'Delete' || event.key === 'Backspace') && current.selectedTextBlockId && current.activePageId) {
        event.preventDefault()
        current.deleteTextBlock(current.activePageId, current.selectedTextBlockId)
      } else if (event.key === 'PageUp' || (event.altKey && event.key === 'ArrowLeft')) {
        const index = current.pages.findIndex((page) => page.id === current.activePageId)
        if (index > 0) {
          event.preventDefault()
          const previousPage = [...current.pages].sort((a, b) => a.order - b.order)[index - 1]
          if (previousPage) goToPage(previousPage.id)
        }
      } else if (event.key === 'PageDown' || (event.altKey && event.key === 'ArrowRight')) {
        const sorted = [...current.pages].sort((a, b) => a.order - b.order)
        const index = sorted.findIndex((page) => page.id === current.activePageId)
        if (index >= 0 && index < sorted.length - 1) {
          event.preventDefault()
          const nextPage = sorted[index + 1]
          if (nextPage) goToPage(nextPage.id)
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goToPage])

  if (loading) {
    return (
      <main className="editor-state-screen" role="status">
        <LoaderCircle aria-hidden="true" className="spin" size={26} />
        <h1>Opening your notebook…</h1>
        <p>Everything stays on this device.</p>
      </main>
    )
  }

  if (
    loadError ||
    !state.book ||
    state.book.id !== bookId ||
    !activePage ||
    !activePageUi
  ) {
    return (
      <main className="editor-state-screen">
        <AlertTriangle aria-hidden="true" size={28} />
        <h1>We couldn’t open this book.</h1>
        <p>{loadError ?? 'The notebook has no readable pages.'}</p>
        <button className="button button--primary" onClick={() => void navigate('/')} type="button">
          <ArrowLeft aria-hidden="true" size={17} /> Back to library
        </button>
      </main>
    )
  }

  const updateTextSettings = (patch: Partial<TextSettingsUi>) => {
    const current = editorStore.getState()
    const domainPatch = settingsPatchToDomain(patch)
    current.setTextSettings(domainPatch)
    if (current.activePageId && current.selectedTextBlockId) {
      current.updateTextBlock(current.activePageId, current.selectedTextBlockId, domainPatch)
    }
  }

  const selectTool = (tool: ToolMode) => {
    if (tool !== 'text') finishEditing()
    editorStore.getState().setTool(tool)
  }

  const currentPageNumber = activeIndex + 1

  return (
    <main className="editor-shell">
      <EditorAppBar
        bookTitle={state.book.title}
        canRedo={state.canRedo}
        canUndo={state.canUndo}
        onBack={() => {
          void returnToLibrary()
        }}
        onExport={exportCurrentBook}
        onFit={() => setFitMode(true)}
        onRedo={state.redo}
        onRename={state.renameBook}
        onRetrySave={() => void state.retrySave()}
        onSidebarToggle={() => setSidebarOpen((open) => !open)}
        onTogglePageNumbers={state.setShowPageNumbers}
        onUndo={state.undo}
        onZoomIn={() => {
          setFitMode(false)
          state.setZoom(Math.max(0.5, Math.min(1.5, effectiveScale + 0.1)))
        }}
        onZoomOut={() => {
          setFitMode(false)
          state.setZoom(Math.max(0.5, Math.min(1.5, effectiveScale - 0.1)))
        }}
        pageNumbersVisible={state.book.showPageNumbers}
        saveError={state.saveError}
        saveStatus={state.saveStatus}
        sidebarOpen={sidebarOpen}
        zoomPercent={Math.round(effectiveScale * 100)}
      />

      <EditorToolbar
        canDeleteText={Boolean(state.selectedTextBlockId && !state.editingTextBlockId)}
        drawingSettings={drawingSettings}
        onDeleteSelectedText={() => {
          if (state.activePageId && state.selectedTextBlockId) {
            state.deleteTextBlock(state.activePageId, state.selectedTextBlockId)
          }
        }}
        onDrawingSettingsChange={(patch) => {
          if (patch.color) state.setInkColor(patch.color)
          if (patch.penWidth) state.setPenWidth(patch.penWidth as PenWidth)
          if (patch.pencilWidth) state.setPencilWidth(patch.pencilWidth as PencilWidth)
        }}
        onPaperColorChange={(paperColor) => state.setPageStyle(activePage.id, { paperColor })}
        onRulingChange={(ruling) => state.setPageStyle(activePage.id, { ruling })}
        onTextSettingsChange={updateTextSettings}
        onToolChange={selectTool}
        paperColor={activePage.paperColor}
        ruling={activePage.ruling}
        textSettings={effectiveTextSettings}
        tool={state.tool}
      />

      {state.saveStatus === 'error' ? (
        <div className="save-error-banner" role="alert">
          <AlertTriangle aria-hidden="true" size={17} />
          <span><strong>Changes are still open in this tab but could not be saved.</strong> {state.saveError}</span>
          <button onClick={() => void state.retrySave()} type="button"><RotateCcw aria-hidden="true" size={15} /> Retry</button>
          <button onClick={exportCurrentBook} type="button"><Download aria-hidden="true" size={15} /> Export backup</button>
        </div>
      ) : null}

      <div className="editor-body">
        {sidebarOpen ? (
          <PageSidebar
            activePageId={activePage.id}
            onClose={() => setSidebarOpen(false)}
            onDelete={requestDeletePage}
            onInsertAfter={() => {
              finishEditing()
              state.insertPageAfter(activePage.id)
            }}
            onMoveEarlier={state.movePageEarlier}
            onMoveLater={state.movePageLater}
            onSelect={goToPage}
            open
            pages={pagesUi}
          />
        ) : null}
        {sidebarOpen ? <button aria-label="Close page thumbnails" className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} type="button" /> : null}

        <div className="editor-workspace" ref={workspaceRef}>
          <div className="paper-stage">
            <PageSurface
              drawingSettings={drawingSettings}
              editingTextBlockId={state.editingTextBlockId}
              onAddStroke={(draft) => addStroke(activePage, draft)}
              onBeginInteraction={(kind) => state.beginInteraction(kind)}
              onCommitText={() => finishEditing()}
              onCreateText={(point) => createPositionedText(activePage, point)}
              onDeleteText={(id) => state.deleteTextBlock(activePage.id, id)}
              onEditText={(id) => beginTextEditing(id)}
              onEndInteraction={state.endInteraction}
              onEraseStrokes={(ids) => state.eraseStrokes(activePage.id, ids)}
              onSelectText={state.setSelectedTextBlock}
              onUpdateText={(id, patch) => state.updateTextBlock(activePage.id, id, textPatchToDomain(patch))}
              page={activePageUi}
              pageNumber={currentPageNumber}
              key={`${activePage.id}:${state.tool}`}
              scale={effectiveScale}
              selectedTextBlockId={state.selectedTextBlockId}
              showPageNumber={state.book.showPageNumbers}
              tool={state.tool}
              totalPages={orderedPages.length}
            />
          </div>

          <PageNavDock
            canDelete={orderedPages.length > 1}
            canGoNext={activeIndex < orderedPages.length - 1}
            canGoPrevious={activeIndex > 0}
            currentPage={currentPageNumber}
            onDelete={() => requestDeletePage(activePage.id)}
            onInsertAfter={() => {
              finishEditing()
              state.insertPageAfter(activePage.id)
            }}
            onInsertBefore={() => {
              finishEditing()
              state.insertPageBefore(activePage.id)
            }}
            onNext={() => {
              const nextPage = orderedPages[activeIndex + 1]
              if (nextPage) goToPage(nextPage.id)
            }}
            onPrevious={() => {
              const previousPage = orderedPages[activeIndex - 1]
              if (previousPage) goToPage(previousPage.id)
            }}
            totalPages={orderedPages.length}
          />
        </div>
      </div>

      <Dialog
        description="This page contains writing or drawing. Deleting it removes that content from this book."
        footer={(
          <>
            <button className="button button--ghost" onClick={() => setPendingDeletePageId(null)} type="button">Keep page</button>
            <button
              className="button button--danger"
              onClick={() => {
                if (
                  pendingDeletePageId &&
                  editorStore.getState().pages.some((page) => page.id === pendingDeletePageId)
                ) {
                  finishEditing()
                  state.deletePage(pendingDeletePageId)
                }
                setPendingDeletePageId(null)
              }}
              type="button"
            >
              <Trash2 aria-hidden="true" size={16} /> Delete page
            </button>
          </>
        )}
        onClose={() => setPendingDeletePageId(null)}
        open={pendingDeletePageId !== null}
        title="Delete this page?"
      >
        <div className="dialog-warning"><AlertTriangle aria-hidden="true" size={20} /> Page numbers will update automatically.</div>
      </Dialog>
    </main>
  )

  function beginTextEditing(id: string | null) {
    const current = editorStore.getState()
    if (id && current.editingTextBlockId !== id) {
      finishEditing()
      current.beginInteraction('typing')
      current.setSelectedTextBlock(id)
      current.setEditingTextBlock(id)
      return
    }
    current.setEditingTextBlock(id)
  }

  function createPositionedText(page: Page, point: { x: number; y: number }) {
    const current = editorStore.getState()
    finishEditing()
    const x = Math.min(Math.max(point.x, 0), CANONICAL_PAGE_WIDTH - 120)
    const y = Math.min(Math.max(point.y, 0), CANONICAL_PAGE_HEIGHT - 44)
    const block = createTextBlock({
      ...current.textSettings,
      id: createStableId('text'),
      width: Math.min(280, CANONICAL_PAGE_WIDTH - x),
      x,
      y,
      zIndex: nextZIndex(page),
    })
    current.beginInteraction('typing')
    current.upsertTextBlock(page.id, block)
    current.setSelectedTextBlock(block.id)
    current.setEditingTextBlock(block.id)
  }

  function addStroke(page: Page, draft: StrokeDraftUi) {
    const current = editorStore.getState()
    const zIndex = nextZIndex(page)
    const stroke = draft.kind === 'pencil'
      ? createStroke({
          id: createStableId('stroke'),
          points: draft.points,
          tool: 'pencil',
          width: draft.width as PencilWidth,
          zIndex,
        })
      : createStroke({
          color: colorToDomain(draft.color),
          id: createStableId('stroke'),
          points: draft.points,
          tool: 'pen',
          width: draft.width as PenWidth,
          zIndex,
        })
    current.addStroke(page.id, stroke)
  }
}

function toPageUi(page: Page): PageUi {
  return {
    id: page.id,
    order: page.order,
    paperColor: page.paperColor,
    ruling: page.ruling,
    strokes: page.strokes.map((stroke) => ({
      color: colorToCss(stroke.color),
      id: stroke.id,
      kind: stroke.tool,
      opacity: stroke.opacity,
      points: stroke.points,
      width: stroke.width,
    })),
    textBlocks: page.textBlocks.map((block) => ({
      ...block,
      color: colorToCss(block.color),
    })),
  }
}

function textSettingsToUi(settings: TextSettings): TextSettingsUi {
  return { ...settings, color: colorToCss(settings.color) }
}

function textBlockToSettings(block: TextBlock): TextSettingsUi {
  return {
    color: colorToCss(block.color),
    fontFamily: block.fontFamily,
    fontSize: block.fontSize,
    fontStyle: block.fontStyle,
    fontWeight: block.fontWeight,
    lineHeight: block.lineHeight,
  }
}

function settingsPatchToDomain(patch: Partial<TextSettingsUi>): Partial<TextSettings> {
  const { color, ...rest } = patch
  return color === undefined ? rest : { ...rest, color: colorToDomain(color) }
}

function textPatchToDomain(patch: Partial<TextBlockUi>): Partial<Omit<TextBlock, 'id'>> {
  const { color, ...rest } = patch
  return color === undefined ? rest : { ...rest, color: colorToDomain(color) }
}

function colorToCss(color: InkColor) {
  if (color === 'blue') return '#2455a4'
  if (color === 'red') return '#a83a35'
  return '#282521'
}

function colorToDomain(color: string): InkColor {
  if (color.toLowerCase().includes('2455a4') || color === 'blue') return 'blue'
  if (color.toLowerCase().includes('a83a35') || color === 'red') return 'red'
  return 'black'
}

function nextZIndex(page: Page) {
  return Math.max(
    0,
    ...page.textBlocks.map((block) => block.zIndex),
    ...page.strokes.map((stroke: Stroke) => stroke.zIndex),
  ) + 1
}

function safeFilename(title: string) {
  const invalidCharacters = '<>:"/\\|?*'
  const sanitized = [...title.trim()]
    .map((character) =>
      invalidCharacters.includes(character) || character.charCodeAt(0) < 32 ? '-' : character,
    )
    .join('')
  return sanitized.slice(0, 80) || 'notebook'
}

function messageFrom(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.message ? cause.message : fallback
}
