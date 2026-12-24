import { arrange } from './layout'
import { expect, it, describe, vi } from 'vitest'
import { addColumn, complete, csv, moveState, decodeDrawing, definition, edges, example, removeState, saveState, setArc, setCell } from './document'
import { parseDefinition } from './automaton'
import { routeEdges } from './edgeRouting'
import { rubber } from './useCamera'

describe('状态图和矩阵', () => {
  it('合并多条符号边，保留反向边、自环和 ε 的多目标', () => {
    let m = example(1).machine
    m = setArc(m, { source: '0', target: '0', symbols: ['b', 'ε'] })
    m = setArc(m, { source: '1', target: '0', symbols: ['a'] })
    m = setCell(m, '0', 'ε', ['0', '1', '1'])
    expect(edges(m)).toContainEqual({ source: '0', target: '0', symbols: ['b', 'ε'] })
    expect(m.matrix['0']['ε']).toEqual(['0', '1'])
    expect(complete(parseDefinition(definition(m)))).toEqual(m)
  })

  it('删除某一条边不会删除同符号的其他目标', () => {
    const m = setCell(example(1).machine, '0', 'a', ['1', '2'])
    const arc = { source: '0', target: '1', symbols: ['a'] }
    expect(setArc(m, { ...arc, symbols: [] }, arc).matrix['0'].a).toEqual(['2'])
    expect(m.matrix['0'].a).toEqual(['1', '2'])
  })

  it('重命名与删除同步更新初终态、出入边和坐标', () => {
    const first = example(1)
    const next = saveState(first, '0', 'start', true, true)
    expect(next.machine.matrix.start.b).toEqual(['start'])
    expect(next.positions.start).toEqual(first.positions['0'])
    const removed = removeState(next, 'start')
    expect(removed.machine.startState).toBe('1')
    expect(removed.machine.acceptStates).toEqual(['2'])
    expect(removed.positions.start).toBeUndefined()
    expect(removeState(first, '1').machine.matrix['0'].a).toEqual([])
  })

  it('同名状态和删除最后一个状态会被阻止', () => {
    const d = example(1)
    expect(() => saveState(d, undefined, '0', false, false)).toThrow('已存在')
    expect(() => removeState(removeState(removeState(d, '0'), '1'), '2')).toThrow('至少')
  })

  it('特殊名称可以用作状态和符号', () => {
    const d = saveState(example(1), undefined, 'constructor', false, false)
    const m = setArc(d.machine, { source: 'constructor', target: '0', symbols: ['__proto__'] })
    expect(m.matrix['constructor']['__proto__']).toEqual(['0'])
    expect(m.matrix['0']['__proto__']).toEqual([])
  })

  it('JSON 重载保留手动坐标，错误数据不覆盖原图', async () => {
    const d = example(1)
    d.positions['0'] = { x: -51, y: 132 }
    const signal = new AbortController().signal
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => Response.json(d.machine)))
    expect(await decodeDrawing(JSON.stringify(d), signal)).toEqual(d)
    await expect(decodeDrawing('{', signal)).rejects.toThrow()
    await expect(decodeDrawing(JSON.stringify({ ...d, positions: {} }), signal)).rejects.toThrow(/坐标/)
    expect(d.positions['0']).toEqual({ x: -51, y: 132 })
  })

  it('导出的 CSV 矩阵逐格匹配样例 A', () => {
    expect(csv(example(1).machine)).toBe('\ufeff"状态","a","b"\r\n"0","{1}","{0}"\r\n"1","∅","{2}"\r\n"2","∅","∅"')
  })
})

it('视口范围内直接跟手，越界位移逐渐衰减且有上限', () => {
  expect(rubber(8, 0, 10)).toBe(8)
  expect(rubber(100, 0, 10)).toBeGreaterThan(10)
  expect(rubber(10000, 0, 10)).toBeLessThan(94)
  expect(rubber(-10000, 0, 10)).toBeGreaterThan(-84)
})

describe('02-F1 转移和布局', () => {
  it('矩阵增加符号列和 ε 列后再编辑，不改变原有转移', () => {
    const original = example(1).machine
    const m = addColumn(addColumn(original, 'c'), 'ε')
    expect(m.alphabet).toEqual(['a', 'b', 'c'])
    expect(m.matrix['1']).toEqual({ a: [], b: ['2'], c: [], ε: [] })
    expect(() => addColumn(m, 'ε')).toThrow('已有')
    expect(() => addColumn(m, 'b')).toThrow('已有')
    const next = setCell(m, '0', 'a', ['1', '2', '2'])
    expect(edges(next).filter(edge => edge.symbols.includes('a'))).toHaveLength(2)
    expect(original.matrix['0']).toEqual({ a: ['1'], b: ['0'] })
  })

  it('起点和两个互相转移的分支分层，终态在最后一层', async () => {
    const m = example(0).machine
    const positions = await arrange({ ...m, states: ['q2', 'q3', 'q0', 'q1'] })
    expect(positions.q0.x).toBeLessThan(positions.q1.x)
    expect(positions.q1.x).toBe(positions.q2.x)
    expect(Math.abs(positions.q1.y - positions.q2.y)).toBeGreaterThan(100)
    expect(positions.q3.x).toBeGreaterThan(positions.q1.x)
    expect(positions.q0.y).toBeCloseTo((positions.q1.y + positions.q2.y) / 2)
  })

  it('增量布局保留已有坐标并为孤立状态找到空位', async () => {
    const d = example(1)
    const m = saveState(d, undefined, '4', false, false).machine
    const positions = await arrange(m, d.positions)
    expect(positions).toMatchObject(d.positions)
    for (const { x, y } of Object.values(d.positions)) {
      expect(Math.hypot(x - positions['4'].x, y - positions['4'].y)).toBeGreaterThan(100)
    }
  })
})

