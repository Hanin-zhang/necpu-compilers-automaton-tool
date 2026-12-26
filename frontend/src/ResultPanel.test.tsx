import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import ResultPanel from './ResultPanel'
import type { Determinization, Minimization } from './automaton'

// React Flow 视口由浏览器验收，这里只替换画布，保留 App 的真实数据流和面板。
vi.mock('./Diagram', () => ({
  default: ({ drawing, review, undo }: {
    drawing: { machine: { states: string[] } }
    review?: { focus: string[] }
    undo?: () => void
  }) => <div>
    <span data-testid="nodes">{drawing.machine.states.join(',')}</span>
    {review && <span data-testid="focus">{review.focus.join(',')}</span>}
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
    click('原图')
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

const sampleB: Minimization = {
  dfa: {
    states: ['M0', 'M1', 'M2'], alphabet: ['a', 'b'], startState: 'M0', acceptStates: ['M2'],
    matrix: {
      M0: { a: ['M1'], b: ['M1'] }, M1: { a: ['M2'], b: ['M0'] }, M2: { a: ['M2'], b: ['M2'] },
    },
  },
  alreadyMinimal: false, removed: [], trap: null, missingTransitions: 0,
  partitions: [[['A', 'B', 'C'], ['D']], [['A'], ['B', 'C'], ['D']]],
  mapping: { A: 'M0', B: 'M1', C: 'M1', D: 'M2' },
}

async function openForMinimization(name: string, request: (machine: Minimization['dfa']) => Response) {
  vi.stubGlobal('fetch', async (url: string, options: RequestInit) => {
    const input = JSON.parse(String(options.body))
    if (url.endsWith('/minimize')) return request(input)
    if (url.endsWith('/determinize')) return Response.json(cycle)
    return Response.json(input)
  })
  render(<App />)
  await screen.findByText('校验通过')
  click('加载示例')
  click(name)
  await screen.findByText('校验通过')
  click('最小化')
}

describe('04-F1 最小化结果', () => {
  it('展示样例 B 的划分和映射，应用后重新计算不保留旧合并提示', async () => {
    const request = vi.fn().mockReturnValueOnce(Response.json(sampleB)).mockReturnValueOnce(Response.json({
      ...sampleB, alreadyMinimal: true, mapping: { M0: 'M0', M1: 'M1', M2: 'M2' },
      partitions: [[['M0', 'M1'], ['M2']], [['M0'], ['M1'], ['M2']]],
    }))
    await openForMinimization('B · 含等价状态的 DFA', request)
    expect(await screen.findByText('4 → 3 个状态')).toBeVisible()
    expect(screen.getByText('B、C 合并为 M1。')).toBeVisible()
    const rounds = screen.getByRole('list', { name: '划分过程' })
    expect(rounds).toHaveTextContent('{A, B, C} {D}')
    expect(rounds).toHaveTextContent('{A} {B, C} {D}')
    expect(screen.getByRole('table', { name: '等价类映射' })).toHaveTextContent('{B, C}')
    const matrix = within(screen.getByRole('table', { name: '状态转换矩阵' }))
    expect(matrix.getAllByRole('cell').map(cell => cell.textContent)).toEqual(
      ['{M1}', '{M1}', '{M2}', '{M0}', '{M2}', '{M2}'])
    click('状态 M0，符号 b')
    expect(screen.getByTestId('focus')).toHaveTextContent('M1')
    click('原图')
    expect(screen.getByTestId('focus')).toHaveTextContent('B,C')
    click('使用此 DFA')
    await screen.findByText('校验通过')
    click('最小化')
    expect(await screen.findByText('已最小')).toBeVisible()
    expect(screen.getByText('3 → 3 个状态')).toBeVisible()
    expect(screen.queryByText(/合并为/)).not.toBeInTheDocument()
    expect(request.mock.calls[1][0]).toEqual(sampleB.dfa)
  })

  it('NFA 先提示确定化，从预览继续使用生成的 DFA，失败后可重试', async () => {
    const request = vi.fn().mockReturnValueOnce(Response.json({ message: '存在 ε 转移，请先确定化' }, { status: 400 }))
      .mockReturnValueOnce(new Response(null, { status: 503 }))
      .mockReturnValueOnce(Response.json({
        ...sampleB, dfa: cycle.dfa, alreadyMinimal: true, mapping: { D0: 'D0', D1: 'D1' },
        partitions: [[['D0'], ['D1']]],
      }))
    await openForMinimization('ε 环 · 非确定分支', request)
    expect(await screen.findByRole('alert')).toHaveTextContent('请先确定化')
    click('确定化')
    await screen.findByText('初始 ε 闭包')
    click('最小化')
    expect(await screen.findByRole('alert')).toHaveTextContent('最小化未完成')
    expect(screen.getByText('初始 ε 闭包')).toBeVisible()
    click('最小化')
    await screen.findByText('已最小')
    expect(request.mock.calls[2][0]).toEqual(cycle.dfa)
    click('原图')
    expect(screen.getByTestId('nodes')).toHaveTextContent('D0,D1')
    click('使用此 DFA')
    click('撤销')
    expect(screen.getByTestId('nodes')).toHaveTextContent('0,1,2')
    await screen.findByText('校验通过')
  })

  it('分别显示不可达清理、补全和等价合并', () => {
    const source = {
      name: '未补全', positions: {}, machine: {
        states: ['0', '1', '2'], alphabet: ['a', 'b'], startState: '0', acceptStates: [], matrix: {},
      },
    }
    const dfa = { ...sampleB.dfa, states: ['M0'], acceptStates: [], matrix: { M0: { a: ['M0'], b: ['M0'] } } }
    const result = {
      dfa, alreadyMinimal: false, removed: ['1', '2'], trap: 'T', missingTransitions: 2,
      partitions: [[['0', 'T']]], mapping: { '0': 'M0', T: 'M0' },
    }
    render(<ResultPanel preview={{
      source, drawing: { ...source, machine: dfa }, result, groups: { M0: ['0', 'T'] }, original: false, selected: 'M0',
    }} select={vi.fn()} apply={vi.fn()} minimize={vi.fn()} showRegex={vi.fn()} pending={false} error="" />)
    expect(screen.getByText('移除不可达状态 {1, 2}。')).toBeVisible()
    expect(screen.getByText('新增陷阱状态 T，补全 2 条缺失转移。')).toBeVisible()
    expect(screen.getByText('0、T 合并为 M0。')).toBeVisible()
    expect(screen.queryByText('已最小')).not.toBeInTheDocument()
  })
})

describe('07-F2 双画布对照与算法回放', () => {
  it('样例 B 选择合并状态同步标出原图成员，回放划分后切换示例清空选中', async () => {
    const request = vi.fn(() => Response.json(sampleB))
    await openForMinimization('B · 含等价状态的 DFA', request)
    await screen.findByText('4 → 3 个状态')
    click('对比')
    click('查看等价类 M1')
    const focus = () => screen.getAllByTestId('focus').map(node => node.textContent)
    expect(focus()).toEqual(['B,C', 'M1'])
    click('下一步')
    expect(screen.getByText('初始').parentElement).toHaveAttribute('data-selected', 'true')
    click('下一步')
    expect(focus()).toEqual(['A,B,C', 'M0,M1'])
    expect(button('下一步')).toBeDisabled()
    click('重置')
    expect(focus()).toEqual(['', ''])
    click('播放')
    click('加载示例')
    click('A · 三状态自动机')
    await screen.findByText('校验通过')
    expect(screen.queryByTestId('focus')).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '播放控制' })).not.toBeInTheDocument()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('按返回顺序回放确定化步骤，矩阵与两张图同时回退', async () => {
    const fetch = await openCycle(async () => Response.json(cycle))
    await screen.findByText('确定化结果')
    click('对比')
    click('下一步')
    click('下一步')
    expect(screen.getAllByTestId('focus').map(el => el.textContent)).toEqual(['0,1,2', 'D1'])
    expect(button('状态 D0，符号 a').parentElement).toHaveAttribute('data-selected', 'true')
    click('上一步')
    expect(screen.getAllByTestId('focus').map(el => el.textContent)).toEqual(['0,1', 'D0'])
    expect(button('状态 D0，符号 a').parentElement).toHaveAttribute('data-selected', 'false')
    expect(fetch.mock.calls.filter(([url]) => url.endsWith('/determinize'))).toHaveLength(1)
  })
})
