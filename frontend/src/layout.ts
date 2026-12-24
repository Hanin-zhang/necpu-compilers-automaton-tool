import ELK, { type ElkNode } from 'elkjs/lib/elk-api'
import workerUrl from 'elkjs/lib/elk-worker.min.js?url'
import type { Automaton } from './automaton'
import type { Point, Positions } from './document'

let engine: InstanceType<typeof ELK> | undefined

// 以从初态出发的最短步数分层。回边、自环和同层转移只参与绘制，
// 避免把两个相互可达的分支排成一条遮挡其他连线的长链。
function graphFor(m: Automaton, states: string[]): ElkNode {
  const ids = new Map(states.map((s, i) => [s, 'n' + i]))
  const depth = new Map<string, number>()
  const edges: ElkNode['edges'] = []
  for (const root of states) {
    if (depth.has(root)) continue
    depth.set(root, 0)
    const queue = [root]
    for (const source of queue) {
      const next = depth.get(source)! + 1
      const neighbors = new Set(Object.values(m.matrix[source]).flat())
      for (const target of neighbors) {
        if (!depth.has(target)) {
          depth.set(target, next)
          queue.push(target)
        }
        if (depth.get(target) === next) {
          edges.push({ id: 'e' + edges.length, sources: [ids.get(source)!], targets: [ids.get(target)!] })
        }
      }
    }
  }
  return {
    id: 'root',
    children: states.map(s => ({ id: ids.get(s)!, width: 80, height: 80 })),
    edges,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': 'RIGHT',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      'elk.layered.spacing.nodeNodeBetweenLayers': '164',
      'elk.spacing.nodeNode': '164',
      'elk.spacing.componentComponent': '140',
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    },
  }
}

export function freePosition(start: Point, occupied: Point[]) {
  const point = { ...start }
  while (occupied.some(p => Math.hypot(p.x - point.x, p.y - point.y) < 112)) {
    point.y += 144
  }
  return point
}

export async function arrange(m: Automaton, previous: Positions = {}): Promise<Positions> {
  const order = [m.startState, ...m.states.filter(s => s !== m.startState)]
  const retained = order.filter(s => Object.hasOwn(previous, s))
  const positions = new Map(retained.map(s => [s, previous[s]]))
  if (retained.length === order.length) return Object.fromEntries(positions)

  engine ??= new ELK({ workerUrl, algorithms: ['layered'] })
  const result = await engine.layout(graphFor(m, order))
  const byId = new Map(result.children?.map(node => [node.id, node]))
  const occupied = [...positions.values()]
  // 增量编辑时以一个已有节点为锚点，仅给新增状态计算位置。
  const anchor = retained[0] ?? m.startState
  const origin = byId.get('n' + order.indexOf(anchor))!
  const offsetX = (positions.get(anchor)?.x ?? 0) - origin.x!
  const offsetY = (positions.get(anchor)?.y ?? 0) - origin.y!
  for (const [i, state] of order.entries()) {
    if (positions.has(state)) continue
    const node = byId.get('n' + i)!
    const at = { x: node.x! + offsetX, y: node.y! + offsetY }
    const point = retained.length ? freePosition(at, occupied) : at
    positions.set(state, point)
    occupied.push(point)
  }
  return Object.fromEntries(positions)
}
