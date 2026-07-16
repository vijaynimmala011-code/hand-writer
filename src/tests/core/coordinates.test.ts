import {
  browserPointToPage,
  pagePointToBrowser,
  scaleBrowserDeltaToPage,
} from '../../utilities'

describe('canonical page coordinate conversion', () => {
  it.each([
    { width: 408, height: 528 },
    { width: 816, height: 1056 },
    { width: 1224, height: 1584 },
  ])('maps the same visual position at a $width px page width', (size) => {
    const point = browserPointToPage(
      {
        clientX: 100 + size.width * 0.25,
        clientY: 50 + size.height * 0.75,
      },
      { left: 100, top: 50, ...size },
    )

    expect(point.x).toBeCloseTo(204)
    expect(point.y).toBeCloseTo(792)
  })

  it('clamps pointer positions to the canonical page by default', () => {
    expect(
      browserPointToPage(
        { clientX: -100, clientY: 2_000 },
        { left: 0, top: 0, width: 408, height: 528 },
      ),
    ).toEqual({ x: 0, y: 1056 })
  })

  it('can retain out-of-page coordinates for hit testing callers', () => {
    expect(
      browserPointToPage(
        { clientX: -10, clientY: 540 },
        { left: 0, top: 0, width: 408, height: 528 },
        { clamp: false },
      ),
    ).toEqual({ x: -20, y: 1080 })
  })

  it('round-trips page and browser positions and scales drag deltas', () => {
    const rect = { left: 30, top: 40, width: 612, height: 792 }
    const browserPoint = pagePointToBrowser({ x: 500, y: 700 }, rect)

    const roundTripped = browserPointToPage(
      { clientX: browserPoint.x, clientY: browserPoint.y },
      rect,
    )
    expect(roundTripped.x).toBeCloseTo(500)
    expect(roundTripped.y).toBeCloseTo(700)
    const scaledDelta = scaleBrowserDeltaToPage({ x: 61.2, y: 79.2 }, rect)
    expect(scaledDelta.x).toBeCloseTo(81.6)
    expect(scaledDelta.y).toBeCloseTo(105.6)
  })

  it('rejects a collapsed page rectangle', () => {
    expect(() =>
      browserPointToPage(
        { clientX: 10, clientY: 10 },
        { left: 0, top: 0, width: 0, height: 100 },
      ),
    ).toThrow('pageRect.width')
  })
})
