import { useRef, type MouseEvent, type PointerEvent } from 'react'
import { browserPointToPage } from '../../utilities'
import { InkLayer, type StrokeDraftUi } from './InkLayer'
import { PageBackground } from './PageBackground'
import { PageNumber } from './PageNumber'
import { TextLayer } from './TextLayer'
import type {
  DrawingSettingsUi,
  PageUi,
  TextBlockUi,
  ToolMode,
} from './editorUiTypes'
import { PAGE_HEIGHT, PAGE_WIDTH } from './editorUiTypes'

interface PageSurfaceProps {
  drawingSettings: DrawingSettingsUi
  editingTextBlockId: string | null
  onAddStroke: (stroke: StrokeDraftUi) => void
  onBeginInteraction: (kind: 'move' | 'resize') => void
  onCommitText: (id: string) => void
  onCreateText: (point: { x: number; y: number }) => void
  onDeleteText: (id: string) => void
  onEditText: (id: string | null) => void
  onEndInteraction: () => void
  onEraseStrokes: (ids: string[]) => void
  onSelectText: (id: string | null) => void
  onUpdateText: (id: string, patch: Partial<TextBlockUi>) => void
  page: PageUi
  pageNumber: number
  scale: number
  selectedTextBlockId: string | null
  showPageNumber: boolean
  tool: ToolMode
  totalPages: number
}

interface TouchStart {
  clientX: number
  clientY: number
  pointerId: number
  targetWasEmpty: boolean
}

export function PageSurface({
  drawingSettings,
  editingTextBlockId,
  onAddStroke,
  onBeginInteraction,
  onCommitText,
  onCreateText,
  onDeleteText,
  onEditText,
  onEndInteraction,
  onEraseStrokes,
  onSelectText,
  onUpdateText,
  page,
  pageNumber,
  scale,
  selectedTextBlockId,
  showPageNumber,
  tool,
  totalPages,
}: PageSurfaceProps) {
  const pageRef = useRef<HTMLDivElement>(null)
  const touchStartRef = useRef<TouchStart | null>(null)
  const paperLabel = page.paperColor === 'pale-yellow' ? 'pale yellow' : 'white'

  const isEmptyTarget = (target: EventTarget | null) =>
    target instanceof Element && !target.closest('[data-text-block], button, textarea')

  const createAtEvent = (event: Pick<MouseEvent, 'clientX' | 'clientY'>) => {
    const element = pageRef.current
    if (!element) return
    const point = browserPointToPage(event, element.getBoundingClientRect())
    onCreateText(point)
  }

  const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (tool !== 'text' || !isEmptyTarget(event.target)) return
    event.preventDefault()
    createAtEvent(event)
  }

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse') return
    touchStartRef.current = {
      clientX: event.clientX,
      clientY: event.clientY,
      pointerId: event.pointerId,
      targetWasEmpty: isEmptyTarget(event.target),
    }
  }

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = touchStartRef.current
    touchStartRef.current = null
    if (
      tool !== 'text' ||
      !start ||
      start.pointerId !== event.pointerId ||
      !start.targetWasEmpty ||
      Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) > 8
    ) {
      return
    }
    createAtEvent(event)
  }

  return (
    <div
      className="page-viewport"
      data-testid="page-viewport"
      style={{ height: PAGE_HEIGHT * scale, width: PAGE_WIDTH * scale }}
    >
      <div
        aria-label={`Page ${pageNumber} of ${totalPages}, ${paperLabel} ${page.ruling} paper`}
        className={`page-surface page-surface--tool-${tool}`}
        data-paper-color={page.paperColor === 'pale-yellow' ? 'yellow' : page.paperColor}
        data-ruling={page.ruling}
        data-testid="page-surface"
        onClick={(event) => {
          if (isEmptyTarget(event.target) && tool !== 'text') {
            onSelectText(null)
            onEditText(null)
          }
        }}
        onDoubleClick={handleDoubleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        ref={pageRef}
        role="region"
        style={{ transform: `scale(${scale})` }}
        tabIndex={0}
      >
        <PageBackground paperColor={page.paperColor} ruling={page.ruling} />
        <TextLayer
          blocks={page.textBlocks}
          editingId={editingTextBlockId}
          onBeginInteraction={onBeginInteraction}
          onCommitText={onCommitText}
          onDelete={onDeleteText}
          onEdit={onEditText}
          onEndInteraction={onEndInteraction}
          onSelect={onSelectText}
          onUpdate={onUpdateText}
          scale={scale}
          selectedId={selectedTextBlockId}
          tool={tool}
        />
        <InkLayer
          drawingSettings={drawingSettings}
          onAddStroke={onAddStroke}
          onEraseStrokes={onEraseStrokes}
          strokes={page.strokes}
          tool={tool}
        />
        <PageNumber number={pageNumber} visible={showPageNumber} />
      </div>
    </div>
  )
}
