import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Download,
  Ellipsis,
  LoaderCircle,
  Maximize2,
  PanelLeft,
  Redo2,
  RotateCcw,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { type KeyboardEvent } from 'react'
import { IconButton } from '../../components/IconButton'

type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

interface EditorAppBarProps {
  bookTitle: string
  canRedo: boolean
  canUndo: boolean
  onBack: () => void
  onExport: () => void
  onFit: () => void
  onRedo: () => void
  onRename: (title: string) => void
  onRetrySave: () => void
  onSidebarToggle: () => void
  onTogglePageNumbers: (visible: boolean) => void
  onUndo: () => void
  onZoomIn: () => void
  onZoomOut: () => void
  pageNumbersVisible: boolean
  saveError: string | null
  saveStatus: SaveStatus
  sidebarOpen: boolean
  zoomPercent: number
}

export function EditorAppBar({
  bookTitle,
  canRedo,
  canUndo,
  onBack,
  onExport,
  onFit,
  onRedo,
  onRename,
  onRetrySave,
  onSidebarToggle,
  onTogglePageNumbers,
  onUndo,
  onZoomIn,
  onZoomOut,
  pageNumbersVisible,
  saveError,
  saveStatus,
  sidebarOpen,
  zoomPercent,
}: EditorAppBarProps) {
  const commitTitle = (input: HTMLInputElement) => {
    const trimmed = input.value.trim()
    if (!trimmed) {
      input.value = bookTitle
      return
    }
    if (trimmed !== bookTitle) onRename(trimmed)
  }

  return (
    <header className="editor-app-bar">
      <IconButton label="Back to library" onClick={onBack} tooltip="Back to library">
        <ArrowLeft aria-hidden="true" size={19} />
      </IconButton>
      <IconButton
        active={sidebarOpen}
        aria-controls="page-sidebar"
        aria-expanded={sidebarOpen}
        label={sidebarOpen ? 'Hide page thumbnails' : 'Show page thumbnails'}
        onClick={onSidebarToggle}
      >
        <PanelLeft aria-hidden="true" size={19} />
      </IconButton>

      <label className="book-title-field">
        <span className="sr-only">Book title</span>
        <input
          aria-label="Book title"
          defaultValue={bookTitle}
          key={bookTitle}
          maxLength={120}
          onBlur={(event) => commitTitle(event.currentTarget)}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === 'Enter') event.currentTarget.blur()
            if (event.key === 'Escape') {
              event.currentTarget.value = bookTitle
              event.currentTarget.blur()
            }
          }}
        />
      </label>

      <SaveIndicator error={saveError} onRetry={onRetrySave} status={saveStatus} />

      <div className="editor-app-bar__spacer" />
      <div className="history-controls" aria-label="History controls">
        <IconButton disabled={!canUndo} label="Undo" onClick={onUndo} tooltip="Undo (Ctrl+Z)">
          <Undo2 aria-hidden="true" size={18} />
        </IconButton>
        <IconButton disabled={!canRedo} label="Redo" onClick={onRedo} tooltip="Redo (Ctrl+Shift+Z)">
          <Redo2 aria-hidden="true" size={18} />
        </IconButton>
      </div>

      <div className="zoom-controls" aria-label="Zoom controls">
        <IconButton disabled={zoomPercent <= 50} label="Zoom out" onClick={onZoomOut}>
          <ZoomOut aria-hidden="true" size={18} />
        </IconButton>
        <output aria-label="Zoom level">{zoomPercent}%</output>
        <IconButton disabled={zoomPercent >= 150} label="Zoom in" onClick={onZoomIn}>
          <ZoomIn aria-hidden="true" size={18} />
        </IconButton>
        <IconButton label="Fit page" onClick={onFit}>
          <Maximize2 aria-hidden="true" size={17} />
        </IconButton>
      </div>

      <IconButton className="app-bar-export" label="Export backup" onClick={onExport}>
        <Download aria-hidden="true" size={18} />
      </IconButton>

      <details className="editor-menu">
        <summary aria-label="Book options" title="Book options">
          <Ellipsis aria-hidden="true" size={20} />
        </summary>
        <div className="menu-popover">
          <div className="editor-menu__mobile-controls" aria-label="Editor controls">
            <button disabled={!canUndo} onClick={onUndo} type="button"><Undo2 aria-hidden="true" size={16} /> Undo</button>
            <button disabled={!canRedo} onClick={onRedo} type="button"><Redo2 aria-hidden="true" size={16} /> Redo</button>
            <button onClick={onZoomOut} type="button"><ZoomOut aria-hidden="true" size={16} /> Zoom out</button>
            <button onClick={onZoomIn} type="button"><ZoomIn aria-hidden="true" size={16} /> Zoom in</button>
            <button onClick={onFit} type="button"><Maximize2 aria-hidden="true" size={16} /> Fit page</button>
          </div>
          <button onClick={onExport} type="button">
            <Download aria-hidden="true" size={16} /> Export backup
          </button>
          <label className="menu-checkbox">
            <input
              checked={pageNumbersVisible}
              onChange={(event) => onTogglePageNumbers(event.target.checked)}
              type="checkbox"
            />
            Show printed page numbers
          </label>
        </div>
      </details>
    </header>
  )
}

function SaveIndicator({
  error,
  onRetry,
  status,
}: {
  error: string | null
  onRetry: () => void
  status: SaveStatus
}) {
  if (status === 'error') {
    return (
      <button
        className="save-indicator save-indicator--error"
        onClick={onRetry}
        title={error ? `${error}. Retry save` : 'Retry save'}
        type="button"
      >
        <AlertTriangle aria-hidden="true" size={15} />
        <span>Save failed</span>
        <RotateCcw aria-hidden="true" size={13} />
      </button>
    )
  }

  if (status === 'saving') {
    return <div className="save-indicator" role="status"><LoaderCircle aria-hidden="true" className="spin" size={15} /><span>Saving…</span></div>
  }

  return <div className="save-indicator" role="status"><Check aria-hidden="true" size={15} /><span>Saved</span></div>
}
