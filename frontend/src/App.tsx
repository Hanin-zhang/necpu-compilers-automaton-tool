import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'motion/react'
import { Check, ChevronDown, CircleHelp, Download, FilePlus, PanelRight, Upload, FileJson, FolderOpen } from 'lucide-react'
import { DefinitionError, validateMachine } from './automaton'
import { download, example, examples, type Drawing, moveState, decodeDrawing } from './document'
import { Button, Sheet } from './Controls'
import Diagram from './Diagram'
import ReviewStage from './ReviewStage'
import SimulationView from './SimulationView'
import RegexForm, { sampleC } from './RegexForm'
import RegexOutput from './RegexOutput'
import ResultPanel from './ResultPanel'
import { useTransformation } from './useTransformation'
import EditorForms from './EditorForms'
import Inspector, { type Panel } from './Inspector'
import { arrange } from './layout'
import { spring } from './useCamera'

const titles = {
  toRegex: '自动机转正规式', regex: '正规式转 ε-NFA', inspector: '编辑工具', state: '添加状态', arc: '添加转移', definition: '编辑定义',
  symbol: '添加符号列', cell: '编辑转移', help: '使用说明', examples: '选择示例', file: '文件',
}

function Files({ drawing, save }: { drawing: Drawing; save: (next: Drawing, fit?: boolean) => void }) {
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const controller = useRef<AbortController | null>(null)
  const present = useIsPresent()
  useEffect(() => () => controller.current?.abort(), [present])
  async function load(file: File) {
    controller.current?.abort()
    const task = new AbortController()
    controller.current = task
    setError('')
    try {
      const next = await decodeDrawing(await file.text(), task.signal)
      if (!task.signal.aborted) save(next, true)
    } catch (e) {
      if (!task.signal.aborted) setError(e instanceof DefinitionError ? e.message :
        e instanceof SyntaxError ? 'JSON 格式有误，请检查文件内容。' : '无法导入，请检查校验服务。')
    }
  }
  return <>
    <div className="group">
      <Button className="item" onClick={() => save({
        name: '未命名自动机', positions: { q0: { x: 0, y: 0 } },
        machine: { states: ['q0'], alphabet: [], startState: 'q0', acceptStates: [], matrix: { q0: {} } },
      }, true)}><FilePlus />新建自动机</Button>
      <Button className="item" onClick={() => input.current?.click()}><Upload />打开 JSON</Button>
      <Button className="item" onClick={() => download(drawing.name + '.json', JSON.stringify(drawing, null, 2), 'application/json')}>
        <FileJson />保存 JSON<Download className="ml-auto" />
      </Button>
    </div>
    <input type="file" hidden accept=".json,application/json" ref={input} onChange={e => {
      const file = e.target.files?.[0]
      if (file) void load(file)
      e.target.value = ''
    }} />
    {error && <p role="alert">{error}</p>}
  </>
}

