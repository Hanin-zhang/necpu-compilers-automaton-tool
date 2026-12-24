import { arrange, freePosition } from './layout'
import { DefinitionError, validateMachine, parseDefinition, samples, type Automaton, type Definition } from './automaton'

export type Point = { x: number; y: number }
export type Positions = Record<string, Point>
export type Drawing = { name: string; machine: Automaton; positions: Positions }
export type Arc = { source: string; target: string; symbols: string[] }

export const examples = [
  { name: '连续相同符号', data: {
    states: 'q0 q1 q2 q3', startState: 'q0', acceptStates: 'q3', alphabet: 'a b',
    matrix: 'q0 a q1\nq0 b q2\nq1 a q3\nq1 b q2\nq2 a q1\nq2 b q3\nq3 a q3\nq3 b q3',
  } },
  ...samples,
]

export function columns(m: Automaton) {
  return m.states.some(s => Object.hasOwn(m.matrix[s] ?? {}, 'ε')) ? [...m.alphabet, 'ε'] : m.alphabet
}

// A complete matrix is the only source of transitions. Coordinates never enter the matrix.
export function complete(m: Automaton): Automaton {
  const keys = columns(m)
  const matrix = Object.fromEntries(m.states.map(state => {
    const row = Object.hasOwn(m.matrix, state) ? m.matrix[state] : {}
    const cells = keys.map(symbol => {
      const targets = Object.hasOwn(row, symbol) ? row[symbol] : []
      return [symbol, [...new Set(targets)].sort()]
    })
    return [state, Object.fromEntries(cells)]
  }))
  return { ...m, matrix }
}

export function edges(m: Automaton): Arc[] {
  const result: Arc[] = []
  const keys = columns(m)
  for (const source of m.states) {
    const groups = new Map<string, string[]>()
    for (const symbol of keys) {
      for (const target of m.matrix[source][symbol]) {
        const list = groups.get(target) ?? []
        list.push(symbol)
        groups.set(target, list)
      }
    }
    groups.forEach((symbols, target) => result.push({ source, target, symbols }))
  }
  return result
}

export function definition(m: Automaton): Definition {
  return {
    states: m.states.join(', '), alphabet: m.alphabet.join(', '),
    startState: m.startState, acceptStates: m.acceptStates.join(', '),
    matrix: edges(m).flatMap(({ source, target, symbols }) =>
      symbols.map(symbol => [source, symbol, target].join('  '))).join('\n'),
  }
}

function exampleLayout(states: string[]): Positions {
  const count = states.length
  const width = Math.ceil(Math.sqrt(count))
  return Object.fromEntries(states.map((s, i) => {
    if (count < 4) return [s, { x: i * 224, y: 0 }]
    if (count === 4) return [s, [{ x: -264, y: 0 }, { x: 0, y: -148 },
      { x: 0, y: 148 }, { x: 264, y: 0 }][i]]
    return [s, { x: (i % width) * 210, y: Math.floor(i / width) * 186 }]
  }))
}

export function example(i: number): Drawing {
  const { name, data } = examples[i]
  const machine = complete(parseDefinition(data))
  return { name, machine, positions: exampleLayout(machine.states) }
}

export function moveState(d: Drawing, id: string, point: Point): Drawing {
  return { ...d, positions: { ...d.positions, [id]: point } }
}

export function addColumn(m: Automaton, symbol: string): Automaton {
  if (!symbol || /[\s,，]/.test(symbol)) throw new Error('请填写一个不含空格或逗号的符号')
  if (columns(m).includes(symbol)) throw new Error('矩阵中已有这个符号')
  if (symbol === 'ε') return setCell(m, m.startState, symbol, [])
  return complete({ ...m, alphabet: [...m.alphabet, symbol] })
}

export function setCell(m: Automaton, source: string, symbol: string, targets: string[]): Automaton {
  const row = { ...m.matrix[source], [symbol]: [...new Set(targets)] }
  return complete({ ...m, matrix: { ...m.matrix, [source]: row } })
}

