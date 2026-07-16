import { Grip, Trash2 } from 'lucide-react'
import {
  useEffect,
  useEffectEvent,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { scaleBrowserDeltaToPage } from '../../utilities'
import type { TextBlockUi, ToolMode } from './editorUiTypes'
import { PAGE_HEIGHT, PAGE_WIDTH } from './editorUiTypes'

interface TextLayerProps {
  blocks: TextBlockUi[]
  editingId: string | null
  onBeginInteraction: (kind: 'move' | 'resize') => void
  onCommitText: (id: string) => void
  onDelete: (id: string) => void
  onEdit: (id: string | null) => void
  onEndInteraction: () => void
  onSelect: (id: string | null) => void
  onUpdate: (id: string, patch: Partial<TextBlockUi>) => void
  scale: number
  selectedId: string | null
  tool: ToolMode
}

interface DragState {
  block: TextBlockUi
  pointerId: number
  startClientX: number
  startClientY: number
  type: 'move' | 'resize'
}

export function TextLayer({
  blocks,
  editingId,
  onBeginInteraction,
  onCommitText,
  onDelete,
  onEdit,
  onEndInteraction,
  onSelect,
  onUpdate,
  scale,
  selectedId,
  tool,
}: TextLayerProps) {
  const dragRef = useRef<DragState | null>(null)

  const beginDrag = (
    event: PointerEvent<HTMLButtonElement>,
    block: TextBlockUi,
    type: DragState['type'],
  ) => {
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = {
      block,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      type,
    }
    onSelect(block.id)
    onBeginInteraction(type)
  }

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return

    const { x: dx, y: dy } = scaleBrowserDeltaToPage(
      {
        x: event.clientX - drag.startClientX,
        y: event.clientY - drag.startClientY,
      },
      { width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale },
    )

    if (drag.type === 'move') {
      onUpdate(drag.block.id, {
        x: clamp(drag.block.x + dx, 0, PAGE_WIDTH - drag.block.width),
        y: clamp(drag.block.y + dy, 0, PAGE_HEIGHT - drag.block.height),
      })
      return
    }

    onUpdate(drag.block.id, {
      width: clamp(drag.block.width + dx, 120, PAGE_WIDTH - drag.block.x),
    })
  }

  const endDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    dragRef.current = null
    onEndInteraction()
  }

  return (
    <div className="text-layer">
      {blocks.map((block, index) => {
        const selected = block.id === selectedId
        const editing = block.id === editingId
        const style = textBlockStyle(block)

        return (
          <div
            className={`text-block ${selected ? 'is-selected' : ''} ${editing ? 'is-editing' : ''}`}
            data-text-block="true"
            key={block.id}
            style={style}
          >
            {editing ? (
              <TextArea
                block={block}
                onBlur={() => {
                  onCommitText(block.id)
                  onEdit(null)
                }}
                onChange={(patch) => onUpdate(block.id, patch)}
                onEscape={(event) => {
                  event.stopPropagation()
                  onCommitText(block.id)
                  onEdit(null)
                }}
              />
            ) : (
              <div
                aria-label={`Text block ${index + 1}`}
                aria-readonly="true"
                className="text-block__content"
                onClick={(event) => {
                  event.stopPropagation()
                  onSelect(block.id)
                  if (tool === 'text') onEdit(block.id)
                }}
                onDoubleClick={(event) => {
                  event.stopPropagation()
                  onSelect(block.id)
                  onEdit(block.id)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    onSelect(block.id)
                    onEdit(block.id)
                  }
                }}
                role="textbox"
                tabIndex={tool === 'select' || tool === 'text' ? 0 : -1}
              >
                {block.text || <span className="text-block__placeholder">Type here…</span>}
              </div>
            )}

            {selected && !editing && (tool === 'select' || tool === 'text') ? (
              <>
                <button
                  aria-label="Move text block"
                  className="text-handle text-handle--move"
                  onPointerCancel={endDrag}
                  onPointerDown={(event) => beginDrag(event, block, 'move')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  title="Move text block"
                  type="button"
                >
                  <Grip aria-hidden="true" size={14} />
                </button>
                <button
                  aria-label="Delete text block"
                  className="text-handle text-handle--delete"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDelete(block.id)
                  }}
                  title="Delete text block"
                  type="button"
                >
                  <Trash2 aria-hidden="true" size={13} />
                </button>
                <button
                  aria-label="Resize text block width"
                  className="text-handle text-handle--resize"
                  onPointerCancel={endDrag}
                  onPointerDown={(event) => beginDrag(event, block, 'resize')}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  title="Resize text block width"
                  type="button"
                />
              </>
            ) : null}
          </div>
        )
      })}
    </div>
  )
}

interface TextAreaProps {
  block: TextBlockUi
  onBlur: () => void
  onChange: (patch: Partial<TextBlockUi>) => void
  onEscape: (event: KeyboardEvent<HTMLTextAreaElement>) => void
}

function TextArea({ block, onBlur, onChange, onEscape }: TextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const notifyChange = useEffectEvent(onChange)

  useEffect(() => {
    const input = ref.current
    if (!input) return
    input.focus()
    input.setSelectionRange(input.value.length, input.value.length)
  }, [])

  useEffect(() => {
    const input = ref.current
    if (!input) return
    input.style.height = '0px'
    const availableHeight = Math.max(1, PAGE_HEIGHT - block.y)
    const requestedHeight = Math.max(
      Math.ceil(block.fontSize * block.lineHeight),
      Math.ceil(input.scrollHeight),
    )
    const height = Math.min(availableHeight, requestedHeight)
    input.style.height = `${height}px`
    input.style.overflowY = requestedHeight > availableHeight ? 'auto' : 'hidden'
    if (Math.abs(height - block.height) > 1) notifyChange({ height })
  }, [block.fontSize, block.height, block.lineHeight, block.text, block.width, block.y])

  return (
    <textarea
      aria-label="Edit text block"
      className="text-block__editor"
      data-text-editor="true"
      onBlur={onBlur}
      onChange={(event) => onChange({ text: event.target.value })}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onEscape(event)
      }}
      ref={ref}
      spellCheck
      value={block.text}
    />
  )
}

function textBlockStyle(block: TextBlockUi): CSSProperties {
  return {
    '--block-color': block.color,
    '--block-font-family': familyToCss(block.fontFamily),
    '--block-font-size': `${block.fontSize}px`,
    '--block-font-style': block.fontStyle,
    '--block-font-weight': block.fontWeight,
    '--block-line-height': block.lineHeight,
    height: block.height,
    left: block.x,
    top: block.y,
    width: block.width,
    zIndex: block.zIndex,
  } as CSSProperties
}

function familyToCss(family: TextBlockUi['fontFamily']) {
  if (family === 'serif') return 'Georgia, Cambria, serif'
  if (family === 'handwriting') return 'Caveat, cursive'
  return 'Inter, ui-sans-serif, system-ui, sans-serif'
}

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(Math.max(value, minimum), maximum)
}
