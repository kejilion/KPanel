import {
  DEFAULT_DESKTOP_ICON_METRICS,
  desktopIconGrid,
  type DesktopIconBounds,
  type DesktopIconMetrics,
} from '@/lib/desktopIconLayout'
import {
  DEFAULT_WINDOW_HEIGHT,
  DEFAULT_WINDOW_WIDTH,
  MIN_WINDOW_HEIGHT,
  MIN_WINDOW_WIDTH,
  type WindowGeometry,
} from '@/lib/desktopWindowGeometry'

/**
 * Pure geometry helpers for wide-desktop vertical scrolling and pinning
 * windows onto empty regions of the desktop canvas.
 *
 * All coordinates in this module live in `.desktop__icons` scroll-content
 * space (top = 0 is the top of the desktop work area). Pinned window sizes and
 * snapped coordinates share the desktop icon/widget grid rhythm:
 *   left = col * stepX, top = row * stepY
 *   width = cols * stepX - columnGap, height = rows * stepY - rowGap
 */

export type PinnedWindowResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export interface DesktopObstacleRect {
  left: number
  top: number
  width: number
  height: number
}

export interface DesktopScrollSurfaceInput {
  bounds: DesktopIconBounds
  /** Bottom edge (top + height) of the lowest placed desktop element. */
  lowestElementBottom: number
  /** Upper bound imposed by the desktop grid coordinate budget. */
  maxHeight: number
  /** Temporary drag-expanded surface height while edge-scrolling an item. */
  dragSurfaceHeight?: number
}

export interface DesktopPinPlacementOptions {
  /** Minimum pixel clearance around existing icons, widgets, groups and pinned windows. */
  gap?: number
  /** Current scroll top of the desktop work area (prefer empty space currently in view). */
  scrollTop?: number
  /** Maximum top coordinate accepted by persistence and layout. */
  maxTop?: number
  /** Optional custom desktop grid cell metrics (defaults to DEFAULT_DESKTOP_ICON_METRICS). */
  metrics?: DesktopIconMetrics
  /** Preferred canvas-space position (window's current location) to pin in place when clear. */
  preferredPosition?: { left: number; top: number }
}

export interface PinnedWindowGridSize {
  columns: number
  rows: number
  width: number
  height: number
}

export const MAX_PINNED_WINDOW_LEFT = 16_384
export const MAX_PINNED_WINDOW_TOP = 65_536
export const MAX_PINNED_WINDOW_DIMENSION = 16_384

const DEFAULT_REVEAL_MARGIN = 14
const DEFAULT_DESKTOP_SCROLL_EXTRA_RATIO = 0.45
const MIN_DEFAULT_DESKTOP_SCROLL_EXTRA = 320
const BOTTOM_ELEMENT_COMFORT_RATIO = 0.55
const MIN_BOTTOM_ELEMENT_COMFORT = 360

function clamp(value: number, minimum: number, maximum: number): number {
  const finite = Number.isFinite(value) ? value : minimum
  return Math.min(Math.max(finite, minimum), maximum)
}

function finiteNonNegative(value: number, fallback = 0): number {
  return Number.isFinite(value) ? Math.max(0, value) : fallback
}

