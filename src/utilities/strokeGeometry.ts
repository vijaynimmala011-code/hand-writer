import type { Stroke, StrokePoint } from '../domain/models'
import type { Point2D } from './coordinates'

export interface StrokeBounds {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export function normalizePressure(pressure: number | undefined): number {
  if (pressure === undefined || !Number.isFinite(pressure) || pressure <= 0) {
    return 0.5
  }

  return Math.min(pressure, 1)
}

export function distanceBetweenPoints(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y)
}

export function distancePointToSegment(
  point: Point2D,
  start: Point2D,
  end: Point2D,
): number {
  const segmentX = end.x - start.x
  const segmentY = end.y - start.y
  const squaredLength = segmentX * segmentX + segmentY * segmentY

  if (squaredLength === 0) {
    return distanceBetweenPoints(point, start)
  }

  const projection =
    ((point.x - start.x) * segmentX + (point.y - start.y) * segmentY) /
    squaredLength
  const t = Math.min(Math.max(projection, 0), 1)

  return distanceBetweenPoints(point, {
    x: start.x + t * segmentX,
    y: start.y + t * segmentY,
  })
}

export function strokePathLength(points: readonly StrokePoint[]): number {
  let length = 0

  for (let index = 1; index < points.length; index += 1) {
    const current = points[index]
    const previous = points[index - 1]
    if (current && previous) {
      length += distanceBetweenPoints(previous, current)
    }
  }

  return length
}

export function distanceToStroke(point: Point2D, stroke: Stroke): number {
  if (stroke.points.length === 0) {
    return Number.POSITIVE_INFINITY
  }

  if (stroke.points.length === 1) {
    return distanceBetweenPoints(point, stroke.points[0])
  }

  let shortestDistance = Number.POSITIVE_INFINITY

  for (let index = 1; index < stroke.points.length; index += 1) {
    const start = stroke.points[index - 1]
    const end = stroke.points[index]
    if (start && end) {
      shortestDistance = Math.min(
        shortestDistance,
        distancePointToSegment(point, start, end),
      )
    }
  }

  return shortestDistance
}

export function hitTestStroke(
  point: Point2D,
  stroke: Stroke,
  tolerance = 0,
): boolean {
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new RangeError('tolerance must be a non-negative finite number')
  }

  return distanceToStroke(point, stroke) <= stroke.width / 2 + tolerance
}

export function getStrokeBounds(stroke: Stroke): StrokeBounds | null {
  if (stroke.points.length === 0) {
    return null
  }

  const xs = stroke.points.map((point) => point.x)
  const ys = stroke.points.map((point) => point.y)
  const padding = stroke.width / 2
  const left = Math.min(...xs) - padding
  const top = Math.min(...ys) - padding
  const right = Math.max(...xs) + padding
  const bottom = Math.max(...ys) + padding

  return {
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
  }
}

export function isIntentionalStroke(
  points: readonly StrokePoint[],
  minimumPathLength = 2,
): boolean {
  if (points.length === 0) {
    return false
  }

  if (points.length === 1) {
    return points[0].pressure >= 0.35
  }

  return strokePathLength(points) >= minimumPathLength
}
