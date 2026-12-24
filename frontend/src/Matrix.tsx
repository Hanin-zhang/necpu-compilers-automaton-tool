import { ArrowRight, CircleDot } from 'lucide-react'
import { useState } from 'react'
import type { Automaton, Step } from './automaton'
import { columns } from './document'
import { Button } from './Controls'

type Props = {
  value: Automaton
  edit?: (state: string, symbol: string) => void
  inspect?: (state: string, symbol?: string) => void
  selected?: Pick<Step, 'source' | 'symbol'>
}

export default function Matrix({ value, edit, inspect, selected }: Props) {
  const { matrix, states, startState, acceptStates } = value
  const symbols = columns(value)
  const [detail, setDetail] = useState('')
  const accepting = new Set(acceptStates)
  return <>
    <div className="group matrix">
      <table aria-label="状态转换矩阵">
        <thead><tr><th scope="col">状态</th>
          {symbols.map(s => <th key={s} scope="col">{s}</th>)}
        </tr></thead>
        <tbody>{states.map(state => (
          <tr key={state}>
            <th scope="row">
              <Button title={(inspect ? '查看状态 ' : '编辑状态 ') + state}
                onClick={() => inspect ? inspect(state) : edit?.(state, '')}>
                {state === startState && <ArrowRight className="text-accent" aria-label="初态" />}
                {state}{accepting.has(state) && <CircleDot className="text-final" aria-label="终态" />}
              </Button>
            </th>
            {symbols.map(s => {
              const targets = matrix[state][s]
              const text = targets.length ? '{' + targets.join(', ') + '}' : '∅'
              return <td key={s} data-selected={selected?.source === state && selected.symbol === s}>
                <Button aria-label={`状态 ${state}，符号 ${s}`} className={targets.length ? '' : 'text-secondary'}
                  onClick={() => inspect ? inspect(state, s) : edit ? edit(state, s) : setDetail(`δ(${state}, ${s}) = ${text}`)}>{text}</Button>
              </td>
            })}
          </tr>
        ))}</tbody>
      </table>
    </div>
    {!symbols.length && <p>字母表为空，且没有 ε 转移。</p>}
    {detail && <p>{detail}</p>}
  </>
}
