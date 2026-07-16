export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface SaveState {
  error: Error | null
  status: SaveStatus
}

export interface SaveCoordinator<TSnapshot> {
  destroy: () => void
  flush: () => Promise<SaveState>
  getState: () => SaveState
  retry: () => Promise<SaveState>
  schedule: (snapshot: TSnapshot) => void
  subscribe: (listener: (state: SaveState) => void) => () => void
}

interface SaveCoordinatorOptions<TSnapshot> {
  debounceMs?: number
  persist: (snapshot: TSnapshot) => Promise<void>
}

const DEFAULT_DEBOUNCE_MS = 300

/**
 * Creates a single-writer persistence queue.
 *
 * Calls made while a write is running are coalesced to the newest snapshot. A
 * failed write deliberately leaves the newest revision pending so retry never
 * falls back to an older document snapshot.
 */
export function createSaveCoordinator<TSnapshot>({
  debounceMs = DEFAULT_DEBOUNCE_MS,
  persist,
}: SaveCoordinatorOptions<TSnapshot>): SaveCoordinator<TSnapshot> {
  let destroyed = false
  let latestRevision = 0
  let savedRevision = 0
  let latestSnapshot: TSnapshot | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let drainPromise: Promise<SaveState> | null = null
  let state: SaveState = { error: null, status: 'idle' }
  const listeners = new Set<(nextState: SaveState) => void>()

  const publish = (nextState: SaveState) => {
    state = nextState
    listeners.forEach((listener) => listener(state))
  }

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const drain = async (): Promise<SaveState> => {
    if (destroyed) return state

    while (savedRevision < latestRevision && latestSnapshot !== null) {
      const revisionToSave = latestRevision
      const snapshotToSave = latestSnapshot
      publish({ error: null, status: 'saving' })

      try {
        await persist(snapshotToSave)
      } catch (cause) {
        const error = cause instanceof Error ? cause : new Error(String(cause))
        publish({ error, status: 'error' })
        return state
      }

      savedRevision = revisionToSave
    }

    if (!destroyed) publish({ error: null, status: 'saved' })
    return state
  }

  const ensureDrain = (): Promise<SaveState> => {
    if (drainPromise !== null) return drainPromise

    drainPromise = drain().finally(() => {
      drainPromise = null
    })
    return drainPromise
  }

  const startDebounce = () => {
    clearTimer()
    timer = setTimeout(() => {
      timer = null
      void ensureDrain()
    }, Math.max(0, debounceMs))
  }

  return {
    destroy: () => {
      destroyed = true
      clearTimer()
      listeners.clear()
    },
    flush: async () => {
      clearTimer()
      return ensureDrain()
    },
    getState: () => state,
    retry: async () => {
      if (destroyed) return state
      publish({ error: null, status: 'saving' })
      clearTimer()
      return ensureDrain()
    },
    schedule: (snapshot) => {
      if (destroyed) return
      latestSnapshot = snapshot
      latestRevision += 1
      publish({ error: null, status: 'saving' })
      startDebounce()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}
