import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { animate, useMotionValue, useReducedMotion } from 'motion/react'
import type { Viewport } from '@xyflow/react'
import type { Point, Positions } from './document'

export const spring = { type: 'spring', stiffness: 380, damping: 36 } as const
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v))

export function rubber(value: number, low: number, high: number) {
  const edge = clamp(value, low, high)
  const distance = value - edge
  return edge + distance / (2 + Math.abs(distance) / 84)
}

export function bounds(points: Positions) {
  const list = Object.values(points)
  const xs = list.map(p => p.x), ys = list.map(p => p.y)
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }
}

export function useCamera(positions: Positions, revision: number, portrait: boolean) {
  const container = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const x = useMotionValue(0), y = useMotionValue(0), z = useMotionValue(1)
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, zoom: 1 })
  const read = useCallback(() => ({ x: x.get(), y: y.get(), zoom: z.get() }), [x, y, z])
  const box = useRef(bounds(positions))
  box.current = bounds(positions)
  const motion = useRef({ x: 0, y: 0, time: 0 })
  const pointers = useRef(new Map<number, Point>())
  const raw = useRef({ x: 0, y: 0 })

  const stop = useCallback(() => {
    x.stop()
    y.stop()
    z.stop()
  }, [x, y, z])

  const move = useCallback((next: Viewport, immediate = false) => {
    const { clientWidth: w, clientHeight: h } = container.current!
    const { left, right, top, bottom } = box.current
    const k = next.zoom
    const limit = immediate && !reduce ? rubber : clamp
    // Keep part of the graph reachable. During a gesture the boundary yields to the pointer.
    const nx = limit(next.x, w * .22 - right * k, w * .78 - left * k)
    const ny = limit(next.y, h * .24 - bottom * k, h * .76 - top * k)
    if (immediate || reduce) {
      x.jump(nx)
      y.jump(ny)
      z.jump(k)
    } else {
      animate(x, nx, spring)
      animate(y, ny, spring)
      animate(z, k, spring)
    }
  }, [reduce, x, y, z])

  const fit = useCallback((instant = false) => {
    const { clientWidth: w, clientHeight: h } = container.current!
    const { left, right, top, bottom } = box.current
    // Portrait loops extend 118 units from their state. Keep them clear of both floating toolbars.
    const marginY = portrait ? 136 : 78
    const zoom = clamp(Math.min((w - 32) / (right - left + 200), (h - 156) / (bottom - top + 2 * marginY)), .18, 1.24)
    move({ x: (w - (left + right) * zoom) / 2, y: (h - (top + bottom) * zoom) / 2, zoom }, instant)
  }, [move, portrait])

  const zoomBy = useCallback((ratio: number, anchor?: Point) => {
    const { clientWidth: w, clientHeight: h } = container.current!
    const origin = anchor ?? { x: w / 2, y: h / 2 }
    const before = read()
    const zoom = clamp(before.zoom * ratio, .15, 3)
    const factor = zoom / before.zoom
    move({ zoom, x: origin.x + (before.x - origin.x) * factor, y: origin.y + (before.y - origin.y) * factor }, !!anchor)
  }, [move, read])

  useLayoutEffect(() => {
    const el = container.current!
    const sync = () => setViewport(read())
    const off = [x, y, z].map(v => v.on('change', sync))
    const resize = new ResizeObserver(() => fit(true))
    resize.observe(el)
    fit(true)
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = el.getBoundingClientRect()
      zoomBy(Math.exp(-event.deltaY * .002), { x: event.clientX - rect.left, y: event.clientY - rect.top })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      off.forEach(fn => fn())
      resize.disconnect()
      el.removeEventListener('wheel', wheel)
      stop()
    }
  }, [x, y, z, read, fit, stop, zoomBy])

  useEffect(() => { fit() }, [fit, revision])

  function begin(e: PointerEvent<HTMLDivElement>) {
    stop()
    if (e.button !== 0 || !(e.target as Element).closest('.react-flow__pane') ||
      (e.target as Element).closest('.react-flow__node, .react-flow__edge, button')) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    e.currentTarget.setPointerCapture(e.pointerId)
    raw.current = read()
    motion.current = { x: 0, y: 0, time: e.timeStamp }
  }

  function drag(e: PointerEvent<HTMLDivElement>) {
    const active = pointers.current
    const old = active.get(e.pointerId)
    if (!old) return
    const current = { x: e.clientX, y: e.clientY }
    active.set(e.pointerId, current)
    const other = Array.from(active).find(([id]) => id !== e.pointerId)?.[1]
    if (other) {
      const rect = e.currentTarget.getBoundingClientRect()
      const distance = (p: Point) => Math.hypot(p.x - other.x, p.y - other.y)
      zoomBy(distance(current) / Math.max(1, distance(old)), { x: other.x - rect.left, y: other.y - rect.top })
      return
    }
    const dx = current.x - old.x, dy = current.y - old.y
    const dt = Math.max(8, e.timeStamp - motion.current.time)
    motion.current = { x: dx / dt, y: dy / dt, time: e.timeStamp }
    raw.current.x += dx
    raw.current.y += dy
    move({ ...raw.current, zoom: z.get() }, true)
  }

  function release(e: PointerEvent<HTMLDivElement>) {
    if (!pointers.current.delete(e.pointerId)) return
    if (pointers.current.size) {
      raw.current = read()
      motion.current = { x: 0, y: 0, time: 0 }
      return
    }
    const v = motion.current
    const coast = !reduce && e.type === 'pointerup' && e.timeStamp - v.time < 80 ? 110 : 0
    move({ x: x.get() + clamp(v.x * coast, -210, 210), y: y.get() + clamp(v.y * coast, -210, 210), zoom: z.get() })
  }

  return { container, viewport, fit, zoomBy, handlers: {
    onPointerDownCapture: begin, onPointerMove: drag, onPointerUp: release,
    onPointerCancel: release, onLostPointerCapture: release,
  } }
}
