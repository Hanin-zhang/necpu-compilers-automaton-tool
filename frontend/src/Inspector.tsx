import { ArrowRight, CircleDot, Plus, MoveUpRight, Download, CheckCircle2, Combine, Workflow, RotateCw, Braces, CaseSensitive, Play } from 'lucide-react'
import { Button } from './Controls'
import type { Operation } from './useTransformation'
import Matrix from './Matrix'
import { csv, download, type Drawing, type Arc, type Point } from './document'

export type Panel =
  | { type: 'state'; id?: string; point?: Point }
  | { type: 'arc'; arc: Arc }
  | { type: 'cell'; source: string; symbol: string }
  | { type: 'toRegex' | 'regex' | 'symbol' | 'definition' | 'file' | 'help' | 'inspector' | 'examples' }

type Props = {
  drawing: Drawing
  open: (panel: Panel) => void
  status: string
  retry: () => void
  simulate: () => void
  run: (action: Operation) => void
  pending?: Operation
  error: string
}

export default function Inspector({ drawing, open, status, retry, run, simulate, pending, error }: Props) {
  const m = drawing.machine
  const count = Object.values(m.matrix).flatMap(row => Object.values(row)).reduce((total, cell) => total + cell.length, 0)
  const rows = [
    { name: '状态集合', icon: Braces, values: m.states },
    { name: '字母表', icon: CaseSensitive, values: m.alphabet },
    { name: '初态', icon: ArrowRight, values: [m.startState] },
    { name: '终态', icon: CircleDot, values: m.acceptStates },
  ]
  return <div className="inspector">
    <div className="side-title">
      <h2>自动机</h2>
      <span className="text-secondary">{m.states.length} 个状态 · {count} 条转移</span>
    </div>
    <div className="grid grid-cols-2 gap-2.5">
      <Button className="primary" onClick={() => open({ type: 'state' })}><Plus />添加状态</Button>
      <Button className="secondary" onClick={() => open({ type: 'arc', arc: {
        source: m.startState, target: m.states[1] ?? m.startState, symbols: [],
      } })}><MoveUpRight />添加转移</Button>
      <Button className="secondary" onClick={() => run('determinize')} disabled={!!pending}>
        <Workflow />{pending === 'determinize' ? '确定化中…' : '确定化'}
      </Button>
      <Button className="secondary" onClick={() => run('minimize')} disabled={!!pending}>
        <Combine />{pending === 'minimize' ? '最小化中…' : '最小化'}
      </Button>
      <Button className="secondary" onClick={() => open({ type: 'regex' })}>正规式转 ε-NFA</Button>
      <Button className="secondary" disabled={!!pending} onClick={() => open({ type: 'toRegex' })}>自动机转正规式</Button>
      <Button className="secondary col-span-2" disabled={!!pending} onClick={simulate}><Play />字符串模拟</Button>
    </div>
    {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
    <div className="section-head">
      <h3>配置</h3>
      <Button className="link" onClick={() => open({ type: 'definition' })}>编辑定义</Button>
    </div>
    <div className="group">
      {rows.map(({ name, icon: Icon, values }) => <div className="item" key={name}>
        <Icon /><span>{name}</span>
        <strong>{values.join(', ') || '∅'}</strong>
      </div>)}
    </div>
    <div className="section-head">
      <h3>转换矩阵</h3>
      <div className="flex gap-2">
        <Button title="添加符号列" className="icon" onClick={() => open({ type: 'symbol' })}><Plus /></Button>
        <Button title="导出矩阵 CSV" className="icon" onClick={() => download(drawing.name + '.csv', csv(m), 'text/csv')}><Download /></Button>
      </div>
    </div>
    <Matrix value={m} edit={(source, symbol) => open(symbol ? { type: 'cell', source, symbol } : { type: 'state', id: source })} />
    <p className="caption">点击状态名或单元格进行编辑。</p>
    <div role="status" className="validation">
      {status === '校验通过' && <CheckCircle2 />}{status}
      {status !== '校验通过' && status !== '校验中' && <Button className="link" onClick={retry}><RotateCw />重试</Button>}
    </div>
  </div>
}
