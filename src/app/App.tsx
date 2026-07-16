import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppErrorBoundary } from '../components/AppErrorBoundary'
import { BookEditor } from '../features/editor/BookEditor'
import { BookLibrary } from '../features/library/BookLibrary'
import { attachEditorPersistenceLifecycle } from '../stores'

export default function App() {
  useEffect(() => attachEditorPersistenceLifecycle(), [])

  return (
    <AppErrorBoundary>
      <Routes>
        <Route path="/" element={<BookLibrary />} />
        <Route path="/book/:bookId" element={<BookEditor />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppErrorBoundary>
  )
}