export function setArc(m: Automaton, arc: Arc, remove?: Arc): Automaton {
  const copy = structuredClone(m)
  if (remove) {
    const row = copy.matrix[remove.source]
    for (const s of remove.symbols) row[s] = row[s].filter(t => t !== remove.target)
  }
  for (const s of arc.symbols) {
    if (s !== 'ε' && !copy.alphabet.includes(s)) copy.alphabet.push(s)
    const row = copy.matrix[arc.source]
    const current = Object.hasOwn(row, s) ? row[s] : []
    copy.matrix[arc.source] = { ...row, [s]: [...current, arc.target] }
  }
  return complete(copy)
}

export function removeState(d: Drawing, id: string): Drawing {
  const m = structuredClone(d.machine)
  m.states = m.states.filter(s => s !== id)
  if (!m.states.length) throw new Error('请保留至少一个状态')
  if (m.startState === id) m.startState = m.states[0]
  m.acceptStates = m.acceptStates.filter(s => s !== id)
  delete m.matrix[id]
  for (const row of Object.values(m.matrix)) {
    for (const k of Object.keys(row)) row[k] = row[k].filter(t => t !== id)
  }
  const positions = { ...d.positions }
  delete positions[id]
  return { ...d, machine: m, positions }
}

export function saveState(d: Drawing, old: string | undefined, id: string, initial: boolean, final: boolean, point?: Point): Drawing {
  if (!id || /[\s,，]/.test(id)) throw new Error('状态名不能为空或包含逗号、空格')
  if (id !== old && d.machine.states.includes(id)) throw new Error('这个状态名已存在')
  const m = d.machine
  const rename = (s: string) => s === old ? id : s
  const states = old ? m.states.map(rename) : [...m.states, id]
  const acceptStates = m.acceptStates.filter(s => s !== old)
  if (final) acceptStates.push(id)
  const matrix = Object.fromEntries(m.states.map(s => [rename(s), Object.fromEntries(
    Object.entries(m.matrix[s]).map(([k, targets]) => [k, targets.map(rename)]),
  )]))
  const at = old ? d.positions[old] : freePosition(point ?? { x: 0, y: 0 }, Object.values(d.positions))
  const machine = complete({ ...m, states, startState: initial ? id : rename(m.startState), acceptStates, matrix })
  const positions = { ...d.positions, [id]: at }
  if (old && old !== id) delete positions[old]
  return { ...d, machine, positions }
}

export function csv(m: Automaton) {
  const keys = columns(m)
  const rows = [['状态', ...keys], ...m.states.map(s => [s, ...keys.map(k => {
    const targets = m.matrix[s][k]
    return targets.length ? '{' + targets.join(', ') + '}' : '∅'
  })])]
  return '\ufeff' + rows.map(row => row.map(text => {
    const safe = /^[=+@\-]/.test(text) ? "'" + text : text
    return '"' + safe.replaceAll('"', '""') + '"'
  }).join(',')).join('\r\n')
}

export function download(filename: string, text: string, type: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([text], { type }))
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export async function decodeDrawing(text: string, signal: AbortSignal): Promise<Drawing> {
  const raw = JSON.parse(text)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new DefinitionError('file', '请选择包含自动机定义的 JSON 对象')
  }
  const { name, positions, machine: wrapped, ...plain } = raw
  const machine = await validateMachine(wrapped ?? plain, signal)
  signal.throwIfAborted()
  if ([...machine.states, ...machine.alphabet].some(id => /[\s,，]/.test(id))) {
    throw new DefinitionError('file', '状态名和符号不能包含空格或逗号')
  }
  const title = typeof name === 'string' && name.trim() ? name.trim() : '导入的自动机'
  if (positions === undefined) return { name: title, machine, positions: await arrange(machine) }
  const points = machine.states.map(s => {
    const p = positions?.[s]
    if (Array.isArray(positions) || !Number.isFinite(p?.x) || !Number.isFinite(p?.y)
        || Math.max(Math.abs(p.x), Math.abs(p.y)) > 1e6) {
      throw new DefinitionError('positions', '状态 “' + s + '” 的坐标无效')
    }
    return [s, { x: p.x, y: p.y }]
  })
  return { name: title, machine, positions: Object.fromEntries(points) }
}
