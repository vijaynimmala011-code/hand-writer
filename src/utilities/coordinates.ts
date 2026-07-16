import {
  CANONICAL_PAGE_HEIGHT,
  CANONICAL_PAGE_WIDTH,
} from '../domain/models'

export interface Point2D {
  x: number
  y: number
}

export interface BrowserPoint {
  clientX: number
  clientY: number
}

export interface RectLike {
  left: number
  top: number
  width: number
  height: number
}

export interface PageSize {
  width: number
  height: number
}

export interface CoordinateOptions {
  clamp?: boolean
  pageSize?: PageSize
}

const DEFAULT_PAGE_SIZE: PageSize = {
  width: CANONICAL_PAGE_WIDTH,
  height: CANONICAL_PAGE_HEIGHT,
}

function assertPositiveFinite(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive finite number`)
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}

export function browserPointToPage(
  point: BrowserPoint,
  pageRect: RectLike,
  options: CoordinateOptions = {},
): Point2D {
  assertPositiveFinite(pageRect.width, 'pageRect.width')
  assertPositiveFinite(pageRect.height, 'pageRect.height')

  const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE
  assertPositiveFinite(pageSize.width, 'pageSize.width')
  assertPositiveFinite(pageSize.height, 'pageSize.height')

  const x = ((point.clientX - pageRect.left) / pageRect.width) * pageSize.width
  const y = ((point.clientY - pageRect.top) / pageRect.height) * pageSize.height

  if (options.clamp === false) {
    return { x, y }
  }

  return {
    x: clamp(x, 0, pageSize.width),
    y: clamp(y, 0, pageSize.height),
  }
}

export function pagePointToBrowser(
  point: Point2D,
  pageRect: RectLike,
  pageSize: PageSize = DEFAULT_PAGE_SIZE,
): Point2D {
  assertPositiveFinite(pageRect.width, 'pageRect.width')
  assertPositiveFinite(pageRect.height, 'pageRect.height')
  assertPositiveFinite(pageSize.width, 'pageSize.width')
  assertPositiveFinite(pageSize.height, 'pageSize.height')

  return {
    x: pageRect.left + (point.x / pageSize.width) * pageRect.width,
    y: pageRect.top + (point.y / pageSize.height) * pageRect.height,
  }
}

export function scaleBrowserDeltaToPage(
  delta: Point2D,
  pageRect: Pick<RectLike, 'width' | 'height'>,
  pageSize: PageSize = DEFAULT_PAGE_SIZE,
): Point2D {
  assertPositiveFinite(pageRect.width, 'pageRect.width')
  assertPositiveFinite(pageRect.height, 'pageRect.height')

  return {
    x: (delta.x / pageRect.width) * pageSize.width,
    y: (delta.y / pageRect.height) * pageSize.height,
  }
}
