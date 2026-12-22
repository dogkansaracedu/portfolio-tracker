export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The worst width-to-height ratio in a strip of tiles laid along `side`. */
function worstRatio(areas: readonly number[], side: number): number {
  const sum = areas.reduce((a, b) => a + b, 0)
  return Math.max(...areas.map((area) =>
    Math.max((side * side * area) / (sum * sum), (sum * sum) / (side * side * area))))
}

/** Squarified treemap: one rectangle per value, in the same order, areas
 *  proportional to the values, shapes as close to square as the order allows.
 *  Values must be positive; largest first gives the best shapes. */
export function squarify(values: readonly number[], box: Rect): Rect[] {
  const total = values.reduce((a, b) => a + b, 0)
  if (total <= 0 || box.width <= 0 || box.height <= 0) return []
  const perUnit = (box.width * box.height) / total
  const areas = values.map((v) => v * perUnit)

  const rects: Rect[] = []
  let { x, y, width, height } = box
  let from = 0
  while (from < areas.length) {
    const side = Math.min(width, height)
    let to = from + 1
    while (
      to < areas.length &&
      worstRatio(areas.slice(from, to + 1), side) <= worstRatio(areas.slice(from, to), side)
    ) to++

    const strip = areas.slice(from, to)
    const depth = strip.reduce((a, b) => a + b, 0) / side
    let along = 0
    for (const area of strip) {
      const length = area / depth
      rects.push(width >= height
        ? { x, y: y + along, width: depth, height: length }
        : { x: x + along, y, width: length, height: depth })
      along += length
    }
    if (width >= height) {
      x += depth
      width -= depth
    } else {
      y += depth
      height -= depth
    }
    from = to
  }
  return rects
}

/** Two treemaps in one box: `main` first, `rest` in a strip at the far end of
 *  the longer side. Areas stay proportional across both. */
export function squarifyWithRest(
  main: readonly number[], rest: readonly number[], width: number, height: number,
): { main: Rect[]; rest: Rect[] } {
  const sum = (values: readonly number[]) => values.reduce((a, b) => a + b, 0)
  const total = sum(main) + sum(rest)
  const share = total > 0 ? sum(main) / total : 0
  const wide = width >= height
  const cut = (wide ? width : height) * share
  return {
    main: squarify(main, wide ? { x: 0, y: 0, width: cut, height } : { x: 0, y: 0, width, height: cut }),
    rest: squarify(rest, wide
      ? { x: cut, y: 0, width: width - cut, height }
      : { x: 0, y: cut, width, height: height - cut }),
  }
}
