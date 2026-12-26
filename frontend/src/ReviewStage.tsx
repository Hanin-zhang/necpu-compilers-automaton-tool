import { Columns2, X } from 'lucide-react'
import { Button } from './Controls'
import Diagram from './Diagram'
import Playback from './Playback'
import type { useTransformation } from './useTransformation'

type Props = { transformation: ReturnType<typeof useTransformation> }

export default function ReviewStage({ transformation }: Props) {
  const { preview, player, select, view, reset, rewind } = transformation
  if (!preview) return null
  const { source, drawing, result, compare, original, selected, groups, step, round } = preview
  const minimized = 'partitions' in result
  const title = minimized ? '最小 DFA' : 'DFA'
  const partition = minimized && round !== undefined ? result.partitions[round] : undefined
  let before = selected ? groups[selected] : []
  let after = selected ? [selected] : []
  let description = minimized ? '划分回放' : '子集构造回放'

  if (minimized && partition && round !== undefined) {
    // 标出本轮拆分的组及其对应的最终状态，陷阱可能只存在于结果中。
    const prior = result.partitions[round - 1]
    const sizes = new Map(prior?.flatMap(group => group.map(s => [s, group.length] as const)))
    const changed = prior ? partition.filter(group => group.length !== sizes.get(group[0])) : partition
    before = changed.flat()
    after = [...new Set(before.map(s => result.mapping[s]))]
    description = (round === 0 ? '初始划分' : '第 ' + round + ' 轮细分') + '　' +
      partition.map(group => '{' + group.join(', ') + '}').join(' ')
  } else if (step) {
    description = step.source + ' 读入 ' + step.symbol + ' → ' + step.target + (step.discovered ? ' · 新子集' : '')
  } else if (!minimized && player.index === 0) {
    description = '初始 ε 闭包 → ' + selected
  } else if (selected && compare) {
    description = selected + ' ↔ ' + (before.length ? '{' + before.join(', ') + '}' : '∅')
  }

  return <section className="stage review-stage" aria-label="算法预览">
    <div className="review-head">
      <div className="switch-view">
        <Button aria-pressed={!!original} onClick={() => view('original')}>原图</Button>
        <Button aria-pressed={!original && !compare} onClick={() => view('result')}>{title}</Button>
        <Button aria-pressed={!!compare} onClick={() => view('compare')}><Columns2 />对比</Button>
      </div>
      <Button className="icon" title="返回编辑" onClick={reset}><X /></Button>
    </div>
    <div className={compare ? 'panes paired' : 'panes'}>
      {(compare || original) && <Diagram key="source" drawing={source} revision={0} review={{
        label: compare ? '原图' : undefined, focus: before,
        previous: step ? groups[step.source] : !minimized && player.index === 0 ? [] : undefined,
        symbol: step?.symbol,
      }} />}
      {(compare || !original) && <Diagram key={title} drawing={drawing} revision={0} review={{
        label: compare ? title : undefined, focus: after, select,
        previous: step ? [step.source] : undefined, symbol: step?.symbol,
      }} />}
    </div>
    <Playback player={player} reset={rewind}><span>{description}</span></Playback>
  </section>
}
