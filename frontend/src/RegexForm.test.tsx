import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { complete, type Drawing } from './document'
import type { Determinization } from './automaton'

vi.mock('./Diagram', () => ({
  default: ({ drawing }: { drawing: Drawing }) => <div data-testid="nodes">{drawing.machine.states.join(',')}</div>,
}))

const nfa = complete({
  states: ['0', '1', '2', '3', '4', '5'], alphabet: ['a', 'b'], startState: '4', acceptStates: ['5'],
  matrix: { '0': { a: ['1'] }, '1': { ε: ['5'] }, '2': { b: ['3'] }, '3': { ε: ['5'] }, '4': { ε: ['0', '2'] } },
})
const result: Determinization = {
  dfa: {
    states: ['D0', 'D1', 'D2', 'D3'], alphabet: ['a', 'b'], startState: 'D0', acceptStates: ['D1', 'D2'],
    matrix: { D0: { a: ['D1'], b: ['D2'] }, D1: { a: ['D3'], b: ['D3'] },
      D2: { a: ['D3'], b: ['D3'] }, D3: { a: ['D3'], b: ['D3'] } },
  },
  subsets: { D0: ['0', '2', '4'], D1: ['1', '5'], D2: ['3', '5'], D3: [] }, steps: [],
}
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const nodes = () => screen.getByTestId('nodes').textContent

async function open(request: (expression: string, signal: AbortSignal) => Promise<Response>) {
  const fetch = vi.fn(async (url: string, options: RequestInit) => {
    const body = JSON.parse(String(options.body))
    if (url.endsWith('/from-regex')) return request(body.expression, options.signal!)
    if (url.endsWith('/determinize')) return Response.json(result)
    return Response.json(body)
  })
  vi.stubGlobal('fetch', fetch)
  render(<App />)
  await screen.findByText('校验通过')
  click('正规式转 ε-NFA')
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: '正规式' })
  return { fetch, field, type: (value: string) => fireEvent.change(field, { target: { value } }) }
}

describe('05-F1 正规式输入', () => {
  it('标出未闭合括号，修正后提交新图到确定化接口', async () => {
    const { field, type, fetch } = await open(async expression => expression === '(a|b)'
      ? Response.json(nfa)
      : Response.json({ field: 'expression[0]', message: '左括号缺少匹配的右括号' }, { status: 400 }))
    const original = nodes()
    type('(a|b')
    click('生成 ε-NFA')
    expect(await screen.findByRole('alert')).toHaveTextContent('第 1 个字符 · 左括号缺少匹配的右括号')
    expect(nodes()).toBe(original)
    expect(field).toHaveFocus()
    expect(field).toHaveValue('(a|b')
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 1])
    type('(a|b)')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    click('生成 ε-NFA')
    await waitFor(() => expect(nodes()).toBe('0,1,2,3,4,5'))
    expect(screen.getByRole('columnheader', { name: 'ε' })).toBeVisible()
    click('确定化')
    await screen.findByText('初始 ε 闭包')
    expect(nodes()).toBe('D0,D1,D2,D3')
    const call = fetch.mock.calls.find(([url]) => url === '/api/automata/determinize')!
    expect(JSON.parse(String(call[1].body))).toEqual(nfa)
  })

  it('填入样例，使用快捷键替换选区，并按码点定位非 BMP 字符后的错误', async () => {
    const { field, type } = await open(async () =>
      Response.json({ field: 'expression[1]', message: '右括号没有匹配的左括号' }, { status: 400 }))
    fireEvent.click(screen.getByText('填入样例 C'))
    expect(field).toHaveValue('(a|b)*abb')
    field.setSelectionRange(0, 6)
    click('插入空串')
    expect(field).toHaveValue('εabb')
    type('💡)')
    click('生成 ε-NFA')
    expect(await screen.findByRole('alert')).toHaveTextContent('第 2 个字符')
    expect([field.selectionStart, field.selectionEnd]).toEqual([2, 3])
  })

  it('阻止生成含编辑器分隔符、无法再次打开的图', async () => {
    const { type } = await open(async () => Response.json({ ...nfa, alphabet: ['a,b'] }))
    const original = nodes()
    type('\\{a,b}')
    click('生成 ε-NFA')
    expect(await screen.findByRole('alert')).toHaveTextContent('不能包含空白或逗号')
    expect(nodes()).toBe(original)
  })

  it('修改输入后忽略迟到的结果，并保留新输入', async () => {
    let resolve!: (r: Response) => void
    let signal!: AbortSignal
    const pending = new Promise<Response>(done => { resolve = done })
    const { field, type } = await open((_, s) => { signal = s; return pending })
    const original = nodes()
    type('a|b')
    click('生成 ε-NFA')
    type('\\*')
    expect(signal.aborted).toBe(true)
    await act(async () => resolve(Response.json(nfa)))
    expect(field).toHaveValue('\\*')
    expect(nodes()).toBe(original)
  })
})
