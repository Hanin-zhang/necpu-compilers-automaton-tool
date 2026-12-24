import { useEffect, useRef, useState } from 'react'
import { useIsPresent } from 'motion/react'
import { Trash2 } from 'lucide-react'
import { Button } from './Controls'
import { DefinitionError, validate, type Definition } from './automaton'
import { addColumn, definition, removeState, saveState, setArc, setCell, type Drawing } from './document'
import { arrange } from './layout'
import type { Panel } from './Inspector'

type Props = { drawing: Drawing; panel: Panel; save: (next: Drawing, fit?: boolean) => void }

function DefinitionForm({ drawing, save }: Omit<Props, 'panel'>) {
  const [data, setData] = useState(() => definition(drawing.machine))
  const [error, setError] = useState<DefinitionError>()
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)
  const present = useIsPresent()
  useEffect(() => () => request.current?.abort(), [present])

  async function check() {
    request.current?.abort()
    const control = new AbortController()
    request.current = control
    setPending(true)
    try {
      const m = await validate(data, control.signal)
      control.signal.throwIfAborted()
      const positions = await arrange(m, drawing.positions)
      if (!control.signal.aborted) save({ ...drawing, machine: m, positions }, true)
    } catch (e) {
      if (control.signal.aborted) return
      const problem = e instanceof DefinitionError ? e : new DefinitionError('service', '无法连接校验服务，请启动后端后重试')
      setError(problem)
      document.getElementById(problem.field.split('[')[0])?.focus()
    } finally {
      if (!control.signal.aborted) setPending(false)
    }
  }
  function field(key: keyof Definition) {
    return {
      id: key, value: data[key], spellCheck: false,
      'aria-invalid': error?.field.split('[')[0] === key,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        request.current?.abort()
        setPending(false)
        setData({ ...data, [key]: e.target.value })
        setError(undefined)
      },
    }
  }
  return <form onSubmit={e => { e.preventDefault(); void check() }}>
    <label>状态集合<input {...field('states')} /></label>
    <label>输入字母表<input {...field('alphabet')} /></label>
    <div className="grid grid-cols-2 gap-3">
      <label>初态<input {...field('startState')} /></label>
      <label>终态集合<input {...field('acceptStates')} placeholder="可留空" /></label>
    </div>
    <label>转移规则<textarea {...field('matrix')} rows={6} /></label>
    <p>每行依次填写起点、符号和目标，使用空格分隔。空转移用 ε 表示。</p>
    {error && <p role="alert">{error.field} · {error.message}</p>}
    <Button className="primary" type="submit" disabled={pending}>{pending ? '校验中…' : '校验并生成矩阵'}</Button>
  </form>
}

export default function EditorForms({ drawing, panel, save }: Props) {
  const [error, setError] = useState('')
  const m = drawing.machine
  if (panel.type === 'definition') return <DefinitionForm drawing={drawing} save={save} />
  const old = panel.type === 'state' ? panel.id : undefined
  const arc = panel.type === 'arc' ? panel.arc : undefined
  let index = m.states.length
  while (m.states.includes('q' + index)) index++

  function submit(form: HTMLFormElement) {
    const data = new FormData(form)
    const get = (name: string) => String(data.get(name) ?? '').trim()
    try {
      if (panel.type === 'state') {
        save(saveState(drawing, old, get('name'), data.has('initial'), data.has('final'), panel.point), !old && !panel.point)
      }
      if (panel.type === 'arc') {
        const symbols = [...new Set(get('symbols').split(/[\s,，]+/).filter(Boolean))]
        if (!symbols.length) throw new Error('请填写输入符号')
        const machine = setArc(m, { source: get('from'), target: get('to'), symbols }, panel.arc)
        save({ ...drawing, machine })
      }
      if (panel.type === 'symbol') {
        save({ ...drawing, machine: addColumn(m, get('symbol')) })
      }
      if (panel.type === 'cell') {
        const targets = data.getAll('target').map(String)
        save({ ...drawing, machine: setCell(m, panel.source, panel.symbol, targets) })
      }
    } catch (e) { setError((e as Error).message) }
  }

  const options = m.states.map(s => <option key={s}>{s}</option>)
  return <form onSubmit={e => { e.preventDefault(); submit(e.currentTarget) }}>
    {panel.type === 'state' && <>
      <label>状态名<input name="name" required defaultValue={old ?? 'q' + index} /></label>
      <div className="group">
        <label className="item">设为初态<input type="checkbox" name="initial" defaultChecked={m.startState === old} disabled={m.startState === old} /></label>
        <label className="item">设为终态<input type="checkbox" name="final" defaultChecked={!!old && m.acceptStates.includes(old)} /></label>
      </div>
      {m.startState === old && <p>要更改初态，请将其他状态设为初态。</p>}
      {old && m.states.length > 1 && <Button className="destructive" onClick={() => save(removeState(drawing, old))}><Trash2 />删除状态及关联转移</Button>}
    </>}
    {arc && <>
      <div className="grid grid-cols-2 gap-3">
        <label>起点<select name="from" defaultValue={arc.source}>{options}</select></label>
        <label>目标<select name="to" defaultValue={arc.target}>{options}</select></label>
      </div>
      <label>输入符号<input name="symbols" required defaultValue={arc.symbols.join(', ') || m.alphabet[0] || 'ε'} /></label>
      <p>多个符号用逗号分隔，新符号会加入字母表。空转移填写 ε。</p>
      {!!arc.symbols.length && <Button className="destructive" onClick={() =>
        save({ ...drawing, machine: setArc(m, { ...arc, symbols: [] }, arc) })}><Trash2 />删除转移</Button>}
    </>}
    {panel.type === 'symbol' && <>
      <label>输入符号<input name="symbol" required placeholder="例如 a 或 ε" /></label>
      <p>新列默认为空集。ε 用于空转移，不加入普通字母表。</p>
    </>}
    {panel.type === 'cell' && <>
      <h3>δ({panel.source}, {panel.symbol}) 的目标状态</h3>
      <div className="group">{m.states.map(s =>
        <label key={s} className="item">{s}<input type="checkbox" name="target" value={s}
          defaultChecked={m.matrix[panel.source][panel.symbol].includes(s)} /></label>)}</div>
      <p>可以选择多个状态，全部取消表示空集。</p>
    </>}
    {error && <p role="alert">{error}</p>}
    <Button className="primary" type="submit">完成</Button>
  </form>
}
