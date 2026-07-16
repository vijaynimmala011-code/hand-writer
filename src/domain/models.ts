export const CANONICAL_PAGE_WIDTH = 816
export const CANONICAL_PAGE_HEIGHT = 1056
export const MAX_BOOK_TITLE_LENGTH = 120
export const CANONICAL_PAGE_SIZE = {
  width: CANONICAL_PAGE_WIDTH,
  height: CANONICAL_PAGE_HEIGHT,
} as const

export const PAPER_COLORS = ['white', 'pale-yellow'] as const
export type PaperColor = (typeof PAPER_COLORS)[number]

export const PAGE_RULINGS = ['blank', 'lined'] as const
export type PageRuling = (typeof PAGE_RULINGS)[number]
export type Ruling = PageRuling

export const FONT_FAMILIES = ['sans', 'serif', 'handwriting'] as const
export type FontFamily = (typeof FONT_FAMILIES)[number]

export const INK_COLORS = ['black', 'blue', 'red'] as const
export type InkColor = (typeof INK_COLORS)[number]
export type TextColor = InkColor

export const PEN_WIDTHS = [2, 4, 8] as const
export type PenWidth = (typeof PEN_WIDTHS)[number]

export const PENCIL_WIDTHS = [1, 2, 3] as const
export type PencilWidth = (typeof PENCIL_WIDTHS)[number]

export const PEN_OPACITY = 1 as const
export const PENCIL_OPACITY = 0.45 as const

export type FontWeight = 400 | 700
export type FontStyle = 'normal' | 'italic'
export type TextAlign = 'left'

export interface Book {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  lastOpenedPageId: string | null
  showPageNumbers: boolean
}

export interface TextBlock {
  id: string
  x: number
  y: number
  width: number
  height: number
  text: string
  fontFamily: FontFamily
  fontSize: number
  fontWeight: FontWeight
  fontStyle: FontStyle
  color: TextColor
  lineHeight: number
  textAlign: TextAlign
  zIndex: number
}

export interface StrokePoint {
  x: number
  y: number
  pressure: number
}

interface StrokeBase {
  id: string
  points: StrokePoint[]
  zIndex: number
}

export interface PenStroke extends StrokeBase {
  tool: 'pen'
  color: InkColor
  width: PenWidth
  opacity: typeof PEN_OPACITY
}

export interface PencilStroke extends StrokeBase {
  tool: 'pencil'
  color: 'black'
  width: PencilWidth
  opacity: typeof PENCIL_OPACITY
}

export type Stroke = PenStroke | PencilStroke

export interface Page {
  id: string
  bookId: string
  order: number
  paperColor: PaperColor
  ruling: PageRuling
  textBlocks: TextBlock[]
  strokes: Stroke[]
  createdAt: string
  updatedAt: string
}

export interface BookDocument {
  book: Book
  pages: Page[]
}

export interface CreateBookInput {
  id: string
  title: string
  timestamp: string
  firstPageId?: string | null
  showPageNumbers?: boolean
}

export interface CreatePageInput {
  id: string
  bookId: string
  order: number
  timestamp: string
  paperColor?: PaperColor
  ruling?: PageRuling
}

export type CreateTextBlockInput = Pick<TextBlock, 'id' | 'x' | 'y'> &
  Partial<Omit<TextBlock, 'id' | 'x' | 'y'>>

export type CreateStrokeInput =
  | {
      id: string
      tool: 'pen'
      points: readonly StrokePoint[]
      color?: InkColor
      width?: PenWidth
      zIndex?: number
    }
  | {
      id: string
      tool: 'pencil'
      points: readonly StrokePoint[]
      width?: PencilWidth
      zIndex?: number
    }

export const DEFAULT_PAGE_STYLE = {
  paperColor: 'white',
  ruling: 'blank',
} as const satisfies Pick<Page, 'paperColor' | 'ruling'>

export const DEFAULT_TEXT_STYLE = {
  width: 280,
  height: 44,
  text: '',
  fontFamily: 'sans',
  fontSize: 20,
  fontWeight: 400,
  fontStyle: 'normal',
  color: 'black',
  lineHeight: 1.4,
  textAlign: 'left',
  zIndex: 0,
} as const satisfies Omit<TextBlock, 'id' | 'x' | 'y'>

export const DEFAULT_PEN_STYLE = {
  tool: 'pen',
  color: 'black',
  width: 4,
  opacity: PEN_OPACITY,
} as const satisfies Pick<PenStroke, 'tool' | 'color' | 'width' | 'opacity'>

export const DEFAULT_PENCIL_STYLE = {
  tool: 'pencil',
  color: 'black',
  width: 2,
  opacity: PENCIL_OPACITY,
} as const satisfies Pick<PencilStroke, 'tool' | 'color' | 'width' | 'opacity'>

export function createBook(input: CreateBookInput): Book {
  const title = (input.title.trim() || 'Untitled book').slice(
    0,
    MAX_BOOK_TITLE_LENGTH,
  )

  return {
    id: input.id,
    title,
    createdAt: input.timestamp,
    updatedAt: input.timestamp,
    lastOpenedPageId: input.firstPageId ?? null,
    showPageNumbers: input.showPageNumbers ?? true,
  }
}

export function createPage(input: CreatePageInput): Page {
  return {
    id: input.id,
    bookId: input.bookId,
    order: input.order,
    paperColor: input.paperColor ?? DEFAULT_PAGE_STYLE.paperColor,
    ruling: input.ruling ?? DEFAULT_PAGE_STYLE.ruling,
    textBlocks: [],
    strokes: [],
    createdAt: input.timestamp,
    updatedAt: input.timestamp,
  }
}

export function createTextBlock(input: CreateTextBlockInput): TextBlock {
  const x = Math.min(Math.max(input.x, 0), CANONICAL_PAGE_WIDTH)
  const y = Math.min(Math.max(input.y, 0), CANONICAL_PAGE_HEIGHT)
  const requestedWidth = input.width ?? DEFAULT_TEXT_STYLE.width
  const availableWidth = Math.max(1, CANONICAL_PAGE_WIDTH - x)

  return {
    ...DEFAULT_TEXT_STYLE,
    ...input,
    x,
    y,
    width: Math.min(Math.max(requestedWidth, 1), availableWidth),
    height: Math.min(
      Math.max(input.height ?? DEFAULT_TEXT_STYLE.height, 1),
      Math.max(1, CANONICAL_PAGE_HEIGHT - y),
    ),
  }
}

export function createStroke(input: CreateStrokeInput): Stroke {
  const points = input.points.map((point) => ({ ...point }))

  if (input.tool === 'pencil') {
    return {
      id: input.id,
      tool: 'pencil',
      color: 'black',
      width: input.width ?? DEFAULT_PENCIL_STYLE.width,
      opacity: PENCIL_OPACITY,
      points,
      zIndex: input.zIndex ?? 0,
    }
  }

  return {
    id: input.id,
    tool: 'pen',
    color: input.color ?? DEFAULT_PEN_STYLE.color,
    width: input.width ?? DEFAULT_PEN_STYLE.width,
    opacity: PEN_OPACITY,
    points,
    zIndex: input.zIndex ?? 0,
  }
}
