import { useMemo, useState, useSyncExternalStore } from 'react'
import { Background, BaseEdge, Handle, Position, ReactFlow, type Node, type Edge, type NodeProps, type EdgeProps } from '@xyflow/react'
import { ArrowRight, CircleDot, Maximize, Minus, Plus, Redo2, Undo2, Waypoints, X } from 'lucide-react'
import { Button } from './Controls'
import { edges, type Arc, type Drawing, type Point } from './document'
import { useCamera } from './useCamera'

type State = Node<{ initial: boolean; final: boolean }, 'state'>
type Transition = Edge<{ arc: Arc; from: Point; to: Point; bend: number; below: boolean }, 'transition'>

function StateNode({ id, data }: NodeProps<State>) {
  return <div className={'state-node' + (data.initial ? ' initial' : '') + (data.final ? ' final' : '')}>
    {data.initial && <svg className="start-line" viewBox="0 0 63 18" fill="none" aria-label="初态">
      <path d="M1 9H59 M49 3L59 9L49 15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>}
    <span title={id}>{id}</span>
    <Handle type="target" position={Position.Left} />
    <Handle type="source" position={Position.Right} />
  </div>
}

// A long return edge can otherwise hide its symbol directly behind an intermediate state.
function bendFor(p: Point, q: Point, reverse: boolean, centers: Point[]) {
  const dx = q.x - p.x, dy = q.y - p.y
  const length = Math.hypot(dx, dy)
  let bend = reverse ? Math.min(110, length * .43) : 0
  if (length < 180) return bend
  for (const at of centers) {
    const x = at.x - p.x, y = at.y - p.y
    const t = (x * dx + y * dy) / (length * length)
    if (t <= 0 || t >= 1) continue
    const offset = (y * dx - x * dy) / length
    if (Math.abs(offset) < 62) {
      const needed = Math.min(360, (80 + Math.max(0, offset)) / (2 * t * (1 - t)))
      bend = Math.max(bend, needed)
    }
  }
  return bend
}

function curve(p: Point, q: Point, loop: boolean, bend: number, below: boolean) {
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
  return {
    path: `M${a.x},${a.y} Q${center.x},${center.y} ${b.x},${b.y}`,
    label: { x: (a.x + b.x + 2 * center.x) / 4, y: (a.y + b.y + 2 * center.y) / 4 },
  }
}

function TransitionEdge({ data }: EdgeProps<Transition>) {
  const { from, to, arc, bend, below } = data!
  const { path, label } = curve(from, to, arc.source === arc.target, bend, below)
  const text = arc.symbols.join(', ')
  const width = Math.max(32, 16 + text.length * 10)
  return <>
    <BaseEdge path={path} markerEnd="url(#tip)" interactionWidth={28} />
    <g className="symbol" transform={`translate(${label.x} ${label.y})`}>
      <rect x={-width / 2} y="-15" width={width} height="30" rx="15" />
      <text textAnchor="middle" dy="0.35em">{text}</text>
    </g>
  </>
}

// Fixed 80px circles have known ports. Keep them available between drag frames.
const ports: State['handles'] = [
  { type: 'target', position: Position.Left, x: -7, y: 33, width: 14, height: 14 },
  { type: 'source', position: Position.Right, x: 73, y: 33, width: 14, height: 14 },
]
const nodeTypes = { state: StateNode }
const edgeTypes = { transition: TransitionEdge }

type Props = {
  drawing: Drawing
  revision: number
  review?: {
    original: boolean
    minimized: boolean
    focus: string[]
    select: (state: string) => void
    switchView: (original: boolean) => void
    exit: () => void
  }
  editState: (id?: string, point?: Point) => void
  editArc: (arc: Arc) => void
  moveState: (id: string, point: Point) => void
  arrange?: () => void
  undo?: () => void
  redo?: () => void
}

const portrait = window.matchMedia('(max-width: 600px) and (orientation: portrait)')
function watchPortrait(callback: () => void) {
  portrait.addEventListener('change', callback)
  return () => portrait.removeEventListener('change', callback)
}

export default function Diagram({ drawing, revision, review, editState, editArc, moveState, arrange, undo, redo }: Props) {
  const { machine, positions } = drawing
  const [dragging, setDragging] = useState<{ id: string; point: Point }>()
  // The portrait view swaps the axes only for display. Saving and undo use document coordinates.
  const vertical = useSyncExternalStore(watchPortrait, () => portrait.matches)
  const project = (p: Point) => vertical ? { x: p.y, y: p.x } : p
  const projected = useMemo(() => vertical
    ? Object.fromEntries(machine.states.map(s => [s, { x: positions[s].y, y: positions[s].x }]))
    : positions, [machine.states, positions, vertical])
  const camera = useCamera(projected, revision, vertical)
  const center = (at: Point) => ({ x: at.x + 40, y: at.y + 40 })
  const { nodes, transitions } = useMemo(() => {
    const position = (id: string) => dragging?.id === id ? dragging.point : projected[id]
    const focus = new Set(review?.focus)
    const nodes: State[] = machine.states.map(id => ({
      className: focus.has(id) ? 'focused' : undefined,
      id, type: 'state', handles: ports, position: { x: position(id).x - 40, y: position(id).y - 40 }, width: 80, height: 80, ariaLabel: '状态 ' + id,
      data: { initial: machine.startState === id, final: machine.acceptStates.includes(id) },
    }))
    const centers = machine.states.map(position)
    const arcs = edges(machine)
    const pairs = new Set(arcs.map(a => JSON.stringify([a.source, a.target])))
    const transitions: Transition[] = arcs.map(arc => {
      const { source, target } = arc
      const from = position(source), to = position(target)
      const reverse = pairs.has(JSON.stringify([target, source]))
      return {
        id: JSON.stringify([source, target]), type: 'transition', source, target,
        ariaLabel: `${source} 经 ${arc.symbols.join('、')} 到 ${target}`,
        data: { arc, from, to, bend: bendFor(from, to, reverse, centers),
          below: vertical && source !== machine.startState },
      }
    })
    return { nodes, transitions }
  }, [machine, projected, dragging, vertical, review])
  return <div className={review ? 'canvas reviewing' : 'canvas'} ref={camera.container} {...camera.handlers}
    onDoubleClick={e => {
      if (review) return
      if (e.target !== e.currentTarget && !(e.target as Element).classList.contains('react-flow__pane')) return
      const rect = e.currentTarget.getBoundingClientRect()
      const { x, y, zoom } = camera.viewport
      editState(undefined, project({ x: (e.clientX - rect.left - x) / zoom, y: (e.clientY - rect.top - y) / zoom }))
    }}>
    <svg width="0" height="0" className="absolute"><defs>
      <marker id="tip" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M1 1L9 5L1 9" fill="none" stroke="var(--line)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </marker>
    </defs></svg>
    <ReactFlow<State, Transition> nodes={nodes} edges={transitions} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      viewport={camera.viewport} nodesDraggable={!review} nodesConnectable={!review}
      panOnDrag={false} zoomOnDoubleClick={false} zoomOnPinch={false} zoomOnScroll={false}
      minZoom={.15} maxZoom={3} preventScrolling={false} autoPanOnNodeDrag={false}
      nodeDragThreshold={0} deleteKeyCode={null} elementsSelectable={false} panActivationKeyCode={null}
      onNodeDrag={(_, n) => setDragging({ id: n.id, point: center(n.position) })}
      onNodeDragStop={(_, n) => {
        setDragging(undefined)
        const next = project(center(n.position))
        if (next.x !== positions[n.id].x || next.y !== positions[n.id].y) moveState(n.id, next) }}
      onNodeClick={(_, n) => {
        if (!review) editState(n.id)
        else if (!review.original) review.select(n.id)
      }}
      onEdgeClick={review ? undefined : (_, edge) => editArc(edge.data!.arc)}
      onConnect={review ? undefined : ({ source, target }) => editArc({ source, target, symbols: [] })}>
      <Background gap={22} size={1} color="var(--dot)" />
    </ReactFlow>
    {review ? <div className="glass history switch-view">
      <Button aria-pressed={review.original} onClick={() => review.switchView(true)}>原图</Button>
      <Button aria-pressed={!review.original} onClick={() => review.switchView(false)}>{review.minimized ? '最小 DFA' : 'DFA'}</Button>
      <i />
      <Button title="返回编辑" onClick={review.exit}><X /></Button>
    </div> : <div className="glass history">
      <Button title="撤销" disabled={!undo} onClick={undo}><Undo2 /></Button>
      <Button title="重做" disabled={!redo} onClick={redo}><Redo2 /></Button>
      <i />
      <Button title="自动布局" disabled={!arrange} onClick={arrange}><Waypoints /></Button>
    </div>}
    <div className="legend glass">
      <span><ArrowRight className="text-accent" />初态</span><span><CircleDot className="text-final" />终态</span>
    </div>
    <div className="glass zoom">
      <Button title="缩小" onClick={() => camera.zoomBy(1 / 1.2)}><Minus /></Button>
      <Button title="实际大小" onClick={() => camera.zoomBy(1 / camera.viewport.zoom)}>{Math.round(camera.viewport.zoom * 100)}%</Button>
      <Button title="放大" onClick={() => camera.zoomBy(1.2)}><Plus /></Button>
      <i />
      <Button title="适应画布" onClick={() => camera.fit()}><Maximize /></Button>
    </div>
  </div>
}