it('02-F2 拖动仅更新该节点位置，修改终态和矩阵后仍保留坐标', () => {
  const original = example(1)
  const moved = moveState(original, '1', { x: 83, y: 92 })
  expect(moved.machine).toBe(original.machine)
  expect(moved.positions).toEqual({ ...original.positions, '1': { x: 83, y: 92 } })
  const next = saveState(moved, '1', '1', true, true)
  expect(next.machine.startState).toBe('1')
  expect(next.machine.acceptStates).toContain('1')
  const removed = removeState(next, '1')
  expect(removed.machine.acceptStates).not.toContain('1')
  expect(removed.machine.matrix['0'].a).toEqual([])
  expect(next.positions).toEqual(moved.positions)
})

describe('02-F3 文件导入和导出', () => {
  it('导入无坐标自动机时按实际连线布局，传给校验接口的只有定义', async () => {
    const machine = example(1).machine
    const fetch = vi.fn().mockResolvedValue(Response.json(machine))
    vi.stubGlobal('fetch', fetch)
    const d = await decodeDrawing(JSON.stringify({ ...machine, name: '三状态' }), new AbortController().signal)
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(machine)
    expect(d.name).toBe('三状态')
    expect(d.positions['0'].x).toBeLessThan(d.positions['1'].x)
    expect(d.positions['1'].x).toBeLessThan(d.positions['2'].x)
  })

  it('非法目标或无效坐标不能替换已打开的图', async () => {
    const machine = example(1).machine
    const signal = new AbortController().signal
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({ field: 'matrix[0][a]', message: '未知目标' }, { status: 400 }))
      .mockResolvedValueOnce(Response.json(machine)))
    await expect(decodeDrawing('{"matrix":{"0":{"a":["9"]}}}', signal)).rejects.toThrow('未知目标')
    await expect(decodeDrawing(JSON.stringify({ machine, positions: null }), signal)).rejects.toThrow(/坐标/)
  })

  it('CSV 将多目标放在同一格，ε 独立成列', () => {
    const m = setCell(example(1).machine, '1', 'ε', ['2', '0'])
    const rows = csv(m).split('\r\n')
    expect(rows[0]).toBe('\ufeff"状态","a","b","ε"')
    expect(rows[2]).toBe('"1","∅","{2}","{0, 2}"')
  })
})

describe('05-F1 转换结果的连线', () => {
  it('样例 C 的下层自环与竖向转移标签保持间距', () => {
    const m = complete({
      states: ['D1', 'D2'], alphabet: ['a', 'b'], startState: 'D2', acceptStates: [],
      matrix: { D2: { a: ['D1'], b: ['D2'] }, D1: { a: ['D1'] } },
    })
    const routes = routeEdges(m, id => ({ x: 0, y: id === 'D1' ? 0 : 244 }), false)
    const loop = routes.find(r => r.arc.source === 'D2' && r.arc.target === 'D2')!
    const transition = routes.find(r => r.arc.source !== r.arc.target)!
    expect(loop.label.y).toBeGreaterThan(244)
    expect(loop.label.y - transition.label.y).toBeGreaterThan(30)
  })

  it('样例 C 最小化后的回边避开相邻的双向边，横竖屏均可识别每个标签', () => {
    const m = complete({
      states: ['M0', 'M1', 'M2', 'M3'], alphabet: ['a', 'b'], startState: 'M0', acceptStates: ['M3'],
      matrix: {
        M0: { a: ['M1'], b: ['M0'] }, M1: { a: ['M1'], b: ['M2'] },
        M2: { a: ['M1'], b: ['M3'] }, M3: { a: ['M1'], b: ['M0'] },
      },
    })
    for (const vertical of [false, true]) {
      const routes = routeEdges(m, id => {
        const offset = m.states.indexOf(id) * 244
        return vertical ? { x: 0, y: offset } : { x: offset, y: 0 }
      }, vertical)
      expect(routes).toHaveLength(8)
      for (const [i, { label }] of routes.entries()) {
        for (const other of routes.slice(i + 1)) {
          expect(Math.max(Math.abs(label.x - other.label.x), Math.abs(label.y - other.label.y))).toBeGreaterThan(32)
        }
      }
    }
  })
})
