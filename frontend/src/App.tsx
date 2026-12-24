import { useEffect, useRef, useState } from 'react'
import {
  BookOpen, Boxes, ChevronDown, CircleAlert, CircleCheck, FileSliders,
  Grid2X2, RotateCcw, Network, Play, X,
} from 'lucide-react'
import { DefinitionError, samples, validate, type Automaton, type Definition } from './automaton'
import Matrix from './Matrix'

const fields = [
  ['states', '状态集合', '0, 1, 2'],
  ['alphabet', '输入字母表', 'a, b'],
  ['startState', '初态', '单个状态'],
  ['acceptStates', '终态集合', '可留空'],
] as const

export default function App() {
  const [sample, setSample] = useState(0)
  const [data, setData] = useState(samples[0].data)
  const [result, setResult] = useState<Automaton>()
  const [problem, setProblem] = useState<DefinitionError>()
  const [loading, setLoading] = useState(false)
  const request = useRef<AbortController | null>(null)
  const guide = useRef<HTMLDialogElement>(null)
  const lines = useRef<HTMLDivElement>(null)

  function edit(next: Definition) {
    request.current?.abort()
    setData(next)
    setProblem(undefined)
    setResult(undefined)
    setLoading(false)
  }

  async function check(next: Definition) {
    edit(next)
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    try {
      const response = await validate(next, controller.signal)
      if (!controller.signal.aborted) setResult(response)
    } catch (error) {
      if (controller.signal.aborted) return
      const issue = error instanceof DefinitionError ? error :
        new DefinitionError('service', '无法连接校验服务，请检查后端是否运行后重试')
      setProblem(issue)
      document.getElementById(issue.field.split('[')[0])?.focus()
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  useEffect(() => {
    void check(samples[0].data)
    return () => request.current?.abort()
  }, [])

  function loadSample(index: number) {
    setSample(index)
    void check(samples[index].data)
  }

  const invalid = problem?.field.split('[')[0]
  const status = loading ? '校验中' : problem ? '校验失败' : result ? '校验通过' : '待校验'

  return (
    <>
      <header>
        <div className="wrap bar">
          <div className="brand"><span><Network size={22} /></span>自动机实验室</div>
          <button className="help" onClick={() => guide.current?.showModal()}><BookOpen size={17} /> 使用说明</button>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <h1>状态转换矩阵</h1>
            <p>定义自动机，校验转移规则并查看对应的目标状态集合。</p>
          </div>
          <label className="picker">
            <Boxes size={18} /><span>示例</span>
            <select aria-label="加载示例" value={sample} onChange={e => loadSample(Number(e.target.value))}>
              {samples.map(({ name }, i) => <option key={name} value={i}>{name}</option>)}
            </select>
            <ChevronDown size={16} />
          </label>
        </div>
        <div className="workspace">
          <form onSubmit={e => { e.preventDefault(); void check(data) }}>
            <div className="panel-title">
              <h2><FileSliders /> 自动机定义</h2>
              <button type="button" className="reset" onClick={() => loadSample(sample)}><RotateCcw size={15} /> 重置示例</button>
            </div>
            <div className="editor">
              <div className="fields">
                {fields.map(([key, label, hint]) => (
                  <label key={key} htmlFor={key}>{label}
                    <input id={key} placeholder={hint} value={data[key]} aria-invalid={invalid === key}
                      aria-describedby={invalid === key ? 'error' : undefined} autoComplete="off" spellCheck={false}
                      onChange={e => edit({ ...data, [key]: e.target.value })} />
                  </label>
                ))}
              </div>
              <p className="hint">多个状态或符号用逗号或空格分隔，终态可留空。</p>
              <label htmlFor="matrix">转移规则</label>
              <div className="rules">
                <div ref={lines} aria-hidden="true">{data.matrix.split('\n').map((_, i) => i + 1).join('\n')}</div>
                <textarea id="matrix" wrap="off" value={data.matrix} placeholder="0  a  1"
                  spellCheck={false} aria-invalid={invalid === 'matrix'}
                  aria-describedby={invalid === 'matrix' ? 'syntax error' : 'syntax'}
                  onScroll={e => { if (lines.current) lines.current.scrollTop = e.currentTarget.scrollTop }}
                  onChange={e => edit({ ...data, matrix: e.target.value })} />
              </div>
              <p className="hint" id="syntax">每行填写「起点 符号 目标」，空转移用 ε 表示。</p>
              {problem && <div className="error" id="error" role="alert">
                <CircleAlert size={17} /><span>{problem.field} · {problem.message}</span>
              </div>}
              <button className="submit" disabled={loading}>
                <Play size={16} fill="currentColor" />{loading ? '校验中…' : '校验并生成矩阵'}
              </button>
            </div>
          </form>
          <section>
            <div className="panel-title">
              <h2><Grid2X2 /> 矩阵预览</h2>
              <span role="status" className={`badge ${result ? 'success' : problem ? 'failure' : ''}`}>
                {result && <CircleCheck size={15} />}{status}
              </span>
            </div>
            <div className="preview">
              {result ? <Matrix value={result} /> : <div className="placeholder">
                <Grid2X2 size={36} />
                {loading ? '正在校验自动机…' : problem ? '请检查输入或服务状态后重新校验' : '输入已修改，请重新生成矩阵'}
              </div>}
            </div>
          </section>
        </div>
      </main>
      <dialog ref={guide} aria-labelledby="guide-title">
        <div className="panel-title">
          <h2 id="guide-title">使用说明</h2>
          <button aria-label="关闭" onClick={() => guide.current?.close()}><X size={19} /></button>
        </div>
        <ol>
          <li>选择示例后可以直接修改。重置会恢复当前示例。</li>
          <li>状态和符号用逗号或空格分隔。初态只能有一个，终态可以有多个，也可以留空。</li>
          <li>每行写一条规则。例如 <code>0 a 1 2</code> 表示从 0 读入 a 后可到达 1 或 2。用 <code>0 ε 1</code> 表示空转移，字母表里无需填写 ε。</li>
          <li>校验后按行查看起点、按列查看符号。∅ 表示没有目标状态。点击单元格查看该次转移。</li>
        </ol>
      </dialog>
    </>
  )
}
