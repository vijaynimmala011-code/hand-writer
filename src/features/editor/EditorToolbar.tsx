import {
  Bold,
  Check,
  Eraser,
  Italic,
  MousePointer2,
  PenLine,
  Pencil,
  Rows3,
  Square,
  Trash2,
  Type,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { IconButton } from '../../components/IconButton'
import type {
  DrawingSettingsUi,
  PageRuling,
  PaperColor,
  TextSettingsUi,
  ToolMode,
} from './editorUiTypes'

interface EditorToolbarProps {
  canDeleteText: boolean
  drawingSettings: DrawingSettingsUi
  onDrawingSettingsChange: (settings: Partial<DrawingSettingsUi>) => void
  onPaperColorChange: (paperColor: PaperColor) => void
  onRulingChange: (ruling: PageRuling) => void
  onDeleteSelectedText: () => void
  onTextSettingsChange: (settings: Partial<TextSettingsUi>) => void
  onToolChange: (tool: ToolMode) => void
  paperColor: PaperColor
  ruling: PageRuling
  textSettings: TextSettingsUi
  tool: ToolMode
}

const tools: Array<{
  icon: typeof MousePointer2
  label: string
  shortcut: string
  value: ToolMode
}> = [
  { icon: MousePointer2, label: 'Select', shortcut: 'V', value: 'select' },
  { icon: Type, label: 'Text', shortcut: 'T', value: 'text' },
  { icon: PenLine, label: 'Pen', shortcut: 'P', value: 'pen' },
  { icon: Pencil, label: 'Pencil', shortcut: '', value: 'pencil' },
  { icon: Eraser, label: 'Eraser', shortcut: 'E', value: 'eraser' },
]

const textColors = [
  { label: 'Black text', value: '#282521' },
  { label: 'Blue text', value: '#2455a4' },
  { label: 'Red text', value: '#a83a35' },
]

const inkColors: Array<{ label: string; value: DrawingSettingsUi['color'] }> = [
  { label: 'Black ink', value: 'black' },
  { label: 'Blue ink', value: 'blue' },
  { label: 'Red ink', value: 'red' },
]

export function EditorToolbar({
  canDeleteText,
  drawingSettings,
  onDrawingSettingsChange,
  onPaperColorChange,
  onRulingChange,
  onDeleteSelectedText,
  onTextSettingsChange,
  onToolChange,
  paperColor,
  ruling,
  textSettings,
  tool,
}: EditorToolbarProps) {
  const showTextControls = tool === 'select' || tool === 'text'
  const showPenControls = tool === 'pen'
  const showPencilControls = tool === 'pencil'

  return (
    <div className="editor-toolbar" role="toolbar" aria-label="Notebook tools">
      <div className="tool-group tool-group--primary" aria-label="Writing tools">
        {tools.map(({ icon: Icon, label, shortcut, value }) => (
          <button
            aria-keyshortcuts={shortcut || undefined}
            aria-label={`${label} tool${shortcut ? ` (${shortcut})` : ''}`}
            aria-pressed={tool === value}
            className={`tool-button ${tool === value ? 'is-active' : ''}`}
            key={value}
            onClick={() => onToolChange(value)}
            title={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            type="button"
          >
            <Icon aria-hidden="true" size={18} strokeWidth={1.8} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <span aria-hidden="true" className="toolbar-separator" />

      <div className="tool-context" aria-label="Tool options">
        {showTextControls ? (
          <>
            <label className="compact-field">
              <span className="sr-only">Font family</span>
              <select
                aria-label="Font family"
                onChange={(event) =>
                  onTextSettingsChange({
                    fontFamily: event.target.value as TextSettingsUi['fontFamily'],
                  })
                }
                value={textSettings.fontFamily}
              >
                <option value="sans">Sans</option>
                <option value="serif">Serif</option>
                <option value="handwriting">Handwriting</option>
              </select>
            </label>
            <label className="compact-field compact-field--size">
              <span className="sr-only">Font size</span>
              <select
                aria-label="Font size"
                onChange={(event) =>
                  onTextSettingsChange({ fontSize: Number(event.target.value) })
                }
                value={textSettings.fontSize}
              >
                {[14, 16, 18, 20, 24, 28, 32, 40, 48].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <IconButton
              active={textSettings.fontWeight === 700}
              label="Bold"
              onClick={() =>
                onTextSettingsChange({
                  fontWeight: textSettings.fontWeight === 700 ? 400 : 700,
                })
              }
            >
              <Bold aria-hidden="true" size={17} />
            </IconButton>
            <IconButton
              active={textSettings.fontStyle === 'italic'}
              label="Italic"
              onClick={() =>
                onTextSettingsChange({
                  fontStyle: textSettings.fontStyle === 'italic' ? 'normal' : 'italic',
                })
              }
            >
              <Italic aria-hidden="true" size={17} />
            </IconButton>
            <div className="swatch-group" aria-label="Text color">
              {textColors.map((color) => (
                <button
                  aria-label={color.label}
                  aria-pressed={textSettings.color === color.value}
                  className="color-swatch"
                  key={color.value}
                  onClick={() => onTextSettingsChange({ color: color.value })}
                  style={{ '--swatch': color.value } as CSSProperties}
                  title={color.label}
                  type="button"
                >
                  {textSettings.color === color.value ? (
                    <Check aria-hidden="true" size={12} />
                  ) : null}
                </button>
              ))}
            </div>
            <IconButton
              className="text-delete-control"
              disabled={!canDeleteText}
              label="Delete selected text block"
              onClick={onDeleteSelectedText}
            >
              <Trash2 aria-hidden="true" size={16} />
            </IconButton>
          </>
        ) : null}

        {showPenControls ? (
          <>
            <div className="swatch-group" aria-label="Pen color">
              {inkColors.map((color) => (
                <button
                  aria-label={color.label}
                  aria-pressed={drawingSettings.color === color.value}
                  className={`color-swatch color-swatch--${color.value}`}
                  key={color.value}
                  onClick={() => onDrawingSettingsChange({ color: color.value })}
                  title={color.label}
                  type="button"
                >
                  {drawingSettings.color === color.value ? (
                    <Check aria-hidden="true" size={12} />
                  ) : null}
                </button>
              ))}
            </div>
            <WidthControl
              label="Pen width"
              onChange={(penWidth) => onDrawingSettingsChange({ penWidth })}
              options={[2, 4, 8]}
              value={drawingSettings.penWidth}
            />
          </>
        ) : null}

        {showPencilControls ? (
          <>
            <span className="pencil-color"><span aria-hidden="true" /> Black pencil</span>
            <WidthControl
              label="Pencil width"
              onChange={(pencilWidth) => onDrawingSettingsChange({ pencilWidth })}
              options={[1, 2, 3]}
              value={drawingSettings.pencilWidth}
            />
          </>
        ) : null}

        {tool === 'eraser' ? <span className="eraser-label">Stroke eraser</span> : null}
      </div>

      <div className="tool-group tool-group--paper" aria-label="Page style">
        <div className="segmented-control" aria-label="Paper color">
          <button
            aria-label="White paper"
            aria-pressed={paperColor === 'white'}
            className={paperColor === 'white' ? 'is-active' : ''}
            onClick={() => onPaperColorChange('white')}
            type="button"
          >
            <Square aria-hidden="true" fill="#fffefb" size={15} />
            <span>White</span>
          </button>
          <button
            aria-label="Pale yellow paper"
            aria-pressed={paperColor === 'pale-yellow'}
            className={paperColor === 'pale-yellow' ? 'is-active' : ''}
            onClick={() => onPaperColorChange('pale-yellow')}
            type="button"
          >
            <Square aria-hidden="true" fill="#fff4c9" size={15} />
            <span>Yellow</span>
          </button>
        </div>
        <div className="segmented-control" aria-label="Page ruling">
          <button
            aria-label="Blank paper"
            aria-pressed={ruling === 'blank'}
            className={ruling === 'blank' ? 'is-active' : ''}
            onClick={() => onRulingChange('blank')}
            type="button"
          >
            <Square aria-hidden="true" size={15} />
            <span>Blank</span>
          </button>
          <button
            aria-label="Lined paper"
            aria-pressed={ruling === 'lined'}
            className={ruling === 'lined' ? 'is-active' : ''}
            onClick={() => onRulingChange('lined')}
            type="button"
          >
            <Rows3 aria-hidden="true" size={15} />
            <span>Lined</span>
          </button>
        </div>
      </div>
    </div>
  )
}

interface WidthControlProps {
  label: string
  onChange: (value: number) => void
  options: number[]
  value: number
}

function WidthControl({ label, onChange, options, value }: WidthControlProps) {
  const labels = ['Fine', 'Medium', 'Broad']
  return (
    <div className="width-control" aria-label={label} role="group">
      {options.map((option, index) => (
        <button
          aria-label={`${labels[index]} ${label.toLowerCase()}`}
          aria-pressed={value === option}
          className={value === option ? 'is-active' : ''}
          key={option}
          onClick={() => onChange(option)}
          title={labels[index]}
          type="button"
        >
          <span aria-hidden="true" style={{ height: Math.max(1, option) }} />
        </button>
      ))}
    </div>
  )
}
