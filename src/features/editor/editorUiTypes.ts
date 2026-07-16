import {
  CANONICAL_PAGE_HEIGHT,
  CANONICAL_PAGE_WIDTH,
} from '../../domain'

export const PAGE_WIDTH = CANONICAL_PAGE_WIDTH
export const PAGE_HEIGHT = CANONICAL_PAGE_HEIGHT

export type ToolMode = 'select' | 'text' | 'pen' | 'pencil' | 'eraser'
export type PaperColor = 'white' | 'pale-yellow'
export type PageRuling = 'blank' | 'lined'
export type TextFamily = 'sans' | 'serif' | 'handwriting'
export type InkColor = 'black' | 'blue' | 'red'
export type StrokeKind = 'pen' | 'pencil'

export interface PointUi {
  pressure: number
  x: number
  y: number
}

export interface TextBlockUi {
  color: string
  fontFamily: TextFamily
  fontSize: number
  fontStyle: 'normal' | 'italic'
  fontWeight: 400 | 700
  height: number
  id: string
  lineHeight: number
  text: string
  width: number
  x: number
  y: number
  zIndex: number
}

export interface StrokeUi {
  color: string
  id: string
  kind: StrokeKind
  opacity: number
  points: PointUi[]
  width: number
}

export interface PageUi {
  id: string
  order: number
  paperColor: PaperColor
  ruling: PageRuling
  strokes: StrokeUi[]
  textBlocks: TextBlockUi[]
}

export interface TextSettingsUi {
  color: string
  fontFamily: TextFamily
  fontSize: number
  fontStyle: 'normal' | 'italic'
  fontWeight: 400 | 700
  lineHeight: number
}

export interface DrawingSettingsUi {
  color: InkColor
  penWidth: number
  pencilWidth: number
}

export interface BookUi {
  id: string
  lastOpenedPageId?: string
  pageCount: number
  showPageNumbers: boolean
  title: string
  updatedAt: string | number | Date
}

export const DEFAULT_TEXT_SETTINGS: TextSettingsUi = {
  color: '#282521',
  fontFamily: 'sans',
  fontSize: 20,
  fontStyle: 'normal',
  fontWeight: 400,
  lineHeight: 1.35,
}

export const DEFAULT_DRAWING_SETTINGS: DrawingSettingsUi = {
  color: 'black',
  penWidth: 4,
  pencilWidth: 2,
}
