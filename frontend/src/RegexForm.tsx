import { useEffect, useRef, useState } from 'react'
import { useIsPresent } from 'motion/react'
import { Button } from './Controls'
import { DefinitionError, fromRegex } from './automaton'
import type { Drawing } from './document'
import { arrange } from './layout'

export const sampleC = '(a|b)*abb'
const keys = [
  ['(', '左括号'], [')', '右括号'], ['|', '并集'], ['*', '闭包'],
  ['ε', '空串'], ['∅', '空集'], ['\\', '转义'],
]

type Props = {
  expression: string
  change: (value: string) => void
  save: (next: Drawing, fit: boolean) => void
}

export default function RegexForm({ expression, change, save }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const request = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const present = useIsPresent()
  useEffect(() => () => request.current?.abort(), [present])

  function edit(value: string) {
    request.current?.abort()
    setPending(false)
    setError('')
    change(value)
  }

  function insert(text: string, replaceAll = false) {
    const field = input.current!
    if (replaceAll) field.select()
    field.setRangeText(text, field.selectionStart!, field.selectionEnd!, 'end')
    edit(field.value)
    field.focus()
  }

  async function generate() {
    request.current?.abort()
    const control = new AbortController()
    request.current = control
    setPending(true)
    setError('')
    try {
      const machine = await fromRegex(expression, control.signal)
      control.signal.throwIfAborted()
      // 与定义编辑和 JSON 重载的分隔规则保持一致，避免生成无法重新打开的图。
      if (machine.alphabet.some(symbol => /[\s,，]/.test(symbol))) {
        throw new DefinitionError('expression', '单个符号中不能包含空白或逗号，请修改花括号内的内容。')
      }
      const positions = await arrange(machine)
      if (!control.signal.aborted) save({ name: 'ε-NFA · ' + expression, machine, positions }, true)
    } catch (e) {
      if (control.signal.aborted) return
      if (!(e instanceof DefinitionError)) {
        setError('生成失败，请检查后端服务后重试。')
        return
      }
      const match = /^expression\[(\d+)\]$/.exec(e.field)
      const field = input.current!
      field.focus()
      if (match) {
        const index = Number(match[1])
        // 接口按码点计数，浏览器选区使用 UTF-16 偏移。
        const chars = Array.from(expression)
        const start = chars.slice(0, index).join('').length
        field.setSelectionRange(start, start + (chars[index]?.length ?? 0))
        setError('第 ' + (index + 1) + ' 个字符 · ' + e.message)
      } else setError(e.message)
    } finally {
      if (!control.signal.aborted) setPending(false)
    }
  }

  return <form className="regex-form" onSubmit={e => { e.preventDefault(); void generate() }}>
    <label>正规式
      <input ref={input} value={expression} onChange={e => edit(e.target.value)}
        placeholder={sampleC} spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off"
        aria-invalid={!!error} aria-describedby={error ? 'regex-error' : 'regex-help'} />
    </label>
    {error && <p id="regex-error" role="alert">{error}</p>}
    <div className="regex-keys">
      {keys.map(([key, title]) => <Button className="secondary" title={'插入' + title} key={key}
        onClick={() => insert(key)}>{key}</Button>)}
    </div>
    <p id="regex-help">默认每个字符是一个符号，忽略空白。用 <code>{'\\{id}'}</code> 表示单个符号 id。先算闭包 *，再算相邻连接，最后算并集 |。ε 表示空串，∅ 表示空语言。输入 <code>\*</code> 匹配星号本身。</p>
    <div className="group">
      <Button className="item" onClick={() => insert(sampleC, true)}>
        填入样例 C<strong>{sampleC}</strong>
      </Button>
    </div>
    <Button className="primary" type="submit" disabled={pending || !present}>
      {pending ? '生成中…' : '生成 ε-NFA'}
    </Button>
  </form>
}
