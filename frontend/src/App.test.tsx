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

  it('加载 A，遇到 400 保留编辑内容、定位错误，修正后再次提交', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(sampleA))
      .mockResolvedValueOnce(Response.json({ field: 'matrix[0][a]', message: '未知目标 9' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json(sampleA))
    vi.stubGlobal('fetch', fetch)
    render(<App />)
    await screen.findByRole('table')
    expect(fetch).toHaveBeenCalledWith('/api/automata/validate', expect.objectContaining({ method: 'POST' }))
    expect(JSON.parse(fetch.mock.calls[0][1].body).matrix).toEqual({
      '0': { a: ['1'], b: ['0'] }, '1': { b: ['2'] },
    })
    const rules = screen.getByLabelText('转移规则')
    const submit = screen.getByRole('button', { name: '校验并生成矩阵' })
    fireEvent.change(rules, { target: { value: '0 a 9' } })
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    fireEvent.click(submit)
    expect(await screen.findByRole('alert')).toHaveTextContent('matrix[0][a] · 未知目标 9')
    expect(rules).toHaveValue('0 a 9')
    expect(rules).toHaveFocus()
    fireEvent.change(rules, { target: { value: samples[0].data.matrix } })
    fireEvent.click(submit)
    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('编辑后忽略已过期的校验结果', async () => {
    let resolve!: (response: Response) => void
    const pending = new Promise<Response>(done => { resolve = done })
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(pending))
    render(<App />)
    fireEvent.change(screen.getByLabelText('初态'), { target: { value: '2' } })
    await act(async () => resolve(Response.json(sampleA)))
    expect(screen.getByRole('status')).toHaveTextContent('待校验')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('服务不可用时保留示例并允许重试', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
    render(<App />)
    expect(await screen.findByRole('alert')).toHaveTextContent('无法连接校验服务')
    expect(screen.getByLabelText('转移规则')).toHaveValue(samples[0].data.matrix)
    expect(screen.getByRole('button', { name: '校验并生成矩阵' })).toBeEnabled()
  })
})
