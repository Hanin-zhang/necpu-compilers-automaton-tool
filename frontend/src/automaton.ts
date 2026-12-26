export type Automaton = {
  states: string[]
  alphabet: string[]
  startState: string
  acceptStates: string[]
  matrix: Record<string, Record<string, string[]>>
}

export type Step = {
  source: string
  symbol: string
  moved: string[]
  target: string
  discovered: boolean
}

export type Determinization = {
  dfa: Automaton
  subsets: Record<string, string[]>
  steps: Step[]
}

export type Minimization = {
  dfa: Automaton
  alreadyMinimal: boolean
  removed: string[]
  trap: string | null
  missingTransitions: number
  partitions: string[][][]
  mapping: Record<string, string>
}

export type Definition = Record<keyof Automaton, string>

export const samples: { name: string; data: Definition }[] = [
  {
    name: 'A · 三状态自动机',
    data: {
      states: '0, 1, 2', alphabet: 'a, b', startState: '0', acceptStates: '2',
      matrix: '0  a  1\n0  b  0\n1  b  2',
    },
  },
  {
    name: 'B · 含等价状态的 DFA',
    data: {
      states: 'A, B, C, D', alphabet: 'a, b', startState: 'A', acceptStates: 'D',
      matrix: 'A  a  B\nA  b  C\nB  a  D\nB  b  A\nC  a  D\nC  b  A\nD  a  D\nD  b  D',
    },
  },
  {
    name: 'ε · 空转移与多目标',
    data: {
      states: '0, 1, 2', alphabet: 'a, b', startState: '0', acceptStates: '2',
      matrix: '0  ε  1\n0  a  0  1\n1  b  2',
    },
  },
  {
    name: 'ε 环 · 非确定分支',
    data: {
      states: '0, 1, 2', alphabet: 'a', startState: '0', acceptStates: '2',
      matrix: '0  ε  1\n1  ε  0\n0  a  1\n1  a  2',
    },
  },
]

export class DefinitionError extends Error {
  constructor(readonly field: string, message: string) {
    super(message)
  }
}

const tokens = (value: string) => value.split(/[\s,，]+/).filter(Boolean)

export function parseDefinition(data: Definition): Automaton {
  // 用户可自由命名状态，避免把 constructor 等名称当成对象的原型属性。
  const matrix: Automaton['matrix'] = Object.create(null)
  data.matrix.split('\n').forEach((line, i) => {
    if (!line.trim()) return
    const [source, symbol, ...targets] = tokens(line)
    if (!targets.length) {
      throw new DefinitionError('matrix', `第 ${i + 1} 行缺少信息，请依次输入起点、符号和目标状态`)
    }
    const row = matrix[source] ??= Object.create(null)
    const cell = row[symbol] ??= []
    for (const t of targets) cell.push(t)
  })
  return {
    states: tokens(data.states),
    alphabet: tokens(data.alphabet),
    startState: data.startState.trim(),
    acceptStates: tokens(data.acceptStates),
    matrix,
  }
}

export async function validate(data: Definition, signal: AbortSignal): Promise<Automaton> {
  return validateMachine(parseDefinition(data), signal)
}

export async function validateMachine(input: Automaton, signal: AbortSignal): Promise<Automaton> {
  return postMachine('/api/automata/validate', input, signal)
}

export function determinize(input: Automaton, signal: AbortSignal): Promise<Determinization> {
  return postMachine('/api/automata/determinize', input, signal)
}

export function minimize(input: Automaton, signal: AbortSignal): Promise<Minimization> {
  return postMachine('/api/automata/minimize', input, signal)
}

export type RegexResult = { expression: string; eliminationOrder: string[] }

export function toRegex(input: Automaton, signal: AbortSignal): Promise<RegexResult> {
  return postMachine('/api/automata/to-regex', input, signal)
}

export function fromRegex(expression: string, signal: AbortSignal): Promise<Automaton> {
  return postMachine('/api/automata/from-regex', { expression }, signal)
}

export type Simulation = { frames: string[][]; accepted: boolean }

export function simulate(machine: Automaton, symbols: string[], signal: AbortSignal): Promise<Simulation> {
  return postMachine('/api/automata/simulate', { machine, symbols }, signal)
}

async function postMachine<T>(url: string, input: object, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
    signal,
  })
  if (response.status === 400) {
    const problem = await response.json()
    throw new DefinitionError(problem.field, problem.message)
  }
  if (!response.ok) throw new Error('Service unavailable')
  return response.json()
}
