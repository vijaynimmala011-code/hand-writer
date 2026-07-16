import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createBookDocument, renameBook, type Book } from '../../domain'
import {
  deleteBook,
  importBookBackupAsNew,
  listBooks,
  loadBookDocument,
  saveBook,
  saveBookDocument,
} from '../../db'
import { createStableId } from '../../utilities'
import type { BookUi } from '../editor/editorUiTypes'
import { BookLibraryView } from './BookLibraryView'

export function BookLibrary() {
  const navigate = useNavigate()
  const [books, setBooks] = useState<Book[]>([])
  const [pageCounts, setPageCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const nextBooks = await listBooks()
      const counts = await Promise.all(
        nextBooks.map(async (book) => {
          const document = await loadBookDocument(book.id)
          return [book.id, document?.pages.length ?? 0] as const
        }),
      )
      setBooks(nextBooks)
      setPageCounts(Object.fromEntries(counts))
    } catch (cause) {
      setError(messageFrom(cause, 'Your locally saved books could not be loaded.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void loadLibrary()
      .then(({ counts, nextBooks }) => {
        if (cancelled) return
        setBooks(nextBooks)
        setPageCounts(counts)
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(messageFrom(cause, 'Your locally saved books could not be loaded.'))
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    void navigator.storage?.persist?.().catch(() => false)
    return () => {
      cancelled = true
    }
  }, [])

  const viewBooks = useMemo<BookUi[]>(
    () => books.map((book) => ({
      id: book.id,
      lastOpenedPageId: book.lastOpenedPageId ?? undefined,
      pageCount: pageCounts[book.id] ?? 0,
      showPageNumbers: book.showPageNumbers,
      title: book.title,
      updatedAt: book.updatedAt,
    })),
    [books, pageCounts],
  )

  return (
    <BookLibraryView
      books={viewBooks}
      error={error}
      loading={loading}
      notice={notice}
      onCreate={async (title) => {
        setError(null)
        const timestamp = new Date().toISOString()
        const document = createBookDocument({
          bookId: createStableId('book'),
          pageId: createStableId('page'),
          timestamp,
          title,
        })
        try {
          await saveBookDocument(document)
          void navigate(`/book/${document.book.id}`)
        } catch (cause) {
          setError(messageFrom(cause, 'The book could not be created.'))
        }
      }}
      onDelete={async (bookId) => {
        setError(null)
        try {
          await deleteBook(bookId)
          setNotice('Book deleted from this device.')
          await refresh()
        } catch (cause) {
          setError(messageFrom(cause, 'The book could not be deleted.'))
        }
      }}
      onImport={async (file) => {
        setError(null)
        setNotice(null)
        try {
          const document = importBookBackupAsNew(await file.text())
          await saveBookDocument(document)
          setNotice(`“${document.book.title}” was imported as a new book.`)
          await refresh()
        } catch (cause) {
          setError(messageFrom(cause, 'The selected file is not a supported book backup.'))
        }
      }}
      onOpen={(bookId) => void navigate(`/book/${bookId}`)}
      onRename={async (bookId, title) => {
        const book = books.find((candidate) => candidate.id === bookId)
        if (!book) return
        const renamed = renameBook(book, title, new Date().toISOString())
        setError(null)
        try {
          await saveBook(renamed)
          setBooks((current) => current.map((candidate) =>
            candidate.id === bookId ? renamed : candidate,
          ))
          setNotice('Book title updated.')
        } catch (cause) {
          setError(messageFrom(cause, 'The title could not be saved.'))
        }
      }}
    />
  )
}

async function loadLibrary() {
  const nextBooks = await listBooks()
  const countEntries = await Promise.all(
    nextBooks.map(async (book) => {
      const document = await loadBookDocument(book.id)
      return [book.id, document?.pages.length ?? 0] as const
    }),
  )
  return { counts: Object.fromEntries(countEntries), nextBooks }
}

function messageFrom(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.message ? cause.message : fallback
}
