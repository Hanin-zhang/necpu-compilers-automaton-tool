import { ArrowRight, CircleDot, Download } from 'lucide-react'
import { Button } from './Controls'
import Matrix from './Matrix'
import type { Automaton } from './automaton'
import { csv, download } from './document'
import type { Preview } from './useDeterminization'

function format(states: string[]) {
  return states.length ? '{' + states.join(', ') + '}' : '∅'
}

type Props = {
  source: Automaton
  preview: Preview
  select: (state: string, symbol?: string) => void
  apply: () => void
}

export default function DeterminizationPanel({ source, preview, select, apply }: Props) {
  const { result: { dfa, subsets }, selected, step } = preview
  const accepting = new Set(dfa.acceptStates)
  const members = subsets[selected]
  const matches = members.filter(s => source.acceptStates.includes(s))
  const trap = members.length === 0
  return <div className="inspector determinization">
    <div className="side-title">
      <h2>确定化结果</h2>
      <span className="text-secondary">{dfa.states.length} 个状态 · {accepting.size} 个终态</span>
    </div>
    <Button className="primary w-full" onClick={apply}>使用此 DFA<ArrowRight /></Button>
    <div className="section-head"><h3>子集对照表</h3></div>
    <div className="group matrix subsets">
      <table aria-label="子集对照表">
        <thead><tr><th>DFA</th><th>原状态集合</th><th>类型</th></tr></thead>
        <tbody>{dfa.states.map(id => {
          const initial = id === dfa.startState
          const final = accepting.has(id)
          const kind = [initial && '初态', final && '终态', !subsets[id].length && '陷阱'].filter(Boolean).join(' · ')
          return <tr key={id} data-selected={selected === id} onClick={() => select(id)}>
            <th scope="row">
              <Button aria-pressed={selected === id} title={'查看子集 ' + id}>
                {initial && <ArrowRight className="text-accent" />}{id}
                {final && <CircleDot className="text-final" />}
              </Button>
            </th>
            <td>{format(subsets[id])}</td>
            <td className={final ? 'text-final' : 'text-secondary'}>{kind || '普通'}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
    <div className="derivation" aria-live="polite">
      {step ? <>
        <h3>{step.source} 读入 {step.symbol} → {selected}</h3>
        <p>从 {format(subsets[step.source])} 移动到 {format(step.moved)}，再取 ε 闭包得到 {format(members)}。</p>
      </> : <>
        <h3>初始 ε 闭包</h3>
        <p>从初态 {source.startState} 出发，沿零条或多条 ε 边可达 {format(members)}，记为 {selected}。</p>
      </>}
      {matches.length > 0 && <p>包含原终态 {format(matches)}，因此 {selected} 是终态。</p>}
      {trap && <p>空集是陷阱状态，读入任意符号都回到自身。</p>}
    </div>
    <div className="section-head">
      <h3>DFA 转换矩阵</h3>
      <Button title="导出 DFA 矩阵 CSV" className="icon"
        onClick={() => download(preview.drawing.name + '.csv', csv(dfa), 'text/csv')}><Download /></Button>
    </div>
    <Matrix value={dfa} inspect={select} selected={step} />
    {dfa.alphabet.length > 0 && <p className="caption">点击单元格查看转移过程。</p>}
  </div>
}
