import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import RegexOutput from './RegexOutput'
import { example, type Drawing } from './document'

vi.mock('./Diagram', () => ({
  default: ({ drawing }: { drawing: Drawing }) => <span data-testid="nodes">{drawing.machine.states.join(',')}</span>,
}))

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const expression = '(a|\\*)b'
const response = () => Response.json({ expression, eliminationOrder: ['q0', 'q1', 'q2', 'q3'] })

function clipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
}
afterEach(() => { Reflect.deleteProperty(navigator, 'clipboard') })

describe('06-F1 自动机转正规式', () => {
  it('复制、回填和提交都保留括号、并集和转义符，确认生成前不改变当前图', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    clipboard(writeText)
    const fetch = vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith('/to-regex')) return response()
      if (url.endsWith('/from-regex')) return Response.json(example(1).machine)
      return Response.json(JSON.parse(String(options.body)))
    })
    vi.stubGlobal('fetch', fetch)
    render(<App />)
    await screen.findByText('校验通过')
    click('自动机转正规式')
    expect(await screen.findByLabelText('等价正规式')).toHaveValue(expression)
    const request = fetch.mock.calls.find(([url]) => url === '/api/automata/to-regex')!
    expect(JSON.parse(String(request[1].body))).toEqual(example(0).machine)
    click('复制')
    await screen.findByText('已复制')
    expect(writeText).toHaveBeenCalledWith(expression)
    click('填入正规式输入框')
    expect(screen.getByRole('textbox', { name: '正规式' })).toHaveValue(expression)
    expect(screen.getByTestId('nodes')).toHaveTextContent('q0,q1,q2,q3')
    expect(fetch.mock.calls.some(([url]) => url.endsWith('/from-regex'))).toBe(false)
    click('生成 ε-NFA')
    await waitFor(() => expect(screen.getByTestId('nodes')).toHaveTextContent('0,1,2'))
    const reimport = fetch.mock.calls.find(([url]) => url === '/api/automata/from-regex')!
    expect(JSON.parse(String(reimport[1].body))).toEqual({ expression })
    await screen.findByText('校验通过')
  })

  it('剪贴板不可用时选中完整结果，允许手动复制', async () => {
    clipboard(vi.fn().mockRejectedValue(new Error('denied')))
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response()))
    render(<RegexOutput machine={example(1).machine} reuse={vi.fn()} />)
    const output = await screen.findByRole<HTMLTextAreaElement>('textbox')
    click('复制')
    await screen.findByText(/已选中结果/)
    expect(output).toHaveFocus()
    expect([output.selectionStart, output.selectionEnd]).toEqual([0, expression.length])
  })

  it('失败后可重试，空语言也能回填', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ expression: '∅', eliminationOrder: [] })))
    const reuse = vi.fn()
    render(<RegexOutput machine={example(0).machine} reuse={reuse} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('检查后端')
    click('重试')
    expect(await screen.findByLabelText('等价正规式')).toHaveValue('∅')
    click('填入正规式输入框')
    expect(reuse).toHaveBeenCalledWith('∅')
  })

  it('切换输入后忽略上一次请求迟到的响应', async () => {
    let resolve!: (value: Response) => void
    const first = new Promise<Response>(done => { resolve = done })
    const fetch = vi.fn().mockReturnValueOnce(first).mockResolvedValueOnce(response())
    vi.stubGlobal('fetch', fetch)
    const ui = render(<RegexOutput machine={example(0).machine} reuse={vi.fn()} />)
    ui.rerender(<RegexOutput machine={example(1).machine} reuse={vi.fn()} />)
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
    await screen.findByLabelText('等价正规式')
    await act(async () => resolve(Response.json({ expression: 'old', eliminationOrder: [] })))
    expect(screen.getByLabelText('等价正规式')).toHaveValue(expression)
  })
})