function gridSpanLimits(
  bounds: DesktopIconBounds,
  metrics: DesktopIconMetrics = DEFAULT_DESKTOP_ICON_METRICS,
  fitViewportHeight = false,
) {
  const safeBounds = {
    width: Math.max(240, Math.floor(finiteNonNegative(bounds.width, 960))),
    height: Math.max(240, Math.floor(finiteNonNegative(bounds.height, 640))),
  }
  const grid = desktopIconGrid(safeBounds, metrics)
  const rawMinCols = Math.max(1, Math.ceil((MIN_WINDOW_WIDTH + grid.metrics.columnGap) / grid.stepX))
  const minCols = Math.min(grid.columns, rawMinCols)
  const maxCols = Math.max(
    minCols,
    Math.min(grid.columns, Math.floor((MAX_PINNED_WINDOW_DIMENSION + grid.metrics.columnGap) / grid.stepX)),
  )
  const minRows = Math.max(1, Math.ceil((MIN_WINDOW_HEIGHT + grid.metrics.rowGap) / grid.stepY))
  const absoluteMaxRows = Math.max(
    minRows,
    Math.floor((MAX_PINNED_WINDOW_DIMENSION + grid.metrics.rowGap) / grid.stepY),
  )
  const viewportRows = Math.max(
    minRows,
    Math.floor((grid.bounds.height + grid.metrics.rowGap) / grid.stepY),
  )
  const maxRows = fitViewportHeight ? Math.min(absoluteMaxRows, viewportRows) : absoluteMaxRows
  return { grid, minCols, maxCols, minRows, maxRows }
}

/**
 * Calibrate a window's width and height to an integer span of desktop grid cells
 * (`cols * stepX - columnGap` by `rows * stepY - rowGap`) so pinned windows align
 * cleanly beside icons, widgets, groups, and sibling pinned windows.
 */
export function calibratePinnedWindowSizeToGrid(
  requestedSize: { width: number; height: number },
  bounds: DesktopIconBounds,
  options: { metrics?: DesktopIconMetrics; fitViewportHeight?: boolean } = {},
): PinnedWindowGridSize {
  const { grid, minCols, maxCols, minRows, maxRows } = gridSpanLimits(
    bounds,
    options.metrics,
    Boolean(options.fitViewportHeight),
  )
  const rawW = Number.isFinite(requestedSize.width) && requestedSize.width > 0
    ? requestedSize.width
    : DEFAULT_WINDOW_WIDTH
  const rawH = Number.isFinite(requestedSize.height) && requestedSize.height > 0
    ? requestedSize.height
    : DEFAULT_WINDOW_HEIGHT
  const columns = clamp(
    Math.round((rawW + grid.metrics.columnGap) / grid.stepX),
    minCols,
    maxCols,
  )
  const rows = clamp(
    Math.round((rawH + grid.metrics.rowGap) / grid.stepY),
    minRows,
    maxRows,
  )
  return {
    columns,
    rows,
    width: Math.round(columns * grid.stepX - grid.metrics.columnGap),
    height: Math.round(rows * grid.stepY - grid.metrics.rowGap),
  }
}

/**
 * Snap a pinned window's position and size to the nearest desktop grid slot
 * so moving a pinned window aligns effortlessly with icons, widgets, and other windows.
 */
export function snapPinnedWindowToGrid(
  geometry: WindowGeometry,
  bounds: DesktopIconBounds,
  maxTop = MAX_PINNED_WINDOW_TOP,
  metrics: DesktopIconMetrics = DEFAULT_DESKTOP_ICON_METRICS,
  options: { fitViewportHeight?: boolean } = {},
): WindowGeometry {
  const safeMaxTop = clamp(Math.floor(finiteNonNegative(maxTop, MAX_PINNED_WINDOW_TOP)), 0, MAX_PINNED_WINDOW_TOP)
  const { grid } = gridSpanLimits(bounds, metrics, Boolean(options.fitViewportHeight))
  const size = calibratePinnedWindowSizeToGrid(geometry, bounds, {
    metrics,
    fitViewportHeight: Boolean(options.fitViewportHeight),
  })
  const maxCol = Math.max(0, Math.min(grid.columns - size.columns, Math.floor(MAX_PINNED_WINDOW_LEFT / grid.stepX)))
  const maxRow = Math.max(0, Math.floor(safeMaxTop / grid.stepY))
  const col = clamp(Math.round(finiteNonNegative(geometry.left) / grid.stepX), 0, maxCol)
  const row = clamp(Math.round(finiteNonNegative(geometry.top) / grid.stepY), 0, maxRow)
  return clampPinnedWindowGeometry(
    {
      left: Math.round(col * grid.stepX),
      top: Math.round(row * grid.stepY),
      width: size.width,
      height: size.height,
    },
    bounds,
    safeMaxTop,
  )
}

