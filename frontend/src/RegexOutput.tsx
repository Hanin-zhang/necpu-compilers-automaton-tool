import { useEffect, useRef, useState } from 'react'
import { useIsPresent } from 'motion/react'
import { ArrowRight, Check, Copy, RotateCw } from 'lucide-react'
import { DefinitionError, toRegex, type Automaton, type RegexResult } from './automaton'
import { Button } from './Controls'

type Props = {
  machine: Automaton
  reuse: (expression: string) => void
}

export default function RegexOutput({ machine, reuse }: Props) {
  const [result, setResult] = useState<RegexResult>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const output = useRef<HTMLTextAreaElement>(null)
  const present = useIsPresent()

  useEffect(() => {
    if (!present) return
    const request = new AbortController()
    setError('')
    setResult(undefined)
    setCopyState('idle')
    toRegex(machine, request.signal).then(data => {
      if (!request.signal.aborted) setResult(data)
    }).catch(e => {
      if (!request.signal.aborted) setError(e instanceof DefinitionError
        ? e.message : '暂时无法生成正规式，请检查后端服务。')
    })
    return () => request.abort()
  }, [machine, attempt, present])

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopyState('copied')
    } catch {
      output.current?.focus()
      output.current?.select()
      setCopyState('manual')
    }
  }

  if (error) return <div className="grid gap-4">
    <p role="alert">{error}</p>
    <Button className="secondary" onClick={() => setAttempt(n => n + 1)}><RotateCw />重试</Button>
  </div>
  if (!result) return <p role="status">正在消除状态…</p>

  const { expression, eliminationOrder } = result
  return <div className="regex-output">
    <div className="flex items-center justify-between">
      <label htmlFor="regex-output">等价正规式</label>
      <Button className="link" onClick={() => copy(expression)}>
        {copyState === 'copied' ? <><Check />已复制</> : <><Copy />复制</>}
      </Button>
    </div>
    <textarea id="regex-output" ref={output} value={expression} readOnly spellCheck={false}
      rows={Math.min(7, Math.max(2, Math.ceil(expression.length / 28)))} />
    {copyState === 'manual' && <p className="caption" role="status">已选中结果，请使用系统复制操作。</p>}
    <div className="section-head"><h3>状态消除顺序</h3>
      <span className="caption">{eliminationOrder.length} / {machine.states.length} 个状态</span>
    </div>
    {eliminationOrder.length > 0
      ? <ol className="group elimination" aria-label="状态消除顺序">
          {eliminationOrder.map(state => <li key={state}>{state}</li>)}
        </ol>
      : <p className="caption">没有从初态到终态的路径，语言为空。</p>}
    {eliminationOrder.length > 0 && eliminationOrder.length < machine.states.length &&
      <p className="caption">已略过不在接受路径上的状态。</p>}
    <Button className="primary w-full mt-5" onClick={() => reuse(expression)}>
      填入正规式输入框<ArrowRight />
    </Button>
  </div>
}
