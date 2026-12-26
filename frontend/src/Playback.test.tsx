import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { example } from './document'
import SimulationView, { inputSymbols } from './SimulationView'

vi.mock('./Diagram', () => ({
  default: ({ review }: { review: { focus: string[]; previous: string[]; symbol?: string } }) =>
    <output data-testid="frame">{review.previous.join(',')}|{review.symbol}|{review.focus.join(',')}</output>,
}))

afterEach(() => vi.useRealTimers())

const button = (name: string) => screen.getByRole('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const edit = (value: string) => fireEvent.change(screen.getByLabelText('输入串'), { target: { value } })

describe('07-F1 模拟与播放控制', () => {
  it('按码点读取普通输入，多字符符号显式分隔，留空对应空串', () => {
    expect(inputSymbols('a😀 b', ['a', 'b', '😀'])).toEqual(['a', '😀', 'b'])
    expect(inputSymbols('id，a id', ['id', 'a'])).toEqual(['id', 'a', 'id'])
    expect(inputSymbols(' ', ['a'])).toEqual([])
  })

  it('暂停不前进，回退还原转移，末步停止，重置、卸载清除播放', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({
      frames: [['0'], ['0'], ['1'], ['2']], accepted: true,
    }))
    vi.stubGlobal('fetch', fetch)
    const { unmount } = render(<SimulationView drawing={example(1)} exit={vi.fn()} />)
    edit('bab')
    click('开始模拟')
    const frame = await screen.findByTestId('frame')
    await screen.findByText(/初始 ε 闭包/)
    expect(JSON.parse(fetch.mock.calls[0][1].body).symbols).toEqual(['b', 'a', 'b'])
    expect(frame).toHaveTextContent('||0')
    vi.useFakeTimers()
    const tick = () => act(() => { vi.advanceTimersByTime(1100) })
    click('播放')
    tick()
    click('暂停')
    tick()
    expect(frame).toHaveTextContent('0|b|0')
    click('下一步')
    expect(frame).toHaveTextContent('0|a|1')
    click('上一步')
    expect(frame).toHaveTextContent('0|b|0')
    click('播放')
    tick()
    tick()
    expect(screen.getByText('接受')).toBeVisible()
    expect(button('下一步')).toBeDisabled()
    expect(button('重新播放')).toBeVisible()
    tick()
    expect(frame).toHaveTextContent('1|b|2')
    click('重置')
    expect(frame.textContent).toBe('||')
    expect(screen.queryByText('接受')).not.toBeInTheDocument()
    click('播放')
    unmount()
    tick()
    expect(vi.getTimerCount()).toBe(0)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('空串立即判定，修改输入取消旧请求，非法符号保留输入', async () => {
    let resolve!: (value: Response) => void
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ frames: [['0']], accepted: false }))
      .mockReturnValueOnce(new Promise<Response>(done => { resolve = done }))
      .mockResolvedValueOnce(Response.json({ field: 'symbols[0]', message: '不在字母表中' }, { status: 400 }))
    vi.stubGlobal('fetch', fetch)
    render(<SimulationView drawing={example(1)} exit={vi.fn()} />)
    click('开始模拟')
    await screen.findByText('拒绝')
    expect(button('下一步')).toBeDisabled()
    edit('ab')
    click('开始模拟')
    edit('x')
    expect(fetch.mock.calls[1][1].signal.aborted).toBe(true)
    await act(async () => resolve(Response.json({ frames: [['0'], ['1'], ['2']], accepted: true })))
    expect(screen.queryByText('接受')).not.toBeInTheDocument()
    click('开始模拟')
    expect(await screen.findByRole('alert')).toHaveTextContent('不在字母表中')
    expect(screen.getByLabelText('输入串')).toHaveValue('x')
  })
})
