import { useId, useMemo, useState, useSyncExternalStore } from 'react'
import { Background, BaseEdge, Handle, Position, ReactFlow, type Node, type Edge, type NodeProps, type EdgeProps } from '@xyflow/react'
import { ArrowRight, CircleDot, Maximize, Minus, Plus, Redo2, Undo2, Waypoints } from 'lucide-react'
import { Button } from './Controls'
import type { Arc, Drawing, Point } from './document'
import { routeEdges } from './edgeRouting'
import { useCamera } from './useCamera'

type State = Node<{ initial: boolean; final: boolean }, 'state'>
type Transition = Edge<{ arc: Arc; path: string; label: Point; marker: string; active: string[] }, 'transition'>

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

function TransitionEdge({ data }: EdgeProps<Transition>) {
  const { arc, path, label, marker, active } = data!
  const text = arc.symbols.join(', ')
  const width = Math.max(32, 16 + text.length * 10)
  return <>
    <BaseEdge path={path} markerEnd={marker} interactionWidth={28} />
    <g className="symbol" transform={`translate(${label.x} ${label.y})`}>
      <rect x={-width / 2} y="-15" width={width} height="30" rx="15" />
      <text textAnchor="middle" dy="0.35em">{arc.symbols.map((s, i) =>
        <tspan key={s} className={active.includes(s) ? 'read-symbol' : undefined}>{i ? ', ' : ''}{s}</tspan>)}</text>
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
    focus: string[]
    previous?: string[]
    symbol?: string
    select?: (state: string) => void
    label?: string
  }
  editState?: (id?: string, point?: Point) => void
  editArc?: (arc: Arc) => void
  moveState?: (id: string, point: Point) => void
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
  const marker = useId()
  const { machine, positions } = drawing
  const [dragging, setDragging] = useState<{ id: string; point: Point }>()
  // The portrait view swaps the axes only for display. Saving and undo use document coordinates.
  const narrowPortrait = useSyncExternalStore(watchPortrait, () => portrait.matches)
  // 上下对照时每块画布更接近横屏，保留原坐标方向。
  const vertical = narrowPortrait && !review?.label
  const project = (p: Point) => vertical ? { x: p.y, y: p.x } : p
  const projected = useMemo(() => vertical
    ? Object.fromEntries(machine.states.map(s => [s, { x: positions[s].y, y: positions[s].x }]))
    : positions, [machine.states, positions, vertical])
  const camera = useCamera(projected, revision, vertical)
  const center = (at: Point) => ({ x: at.x + 40, y: at.y + 40 })
  const nodes = useMemo(() => {
    const position = (id: string) => dragging?.id === id ? dragging.point : projected[id]
    const focus = new Set(review?.focus)
    return machine.states.map<State>(id => ({
      className: focus.has(id) ? 'focused' : undefined,
      id, type: 'state', handles: ports, position: { x: position(id).x - 40, y: position(id).y - 40 }, width: 80, height: 80, ariaLabel: '状态 ' + id,
      data: { initial: machine.startState === id, final: machine.acceptStates.includes(id) },
    }))
  }, [machine, projected, dragging, review])
  const routes = useMemo(() => {
    const position = (id: string) => dragging?.id === id ? dragging.point : projected[id]
    return routeEdges(machine, position, vertical)
  }, [machine, projected, dragging, vertical])
  const transitions = useMemo(() => {
    const previous = new Set(review?.previous)
    const reached = new Set(review?.focus)
    return routes.map<Transition>(data => {
      const { source, target, symbols } = data.arc
      // 普通边从上一步出发，ε 边在本步闭包中展开。合并边只强调匹配的符号。
      const active = symbols.filter(s => s === 'ε'
        ? review?.previous && reached.has(source)
        : previous.has(source) && s === review?.symbol)
      return {
        id: JSON.stringify([source, target]), type: 'transition', source, target,
        className: active.length ? 'traversed' : undefined,
        data: { ...data, active, marker: 'url(#' + marker + (active.length ? '-active' : '') + ')' },
        ariaLabel: source + ' 经 ' + symbols.join('、') + ' 到 ' + target,
      }
    })
  }, [routes, review, marker])
  return <div className={review ? 'canvas reviewing' : 'canvas'} ref={camera.container} {...camera.handlers}
    onDoubleClick={e => {
      if (review) return
      if (e.target !== e.currentTarget && !(e.target as Element).classList.contains('react-flow__pane')) return
      const rect = e.currentTarget.getBoundingClientRect()
      const { x, y, zoom } = camera.viewport
      editState?.(undefined, project({ x: (e.clientX - rect.left - x) / zoom, y: (e.clientY - rect.top - y) / zoom }))
    }}>
    <svg width="0" height="0" className="absolute"><defs>
      {[false, true].map(active => <marker key={String(active)} id={marker + (active ? '-active' : '')} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto">
        <path d="M1 1L9 5L1 9" fill="none" stroke={active ? 'var(--action)' : 'var(--line)'} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </marker>)}
    </defs></svg>
    <ReactFlow<State, Transition> id={marker} nodes={nodes} edges={transitions} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
      viewport={camera.viewport} nodesDraggable={!review} nodesConnectable={!review}
      panOnDrag={false} zoomOnDoubleClick={false} zoomOnPinch={false} zoomOnScroll={false}
      minZoom={.15} maxZoom={3} preventScrolling={false} autoPanOnNodeDrag={false}
      nodeDragThreshold={0} deleteKeyCode={null} elementsSelectable={false} panActivationKeyCode={null}
      onNodeDrag={(_, n) => setDragging({ id: n.id, point: center(n.position) })}
      onNodeDragStop={(_, n) => {
        setDragging(undefined)
        const next = project(center(n.position))
        if (next.x !== positions[n.id].x || next.y !== positions[n.id].y) moveState?.(n.id, next) }}
      onNodeClick={(_, n) => {
        if (!review) editState?.(n.id)
        else review.select?.(n.id)
      }}
      onEdgeClick={review ? undefined : (_, edge) => editArc?.(edge.data!.arc)}
      onConnect={review ? undefined : ({ source, target }) => editArc?.({ source, target, symbols: [] })}>
      <Background id={marker} gap={22} size={1} color="var(--dot)" />
    </ReactFlow>
    {!review && <div className="glass history">
      <Button title="撤销" disabled={!undo} onClick={undo}><Undo2 /></Button>
      <Button title="重做" disabled={!redo} onClick={redo}><Redo2 /></Button>
      <i />
      <Button title="自动布局" disabled={!arrange} onClick={arrange}><Waypoints /></Button>
    </div>}
    {review?.label ? <h3 className="canvas-label glass">{review.label}</h3> : <div className="legend glass">
      <span><ArrowRight className="text-accent" />初态</span><span><CircleDot className="text-final" />终态</span>
    </div>}
    <div className="glass zoom">
      <Button title="缩小" onClick={() => camera.zoomBy(1 / 1.2)}><Minus /></Button>
      <Button title="实际大小" onClick={() => camera.zoomBy(1 / camera.viewport.zoom)}>{Math.round(camera.viewport.zoom * 100)}%</Button>
      <Button title="放大" onClick={() => camera.zoomBy(1.2)}><Plus /></Button>
      <i />
      <Button title="适应画布" onClick={() => camera.fit()}><Maximize /></Button>
    </div>
  </div>
}
