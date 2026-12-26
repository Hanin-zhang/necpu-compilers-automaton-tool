import { useEffect, useRef, useState } from 'react'
import { DefinitionError, determinize, minimize, type Determinization, type Minimization, type Step } from './automaton'
import { usePlayback } from './Playback'
import { arrange } from './layout'
import type { Drawing } from './document'

export type Operation = 'determinize' | 'minimize'

export type Preview = {
  source: Drawing
  result: Determinization | Minimization
  drawing: Drawing
  groups: Record<string, string[]>
  original: boolean
  compare?: boolean
  round?: number
  selected: string
  step?: Step
  cell?: Pick<Step, 'source' | 'symbol'>
}

export function useTransformation(drawing: Drawing) {
  const [base, setPreview] = useState<Preview>()
  const result = base?.result
  const player = usePlayback(!result ? -1 : 'steps' in result ? result.steps.length : result.partitions.length - 1)
  let preview = base
  if (base && result && player.index >= 0) {
    if ('steps' in result) {
      const step = result.steps[player.index - 1]
      preview = { ...base, selected: step?.target ?? result.dfa.startState, step, cell: step }
    } else {
      preview = { ...base, round: player.index, selected: '', cell: undefined }
    }
  }
  const [pending, setPending] = useState<Operation>()
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)

  function reset() {
    player.seek(-1)
    active.current?.abort()
    setPending(undefined)
    setError('')
    setPreview(undefined)
  }
  useEffect(() => () => active.current?.abort(), [])

  async function run(action: Operation) {
    // 从确定化预览继续时，保留该 DFA 作为对照。失败或取消时不覆盖当前预览。
    const source = preview?.drawing ?? drawing
    active.current?.abort()
    const request = new AbortController()
    active.current = request
    player.seek(player.index)
    setPending(action)
    setError('')
    try {
      const convert = action === 'minimize' ? minimize : determinize
      const result = await convert(source.machine, request.signal)
      request.signal.throwIfAborted()
      const unchanged = 'alreadyMinimal' in result && result.alreadyMinimal
      const positions = unchanged ? source.positions : await arrange(result.dfa)
      if (request.signal.aborted) return
      const groups = 'subsets' in result ? result.subsets : Object.fromEntries(
        result.partitions.at(-1)!.map(group => [result.mapping[group[0]], group]))
      const suffix = action === 'minimize' ? ' · 最小 DFA' : ' · DFA'
      player.seek(-1)
      setPreview({
        source, result, groups, original: false, selected: result.dfa.startState,
        drawing: { name: unchanged ? source.name : source.name + suffix, machine: result.dfa, positions },
      })
    } catch (e) {
      if (!request.signal.aborted) {
        const label = action === 'minimize' ? '最小化' : '确定化'
        setError(e instanceof DefinitionError ? e.message : label + '未完成，请检查后端服务后重试。')
      }
    } finally {
      if (active.current === request) setPending(undefined)
    }
  }

  function select(state: string, symbol?: string) {
    if (!preview) return
    player.seek(-1)
    const { result } = preview
    if ('steps' in result) {
      const step = symbol
        ? result.steps.find(item => item.source === state && item.symbol === symbol)
        : result.steps.find(item => item.discovered && item.target === state)
      setPreview({ ...preview, selected: step?.target ?? state, step, cell: step })
    } else {
      const cell = symbol ? { source: state, symbol } : undefined
      const selected = symbol ? result.dfa.matrix[state][symbol][0] : state
      setPreview({ ...preview, selected, cell, round: undefined })
    }
  }

  function view(mode: 'original' | 'result' | 'compare') {
    if (base) setPreview({ ...base, original: mode === 'original', compare: mode === 'compare' })
  }

  function rewind() {
    player.seek(-1)
    if (base) setPreview({ ...base, selected: '', cell: undefined, step: undefined })
  }

  return { preview, pending, error, run, reset, select, view, player, rewind }
}
