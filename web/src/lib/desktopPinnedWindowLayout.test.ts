import { describe, expect, it } from 'vitest'
import {
  calibratePinnedWindowSizeToGrid,
  clampPinnedWindowGeometry,
  clampPinnedWindowResize,
  computeDesktopScrollSurfaceHeight,
  computePinnedWindowRevealScrollTop,
  findEmptyDesktopWindowPlacement,
  isPinnedWindowVisibleInViewport,
  snapPinnedWindowResizeToGrid,
  snapPinnedWindowToGrid,
  type DesktopObstacleRect,
} from './desktopPinnedWindowLayout'

function overlaps(a: DesktopObstacleRect, b: DesktopObstacleRect, gap = 0): boolean {
  return a.left < b.left + b.width + gap
    && a.left + a.width + gap > b.left
    && a.top < b.top + b.height + gap
    && a.top + a.height + gap > b.top
}

describe('desktop scroll surface height', () => {
  it('makes the wide desktop scrollable by default even when icons stay near the top', () => {
    const height = computeDesktopScrollSurfaceHeight({
      bounds: { width: 1400, height: 800 },
      lowestElementBottom: 300,
      maxHeight: 50_000,
    })

    expect(height).toBeGreaterThanOrEqual(800 + 320)
    expect(height).toBe(1160)
  })

  it('reserves comfortable space below the lowest desktop element as items extend downward', () => {
    const height = computeDesktopScrollSurfaceHeight({
      bounds: { width: 1400, height: 800 },
      lowestElementBottom: 1200,
      maxHeight: 50_000,
    })

    // 800 * 0.55 = 440px comfortable reserve below the lowest element.
    expect(height).toBe(1640)
  })

  it('respects drag-expanded height and caps at the grid maximum height', () => {
    expect(computeDesktopScrollSurfaceHeight({
      bounds: { width: 1400, height: 800 },
      lowestElementBottom: 400,
      maxHeight: 50_000,
      dragSurfaceHeight: 2400,
    })).toBe(2400)

    expect(computeDesktopScrollSurfaceHeight({
      bounds: { width: 1400, height: 800 },
      lowestElementBottom: 49_900,
      maxHeight: 50_000,
    })).toBe(50_000)
  })
})

describe('desktop grid size calibration and snapping', () => {
  it('calibrates window sizes to integer multiples of desktop icon/widget grid cells', () => {
    const bounds = { width: 1416, height: 812 }
    // Default 880x600 calibrates cleanly to 9x6 grid cells (9*95-5 = 850, 6*100-4 = 596).
    expect(calibratePinnedWindowSizeToGrid({ width: 880, height: 600 }, bounds, { fitViewportHeight: true })).toEqual({
      columns: 9,
      rows: 6,
      width: 850,
      height: 596,
    })
    // 700x500 calibrates to 7x5 cells (660x496), matching half of a 14-column 1440px desktop.
    expect(calibratePinnedWindowSizeToGrid({ width: 700, height: 500 }, bounds, { fitViewportHeight: true })).toEqual({
      columns: 7,
      rows: 5,
      width: 660,
      height: 496,
    })
    // Tiny dimensions respect minimum window spans (5x3 -> 470x296).
    expect(calibratePinnedWindowSizeToGrid({ width: 200, height: 120 }, bounds)).toEqual({
      columns: 5,
      rows: 3,
      width: 470,
      height: 296,
    })
  })

  it('snaps dragged pinned windows to the nearest desktop grid column and row', () => {
    const bounds = { width: 1416, height: 812 }
    const snapped = snapPinnedWindowToGrid(
      { left: 235, top: 842, width: 660, height: 496 },
      bounds,
    )
    // 235 / 95 = 2.47 -> col 2 (190); 842 / 100 = 8.42 -> row 8 (800).
    expect(snapped).toEqual({ left: 190, top: 800, width: 660, height: 496 })

    const snappedNext = snapPinnedWindowToGrid(
      { left: 245, top: 860, width: 660, height: 496 },
      bounds,
    )
    // 245 / 95 = 2.58 -> col 3 (285); 860 / 100 = 8.60 -> row 9 (900).
    expect(snappedNext).toEqual({ left: 285, top: 900, width: 660, height: 496 })
  })

  it('snaps resized pinned windows to grid lines while keeping the opposite edge stationary', () => {
    const bounds = { width: 1416, height: 812 }
    // Start at col 2..8 (left=190, width=660 -> right=850), row 4..8 (top=400, height=496 -> bottom=896).
    const start = { left: 190, top: 400, width: 660, height: 496 }

    // East edge dragged +90px -> expands by 1 col to 8 cols (755), left stays 190.
    expect(snapPinnedWindowResizeToGrid(start, { ...start, width: 750 }, 'e', bounds)).toEqual({
      left: 190,
      top: 400,
      width: 755,
      height: 496,
    })
    // West edge dragged left by 95px -> moves left to col 1 (95), width grows to 8 cols (755), right stays 850.
    expect(snapPinnedWindowResizeToGrid(start, { ...start, left: 92, width: 758 }, 'w', bounds)).toEqual({
      left: 95,
      top: 400,
      width: 755,
      height: 496,
    })
    // South edge dragged +110px -> expands by 1 row to 6 rows (596), top stays 400.
    expect(snapPinnedWindowResizeToGrid(start, { ...start, height: 606 }, 's', bounds)).toEqual({
      left: 190,
      top: 400,
      width: 660,
      height: 596,
    })
    // North-west corner dragged (-90, -105) -> moves to (col 1, row 3), bottom-right stays (850, 896).
    const nw = snapPinnedWindowResizeToGrid(
      start,
      { left: 100, top: 295, width: 750, height: 601 },
      'nw',
      bounds,
    )
    expect(nw).toEqual({ left: 95, top: 300, width: 755, height: 596 })
    expect(nw.left + nw.width).toBe(start.left + start.width)
    expect(nw.top + nw.height).toBe(start.top + start.height)
  })
})

