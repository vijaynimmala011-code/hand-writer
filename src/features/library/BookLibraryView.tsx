import {
  BookOpen,
  BookPlus,
  Check,
  Ellipsis,
  HardDrive,
  Library,
  LoaderCircle,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Dialog } from '../../components/Dialog'
import type { BookUi } from '../editor/editorUiTypes'

interface BookLibraryViewProps {
  books: BookUi[]
  error: string | null
  loading: boolean
  notice: string | null
  onCreate: (title: string) => Promise<void>
  onDelete: (bookId: string) => Promise<void>
  onImport: (file: File) => Promise<void>
  onOpen: (bookId: string) => void
  onRename: (bookId: string, title: string) => Promise<void>
}

type DialogState =
  | { type: 'create' }
  | { book: BookUi; type: 'rename' }
  | { book: BookUi; type: 'delete' }
  | null

export function BookLibraryView({
  books,
  error,
  loading,
  notice,
  onCreate,
  onDelete,
  onImport,
  onOpen,
  onRename,
}: BookLibraryViewProps) {
  const [dialog, setDialog] = useState<DialogState>(null)
  const [title, setTitle] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const orderedBooks = [...books].sort(
    (left, right) => dateValue(right.updatedAt) - dateValue(left.updatedAt),
  )

  const openCreate = () => {
    setTitle('')
    setDialog({ type: 'create' })
  }

  const openRename = (book: BookUi) => {
    setTitle(book.title)
    setDialog({ book, type: 'rename' })
  }

  const submitTitle = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextTitle = title.trim()
    if (!nextTitle || submitting || !dialog || dialog.type === 'delete') return
    setSubmitting(true)
    try {
      if (dialog.type === 'create') await onCreate(nextTitle)
      else await onRename(dialog.book.id, nextTitle)
      setDialog(null)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="library-screen">
      <header className="library-header">
        <a aria-label="Paperleaf library" className="brand" href="#/">
          <span className="brand__mark" aria-hidden="true"><BookOpen size={21} /></span>
          <span>Paperleaf</span>
        </a>
        <div className="library-header__actions">
          <input
            accept="application/json,.json"
            className="sr-only"
            onChange={async (event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) await onImport(file)
            }}
            ref={fileInputRef}
            type="file"
          />
          <button
            className="button button--secondary"
            onClick={() => fileInputRef.current?.click()}
            type="button"
          >
            <Upload aria-hidden="true" size={17} />
            <span>Import backup</span>
          </button>
          <button className="button button--primary" onClick={openCreate} type="button">
            <BookPlus aria-hidden="true" size={17} />
            New book
          </button>
        </div>
      </header>

      <section className="library-content" aria-labelledby="library-title">
        <div className="library-intro">
          <div>
            <p className="eyebrow">Your quiet writing space</p>
            <h1 id="library-title">Your books</h1>
            <p>Open a notebook and pick up exactly where you left off.</p>
          </div>
          {books.length > 0 ? (
            <button className="button button--primary library-intro__create" onClick={openCreate} type="button">
              <BookPlus aria-hidden="true" size={17} /> New book
            </button>
          ) : null}
        </div>

        {error ? (
          <div className="notice notice--error" role="alert">
            <strong>We couldn’t reach your local library.</strong>
            <span>{error}</span>
          </div>
        ) : null}
        {notice ? (
          <div className="notice notice--success" role="status">
            <Check aria-hidden="true" size={17} /> {notice}
          </div>
        ) : null}

        {loading ? (
          <div className="library-loading" role="status">
            <LoaderCircle aria-hidden="true" className="spin" size={22} />
            Opening your local shelf…
          </div>
        ) : null}

        {!loading && orderedBooks.length === 0 ? (
          <div className="library-empty">
            <div aria-hidden="true" className="empty-notebooks">
              <span /> <span /> <span />
            </div>
            <p className="eyebrow">A fresh page</p>
            <h2>Your shelf is ready.</h2>
            <p>Create a book for notes, sketches, or anything in between.</p>
            <button className="button button--primary button--large" onClick={openCreate} type="button">
              <BookPlus aria-hidden="true" size={18} /> Create your first book
            </button>
          </div>
        ) : null}

        {!loading && orderedBooks.length > 0 ? (
          <div className="book-grid">
            {orderedBooks.map((book, index) => (
              <article className="book-card" key={book.id}>
                <button
                  aria-label={`Open ${book.title}`}
                  className={`book-cover book-cover--${coverTone(book.id, index)}`}
                  onClick={() => onOpen(book.id)}
                  type="button"
                >
                  <span aria-hidden="true" className="book-cover__binding" />
                  <span className="book-cover__label">
                    <small>Notebook</small>
                    <strong>{book.title}</strong>
                    <span>{book.pageCount} {book.pageCount === 1 ? 'page' : 'pages'}</span>
                  </span>
                </button>
                <div className="book-card__footer">
                  <div>
                    <h2>{book.title}</h2>
                    <p>Edited {formatEditedDate(book.updatedAt)}</p>
                  </div>
                  <details className="book-menu">
                    <summary aria-label={`${book.title} menu`} title={`${book.title} menu`}>
                      <Ellipsis aria-hidden="true" size={19} />
                    </summary>
                    <div className="menu-popover">
                      <button onClick={() => openRename(book)} type="button">
                        <Pencil aria-hidden="true" size={16} /> Rename
                      </button>
                      <button
                        className="danger-action"
                        onClick={() => setDialog({ book, type: 'delete' })}
                        type="button"
                      >
                        <Trash2 aria-hidden="true" size={16} /> Delete
                      </button>
                    </div>
                  </details>
                </div>
              </article>
            ))}
          </div>
        ) : null}

        <footer className="local-storage-note">
          <HardDrive aria-hidden="true" size={18} />
          <p><strong>Saved on this device.</strong> Clearing browser storage removes local books. Export backups regularly.</p>
        </footer>
      </section>

      <Dialog
        description={dialog?.type === 'create' ? 'Every new book begins with one blank page.' : undefined}
        footer={dialog?.type !== 'delete' ? (
          <>
            <button className="button button--ghost" onClick={() => setDialog(null)} type="button">Cancel</button>
            <button className="button button--primary" disabled={!title.trim() || submitting} type="submit">
              {submitting ? 'Working…' : dialog?.type === 'create' ? 'Create book' : 'Save title'}
            </button>
          </>
        ) : undefined}
        onClose={() => setDialog(null)}
        onSubmit={submitTitle}
        open={dialog?.type === 'create' || dialog?.type === 'rename'}
        title={dialog?.type === 'rename' ? 'Rename book' : 'Create a new book'}
      >
        <label className="form-field">
          <span>Book title</span>
          <input
            autoFocus
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="My Journal"
            required
            value={title}
          />
        </label>
      </Dialog>

      <Dialog
        description={dialog?.type === 'delete' ? `All pages in “${dialog.book.title}” will be removed from this device.` : undefined}
        footer={dialog?.type === 'delete' ? (
          <>
            <button className="button button--ghost" onClick={() => setDialog(null)} type="button">Keep book</button>
            <button
              className="button button--danger"
              disabled={submitting}
              onClick={async () => {
                if (dialog.type !== 'delete') return
                setSubmitting(true)
                try {
                  await onDelete(dialog.book.id)
                  setDialog(null)
                } finally {
                  setSubmitting(false)
                }
              }}
              type="button"
            >
              <Trash2 aria-hidden="true" size={16} /> Delete book
            </button>
          </>
        ) : undefined}
        onClose={() => setDialog(null)}
        open={dialog?.type === 'delete'}
        title="Delete this book?"
      >
        <div className="dialog-warning"><Library aria-hidden="true" size={20} /> This action cannot be undone.</div>
      </Dialog>
    </main>
  )
}

function dateValue(value: BookUi['updatedAt']) {
  return new Date(value).getTime()
}

function formatEditedDate(value: BookUi['updatedAt']) {
  const date = new Date(value)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const days = Math.round((today.getTime() - target.getTime()) / 86_400_000)
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  return new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  }).format(date)
}

function coverTone(id: string, index: number) {
  const total = [...id].reduce((sum, character) => sum + character.charCodeAt(0), index)
  return (total % 5) + 1
}