/**
 * Snap a completed pinned-window resize to desktop grid lines while keeping
 * the opposite anchored edge(s) stationary.
 */
export function snapPinnedWindowResizeToGrid(
  start: WindowGeometry,
  candidate: WindowGeometry,
  edge: PinnedWindowResizeEdge,
  bounds: DesktopIconBounds,
  maxTop = MAX_PINNED_WINDOW_TOP,
  metrics: DesktopIconMetrics = DEFAULT_DESKTOP_ICON_METRICS,
): WindowGeometry {
  const safeMaxTop = clamp(Math.floor(finiteNonNegative(maxTop, MAX_PINNED_WINDOW_TOP)), 0, MAX_PINNED_WINDOW_TOP)
  const { grid, minCols, maxCols, minRows, maxRows } = gridSpanLimits(bounds, metrics, false)
  const clamped = clampPinnedWindowResize(start, candidate, edge, bounds, safeMaxTop)
  const maxRow = Math.max(0, Math.floor(safeMaxTop / grid.stepY))

  const startLeftCol = clamp(Math.round(finiteNonNegative(start.left) / grid.stepX), 0, Math.max(0, grid.columns - minCols))
  const startCols = clamp(
    Math.round((finiteNonNegative(start.width, DEFAULT_WINDOW_WIDTH) + grid.metrics.columnGap) / grid.stepX),
    minCols,
    Math.min(maxCols, Math.max(minCols, grid.columns - startLeftCol)),
  )
  const startRightCol = Math.min(grid.columns, startLeftCol + startCols)

  const startTopRow = clamp(Math.round(finiteNonNegative(start.top) / grid.stepY), 0, maxRow)
  const startRows = clamp(
    Math.round((finiteNonNegative(start.height, DEFAULT_WINDOW_HEIGHT) + grid.metrics.rowGap) / grid.stepY),
    minRows,
    maxRows,
  )
  const startBottomRow = startTopRow + startRows

  let leftCol = startLeftCol
  let cols = startCols
  if (edge.includes('w')) {
    const endCol = Math.max(minCols, startRightCol)
    leftCol = clamp(Math.round(clamped.left / grid.stepX), 0, endCol - minCols)
    cols = clamp(endCol - leftCol, minCols, maxCols)
    leftCol = Math.max(0, endCol - cols)
  } else if (edge.includes('e')) {
    leftCol = startLeftCol
    const endCol = clamp(
      Math.round((clamped.left + clamped.width + grid.metrics.columnGap) / grid.stepX),
      leftCol + minCols,
      grid.columns,
    )
    cols = clamp(endCol - leftCol, minCols, maxCols)
  }

  let topRow = startTopRow
  let rows = startRows
  if (edge.includes('n')) {
    const endRow = Math.max(minRows, startBottomRow)
    topRow = clamp(Math.round(clamped.top / grid.stepY), 0, Math.min(maxRow, endRow - minRows))
    rows = clamp(endRow - topRow, minRows, maxRows)
    topRow = Math.max(0, endRow - rows)
  } else if (edge.includes('s')) {
    topRow = startTopRow
    const endRow = clamp(
      Math.round((clamped.top + clamped.height + grid.metrics.rowGap) / grid.stepY),
      topRow + minRows,
      topRow + maxRows,
    )
    rows = clamp(endRow - topRow, minRows, maxRows)
  }

  return clampPinnedWindowGeometry(
    {
      left: Math.round(leftCol * grid.stepX),
      top: Math.round(topRow * grid.stepY),
      width: Math.round(cols * grid.stepX - grid.metrics.columnGap),
      height: Math.round(rows * grid.stepY - grid.metrics.rowGap),
    },
    bounds,
    safeMaxTop,
  )
}