describe('empty-area pinned window placement', () => {
  it('places a grid-calibrated window cleanly in the open middle region between icons and widgets', () => {
    const bounds = { width: 1416, height: 812 }
    // Left icons: cols 0..1 (0..185), right widgets: cols 10..13 (950..1325).
    const obstacles: DesktopObstacleRect[] = [
      { left: 0, top: 0, width: 185, height: 496 },
      { left: 950, top: 0, width: 375, height: 596 },
    ]

    const placed = findEmptyDesktopWindowPlacement({ width: 700, height: 520 }, bounds, obstacles)

    // Calibrated to 7x5 (660x496), aligned directly to col 2 (190), row 0 (0).
    expect(placed).toEqual({ left: 190, top: 0, width: 660, height: 496 })
    for (const obstacle of obstacles) {
      expect(overlaps(placed, obstacle, 2)).toBe(false)
    }
  })

  it('moves below the occupied first screen when a wide window does not fit beside icons and widgets', () => {
    const bounds = { width: 1280, height: 760 }
    // Left icons: cols 0..2 (0..280, rows 0..4 -> 496), right widgets: cols 9..12 (855..1230, rows 0..5 -> 596).
    const obstacles: DesktopObstacleRect[] = [
      { left: 0, top: 0, width: 280, height: 496 },
      { left: 855, top: 0, width: 375, height: 596 },
    ]

    const placed = findEmptyDesktopWindowPlacement({ width: 820, height: 540 }, bounds, obstacles)

    // Calibrated to 9x5 (850x496): col 0..8 (0..850) clears the right widgets at col 9 (855) right at row 5 (top=500).
    expect(placed).toEqual({ left: 0, top: 500, width: 850, height: 496 })
    for (const obstacle of obstacles) {
      expect(overlaps(placed, obstacle, 2)).toBe(false)
    }
  })

  it('packs multiple grid-aligned pinned windows side-by-side without overlapping icons or one another', () => {
    const bounds = { width: 1416, height: 812 }
    const obstacles: DesktopObstacleRect[] = [
      { left: 0, top: 0, width: 1325, height: 396 },
    ]

    // 660x496 = 7x5 cells; on a 14-col desktop, two 7-col windows fit edge-to-edge (cols 0..6 and 7..13).
    const first = findEmptyDesktopWindowPlacement({ width: 670, height: 480 }, bounds, obstacles)
    const second = findEmptyDesktopWindowPlacement({ width: 670, height: 480 }, bounds, [...obstacles, first])
    const third = findEmptyDesktopWindowPlacement({ width: 670, height: 480 }, bounds, [...obstacles, first, second])

    expect(first).toEqual({ left: 0, top: 400, width: 660, height: 496 })
    expect(second).toEqual({ left: 665, top: 400, width: 660, height: 496 })
    expect(third).toEqual({ left: 0, top: 900, width: 660, height: 496 })

    const all = [...obstacles, first, second, third]
    for (let i = 0; i < all.length; i += 1) {
      for (let j = i + 1; j < all.length; j += 1) {
        expect(overlaps(all[i]!, all[j]!, 2)).toBe(false)
      }
    }
  })

  it('prefers pinning right in place when the floating window sits over an empty grid region', () => {
    const bounds = { width: 1416, height: 812 }
    const obstacles: DesktopObstacleRect[] = [
      { left: 0, top: 0, width: 185, height: 496 },
      { left: 950, top: 0, width: 375, height: 596 },
    ]

    // Floating window positioned over the empty right side below icons/widgets at scrollTop = 900.
    const inPlaceBelow = findEmptyDesktopWindowPlacement(
      { width: 665, height: 498 },
      bounds,
      obstacles,
      { scrollTop: 900, preferredPosition: { left: 560, top: 1015 } },
    )
    // Stays in place at col 6 (570), row 10 (1000) instead of jumping to col 0.
    expect(inPlaceBelow).toEqual({ left: 570, top: 1000, width: 660, height: 496 })

    // Floating window positioned cleanly in the open middle region at col 3, row 1.
    const inPlaceMiddle = findEmptyDesktopWindowPlacement(
      { width: 660, height: 496 },
      bounds,
      obstacles,
      { scrollTop: 0, preferredPosition: { left: 280, top: 110 } },
    )
    expect(inPlaceMiddle).toEqual({ left: 285, top: 100, width: 660, height: 496 })
  })

  it('nudges minimally to the nearest empty in-view grid slot when preferred position clips an obstacle', () => {
    const bounds = { width: 1416, height: 812 }
    // Left icons: cols 0..1 (0..185), right widgets: cols 10..13 (950..1325).
    const obstacles: DesktopObstacleRect[] = [
      { left: 0, top: 0, width: 185, height: 596 },
      { left: 950, top: 0, width: 375, height: 596 },
    ]

    // 7-col window (660px) at col 4 (left=380..1040) clips right widgets by 1 col -> shifts 1 col left to col 3 (285), keeping row 1 (100).
    const nudged = findEmptyDesktopWindowPlacement(
      { width: 660, height: 496 },
      bounds,
      obstacles,
      { scrollTop: 0, preferredPosition: { left: 380, top: 105 } },
    )
    expect(nudged).toEqual({ left: 285, top: 100, width: 660, height: 496 })
  })

  it('prefers empty grid slots inside the current scrolled viewport before scanning elsewhere', () => {
    const bounds = { width: 1280, height: 760 }
    const obstacles: DesktopObstacleRect[] = [
      { left: 0, top: 0, width: 185, height: 396 },
    ]

    const placed = findEmptyDesktopWindowPlacement(
      { width: 680, height: 460 },
      bounds,
      obstacles,
      { scrollTop: 900 },
    )

    expect(placed).toEqual({ left: 0, top: 900, width: 660, height: 496 })
  })

  it('clamps pinned window geometry safely within the desktop work area width and canvas bounds', () => {
    const clamped = clampPinnedWindowGeometry(
      { left: 900, top: -40, width: 1200, height: 500 },
      { width: 1000, height: 700 },
      12_000,
    )
    expect(clamped).toEqual({ left: 0, top: 0, width: 1000, height: 500 })
  })

  it('keeps the opposite edge anchored when resizing a pinned window past canvas edges', () => {
    const start = { left: 200, top: 100, width: 500, height: 400 }
    const bounds = { width: 1000, height: 700 }
    // Dragging west past left=0 keeps right edge at 700.
    const west = clampPinnedWindowResize(start, { left: -80, top: 100, width: 780, height: 400 }, 'w', bounds)
    expect(west).toEqual({ left: 0, top: 100, width: 700, height: 400 })
    // Dragging east past areaWidth=1000 keeps left edge at 200.
    const east = clampPinnedWindowResize(start, { left: 200, top: 100, width: 950, height: 400 }, 'e', bounds)
    expect(east).toEqual({ left: 200, top: 100, width: 800, height: 400 })
    // Dragging north past top=0 keeps bottom edge at 500.
    const north = clampPinnedWindowResize(start, { left: 200, top: -50, width: 500, height: 550 }, 'n', bounds)
    expect(north).toEqual({ left: 200, top: 0, width: 500, height: 500 })
  })
})

