import type { Automaton } from './automaton'
import { edges, type Arc, type Point } from './document'

// Check both sides of a long edge. A one-sided detour can run through the other branch of a union.
function bendFor(p: Point, q: Point, reverse: boolean, centers: Point[], labels: Point[]) {
  const dx = q.x - p.x, dy = q.y - p.y
  const length = Math.hypot(dx, dy)
  if (reverse && length < 360) return Math.min(110, length * .43)
  if (length < 180) return 0

  // In coordinates along the chord, a quadratic Bézier has offset 2t(1-t) × bend.
  const obstacles: { t: number; offset: number; radius: number; weight: number }[] = []
  function project(at: Point, radius: number, weight: number) {
    const x = at.x - p.x, y = at.y - p.y
    const t = (x * dx + y * dy) / (length * length)
    const offset = (y * dx - x * dy) / length
    if (t > 0 && t < 1 && Math.abs(offset) < 320) obstacles.push({ t, offset, radius, weight })
  }
  centers.forEach(at => project(at, 68, 100))
  labels.forEach(at => project(at, 44, 20))

  let best = 0, cost = Infinity
  const candidates = reverse ? [110, 250, 360, 480] : [0, 140, -140, 250, -250, 360, -360, 480, -480]
  for (const bend of candidates) {
    let penalty = Math.abs(bend)
    for (const { t, offset, radius, weight } of obstacles) {
      const slope = 2 * bend * (1 - 2 * t) / length
      const gap = Math.abs(2 * t * (1 - t) * bend - offset) / Math.hypot(1, slope)
      penalty += Math.max(0, radius - gap) * weight
    }
    if (penalty < cost) { best = bend; cost = penalty }
    if (penalty === Math.abs(bend)) break
  }
  return best
}

function curve(p: Point, q: Point, loop: boolean, bend: number, below: boolean, tracks: Point[]) {
  if (loop && below) return {
    path: `M${p.x - 24},${p.y + 32} c-68,94 116,94 48,2`,
    label: { x: p.x, y: p.y + 103 },
  }
  if (loop) return {
    path: `M${p.x - 24},${p.y - 32} c-68,-94 116,-94 48,-2`,
    label: { x: p.x, y: p.y - 103 },
  }
  const dx = q.x - p.x, dy = q.y - p.y
  const length = Math.hypot(dx, dy) || 1
  const center = { x: (p.x + q.x) / 2 - dy / length * bend, y: (p.y + q.y) / 2 + dx / length * bend }
  function tangent(at: Point, radius: number) {
    const r = radius / (Math.hypot(center.x - at.x, center.y - at.y) || 1)
    return { x: at.x + (center.x - at.x) * r, y: at.y + (center.y - at.y) * r }
  }
  const a = tangent(p, 41), b = tangent(q, 44)
  const point = (t: number) => ({
    x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * center.x + t ** 2 * b.x,
    y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * center.y + t ** 2 * b.y,
  })
  // If curves cross at the midpoint, slide the label along its own curve.
  const label = [.5, .38, .62, .25, .75].map(point).find(at =>
    !tracks.some(other => Math.abs(at.x - other.x) < 30 && Math.abs(at.y - other.y) < 28))
  const steps = Math.min(64, Math.ceil((length + Math.abs(bend)) / 24))
  for (let i = 1; i < steps; i++) tracks.push(point(i / steps))
  return {
    path: `M${a.x},${a.y} Q${center.x},${center.y} ${b.x},${b.y}`,
    label: label ?? point(.5),
  }
}

export function routeEdges(machine: Automaton, position: (id: string) => Point, vertical: boolean) {
  const centers = machine.states.map(position)
  const arcs = edges(machine)
  const pairs = new Set(arcs.map(a => JSON.stringify([a.source, a.target])))
  // Route self-loops and short edges first so return edges can avoid their labels.
  const labels: Point[] = [], tracks: Point[] = []
  const length = (arc: Arc) => {
    const a = position(arc.source), b = position(arc.target)
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  return arcs.sort((a, b) => length(a) - length(b)).map(arc => {
    const { source, target } = arc
    const from = position(source), to = position(target)
    const reverse = pairs.has(JSON.stringify([target, source]))
    const below = vertical ? source !== machine.startState
      : centers.some(at => Math.abs(at.x - from.x) < 65 && at.y < from.y && from.y - at.y < 320)
    const bend = bendFor(from, to, reverse, centers, labels)
    const route = curve(from, to, source === target, bend, below, tracks)
    labels.push(route.label)
    return { arc, ...route }
  })
}
