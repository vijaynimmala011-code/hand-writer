import {
  PEN_OPACITY,
  PENCIL_OPACITY,
  createStroke,
} from '../../domain'
import {
  createIdGenerator,
  distanceToStroke,
  getStrokeBounds,
  hitTestStroke,
  isIntentionalStroke,
  normalizePressure,
} from '../../utilities'

describe('pen and pencil constraints', () => {
  it('supports only opaque black/blue/red pen styles at fixed useful widths', () => {
    const pen = createStroke({
      id: 'pen-1',
      tool: 'pen',
      color: 'red',
      width: 8,
      points: [{ x: 10, y: 20, pressure: 0.7 }],
    })

    expect(pen).toMatchObject({
      tool: 'pen',
      color: 'red',
      width: 8,
      opacity: PEN_OPACITY,
    })
  })

  it('always creates a thinner, translucent black pencil stroke', () => {
    const pencil = createStroke({
      id: 'pencil-1',
      tool: 'pencil',
      width: 3,
      points: [{ x: 10, y: 20, pressure: 0.4 }],
    })

    expect(pencil).toMatchObject({
      tool: 'pencil',
      color: 'black',
      width: 3,
      opacity: PENCIL_OPACITY,
    })
    expect(pencil.opacity).toBeLessThan(PEN_OPACITY)
  })

  it('normalizes missing mouse pressure and preserves stylus pressure', () => {
    expect(normalizePressure(undefined)).toBe(0.5)
    expect(normalizePressure(0)).toBe(0.5)
    expect(normalizePressure(0.72)).toBe(0.72)
    expect(normalizePressure(2)).toBe(1)
  })
})

describe('stroke geometry and stable IDs', () => {
  const stroke = createStroke({
    id: 'pen-1',
    tool: 'pen',
    width: 4,
    points: [
      { x: 10, y: 10, pressure: 0.5 },
      { x: 110, y: 10, pressure: 0.5 },
    ],
  })

  it('hit-tests the full line width plus an eraser tolerance', () => {
    expect(distanceToStroke({ x: 60, y: 11 }, stroke)).toBe(1)
    expect(hitTestStroke({ x: 60, y: 12 }, stroke)).toBe(true)
    expect(hitTestStroke({ x: 60, y: 17 }, stroke)).toBe(false)
    expect(hitTestStroke({ x: 60, y: 17 }, stroke, 5)).toBe(true)
    expect(getStrokeBounds(stroke)).toEqual({
      left: 8,
      top: 8,
      right: 112,
      bottom: 12,
      width: 104,
      height: 4,
    })
  })

  it('distinguishes accidental taps while retaining pressure dots', () => {
    expect(isIntentionalStroke([])).toBe(false)
    expect(isIntentionalStroke([{ x: 1, y: 1, pressure: 0.1 }])).toBe(false)
    expect(isIntentionalStroke([{ x: 1, y: 1, pressure: 0.8 }])).toBe(true)
  })

  it('creates prefixed, collision-resistant stable IDs', () => {
    let sequence = 0
    const generateId = createIdGenerator(() => `uuid-${++sequence}`)

    expect(generateId('page')).toBe('page_uuid-1')
    expect(generateId('page')).toBe('page_uuid-2')
    expect(generateId('stroke')).toBe('stroke_uuid-3')
  })
})
