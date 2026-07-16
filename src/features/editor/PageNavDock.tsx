import { ChevronLeft, ChevronRight, FileDown, FilePlus2, Trash2 } from 'lucide-react'

interface PageNavDockProps {
  canDelete: boolean
  canGoNext: boolean
  canGoPrevious: boolean
  currentPage: number
  onDelete: () => void
  onInsertAfter: () => void
  onInsertBefore: () => void
  onNext: () => void
  onPrevious: () => void
  totalPages: number
}

export function PageNavDock({
  canDelete,
  canGoNext,
  canGoPrevious,
  currentPage,
  onDelete,
  onInsertAfter,
  onInsertBefore,
  onNext,
  onPrevious,
  totalPages,
}: PageNavDockProps) {
  return (
    <nav aria-label="Page navigation" className="page-nav-dock">
      <button aria-label="Previous page" disabled={!canGoPrevious} onClick={onPrevious} title="Previous page" type="button">
        <ChevronLeft aria-hidden="true" size={19} />
      </button>
      <button aria-label="Insert page before" className="page-nav-dock__insert" onClick={onInsertBefore} type="button">
        <FileDown aria-hidden="true" size={17} /> <span>Insert before</span>
      </button>
      <output aria-label={`Page ${currentPage} of ${totalPages}`} className="page-nav-dock__count">
        <span>Page </span><strong>{currentPage}</strong><span> of {totalPages}</span>
      </output>
      <button aria-label="Insert page after" className="page-nav-dock__insert" onClick={onInsertAfter} type="button">
        <FilePlus2 aria-hidden="true" size={17} /> <span>Insert after</span>
      </button>
      <button aria-label="Next page" disabled={!canGoNext} onClick={onNext} title="Next page" type="button">
        <ChevronRight aria-hidden="true" size={19} />
      </button>
      <span aria-hidden="true" className="page-nav-dock__separator" />
      <button aria-label="Delete current page" disabled={!canDelete} onClick={onDelete} title="Delete current page" type="button">
        <Trash2 aria-hidden="true" size={17} />
      </button>
    </nav>
  )
}
