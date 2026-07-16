import { ChevronLeft, ChevronRight, FilePlus2, GripVertical, MoreHorizontal, Trash2, X } from 'lucide-react'
import type { PageUi } from './editorUiTypes'

interface PageSidebarProps {
  activePageId: string
  onClose: () => void
  onDelete: (pageId: string) => void
  onInsertAfter: () => void
  onMoveEarlier: (pageId: string) => void
  onMoveLater: (pageId: string) => void
  onSelect: (pageId: string) => void
  open: boolean
  pages: PageUi[]
}

export function PageSidebar({
  activePageId,
  onClose,
  onDelete,
  onInsertAfter,
  onMoveEarlier,
  onMoveLater,
  onSelect,
  open,
  pages,
}: PageSidebarProps) {
  const orderedPages = [...pages].sort((a, b) => a.order - b.order)

  return (
    <aside
      aria-label="Page thumbnails"
      className={`page-sidebar ${open ? 'is-open' : ''}`}
      id="page-sidebar"
    >
      <div className="page-sidebar__header">
        <div>
          <p className="eyebrow">Notebook</p>
          <h2>Pages <span>{pages.length}</span></h2>
        </div>
        <button
          aria-label="Close pages sidebar"
          className="icon-button page-sidebar__close"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" size={18} />
        </button>
      </div>

      <button className="sidebar-add-button" onClick={onInsertAfter} type="button">
        <FilePlus2 aria-hidden="true" size={17} />
        Add page after
      </button>

      <ol className="page-list">
        {orderedPages.map((page, index) => {
          const isActive = page.id === activePageId
          return (
            <li className={`page-list__item ${isActive ? 'is-active' : ''}`} key={page.id}>
              <button
                aria-current={isActive ? 'page' : undefined}
                aria-label={`Open page ${index + 1}${isActive ? ', current page' : ''}`}
                className="page-thumbnail-button"
                onClick={() => onSelect(page.id)}
                type="button"
              >
                <PageThumbnail page={page} />
              </button>
              <div className="page-list__meta">
                <span className="page-list__drag" title="Use page menu to move">
                  <GripVertical aria-hidden="true" size={15} />
                </span>
                <span>Page {index + 1}</span>
                {isActive ? <span className="sr-only">Current page</span> : null}
                <details className="page-menu">
                  <summary aria-label={`Page ${index + 1} menu`} title={`Page ${index + 1} menu`}>
                    <MoreHorizontal aria-hidden="true" size={17} />
                  </summary>
                  <div className="menu-popover menu-popover--left">
                    <button
                      disabled={index === 0}
                      onClick={() => onMoveEarlier(page.id)}
                      type="button"
                    >
                      <ChevronLeft aria-hidden="true" size={16} /> Move earlier
                    </button>
                    <button
                      disabled={index === orderedPages.length - 1}
                      onClick={() => onMoveLater(page.id)}
                      type="button"
                    >
                      <ChevronRight aria-hidden="true" size={16} /> Move later
                    </button>
                    <button
                      className="danger-action"
                      disabled={orderedPages.length === 1}
                      onClick={() => onDelete(page.id)}
                      type="button"
                    >
                      <Trash2 aria-hidden="true" size={16} /> Delete page
                    </button>
                  </div>
                </details>
              </div>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}

function PageThumbnail({ page }: { page: PageUi }) {
  return (
    <div
      aria-hidden="true"
      className={`page-thumbnail page-thumbnail--${page.paperColor} page-thumbnail--${page.ruling}`}
    >
      <div className="page-thumbnail__text">
        {page.textBlocks.slice(0, 12).map((block) => (
          <span
            key={block.id}
            style={{
              color: block.color,
              fontFamily: familyToCss(block.fontFamily),
              fontStyle: block.fontStyle,
              fontWeight: block.fontWeight,
              left: `${(block.x / 816) * 100}%`,
              maxWidth: `${(block.width / 816) * 100}%`,
              top: `${(block.y / 1056) * 100}%`,
            }}
          >
            {block.text.slice(0, 34)}
          </span>
        ))}
      </div>
      <svg className="page-thumbnail__ink" viewBox="0 0 816 1056">
        {page.strokes.slice(0, 80).map((stroke) => (
          <polyline
            fill="none"
            key={stroke.id}
            opacity={stroke.opacity}
            points={stroke.points.map((point) => `${point.x},${point.y}`).join(' ')}
            stroke={stroke.color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={stroke.width}
          />
        ))}
      </svg>
    </div>
  )
}

function familyToCss(family: string) {
  if (family === 'serif') return 'Georgia, serif'
  if (family === 'handwriting') return 'Caveat, cursive'
  return 'Inter, ui-sans-serif, system-ui, sans-serif'
}
