import { z } from 'zod'
import {
  CANONICAL_PAGE_HEIGHT,
  CANONICAL_PAGE_WIDTH,
  FONT_FAMILIES,
  INK_COLORS,
  MAX_BOOK_TITLE_LENGTH,
  PAGE_RULINGS,
  PAPER_COLORS,
  PENCIL_OPACITY,
  type Book,
  type BookDocument,
  type Page,
  type Stroke,
  type TextBlock,
} from '../domain/models'
import { createStableId, type IdGenerator } from '../utilities/ids'

export const BOOK_BACKUP_FORMAT = 'hand-writer-book'
export const BOOK_BACKUP_VERSION = 1

const idSchema = z.string().trim().min(1).max(256)
const timestampSchema = z.string().refine(
  (value) => !Number.isNaN(Date.parse(value)),
  'Expected an ISO-compatible timestamp',
)
const pageXSchema = z.number().finite().min(0).max(CANONICAL_PAGE_WIDTH)
const pageYSchema = z.number().finite().min(0).max(CANONICAL_PAGE_HEIGHT)

export const textBlockSchema = z.strictObject({
  id: idSchema,
  x: pageXSchema,
  y: pageYSchema,
  width: z.number().finite().positive().max(CANONICAL_PAGE_WIDTH),
  height: z.number().finite().positive().max(CANONICAL_PAGE_HEIGHT),
  text: z.string().max(1_000_000),
  fontFamily: z.enum(FONT_FAMILIES),
  fontSize: z.number().finite().min(6).max(256),
  fontWeight: z.union([z.literal(400), z.literal(700)]),
  fontStyle: z.union([z.literal('normal'), z.literal('italic')]),
  color: z.enum(INK_COLORS),
  lineHeight: z.number().finite().min(0.5).max(4),
  textAlign: z.literal('left'),
  zIndex: z.number().int().nonnegative(),
}).superRefine((block, context) => {
  if (block.x + block.width > CANONICAL_PAGE_WIDTH) {
    context.addIssue({
      code: 'custom',
      message: 'Text block must fit within the page width',
      path: ['width'],
    })
  }
  if (block.y + block.height > CANONICAL_PAGE_HEIGHT) {
    context.addIssue({
      code: 'custom',
      message: 'Text block must fit within the page height',
      path: ['height'],
    })
  }
})

export const strokePointSchema = z.strictObject({
  x: pageXSchema,
  y: pageYSchema,
  pressure: z.number().finite().min(0).max(1),
})

const strokeBaseSchema = z.strictObject({
  id: idSchema,
  points: z.array(strokePointSchema).min(1).max(200_000),
  zIndex: z.number().int().nonnegative(),
})

export const penStrokeSchema = strokeBaseSchema.extend({
  tool: z.literal('pen'),
  color: z.enum(INK_COLORS),
  width: z.union([z.literal(2), z.literal(4), z.literal(8)]),
  opacity: z.literal(1),
})

export const pencilStrokeSchema = strokeBaseSchema.extend({
  tool: z.literal('pencil'),
  color: z.literal('black'),
  width: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  opacity: z.literal(PENCIL_OPACITY),
})

export const strokeSchema = z.discriminatedUnion('tool', [
  penStrokeSchema,
  pencilStrokeSchema,
])

export const pageSchema = z.strictObject({
  id: idSchema,
  bookId: idSchema,
  order: z.number().int().nonnegative(),
  paperColor: z.enum(PAPER_COLORS),
  ruling: z.enum(PAGE_RULINGS),
  textBlocks: z.array(textBlockSchema).max(10_000),
  strokes: z.array(strokeSchema).max(10_000),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
})

export const bookSchema = z.strictObject({
  id: idSchema,
  title: z.string().trim().min(1).max(MAX_BOOK_TITLE_LENGTH),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  lastOpenedPageId: idSchema.nullable(),
  showPageNumbers: z.boolean(),
})

export interface BookBackupV1 {
  format: typeof BOOK_BACKUP_FORMAT
  version: typeof BOOK_BACKUP_VERSION
  exportedAt: string
  book: Book
  pages: Page[]
}

