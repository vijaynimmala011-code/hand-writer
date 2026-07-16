import getStroke from 'perfect-freehand'
import { useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  browserPointToPage,
  distancePointToSegment,
  normalizePressure,
} from '../../utilities'
import type {
  DrawingSettingsUi,
  PointUi,
  StrokeUi,
  ToolMode,
} from './editorUiTypes'
import { PAGE_HEIGHT, PAGE_WIDTH } from './editorUiTypes'

export type StrokeDraftUi = Omit<StrokeUi, 'id'>
type LockedDraftStyle = Omit<StrokeDraftUi, 'points'>

interface LockedGesture {
  pointerId: number
  style: LockedDraftStyle | null
  tool: 'pen' | 'pencil' | 'eraser'
}

interface InkLayerProps {
  drawingSettings: DrawingSettingsUi
  onAddStroke: (stroke: StrokeDraftUi) => void
  onEraseStrokes: (ids: string[]) => void
  strokes: StrokeUi[]
  tool: ToolMode
}

export function InkLayer({
  drawingSettings,
  onAddStroke,
  onEraseStrokes,
  strokes,
  tool,
}: InkLayerProps) {
  const [draftPoints, setDraftPoints] = useState<PointUi[]>([])
  const [draftStyle, setDraftStyle] = useState<LockedDraftStyle | null>(null)
  const [hiddenStrokeIds, setHiddenStrokeIds] = useState<Set<string>>(() => new Set())
  const pointsRef = useRef<PointUi[]>([])
  const gestureRef = useRef<LockedGesture | null>(null)
  const erasedIdsRef = useRef<Set<string>>(new Set())
  const lastEraserPointRef = useRef<PointUi | null>(null)
  const isDrawingTool = tool === 'pen' || tool === 'pencil'
  const isInkTool = isDrawingTool || tool === 'eraser'

  const begin = (event: PointerEvent<SVGSVGElement>) => {
    if (
      !event.isPrimary ||
      gestureRef.current !== null ||
      (event.pointerType === 'mouse' && event.button !== 0) ||
      (tool !== 'pen' && tool !== 'pencil' && tool !== 'eraser')
    ) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const lockedStyle: LockedDraftStyle | null = tool === 'eraser'
      ? null
      : {
          color: tool === 'pencil' ? '#2b2b29' : colorValue(drawingSettings.color),
          kind: tool,
          opacity: tool === 'pencil' ? 0.45 : 1,
          width: tool === 'pencil' ? drawingSettings.pencilWidth : drawingSettings.penWidth,
        }
    gestureRef.current = { pointerId: event.pointerId, style: lockedStyle, tool }
    const point = eventToPoint(event, event.currentTarget)

    if (tool === 'eraser') {
      eraseAt(point, strokes, erasedIdsRef.current)
      lastEraserPointRef.current = point
      setHiddenStrokeIds(new Set(erasedIdsRef.current))
      return
    }

    pointsRef.current = [point]
    setDraftStyle(lockedStyle)
    setDraftPoints([point])
  }

  const move = (event: PointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    event.preventDefault()

    const samples = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent]
    const incoming = samples.map((sample) => eventToPoint(sample, event.currentTarget))

    if (gesture.tool === 'eraser') {
      incoming.forEach((point) => {
        const previous = lastEraserPointRef.current
        if (previous) eraseBetween(previous, point, strokes, erasedIdsRef.current)
        else eraseAt(point, strokes, erasedIdsRef.current)
        lastEraserPointRef.current = point
      })
      setHiddenStrokeIds(new Set(erasedIdsRef.current))
      return
    }

    const next = [...pointsRef.current]
    incoming.forEach((point) => {
      const previous = next.at(-1)
      if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) >= 0.35) {
        next.push(point)
      }
    })
    pointsRef.current = next
    setDraftPoints(next)
  }

  const finish = (event: PointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gestureRef.current = null

    if (gesture.tool === 'eraser') {
      const ids = [...erasedIdsRef.current]
      if (ids.length > 0) onEraseStrokes(ids)
      erasedIdsRef.current = new Set()
      lastEraserPointRef.current = null
      setHiddenStrokeIds(new Set())
      return
    }

    const points = pointsRef.current
    pointsRef.current = []
    setDraftPoints([])
    setDraftStyle(null)
    if (points.length === 0 || !gesture.style) return

    const dotSafePoints = points.length === 1
      ? [points[0], { ...points[0], x: points[0].x + 0.01 }]
      : points
    onAddStroke({
      ...gesture.style,
      points: dotSafePoints,
    })
  }

  const cancel = (event: PointerEvent<SVGSVGElement>) => {
    const gesture = gestureRef.current
    if (!gesture || gesture.pointerId !== event.pointerId) return
    gestureRef.current = null
    pointsRef.current = []
    erasedIdsRef.current = new Set()
    lastEraserPointRef.current = null
    setDraftPoints([])
    setDraftStyle(null)
    setHiddenStrokeIds(new Set())
  }

  const draft = useMemo<StrokeUi | null>(() => {
    if (!draftStyle || draftPoints.length === 0) return null
    return {
      ...draftStyle,
      id: '__draft__',
      points: draftPoints,
    }
  }, [draftPoints, draftStyle])

  return (
    <svg
      aria-hidden="true"
      className={`ink-layer ${isInkTool ? 'is-interactive' : ''} ${tool === 'eraser' ? 'is-eraser' : ''}`}
      onPointerCancel={cancel}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={finish}
      viewBox={`0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}`}
    >
      <rect className="ink-hit-surface" height={PAGE_HEIGHT} width={PAGE_WIDTH} />
      {strokes.map((stroke) =>
        hiddenStrokeIds.has(stroke.id) ? null : <StrokePath key={stroke.id} stroke={stroke} />,
      )}
      {draft ? <StrokePath stroke={draft} /> : null}
    </svg>
  )
}

