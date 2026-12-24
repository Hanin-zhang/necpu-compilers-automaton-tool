import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import Matrix from './Matrix'
import { parseDefinition, samples, type Automaton } from './automaton'

const sampleA: Automaton = {
  states: ['0', '1', '2'], alphabet: ['a', 'b'], startState: '0', acceptStates: ['2'],
  matrix: {
    '0': { a: ['1'], b: ['0'] },
    '1': { a: [], b: ['2'] },
    '2': { a: [], b: [] },
  },
}

describe('01-F1 矩阵预览', () => {
  it('展示状态 0、初终态、全部六格及可切换的转移详情', () => {
    render(<Matrix value={sampleA} />)
    const rows = screen.getAllByRole('rowheader')
    expect(rows.map(row => row.textContent)).toEqual(['0', '1', '2'])
    expect(within(rows[0]).getByLabelText('初态')).toBeInTheDocument()
    expect(within(rows[2]).getByLabelText('终态')).toBeInTheDocument()
    expect(screen.getAllByRole('cell').map(c => c.textContent))
      .toEqual(['{1}', '{0}', '∅', '{2}', '∅', '∅'])
    fireEvent.click(screen.getByRole('button', { name: '状态 1，符号 a' }))
    expect(screen.getByText('δ(1, a) = ∅')).toBeInTheDocument()
  })

  it('仅有 ε 转移时仍能展示多目标', () => {
    render(<Matrix value={{ ...sampleA, alphabet: [], matrix: {
      '0': { ε: ['0', '1'] }, '1': { ε: [] }, '2': { ε: [] },
    } }} />)
    expect(screen.getByRole('columnheader', { name: 'ε' })).toBeInTheDocument()
    expect(screen.getByText('{0, 1}')).toBeInTheDocument()
  })

  it('空字母表且没有转移时显示说明', () => {
    render(<Matrix value={{ ...sampleA, alphabet: [], matrix: { '0': {}, '1': {}, '2': {} } }} />)
    expect(screen.getByText(/字母表为空/)).toBeInTheDocument()
  })
})

describe('定义编辑与校验', () => {
  it('保留同一单元格的多个目标，支持中文逗号、空终态及特殊名称', () => {
    const data = parseDefinition({
      states: '0，constructor，2', startState: '0', acceptStates: '', alphabet: '__proto__',
      matrix: 'constructor __proto__ 0\nconstructor __proto__ 2',
    })
    expect(data.states).toEqual(['0', 'constructor', '2'])
    expect(data.acceptStates).toEqual([])
    expect(data.matrix['constructor']['__proto__']).toEqual(['0', '2'])
  })

  it('规则格式错误定位至行号', () => {
    expect(() => parseDefinition({ ...samples[0].data, matrix: '0 a 1\n\n1 b' })).toThrow('第 3 行')
  })

  it('定义校验返回 400 后保留输入并聚焦，修正后同步矩阵', async () => {
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(sampleA))
      .mockResolvedValueOnce(Response.json({ field: 'matrix[0][a]', message: '未知目标 9' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json(sampleA))
      .mockResolvedValueOnce(Response.json(sampleA))
    vi.stubGlobal('fetch', fetch)
    render(<App />)
    await screen.findByText('校验通过')
    fireEvent.click(screen.getByText('编辑定义'))
    const rules = screen.getByLabelText('转移规则')
    const submit = screen.getByRole('button', { name: '校验并生成矩阵' })
    fireEvent.change(rules, { target: { value: '0 a 9' } })
    fireEvent.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent('matrix[0][a] · 未知目标 9')
    expect(rules).toHaveValue('0 a 9')
    expect(rules).toHaveFocus()
    expect(screen.getAllByRole('cell')).toHaveLength(8)
    for (const [label, value] of Object.entries({
      '状态集合': '0, 1, 2', '终态集合': '2', '初态': '0', '转移规则': samples[0].data.matrix,
    })) fireEvent.change(screen.getByLabelText(label, {selector: 'input,textarea'}), { target: { value } })
    fireEvent.click(submit)
    await screen.findByRole('button', { name: '状态 0，符号 b' })
    expect(fetch).toHaveBeenCalledWith('/api/automata/validate', expect.objectContaining({ method: 'POST' }))
    expect(JSON.parse(fetch.mock.calls[2][1].body).matrix).toEqual({
      '0': { a: ['1'], b: ['0'] }, '1': { b: ['2'] },
    })
    expect(screen.getAllByRole('cell')).toHaveLength(6)
  })

  it('编辑后忽略已过期的校验结果', async () => {
    let resolve!: (response: Response) => void
    const pending = new Promise<Response>(done => { resolve = done })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(Response.json(sampleA)).mockReturnValue(pending))
    render(<App />)
    await screen.findByText('校验通过')
    fireEvent.click(screen.getByText('编辑定义'))
    fireEvent.click(screen.getByText('校验并生成矩阵'))
    fireEvent.change(screen.getByLabelText('初态', {selector: 'input'}), { target: { value: 'q2' } })
    await act(async () => resolve(Response.json(sampleA)))
    expect(screen.getByLabelText('初态', {selector: 'input'})).toHaveValue('q2')
    expect(screen.getAllByRole('cell')).toHaveLength(8)
  })

  it('服务不可用时保留本地图并允许重试', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(Response.json(sampleA)))
    render(<App />)
    await screen.findByText('校验服务未连接')
    expect(screen.getAllByRole('cell')).toHaveLength(8)
    fireEvent.click(screen.getByText('重试'))
    await screen.findByText('校验通过')
  })
})

// Browser-level tests exercise the actual React Flow viewport and pointer gestures.
vi.mock('./Diagram', () => ({ default: () => null }))
