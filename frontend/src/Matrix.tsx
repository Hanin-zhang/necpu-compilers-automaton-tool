import { useState } from 'react'
import { ArrowRight, CircleDot, MousePointerClick } from 'lucide-react'
import type { Automaton } from './automaton'

export default function Matrix({ value }: { value: Automaton }) {
  const { states, alphabet, matrix, startState, acceptStates } = value
  const symbols = Object.hasOwn(matrix[states[0]], 'ε') ? [...alphabet, 'ε'] : alphabet
  const [[source, symbol], select] = useState([startState, symbols[0]])
  const targets = symbol ? matrix[source][symbol] : []
  const accepting = new Set(acceptStates)
  return (
    <>
      <div className="legend">
        <span><ArrowRight /> 初态</span>
        <span><CircleDot /> 终态</span>
        <span><b>∅</b> 空集</span>
      </div>
      <div className="table-scroll">
        <table aria-label="状态转换矩阵">
          <thead>
            <tr>
              <th scope="col">状态</th>
              {symbols.map(s => <th scope="col" key={s}>{s}</th>)}
            </tr>
          </thead>
          <tbody>
            {states.map(state => (
              <tr key={state}>
                <th scope="row">
                  <span className="state">
                    {state === startState && <ArrowRight aria-label="初态" />}
                    {state}{accepting.has(state) && <CircleDot aria-label="终态" />}
                  </span>
                </th>
                {symbols.map(s => {
                  const cell = matrix[state][s]
                  return (
                    <td key={s}>
                      <button type="button" aria-pressed={state === source && symbol === s}
                        aria-label={`状态 ${state}，符号 ${s}`}
                        onClick={() => select([state, s])} className={cell.length ? '' : 'empty-cell'}>
                        {cell.length ? `{${cell.join(', ')}}` : '∅'}
                      </button>
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {symbol ? (
        <div className="detail">
          <div className="detail-title">
            <strong>转移详情</strong>
            <span><MousePointerClick size={15} /> 点击单元格切换</span>
          </div>
          <div className="flow" aria-hidden="true">
            <span className="node">{source}</span>
            <span className="edge">{symbol}</span>
            {targets.length ? targets.map(t => <span key={t} className="node target">{t}</span>) : <span>∅</span>}
          </div>
          <div className="equation" aria-live="polite">
            δ({source}, {symbol}) = {targets.length ? `{${targets.join(', ')}}` : '∅'}
          </div>
        </div>
      ) : <p>字母表为空，且没有 ε 转移。</p>}
    </>
  )
}
