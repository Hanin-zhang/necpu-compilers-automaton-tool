import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react'
import { Button } from './Controls'
import { DefinitionError, simulate, type Simulation } from './automaton'
import type { Drawing } from './document'
import Diagram from './Diagram'
import Playback, { usePlayback } from './Playback'

export function inputSymbols(value: string, alphabet: string[]) {
  // 多字符字母表必须显式分隔，避免猜测 id 与 i、d 的边界。
  return alphabet.some(s => [...s].length > 1)
    ? value.split(/[\s,，]+/).filter(Boolean)
    : [...value.replace(/[\s,，]/g, '')]
}

type Props = { drawing: Drawing; exit: () => void }

export default function SimulationView({ drawing, exit }: Props) {
  const { machine } = drawing
  const [input, setInput] = useState('')
  const [trace, setTrace] = useState<Simulation & { symbols: string[] }>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const player = usePlayback(trace?.symbols.length ?? 0)
  const { index } = player
  const states = trace?.frames[index] ?? []
  const previous = trace?.frames[index - 1] ?? []
  const symbol = trace?.symbols[index - 1]
  const done = trace && index === trace.symbols.length
  const accepting = new Set(machine.acceptStates)
  const matches = states.filter(s => accepting.has(s))
  // 长输入只渲染最近读过的符号和一段后续输入。
  const first = Math.max(0, index - 16)
  const visible = trace?.symbols.slice(first, first + 48) ?? []
  const multiple = machine.alphabet.some(s => [...s].length > 1)
  const current = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    current.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [index])

  function edit(value: string) {
    request.current?.abort()
    player.seek(-1)
    setTrace(undefined)
    setInput(value)
    setError('')
    setPending(false)
  }

  async function start() {
    if (trace) {
      player.seek(0)
      return
    }
    const symbols = inputSymbols(input, machine.alphabet)
    const control = new AbortController()
    request.current?.abort()
    request.current = control
    setError('')
    setPending(true)
    try {
      const result = await simulate(machine, symbols, control.signal)
      if (control.signal.aborted) return
      setTrace({ ...result, symbols })
      player.seek(0)
    } catch (e) {
      if (!control.signal.aborted) setError(e instanceof DefinitionError ? e.message : '模拟未完成，请检查后端服务后重试。')
    } finally {
      if (!control.signal.aborted) setPending(false)
    }
  }

  return <section className="stage simulation" aria-label="字符串模拟">
    <form className="word-entry" onSubmit={e => { e.preventDefault(); if (!pending) void start() }}>
      <Button title="返回编辑" className="icon" onClick={exit}><ArrowLeft /></Button>
      <h2>字符串模拟</h2>
      <input autoFocus aria-label="输入串" value={input} onChange={e => edit(e.target.value)}
        placeholder={multiple ? '符号用空格分隔，留空表示空串' : '输入字符串，留空表示空串'}
        spellCheck={false} autoCapitalize="off" aria-invalid={!!error} />
      <Button type="submit" className="primary" disabled={pending}>{pending ? '计算中…' : trace ? '回到开头' : '开始模拟'}</Button>
    </form>
    {error && <p className="word-error" role="alert">{error}</p>}
    <Diagram drawing={drawing} revision={0} review={{ focus: states, previous, symbol }} />
    {trace ? <Playback player={player} reset={() => player.seek(-1)}>
      <div className="tape" aria-label="输入进度">
        {first > 0 && '…'}
        {!visible.length ? 'ε' : visible.map((s, offset) => {
          const i = first + offset
          return <span key={i} ref={i === Math.max(0, index - 1) ? current : undefined}
            data-read={i < index} aria-current={i === index - 1 ? 'step' : undefined}>{s}</span>
        })}
        {first + visible.length < trace.symbols.length && '…'}
      </div>
      <div className="trace-summary">
        {done && (trace.accepted
          ? <strong className="text-final"><CheckCircle2 />接受</strong>
          : <strong className="text-error"><XCircle />拒绝</strong>)}
        <span>{index < 0 ? '已重置' : index === 0 ? '初始 ε 闭包' : '读入 ' + symbol}
          {index >= 0 && (states.length ? ' → {' + states.join(', ') + '}' : ' → ∅')}
          {!done && index >= 0 && '，剩余 ' + (trace.symbols.length - index) + ' 个符号'}
          {done && (matches.length ? '，包含终态 ' + matches.join('、') : '，没有可达终态')}</span>
      </div>
    </Playback> : <p className="word-hint">字母表　{machine.alphabet.join('、') || '∅'}　·　{multiple ? '请用空格分隔符号，' : ''}留空可模拟空串</p>}
  </section>
}
