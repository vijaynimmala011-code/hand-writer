import { createSaveCoordinator } from '../../stores/saveCoordinator'

describe('save coordinator', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('debounces and persists only the latest waiting snapshot', async () => {
    vi.useFakeTimers()
    const persist = vi.fn().mockResolvedValue(undefined)
    const coordinator = createSaveCoordinator<number>({ debounceMs: 100, persist })

    coordinator.schedule(1)
    coordinator.schedule(2)
    coordinator.schedule(3)
    await vi.advanceTimersByTimeAsync(100)

    expect(persist).toHaveBeenCalledTimes(1)
    expect(persist).toHaveBeenCalledWith(3)
    expect(coordinator.getState()).toEqual({ error: null, status: 'saved' })
    coordinator.destroy()
  })

  it('retains the latest failed snapshot for retry', async () => {
    const persist = vi
      .fn<(snapshot: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error('disk unavailable'))
      .mockResolvedValueOnce(undefined)
    const coordinator = createSaveCoordinator<string>({ debounceMs: 0, persist })

    coordinator.schedule('latest document')
    const failedState = await coordinator.flush()
    expect(failedState.status).toBe('error')
    expect(failedState.error?.message).toBe('disk unavailable')

    const recoveredState = await coordinator.retry()
    expect(recoveredState).toEqual({ error: null, status: 'saved' })
    expect(persist).toHaveBeenLastCalledWith('latest document')
    coordinator.destroy()
  })

  it('serializes a newer save behind a write already in progress', async () => {
    let releaseFirstSave: () => void = () => undefined
    const firstSave = new Promise<void>((resolve) => {
      releaseFirstSave = resolve
    })
    const persist = vi
      .fn<(snapshot: number) => Promise<void>>()
      .mockReturnValueOnce(firstSave)
      .mockResolvedValueOnce(undefined)
    const coordinator = createSaveCoordinator<number>({ debounceMs: 0, persist })

    coordinator.schedule(1)
    const flushing = coordinator.flush()
    await Promise.resolve()
    coordinator.schedule(2)
    releaseFirstSave()
    await flushing

    expect(persist.mock.calls).toEqual([[1], [2]])
    expect(coordinator.getState().status).toBe('saved')
    coordinator.destroy()
  })
})