export const bookBackupSchema = z
  .strictObject({
    format: z.literal(BOOK_BACKUP_FORMAT),
    version: z.literal(BOOK_BACKUP_VERSION),
    exportedAt: timestampSchema,
    book: bookSchema,
    pages: z.array(pageSchema).min(1).max(2_000),
  })
  .superRefine((backup, context) => {
    const pageIds = new Set<string>()
    const contentIds = new Set<string>()
    const orders = new Set<number>()

    backup.pages.forEach((page, pageIndex) => {
      if (page.bookId !== backup.book.id) {
        context.addIssue({
          code: 'custom',
          message: 'Page bookId must match the exported book ID',
          path: ['pages', pageIndex, 'bookId'],
        })
      }
      if (pageIds.has(page.id)) {
        context.addIssue({
          code: 'custom',
          message: 'Page IDs must be unique',
          path: ['pages', pageIndex, 'id'],
        })
      }
      if (orders.has(page.order)) {
        context.addIssue({
          code: 'custom',
          message: 'Page order values must be unique',
          path: ['pages', pageIndex, 'order'],
        })
      }
      pageIds.add(page.id)
      orders.add(page.order)

      const pageContent: Array<TextBlock | Stroke> = [
        ...page.textBlocks,
        ...page.strokes,
      ]
      pageContent.forEach((content) => {
        if (contentIds.has(content.id)) {
          context.addIssue({
            code: 'custom',
            message: 'Text block and stroke IDs must be unique',
            path: ['pages', pageIndex],
          })
        }
        contentIds.add(content.id)
      })
    })

    const contiguousOrders = [...orders].sort((left, right) => left - right)
    if (contiguousOrders.some((order, index) => order !== index)) {
      context.addIssue({
        code: 'custom',
        message: 'Page order values must be contiguous and zero-based',
        path: ['pages'],
      })
    }

    if (
      backup.book.lastOpenedPageId !== null &&
      !pageIds.has(backup.book.lastOpenedPageId)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'lastOpenedPageId must reference an exported page',
        path: ['book', 'lastOpenedPageId'],
      })
    }
  })

export class BackupValidationError extends Error {
  readonly issues: readonly string[]

  constructor(message: string, issues: readonly string[] = []) {
    super(message)
    this.name = 'BackupValidationError'
    this.issues = issues
  }
}

function validationIssueMessage(
  issue: z.core.$ZodIssue,
): string {
  const path = issue.path.length > 0 ? issue.path.join('.') : 'backup'
  return `${path}: ${issue.message}`
}

export function parseBookBackup(input: unknown): BookBackupV1 {
  let value: unknown = input

  if (typeof input === 'string') {
    try {
      value = JSON.parse(input)
    } catch {
      throw new BackupValidationError('The selected backup is not valid JSON')
    }
  }

  const result = bookBackupSchema.safeParse(value)
  if (!result.success) {
    const issues = result.error.issues.map(validationIssueMessage)
    throw new BackupValidationError(
      `The selected file is not a supported book backup: ${issues.join('; ')}`,
      issues,
    )
  }

  return result.data
}

export function createBookBackup(
  document: BookDocument,
  exportedAt = new Date().toISOString(),
): BookBackupV1 {
  const candidate = {
    format: BOOK_BACKUP_FORMAT,
    version: BOOK_BACKUP_VERSION,
    exportedAt,
    book: document.book,
    pages: [...document.pages].sort((left, right) => left.order - right.order),
  } as const

  return parseBookBackup(candidate)
}

export function exportBookBackup(document: BookDocument): string {
  return JSON.stringify(createBookBackup(document), null, 2)
}

export const serializeBookBackup = exportBookBackup
export const deserializeBookBackup = parseBookBackup

export interface ImportBookBackupOptions {
  idGenerator?: IdGenerator
  timestamp?: string
  title?: string
}

export function importBookBackupAsNew(
  input: unknown,
  options: ImportBookBackupOptions = {},
): BookDocument {
  const backup = parseBookBackup(input)
  const generateId = options.idGenerator ?? createStableId
  const timestamp = options.timestamp ?? new Date().toISOString()
  const newBookId = generateId('book')
  const pageIdMap = new Map<string, string>()

  backup.pages.forEach((page) => {
    pageIdMap.set(page.id, generateId('page'))
  })

  const pages = [...backup.pages]
    .sort((left, right) => left.order - right.order)
    .map((page, order): Page => ({
      ...page,
      id: pageIdMap.get(page.id)!,
      bookId: newBookId,
      order,
      textBlocks: page.textBlocks.map((textBlock): TextBlock => ({
        ...textBlock,
        id: generateId('text'),
      })),
      strokes: page.strokes.map(
        (stroke): Stroke => ({
          ...stroke,
          id: generateId('stroke'),
          points: stroke.points.map((point) => ({ ...point })),
        }),
      ),
      createdAt: timestamp,
      updatedAt: timestamp,
    }))

  const priorLastOpenedPageId = backup.book.lastOpenedPageId
  const mappedLastOpenedPageId =
    priorLastOpenedPageId === null
      ? null
      : (pageIdMap.get(priorLastOpenedPageId) ?? null)
  const importedSuffix = ' (Imported)'
  const requestedTitle = options.title?.trim()
  const importedTitle = requestedTitle
    ? requestedTitle.slice(0, MAX_BOOK_TITLE_LENGTH)
    : `${backup.book.title.slice(0, MAX_BOOK_TITLE_LENGTH - importedSuffix.length)}${importedSuffix}`
  const book: Book = {
    ...backup.book,
    id: newBookId,
    title: importedTitle,
    createdAt: timestamp,
    updatedAt: timestamp,
    lastOpenedPageId: mappedLastOpenedPageId ?? pages[0].id,
  }

  return { book, pages }
}