/**
 * Compute a comfortable scrollable height for the wide desktop work area.
 *
 * Always keeps the desktop scrollable by default and preserves generous empty
 * room below the lowest desktop element (icon, widget, group, overflow icon,
 * or pinned window) so users can naturally scroll down and arrange items.
 */
export function computeDesktopScrollSurfaceHeight(input: DesktopScrollSurfaceInput): number {
  const viewportHeight = Math.ceil(finiteNonNegative(input.bounds.height))
  if (viewportHeight <= 0) return 0

  const lowest = finiteNonNegative(input.lowestElementBottom)
  const dragSurface = finiteNonNegative(input.dragSurfaceHeight ?? 0)
  const maxHeight = Math.max(viewportHeight, Math.ceil(finiteNonNegative(input.maxHeight, viewportHeight)))

  const defaultExtra = Math.max(
    Math.round(viewportHeight * DEFAULT_DESKTOP_SCROLL_EXTRA_RATIO),
    MIN_DEFAULT_DESKTOP_SCROLL_EXTRA,
  )
  const bottomComfort = Math.max(
    Math.round(viewportHeight * BOTTOM_ELEMENT_COMFORT_RATIO),
    MIN_BOTTOM_ELEMENT_COMFORT,
  )

  const desired = Math.max(
    viewportHeight + defaultExtra,
    Math.ceil(lowest) + bottomComfort,
    Math.ceil(dragSurface),
  )

  return Math.min(maxHeight, desired)
}

/** Clamp a pinned window's desktop-canvas geometry to safe bounds. */
export function clampPinnedWindowGeometry(
  raw: Partial<WindowGeometry> | null | undefined,
  bounds: DesktopIconBounds,
  maxTop = MAX_PINNED_WINDOW_TOP,
): WindowGeometry {
  const areaWidth = Math.max(240, Math.floor(finiteNonNegative(bounds.width, 960)))
  const safeMaxTop = clamp(Math.floor(finiteNonNegative(maxTop, MAX_PINNED_WINDOW_TOP)), 0, MAX_PINNED_WINDOW_TOP)
  const minW = Math.min(MIN_WINDOW_WIDTH, areaWidth)
  const rawW = raw && Number.isFinite(raw.width) && raw.width! > 0 ? raw.width! : DEFAULT_WINDOW_WIDTH
  const rawH = raw && Number.isFinite(raw.height) && raw.height! > 0 ? raw.height! : DEFAULT_WINDOW_HEIGHT
  const width = Math.round(clamp(rawW, minW, Math.min(areaWidth, MAX_PINNED_WINDOW_DIMENSION)))
  const height = Math.round(clamp(rawH, MIN_WINDOW_HEIGHT, MAX_PINNED_WINDOW_DIMENSION))
  const maxLeft = Math.min(MAX_PINNED_WINDOW_LEFT, Math.max(0, areaWidth - width))
  const left = Math.round(clamp(raw?.left ?? 0, 0, maxLeft))
  const top = Math.round(clamp(raw?.top ?? 0, 0, safeMaxTop))
  return { left, top, width, height }
}

/**
 * Clamp a pinned window resize so dragging an edge past the canvas boundary
 * keeps the opposite anchored edge stationary instead of sliding the window.
 */
