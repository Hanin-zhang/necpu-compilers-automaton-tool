import { useEffect, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react'
import { Button } from './Controls'

// -1 表示未进入回放。第 0 帧是初始闭包或初始划分。
export function usePlayback(last: number) {
  const [index, setIndex] = useState(-1)
  const [running, setRunning] = useState(false)
  const playing = running && index < last

  function seek(next: number) {
    setRunning(false)
    setIndex(next)
  }

  function toggle() {
    if (!playing && (index < 0 || index === last)) setIndex(0)
    setRunning(!playing && last > 0)
  }

  useEffect(() => {
    if (!playing) return
    const timer = window.setTimeout(() => {
      setIndex(index + 1)
      if (index + 1 === last) setRunning(false)
    }, 1100)
    return () => window.clearTimeout(timer)
  }, [playing, index, last])

  return { index, last, playing, seek, toggle }
}

export type Player = ReturnType<typeof usePlayback>

export default function Playback({ player, reset, children }: {
  player: Player; reset: () => void; children: ReactNode
}) {
  const { index, last, playing, seek, toggle } = player
  return <div className="playback">
    <div className="frame-info" aria-live="polite">{children}</div>
    <div className="transport" role="group" aria-label="播放控制">
      <Button className="icon" title="重置" onClick={reset}><RotateCcw /></Button>
      <Button className="icon" title="上一步" disabled={index <= 0} onClick={() => seek(index - 1)}><ChevronLeft /></Button>
      <Button className="icon play" title={playing ? '暂停' : index === last ? '重新播放' : '播放'} onClick={toggle}>
        {playing ? <Pause /> : <Play />}
      </Button>
      <Button className="icon" title="下一步" disabled={index >= last} onClick={() => seek(index + 1)}><ChevronRight /></Button>
      <span>{index < 0 ? '–' : index} / {last}</span>
    </div>
  </div>
}