describe('pinned window reveal scroll calculation', () => {
  it('treats pinned windows near the top edge (top = 0) as visible when scrollTop is 0', () => {
    expect(isPinnedWindowVisibleInViewport({ top: 0, height: 496 }, 0, 800)).toBe(true)
    expect(computePinnedWindowRevealScrollTop({ top: 0, height: 496 }, 0, 800, 1600)).toBe(0)
  })

  it('keeps the scroll position unchanged when the pinned window is already comfortably in view', () => {
    expect(isPinnedWindowVisibleInViewport({ top: 120, height: 420 }, 0, 800)).toBe(true)
    expect(computePinnedWindowRevealScrollTop({ top: 120, height: 420 }, 0, 800, 1600)).toBe(0)
  })

  it('frames an offscreen pinned window with a gentle optical center inside the viewport', () => {
    expect(isPinnedWindowVisibleInViewport({ top: 1100, height: 460 }, 0, 800)).toBe(false)
    const target = computePinnedWindowRevealScrollTop({ top: 1100, height: 460 }, 0, 800, 2000)
    // 1100 - round((800 - 460) * 0.42) = 1100 - 143 = 957
    expect(target).toBe(957)
  })

  it('aligns tall pinned windows near the top margin instead of cutting off their title bar', () => {
    const target = computePinnedWindowRevealScrollTop({ top: 980, height: 790 }, 0, 800, 2000)
    expect(target).toBe(966)
  })
})