export default function App() {
  const [history, setHistory] = useState(() => [example(0)])
  const [index, setIndex] = useState(0)
  const [revision, setRevision] = useState(0)
  const [panel, open] = useState<Panel>()
  const [expression, setExpression] = useState('')
  const simulateAfterClose = useRef(false)
  const [simulating, setSimulating] = useState(false)
  const [sidebar, setSidebar] = useState(true)
  const [status, setStatus] = useState('校验中')
  const [attempt, retry] = useState(0)
  const reduced = useReducedMotion()
  const drawing = history[index]
  const transformation = useTransformation(drawing)
  const { preview } = transformation
  const minimized = preview && 'partitions' in preview.result
  const shown = preview ? (preview.original ? preview.source : preview.drawing) : drawing
  const close = () => open(undefined)
  const layoutTask = useRef<AbortController | null>(null)
  const [layoutError, setLayoutError] = useState(false)
  const [arranging, setArranging] = useState(false)
  useEffect(() => () => layoutTask.current?.abort(), [drawing, panel])

  async function arrangeAll() {
    layoutTask.current?.abort()
    const task = new AbortController()
    layoutTask.current = task
    setArranging(true)
    setLayoutError(false)
    try {
      const positions = await arrange(drawing.machine)
      if (!task.signal.aborted) save({ ...drawing, positions }, true)
    } catch {
      if (!task.signal.aborted) setLayoutError(true)
    } finally {
      setArranging(false)
    }
  }
  function save(next: Drawing, fit = false) {
    transformation.reset()
    setSimulating(false)
    setLayoutError(false)
    const entries = [...history.slice(0, index + 1), next].slice(-60)
    setHistory(entries)
    setIndex(entries.length - 1)
    if (fit) setRevision(v => v + 1)
    close()
  }
  function step(delta: number) {
    if (!history[index + delta]) return
    transformation.reset()
    setSimulating(false)
    if (history[index + delta].positions !== drawing.positions) setRevision(n => n + 1)
    setIndex(index + delta)
  }

  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (!panel && e.key === 'Escape') {
        transformation.reset()
        setSimulating(false)
      }
      if (simulating || preview || panel || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return
      e.preventDefault()
      step(e.shiftKey ? 1 : -1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  useEffect(() => {
    const request = new AbortController()
    setStatus('校验中')
    validateMachine(drawing.machine, request.signal).then(() => {
      if (!request.signal.aborted) setStatus('校验通过')
    }).catch(e => {
      if (!request.signal.aborted) setStatus(e instanceof DefinitionError ? e.message : '校验服务未连接')
    })
    return () => request.abort()
  }, [drawing.machine, attempt])

  const inspector = preview
    ? <ResultPanel preview={preview} showRegex={() => open({ type: 'toRegex' })} select={transformation.select}
        apply={() => save(preview.drawing, true)} minimize={() => transformation.run('minimize')}
        pending={!!transformation.pending} error={transformation.error} />
    : <Inspector drawing={drawing} open={open} status={status} retry={() => retry(n => n + 1)}
        simulate={() => {
          layoutTask.current?.abort()
          // 移动端弹层退出期间仍为原生模态框，等它释放焦点后再挂载输入框。
          if (panel) {
            simulateAfterClose.current = true
            close()
          } else setSimulating(true)
        }}
        pending={transformation.pending} error={transformation.error} run={action => {
          layoutTask.current?.abort()
          void transformation.run(action)
        }} />
  const resultTitle = preview && minimized
    ? '最小化结果 · ' + preview.source.machine.states.length + ' → ' + preview.drawing.machine.states.length + ' 个状态'
    : '确定化结果'
  const title = panel?.type === 'inspector' && preview ? resultTitle :
    panel?.type === 'state' && panel.id ? '编辑状态' :
    panel?.type === 'arc' && panel.arc.symbols.length ? '编辑转移' : panel ? titles[panel.type] : ''

  return <main>
    <header className="flex items-center">
      <svg className="mark" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="2.6" aria-hidden="true">
        <path d="M10 16L23 9M10 20L23 27M27 12V24" /><circle cx="7" cy="18" r="4.6" />
        <circle cx="27" cy="7" r="4.6" /><circle cx="27" cy="29" r="4.6" />
      </svg>
      <h1>自动机编辑器</h1>
      <i />
      <Button className="examples" title="加载示例" onClick={() => open({ type: 'examples' })}>
        <span className="truncate">{drawing.name}</span><ChevronDown />
      </Button>
      <nav className="ml-auto flex items-center gap-1">
        <Button className="icon" title="使用说明" onClick={() => open({ type: 'help' })}><CircleHelp /></Button>
        <Button className="icon" title="文件" onClick={() => open({ type: 'file' })}><FolderOpen /></Button>
        {!simulating && <Button className="icon" title="切换侧边栏" onClick={() => {
          if (window.matchMedia('(max-width: 800px)').matches) open({ type: 'inspector' })
          else setSidebar(!sidebar)
        }}><PanelRight /></Button>}
      </nav>
    </header>
    <div className="workspace">
      {simulating ? <SimulationView drawing={drawing} exit={() => setSimulating(false)} /> :
        preview ? <ReviewStage transformation={transformation} /> :
        <Diagram drawing={shown} revision={revision}
          editState={(id, point) => open({ type: 'state', id, point })}
          editArc={arc => open({ type: 'arc', arc })}
          moveState={(id, point) => save(moveState(drawing, id, point))}
          arrange={arranging ? undefined : arrangeAll}
          undo={index > 0 ? () => step(-1) : undefined} redo={index < history.length - 1 ? () => step(1) : undefined} />}
      {layoutError && <Button className="layout-error glass" role="alert" onClick={() => setLayoutError(false)}>
        布局失败，已保留原图。点击关闭
      </Button>}
      {!simulating && <motion.aside initial={false} inert={!sidebar} animate={{ width: sidebar ? 'var(--side)' : 0 }}
        transition={reduced ? { duration: 0 } : spring}>{inspector}</motion.aside>}
      {!simulating && <Button className={preview ? 'mobile-tools review-tools primary' : 'mobile-tools primary'}
        onClick={() => open({ type: 'inspector' })}><PanelRight />{preview ? '结果' : '编辑'}</Button>}
    </div>
    <AnimatePresence onExitComplete={() => {
      if (simulateAfterClose.current) {
        simulateAfterClose.current = false
        setSimulating(true)
      }
    }}>
      {panel && <Sheet title={title} close={close}>
        {panel.type === 'inspector' ? inspector :
          panel.type === 'toRegex' ? <RegexOutput machine={(preview?.drawing ?? drawing).machine}
            reuse={text => { setExpression(text); open({ type: 'regex' }) }} /> :
          panel.type === 'regex' ? <RegexForm expression={expression} change={setExpression} save={save} /> :
          panel.type === 'examples' ? <div className="group">
            {examples.map(({ name }, i) =>
              <Button className="item" key={name} onClick={() => save(example(i), true)}>
                {name}{drawing.name === name && <Check className="ml-auto text-accent" />}
              </Button>)}
            <Button className="item" onClick={() => { setExpression(sampleC); open({ type: 'regex' }) }}>
              C · 正规式 {sampleC}
            </Button>
          </div> :
          panel.type === 'file' ? <Files drawing={shown} save={save} /> :
          panel.type === 'help' ? <ol className="guide">
            <li>双击空白处添加状态，拖动状态调整位置。点击状态可修改名称、初态和终态。</li>
            <li>从状态右侧连接点拖至目标，或选择“添加转移”。起点和目标相同即为自环。</li>
            <li>点击连线修改符号。点击矩阵单元格可选择多个目标，留空表示没有转移。</li>
            <li>选择“正规式转 ε-NFA”，输入正规式或填入样例 C。生成后可以查看矩阵、继续确定化，或撤销恢复原图。</li>
            <li>选择“自动机转正规式”查看结果和消除顺序。可复制结果，也可填入输入框，确认生成后才会替换当前图。</li>
            <li>选择“确定化”生成完整 DFA。点选子集或矩阵查看推导，可切换原图。选择“使用此 DFA”继续编辑，撤销可恢复原图。</li>
            <li>选择“最小化”查看等价类和划分过程。NFA 请先确定化，再从结果面板直接最小化。此时“原图”显示最小化之前的 DFA。</li>
            <li>选择“字符串模拟”，输入字符串或留空，开始后可单步或播放。蓝色标出当前转移和状态，读完后判断是否到达终态。</li>
            <li>确定化和最小化结果支持逐步回放。选择“对比”，点选结果状态可在原图查看对应成员。</li>
            <li>拖动画布平移，滚轮或双指缩放。使用 ⌘ Z 或 Ctrl Z 撤销，按住 Shift 可重做。</li>
            <li>切换示例或新建后可以撤销。刷新前请通过“文件”保存 JSON。</li>
          </ol> : <EditorForms key={panel.type} panel={panel} drawing={drawing} save={save} />}
      </Sheet>}
    </AnimatePresence>
  </main>
}
