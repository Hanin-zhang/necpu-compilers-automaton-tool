import { ArrowRight, CircleDot, Combine, Download } from 'lucide-react'
import { Button } from './Controls'
import Matrix from './Matrix'
import type { Minimization } from './automaton'
import { csv, download } from './document'
import type { Preview } from './useTransformation'

function format(states: string[]) {
  return states.length ? '{' + states.join(', ') + '}' : '∅'
}

type Props = {
  preview: Preview
  select: (state: string, symbol?: string) => void
  apply: () => void
  minimize: () => void
  showRegex: () => void
  pending: boolean
  error: string
}

function SubsetDetails({ preview }: { preview: Preview }) {
  const { groups, selected, step, source } = preview
  const members = groups[selected]
  const matches = members.filter(s => source.machine.acceptStates.includes(s))
  return <div className="derivation" aria-live="polite">
    {step ? <>
      <h3>{step.source} 读入 {step.symbol} → {selected}</h3>
      <p>从 {format(groups[step.source])} 移动到 {format(step.moved)}，再取 ε 闭包得到 {format(members)}。</p>
    </> : <>
      <h3>初始 ε 闭包</h3>
      <p>从初态 {source.machine.startState} 出发，沿零条或多条 ε 边可达 {format(members)}，记为 {selected}。</p>
    </>}
    {matches.length > 0 && <p>包含原终态 {format(matches)}，因此 {selected} 是终态。</p>}
    {!members.length && <p>空集是陷阱状态，读入任意符号都回到自身。</p>}
  </div>
}

function PartitionDetails({ result, round }: { result: Minimization; round?: number }) {
  const { partitions, removed, trap, missingTransitions, alreadyMinimal } = result
  const merges = partitions.at(-1)!.filter(group => group.length > 1)
  const verdict = alreadyMinimal ? '已最小' : trap ? '需要补全转移'
    : merges.length ? '存在等价状态' : '存在不可达状态'
  return <>
    <div className="derivation" role="status">
      <h3>{verdict}</h3>
      {removed.length > 0 && <p>移除不可达状态 {format(removed)}。</p>}
      {trap && <p>新增陷阱状态 {trap}，补全 {missingTransitions} 条缺失转移。</p>}
      {merges.map(group => <p key={group[0]}>{group.join('、')} 合并为 {result.mapping[group[0]]}。</p>)}
      {!merges.length && <p>所有可达状态均可区分。</p>}
    </div>
    <div className="section-head">
      <h3>划分过程</h3><span className="caption">{partitions.length === 1 ? '初始划分已稳定' : '细分 ' + (partitions.length - 1) + ' 轮后稳定'}</span>
    </div>
    <ol className="group partition-list" aria-label="划分过程">
      {partitions.map((groups, i) => <li key={i} data-selected={round === i}>
        <span>{i === 0 ? '初始' : '第 ' + i + ' 轮'}</span>{groups.map(format).join('  ')}
      </li>)}
    </ol>
  </>
}

export default function ResultPanel({ preview, select, apply, minimize, showRegex, pending, error }: Props) {
  const { result, groups, selected, cell } = preview
  const { dfa } = result
  const minimized = 'partitions' in result
  const accepting = new Set(dfa.acceptStates)
  const table = minimized ? '等价类映射' : '子集对照表'
  return <div className="inspector result-panel">
    <div className="side-title">
      <h2>{minimized ? '最小化结果' : '确定化结果'}</h2>
      <span className="text-secondary">{minimized
        ? preview.source.machine.states.length + ' → ' + dfa.states.length + ' 个状态'
        : dfa.states.length + ' 个状态 · ' + accepting.size + ' 个终态'}</span>
    </div>
    <div className="flex gap-2.5">
      <Button className="primary flex-1" onClick={apply}>使用此 DFA<ArrowRight /></Button>
      {!minimized && <Button className="secondary flex-1" onClick={minimize} disabled={pending}>
        <Combine />{pending ? '最小化中…' : '最小化'}
      </Button>}
    </div>
    {error && <p role="alert" className="mt-2 text-sm">{error}</p>}
    {minimized && <PartitionDetails result={result} round={preview.round} />}
    <div className="section-head"><h3>{table}</h3></div>
    <div className="group matrix subsets">
      <table aria-label={table}>
        <thead><tr><th>DFA</th><th>{minimized ? '等价类' : '原状态集合'}</th><th>类型</th></tr></thead>
        <tbody>{dfa.states.map(id => {
          const initial = id === dfa.startState
          const final = accepting.has(id)
          const trap = minimized ? result.trap && result.mapping[result.trap] === id : !groups[id].length
          const kind = [initial && '初态', final && '终态', trap && '陷阱'].filter(Boolean).join(' · ')
          return <tr key={id} data-selected={selected === id} onClick={() => select(id)}>
            <th scope="row">
              <Button aria-pressed={selected === id} title={(minimized ? '查看等价类 ' : '查看子集 ') + id}>
                {initial && <ArrowRight className="text-accent" />}{id}
                {final && <CircleDot className="text-final" />}
              </Button>
            </th>
            <td>{format(groups[id])}</td>
            <td className={final ? 'text-final' : 'text-secondary'}>{kind || '普通'}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
    {!minimized && selected && <SubsetDetails preview={preview} />}
    <div className="section-head">
      <h3>DFA 转换矩阵</h3>
      <div className="flex items-center gap-3">
        <Button className="link" disabled={pending} onClick={showRegex}>DFA 转正规式</Button>
        <Button title="导出 DFA 矩阵 CSV" className="icon"
          onClick={() => download(preview.drawing.name + '.csv', csv(dfa), 'text/csv')}><Download /></Button>
      </div>
    </div>
    <Matrix value={dfa} inspect={select} selected={cell} />
    {dfa.alphabet.length > 0 && <p className="caption">{minimized
      ? '点击单元格高亮目标状态，切换原图查看对应成员。' : '点击单元格查看转移过程。'}</p>}
  </div>
}
