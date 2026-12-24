import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { type Determinization } from './automaton'

// React Flow 视口由浏览器验收，这里只替换画布，保留 App 的真实数据流和面板。
vi.mock('./Diagram', () => ({
  default: ({ drawing, review, undo }: {
    drawing: { machine: { states: string[] } }
    review?: { original: boolean; focus: string[]; switchView: (value: boolean) => void }
    undo?: () => void
  }) => <div>
    <span data-testid="nodes">{drawing.machine.states.join(',')}</span>
    {review && <>
      <span data-testid="focus">{review.focus.join(',')}</span>
      <button onClick={() => review.switchView(!review.original)}>切换视图</button>
    </>}
    <button onClick={undo}>撤销</button>
  </div>,
}))

const cycle: Determinization = {
  dfa: {
    states: ['D0', 'D1'], startState: 'D0', acceptStates: ['D1'], alphabet: ['a'],
    matrix: { D0: { a: ['D1'] }, D1: { a: ['D1'] } },
  },
  subsets: { D0: ['0', '1'], D1: ['0', '1', '2'] },
  steps: [
    { source: 'D0', symbol: 'a', moved: ['1', '2'], target: 'D1', discovered: true },
    { source: 'D1', symbol: 'a', moved: ['1', '2'], target: 'D1', discovered: false },
  ],
}

const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))

async function openCycle(request: (signal: AbortSignal) => Promise<Response>) {
  const fetch = vi.fn((url: string, options: RequestInit) => {
    if (url.endsWith('/determinize')) return request(options.signal!)
    return Promise.resolve(Response.json(JSON.parse(String(options.body))))
  })
  vi.stubGlobal('fetch', fetch)
  render(<App />)
  await screen.findByText('校验通过')
  click('加载示例')
  click('ε 环 · 非确定分支')
  await screen.findByText('校验通过')
  click('确定化')
  return fetch
}

describe('03-F1 确定化结果', () => {
  it('展示初始闭包、子集、终态来源和完整单目标矩阵，切换原图不重复提交', async () => {
    const fetch = await openCycle(async () => Response.json(cycle))
    await screen.findByText('初始 ε 闭包')
    const subsets = within(screen.getByRole('table', { name: '子集对照表' }))
    expect(subsets.getByText('{0, 1}')).toBeVisible()
    expect(subsets.getByText('{0, 1, 2}')).toBeVisible()
    expect(subsets.getByText('终态')).toHaveClass('text-final')
    const matrix = within(screen.getByRole('table', { name: '状态转换矩阵' }))
    expect(matrix.queryByRole('columnheader', { name: 'ε' })).not.toBeInTheDocument()
    expect(matrix.getAllByRole('cell').map(cell => cell.textContent)).toEqual(['{D1}', '{D1}'])
    click('状态 D0，符号 a')
    expect(screen.getByText(/移动到 \{1, 2\}/)).toBeVisible()
    expect(screen.getByText('包含原终态 {2}，因此 D1 是终态。')).toBeVisible()
    expect(screen.getByTestId('focus')).toHaveTextContent('D1')
    click('切换视图')
    expect(screen.getByTestId('focus')).toHaveTextContent('0,1,2')
    expect(screen.getByTestId('nodes')).toHaveTextContent('0,1,2')
    click('查看子集 D0')
    expect(screen.getByTestId('focus')).toHaveTextContent('0,1')
    const calls = fetch.mock.calls.filter(([url]) => url === '/api/automata/determinize')
    expect(calls).toHaveLength(1)
    expect(JSON.parse(String(calls[0][1].body)).matrix['1']['ε']).toEqual(['0'])
    click('使用此 DFA')
    expect(screen.getByTestId('nodes')).toHaveTextContent('D0,D1')
    expect(screen.queryByText('确定化结果')).not.toBeInTheDocument()
    click('撤销')
    expect(screen.getByTestId('nodes')).toHaveTextContent('0,1,2')
    await screen.findByText('校验通过')
  })

  it('错误信息可见，保留原图并能重试', async () => {
    const response = vi.fn().mockResolvedValueOnce(Response.json({ message: '无效转移' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json(cycle))
    await openCycle(response)
    expect(await screen.findByRole('alert')).toHaveTextContent('无效转移')
    expect(screen.getByTestId('nodes')).toHaveTextContent('0,1,2')
    click('确定化')
    await screen.findByText('确定化结果')
  })

  it('编辑期间撤销后忽略迟到的确定化结果', async () => {
    let resolve!: (result: Response) => void
    let signal!: AbortSignal
    const pending = new Promise<Response>(done => { resolve = done })
    await openCycle(s => { signal = s; return pending })
    expect(button('确定化中…')).toBeDisabled()
    click('撤销')
    expect(signal.aborted).toBe(true)
    await act(async () => resolve(Response.json(cycle)))
    expect(screen.queryByText('确定化结果')).not.toBeInTheDocument()
    expect(screen.getByTestId('nodes')).toHaveTextContent('q0,q1,q2,q3')
  })
})