function StrokePath({ stroke }: { stroke: StrokeUi }) {
  const outline = getStroke(
    stroke.points.map((point) => [point.x, point.y, point.pressure]),
    {
      easing: (value) => value,
      simulatePressure: false,
      size: stroke.width,
      smoothing: stroke.kind === 'pencil' ? 0.4 : 0.65,
      streamline: stroke.kind === 'pencil' ? 0.35 : 0.55,
      thinning: stroke.kind === 'pencil' ? 0.65 : 0.35,
    },
  )

  return (
    <path
      d={outlineToPath(outline)}
      data-stroke-tool={stroke.kind}
      fill={stroke.color}
      opacity={stroke.opacity}
    />
  )
}

function outlineToPath(points: number[][]) {
  if (points.length < 4) return ''
  const average = (a: number[], b: number[]) => [
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
  ]
  let path = `M ${points[0][0]} ${points[0][1]} Q`
  for (let index = 1; index < points.length - 1; index += 1) {
    const midpoint = average(points[index], points[index + 1])
    path += ` ${points[index][0]} ${points[index][1]} ${midpoint[0]} ${midpoint[1]}`
  }
  return `${path} Z`
}

function eventToPoint(
  event: Pick<globalThis.PointerEvent, 'clientX' | 'clientY' | 'pressure'>,
  element: SVGSVGElement,
): PointUi {
  const point = browserPointToPage(event, element.getBoundingClientRect())
  return {
    ...point,
    pressure: normalizePressure(event.pressure),
  }
}

function eraseAt(point: PointUi, strokes: StrokeUi[], erased: Set<string>) {
  const radius = 12
  strokes.forEach((stroke) => {
    if (erased.has(stroke.id)) return
    const hit = stroke.points.some((strokePoint, index) => {
      if (index === 0) return Math.hypot(point.x - strokePoint.x, point.y - strokePoint.y) <= radius
      return distancePointToSegment(
        point,
        stroke.points[index - 1],
        strokePoint,
      ) <= radius + stroke.width / 2
    })
    if (hit) erased.add(stroke.id)
  })
}

function eraseBetween(
  start: PointUi,
  end: PointUi,
  strokes: StrokeUi[],
  erased: Set<string>,
) {
  const distance = Math.hypot(end.x - start.x, end.y - start.y)
  const steps = Math.max(1, Math.ceil(distance / 6))
  for (let step = 1; step <= steps; step += 1) {
    const progress = step / steps
    eraseAt(
      {
        pressure: end.pressure,
        x: start.x + (end.x - start.x) * progress,
        y: start.y + (end.y - start.y) * progress,
      },
      strokes,
      erased,
    )
  }
}

function colorValue(color: DrawingSettingsUi['color']) {
  if (color === 'blue') return '#2455a4'
  if (color === 'red') return '#a83a35'
  return '#242321'
}
