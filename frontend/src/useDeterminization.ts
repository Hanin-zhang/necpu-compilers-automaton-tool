import { useEffect, useRef, useState } from 'react'
import { DefinitionError, determinize, type Determinization, type Step } from './automaton'
import { arrange } from './layout'
import type { Drawing } from './document'

export type Preview = {
  result: Determinization
  drawing: Drawing
  original: boolean
  selected: string
  step?: Step
}

export function useDeterminization(source: Drawing) {
  const [preview, setPreview] = useState<Preview>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const active = useRef<AbortController | null>(null)

  function reset() {
    active.current?.abort()
    setPending(false)
    setError('')
    setPreview(undefined)
  }
  useEffect(() => () => active.current?.abort(), [])

  async function run() {
    reset()
    const request = new AbortController()
    active.current = request
    setPending(true)
    try {
      const result = await determinize(source.machine, request.signal)
      request.signal.throwIfAborted()
      const positions = await arrange(result.dfa)
      if (request.signal.aborted) return
      setPreview({
        result, original: false, selected: result.dfa.startState,
        drawing: { name: source.name + ' · DFA', machine: result.dfa, positions },
      })
    } catch (e) {
      if (!request.signal.aborted) {
        setError(e instanceof DefinitionError ? e.message : '确定化未完成，请检查后端服务后重试。')
      }
    } finally {
      if (active.current === request) setPending(false)
    }
  }

  function select(state: string, symbol?: string) {
    if (!preview) return
    const { result } = preview
    const step = symbol
      ? result.steps.find(item => item.source === state && item.symbol === symbol)
      : result.steps.find(item => item.discovered && item.target === state)
    setPreview({ ...preview, selected: step?.target ?? state, step })
  }

  function showOriginal(original: boolean) {
    if (preview) setPreview({ ...preview, original })
  }

  return { preview, pending, error, run, reset, select, showOriginal }
}