export function clampPinnedWindowResize(
  start: WindowGeometry,
  candidate: WindowGeometry,
  edge: 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw',
  bounds: DesktopIconBounds,
  maxTop = MAX_PINNED_WINDOW_TOP,
): WindowGeometry {
  const areaWidth = Math.max(240, Math.floor(finiteNonNegative(bounds.width, 960)))
  const safeMaxTop = clamp(Math.floor(finiteNonNegative(maxTop, MAX_PINNED_WINDOW_TOP)), 0, MAX_PINNED_WINDOW_TOP)
  const minW = Math.min(MIN_WINDOW_WIDTH, areaWidth)
  const next = { ...candidate }

  if (edge.includes('w')) {
    const anchoredRight = Math.min(areaWidth, start.left + start.width)
    const clampedLeft = Math.max(0, Math.min(candidate.left, anchoredRight - minW))
    next.left = clampedLeft
    next.width = Math.min(anchoredRight - clampedLeft, MAX_PINNED_WINDOW_DIMENSION)
  } else if (edge.includes('e')) {
    const maxWidth = Math.min(Math.max(minW, areaWidth - start.left), MAX_PINNED_WINDOW_DIMENSION)
    next.left = start.left
    next.width = clamp(candidate.width, minW, maxWidth)
  }

  if (edge.includes('n')) {
    const anchoredBottom = start.top + start.height
    const clampedTop = Math.max(0, Math.min(candidate.top, anchoredBottom - MIN_WINDOW_HEIGHT))
    next.top = clampedTop
    next.height = clamp(anchoredBottom - clampedTop, MIN_WINDOW_HEIGHT, MAX_PINNED_WINDOW_DIMENSION)
  } else if (edge.includes('s')) {
    next.top = start.top
    next.height = clamp(candidate.height, MIN_WINDOW_HEIGHT, MAX_PINNED_WINDOW_DIMENSION)
  }

  return clampPinnedWindowGeometry(next, bounds, safeMaxTop)
}

function rectsOverlapWithGap(
  candidate: DesktopObstacleRect,
  obstacle: DesktopObstacleRect,
  gap: number,
): boolean {
  return candidate.left < obstacle.left + obstacle.width + gap
    && candidate.left + candidate.width + gap > obstacle.left
    && candidate.top < obstacle.top + obstacle.height + gap
    && candidate.top + candidate.height + gap > obstacle.top
}

function dedupeSorted(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b)
  const result: number[] = []
  for (const value of sorted) {
    if (!result.length || result[result.length - 1] !== value) result.push(value)
  }
  return result
}

/**
 * Find the first collision-free empty grid region on the desktop canvas for a
 * newly pinned window.
 *
 * Calibrates the window's width and height to integer multiples of the desktop
 * icon/widget grid (`cols * stepX - columnGap`, `rows * stepY - rowGap`) and
 * scans exact grid slots `(col * stepX, row * stepY)`. Prefers empty regions
 * visible in the current scroll viewport before scanning downward, packing
 * multiple pinned windows cleanly beside icons, widgets, groups, and sibling
 * pinned windows.
 */
export function findEmptyDesktopWindowPlacement(
  requestedSize: { width: number; height: number },
  bounds: DesktopIconBounds,
  obstacles: readonly DesktopObstacleRect[],
  options: DesktopPinPlacementOptions = {},
): WindowGeometry {
  const { grid } = gridSpanLimits(bounds, options.metrics, true)
  const calibrated = calibratePinnedWindowSizeToGrid(requestedSize, bounds, {
    metrics: options.metrics,
    fitViewportHeight: true,
  })
  const { width, height, columns, rows } = calibrated

  // Desktop grid cells already bake columnGap (5px) and rowGap (4px) between
  // adjacent slots; a tiny default clearance prevents touching non-grid rects
  // while keeping native grid-aligned icons, widgets, and windows flush.
  const clearance = options.gap !== undefined
    ? Math.max(0, Math.round(finiteNonNegative(options.gap, 0)))
    : Math.min(2, grid.metrics.columnGap, grid.metrics.rowGap)

  const maxCol = Math.max(
    0,
    Math.min(grid.columns - columns, Math.floor(MAX_PINNED_WINDOW_LEFT / grid.stepX)),
  )
  const safeMaxTop = clamp(
    Math.floor(finiteNonNegative(options.maxTop ?? MAX_PINNED_WINDOW_TOP, MAX_PINNED_WINDOW_TOP)),
    0,
    MAX_PINNED_WINDOW_TOP,
  )
  const maxRow = Math.max(0, Math.floor(safeMaxTop / grid.stepY))
  const scrollTop = Math.round(finiteNonNegative(options.scrollTop ?? 0))

  const validObstacles = obstacles.filter((rect) =>
    Number.isFinite(rect.left)
    && Number.isFinite(rect.top)
    && Number.isFinite(rect.width)
    && Number.isFinite(rect.height)
    && rect.width > 0
    && rect.height > 0,
  )

  const hasPreferred = Boolean(
    options.preferredPosition
    && Number.isFinite(options.preferredPosition.left)
    && Number.isFinite(options.preferredPosition.top),
  )
  const preferredCol = hasPreferred
    ? clamp(Math.round(finiteNonNegative(options.preferredPosition!.left) / grid.stepX), 0, maxCol)
    : 0
  const preferredRow = hasPreferred
    ? clamp(Math.round(finiteNonNegative(options.preferredPosition!.top) / grid.stepY), 0, maxRow)
    : 0

  const isSlotClear = (col: number, row: number): WindowGeometry | undefined => {
    const candidate: WindowGeometry = {
      left: Math.round(col * grid.stepX),
      top: Math.round(row * grid.stepY),
      width,
      height,
    }
    const overlapsAny = validObstacles.some((obstacle) =>
      rectsOverlapWithGap(candidate, obstacle, clearance),
    )
    return overlapsAny ? undefined : candidate
  }

  // Pass 1: prefer pinning right in place when the window's current grid slot is clear.
  if (hasPreferred) {
    const inPlace = isSlotClear(preferredCol, preferredRow)
    if (inPlace) return inPlace
  }

  const scrollFloorRow = clamp(Math.floor(scrollTop / grid.stepY), 0, maxRow)
  const scrollCeilRow = clamp(Math.ceil(scrollTop / grid.stepY), 0, maxRow)
  const rawRows: number[] = [0, scrollFloorRow, scrollCeilRow]
  if (hasPreferred) rawRows.push(preferredRow)
  const inViewSpanLimit = Math.min(maxRow, scrollFloorRow + Math.max(0, grid.rows - rows))
  for (let row = scrollCeilRow; row <= inViewSpanLimit; row += 1) {
    rawRows.push(row)
  }
  for (const obstacle of validObstacles) {
    rawRows.push(clamp(Math.floor(obstacle.top / grid.stepY), 0, maxRow))
    rawRows.push(clamp(Math.ceil((obstacle.top + obstacle.height + clearance) / grid.stepY), 0, maxRow))
  }

  const allRows = dedupeSorted(rawRows)
  // Pass 2: empty grid slots that fit inside the current scroll viewport.
  const viewTop = scrollTop
  const viewBottom = scrollTop + grid.bounds.height
  const inViewRows = allRows.filter((row) => {
    const top = row * grid.stepY
    return top >= viewTop && top + height <= viewBottom + grid.metrics.rowGap
  })
  const belowViewRows = allRows.filter((row) => row * grid.stepY >= viewTop && !inViewRows.includes(row))
  const aboveViewRows = allRows.filter((row) => row * grid.stepY < viewTop)

  const tryPlaceAtRow = (row: number): WindowGeometry | undefined => {
    const top = Math.round(row * grid.stepY)
    const bandObstacles = validObstacles.filter((obstacle) =>
      top < obstacle.top + obstacle.height + clearance && top + height + clearance > obstacle.top,
    )
    if (!bandObstacles.length) {
      return { left: 0, top, width, height }
    }
    for (let col = 0; col <= maxCol; col += 1) {
      const candidate: DesktopObstacleRect = {
        left: Math.round(col * grid.stepX),
        top,
        width,
        height,
      }
      if (!bandObstacles.some((obstacle) => rectsOverlapWithGap(candidate, obstacle, clearance))) {
        return candidate
      }
    }
    return undefined
  }

  if (hasPreferred && inViewRows.length) {
    let bestCandidate: WindowGeometry | undefined
    let bestScore = Infinity
    let bestRowDelta = Infinity
    for (const row of inViewRows) {
      const top = Math.round(row * grid.stepY)
      const bandObstacles = validObstacles.filter((obstacle) =>
        top < obstacle.top + obstacle.height + clearance && top + height + clearance > obstacle.top,
      )
      for (let col = 0; col <= maxCol; col += 1) {
        const candidate: WindowGeometry = {
          left: Math.round(col * grid.stepX),
          top,
          width,
          height,
        }
        if (bandObstacles.some((obstacle) => rectsOverlapWithGap(candidate, obstacle, clearance))) continue
        const dx = (col - preferredCol) * grid.stepX
        const dy = (row - preferredRow) * grid.stepY
        const score = dx * dx + dy * dy
        const rowDelta = Math.abs(row - preferredRow)
        if (
          score < bestScore
          || (score === bestScore && rowDelta < bestRowDelta)
        ) {
          bestScore = score
          bestRowDelta = rowDelta
          bestCandidate = candidate
        }
      }
    }
    if (bestCandidate) return bestCandidate
  }

  const orderedRows = hasPreferred
    ? [...belowViewRows, ...aboveViewRows]
    : [...inViewRows, ...belowViewRows, ...aboveViewRows]

  for (const row of orderedRows) {
    const found = tryPlaceAtRow(row)
    if (found) return found
  }

  const lowestBottom = validObstacles.reduce(
    (highest, obstacle) => Math.max(highest, Math.ceil(obstacle.top + obstacle.height)),
    0,
  )
  const fallbackRow = clamp(
    lowestBottom > 0 ? Math.ceil((lowestBottom + clearance) / grid.stepY) : 0,
    0,
    maxRow,
  )
  return {
    left: 0,
    top: Math.round(fallbackRow * grid.stepY),
    width,
    height,
  }
}

/** Whether a pinned window is already comfortably framed inside the visible work area. */
export function isPinnedWindowVisibleInViewport(
  rect: Pick<WindowGeometry, 'top' | 'height'>,
  scrollTop: number,
  viewportHeight: number,
  margin = DEFAULT_REVEAL_MARGIN,
): boolean {
  if (viewportHeight <= 0) return true
  const top = finiteNonNegative(rect.top)
  const height = finiteNonNegative(rect.height)
  const safeMargin = Math.min(Math.max(0, margin), Math.floor(viewportHeight / 4))
  if (height + safeMargin * 2 >= viewportHeight) {
    const topFloor = scrollTop <= 1 ? 0 : scrollTop - 4
    return top >= topFloor && top <= scrollTop + safeMargin + 24
  }
  const topThreshold = scrollTop <= 1 ? 0 : scrollTop + safeMargin
  return top >= topThreshold && top + height <= scrollTop + viewportHeight - safeMargin
}

/**
 * Compute the target scrollTop to smoothly bring a pinned window into focus.
 * Returns `currentScrollTop` if the window is already comfortably framed.
 */
export function computePinnedWindowRevealScrollTop(
  rect: Pick<WindowGeometry, 'top' | 'height'>,
  currentScrollTop: number,
  viewportHeight: number,
  maxScrollTop: number,
  margin = DEFAULT_REVEAL_MARGIN,
): number {
  const safeMax = Math.max(0, Math.ceil(finiteNonNegative(maxScrollTop)))
  const safeCurrent = clamp(finiteNonNegative(currentScrollTop), 0, safeMax)
  if (viewportHeight <= 0) return safeCurrent

  if (isPinnedWindowVisibleInViewport(rect, safeCurrent, viewportHeight, margin)) {
    return safeCurrent
  }

  const top = finiteNonNegative(rect.top)
  const height = finiteNonNegative(rect.height)
  const safeMargin = Math.min(Math.max(0, margin), Math.floor(viewportHeight / 4))
  const desired = height + safeMargin * 2 < viewportHeight
    ? top - Math.round((viewportHeight - height) * 0.42)
    : top - safeMargin

  return Math.round(clamp(desired, 0, safeMax))
}
