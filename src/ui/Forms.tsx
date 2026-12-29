import { useState } from 'react'
import { ArrowRight, Check, ChevronRight, Clipboard, Eye, FileUp, LockKeyhole, ShieldCheck } from 'lucide-react'
import { independentPrompt, parseAnswers } from '../core/answers'
import { byAuthor, DAY, hidden, mine, modelName, models, SELF, type Action, type Question, type Result } from '../core/journal'
import { fromLocal, LinkField, Links, localTime, Modal, exactPct, readLinks, Segments,
  stamp, Submit, topics, useLab, useSubmit, zone, type Seed } from './shared'

const field = (data: FormData, name: string) => String(data.get(name) ?? '').trim()
type Props = { q: Question, close: () => void }

export function NewQuestion({ seed, close }: { seed: Seed, close: () => void }) {
  const { questions, create, now } = useLab()
  const form = useSubmit()
  const [due, setDue] = useState(localTime(now + 30 * DAY))
  const suggestions = [...new Set([...topics(questions), '技术发布', '开源生态', '科研进展', '个人计划', '经济', '其他'])]
  return <Modal title="新建预测" close={close}>
    <form className="stack" onSubmit={form.submit(async data => {
      await create({ title: field(data, 'title'), topic: field(data, 'topic'), due: fromLocal(due),
        rule: field(data, 'rule'), links: readLinks(field(data, 'links')) })
      close()
    })}>
      <label>预测问题<textarea name="title" rows={2} required maxLength={280} defaultValue={seed.title}
        placeholder="例如，项目 X 会在截止前发布 2.0 正式版吗？"/></label>
      <div className="two-fields">
        <label>主题<input name="topic" required list="topics" maxLength={48} defaultValue={seed.topic} placeholder="选择或输入主题"/></label>
        <datalist id="topics">{suggestions.map(v => <option key={v}>{v}</option>)}</datalist>
        <label>截止时间<em>{zone}</em><input type="datetime-local" value={due} required
          onChange={event => setDue(event.target.value)}/></label>
      </div>
      <div className="quick-date">{[7, 30, 90].map(n => <button type="button" key={n}
        onClick={() => setDue(localTime(Date.now() + n * DAY))}>{n} 天后</button>)}</div>
      <label>核验标准<textarea name="rule" rows={3} required maxLength={6000} defaultValue={seed.rule}
        placeholder="什么算发生？以哪个来源为准？例如，只计官网正式版，不含测试版。"/></label>
      <LinkField label="核验参考链接"/>
      <div className="info"><LockKeyhole/>建题后题面和截止时间固定。截止前可追加判断，每次修订都保留。</div>
      <Submit {...form}>创建并开始判断<ArrowRight/></Submit>
    </form>
  </Modal>
}

function Probability({ initial }: { initial?: number }) {
  const [value, setValue] = useState(initial === undefined ? '' : String(initial))
  const number = Math.min(100, Math.max(0, Number(value || 50)))
  return <div className="probability">
    <div className="row"><label htmlFor="p-number">事件发生概率</label>
      <div className="p-input"><input id="p-number" name="p" type="number" placeholder="—"
        inputMode="decimal" min="0" max="100" step="any" required value={value}
        onChange={e => setValue(e.target.value)}/><b>%</b></div>
    </div>
    <input type="range" min="0" max="100" step="1" aria-label="调整发生概率" value={number}
      onPointerUp={e => { if (!value) setValue(e.currentTarget.value) }}
      onChange={e => setValue(e.target.value)}
      style={{ background: `linear-gradient(to right,var(--accent) ${number}%, #dce6e4 ${number}%)` }}/>
    <div className="range-legend"><span>0% 不会发生</span><span>50% 不确定</span><span>100% 一定发生</span></div>
  </div>
}

function ReasonFields({ response = false, keep = false }: { response?: boolean, keep?: boolean }) {
  return <>
    <label>{response ? (keep ? '保留的理由' : '修订的理由') : '预测依据'}
      <textarea name="reason" required maxLength={12000} rows={3}
        placeholder={response ? '哪条依据说服了你？哪些分歧仍然存在？' : '类似事件过去发生了几次？这次有哪些关键证据？'}/></label>
    <details className="fields-more"><summary><ChevronRight/>反证、来源链接与原文<em>选填</em></summary>
      <div className="stack">
        <label>什么证据会改变判断？<textarea name="counter" rows={2} maxLength={6000} placeholder="列出最强的反例或需要验证的假设"/></label>
        <LinkField/>
        <label>原始材料<textarea name="original" rows={3} maxLength={60000} placeholder="粘贴模型原文、摘录或笔记"/></label>
      </div>
    </details>
  </>
}
const evidence = (data: FormData) => ({
  reason: field(data, 'reason'), links: readLinks(field(data, 'links')),
  counter: field(data, 'counter'), original: String(data.get('original') ?? ''),
})

export function HumanForm({ q, close, mode }: Props & { mode: 'first' | 'revision' | 'response' | 'keep' }) {
  const form = useSubmit()
  const { record } = useLab()
  const previous = mine(q).at(-1)
  const [seen, setSeen] = useState(false)
  const response = mode === 'response' || mode === 'keep'
  const keep = mode === 'keep'
  return <form className="stack" onSubmit={form.submit(async data => {
    const p = keep ? previous!.p : Number(data.get('p'))
    if (mode === 'response' && p === previous!.p) throw new Error('概率未变，请选择「保留原判断」。')
    const phase = response ? 'response' : mode === 'revision' ? 'revision' : data.has('seen') ? 'seen' : 'blind'
    await record(q, { type: 'human', phase, p, ...evidence(data), influences: data.getAll('influence').map(String) })
    close()
  })}>
    {keep ? <p className="info"><Check/>保留 {exactPct(previous!.p)}，本次决定仍会进入前后对照。</p>
      : <Probability initial={previous?.p}/>}
    {response && <fieldset><legend>哪些模型影响了这次决定？<em>可多选，也可不选</em></legend>
      <div className="choices">{[...byAuthor(q.entries)].filter(([name]) => name !== SELF).map(([name, f]) =>
        <label key={name}><input type="checkbox" name="influence" value={name}/>{name} · {exactPct(f.p)}</label>)}</div>
    </fieldset>}
    <ReasonFields response={response} keep={keep}/>
    {mode === 'first' && <label className="check"><input type="checkbox" name="seen" checked={seen} onChange={e => setSeen(e.target.checked)}/>我已在外部看过相关 AI 答案，本题退出独立对照</label>}
    <Submit {...form}><LockKeyhole/>{mode === 'first' ? (seen ? '记录非盲首判' : '锁定独立判断') : keep ? '确认保留' : '保存新版本'}</Submit>
  </form>
}

export function PromptDialog({ q, close }: Props) {
  const { notify } = useLab()
  const prompt = independentPrompt(q)
  const [failed, setFailed] = useState(false)
  return <Modal title="独立预测提示词" close={close}><div className="stack">
    <p className="muted">在不同模型的新对话中分别使用。提示词没有你的概率或其他模型的答案。请先检查题面和链接是否适合分享。</p>
    <textarea className="raw" value={prompt} readOnly rows={11} aria-label="提示词" onFocus={e => e.target.select()}/>
    <p className="info"><ShieldCheck/>软件不会联系模型。要保持盲测，请先提交自己的判断，或让他人将下方格式的答卷另存为 JSON 文件交给你。</p>
    {failed && <p role="alert" className="error">无法访问剪贴板，请选中上方文字手动复制。</p>}
    <button className="btn primary" onClick={async () => {
      try { await navigator.clipboard.writeText(prompt); notify('已复制独立预测提示词'); close() }
      catch { setFailed(true) }
    }}><Clipboard/>复制提示词</button>
  </div></Modal>
}

export function ModelDialog({ q, close }: Props) {
  const { questions, record } = useLab()
  const form = useSubmit()
  const hasMine = mine(q).length > 0
  const [method, setMethod] = useState(hasMine ? '手动录入' : '导入文件')
  const names = [...new Set(questions.filter(x => !hidden(x)).flatMap(x => models(x).map(e => e.model)))]
  return <Modal title={hasMine ? '记录 AI 判断' : '密封导入 AI 答卷'} close={close}>
    <form className="stack" onSubmit={form.submit(async data => {
      let actions: Action[]
      if (method === '手动录入') {
        const model = field(data, 'model')
        if (!modelName.safeParse(model).success) throw new Error('请填写模型与版本，名称不能是“我”。')
        actions = [{ type: 'ai', model, via: 'manual', p: Number(data.get('p')), ...evidence(data) }]
      } else if (method === '导入文件') {
        const file = data.get('file') as File
        actions = parseAnswers(await file.text(), q, 'file')
      } else actions = parseAnswers(field(data, 'json'), q, 'paste')
      await record(q, ...actions)
      close()
    })}>
      {hasMine && <Segments values={['手动录入', '粘贴 JSON', '导入文件']} value={method} change={setMethod}/>}
      {method === '手动录入' ? <>
        <label>模型与版本<input name="model" required maxLength={64} list="models" placeholder="例如，模型名 + 版本日期"/></label>
        <datalist id="models">{names.map(name => <option key={name}>{name}</option>)}</datalist>
        <Probability/><ReasonFields/>
        <small>同名模型会追加一个新版本。手动录入后，你的独立判断保持锁定。</small>
      </> : <>
        <p className="muted">使用本题的「独立提示词」生成答卷，支持单个对象或多个模型组成的 JSON 数组。记录时间取本机导入时刻。</p>
        {method === '导入文件' ? <label className="file"><FileUp/>选择答卷文件<input type="file" name="file" accept=".json,application/json,.txt" required/></label>
          : <label>模型原始答卷<textarea className="raw" name="json" required rows={8} placeholder='{"questionId":"…", "model":"…", "p":…}'/></label>}
        {!hasMine && <div className="info"><LockKeyhole/>导入后仅显示答卷数量。提交自己的判断并主动揭示后才能在题目中查看内容。</div>}
      </>}
      <Submit {...form}>保存模型答卷</Submit>
    </form>
  </Modal>
}

export function ResolveDialog({ q, close, cancel = false }: Props & { cancel?: boolean }) {
  const { record } = useLab()
  const form = useSubmit()
  const [result, setResult] = useState<Result | undefined>(cancel ? 'canceled' : undefined)
  const [known, setKnown] = useState(false)
  const binary = result === 'yes' || result === 'no'
  return <Modal title={cancel ? '取消问题' : '核验结果'} close={close}>
    <form className="stack" onSubmit={form.submit(async data => {
      if (!result) throw new Error('请选择结果。')
      const links = readLinks(field(data, 'links'))
      const knownAt = binary && known ? fromLocal(field(data, 'knownAt')) : null
      await record(q, { type: 'resolve', result, note: field(data, 'note'), links, knownAt,
        method: links.length ? 'source' : 'user' })
      close()
    })}>
      <div className="rule"><b>{q.title}</b><p>{q.rule}</p><small>截止于 {stamp(q.due)} · {zone}</small><Links links={q.links}/></div>
      {!cancel && <fieldset><legend>按建题时的标准，事件是否发生？</legend>
        <div className="choices">{(['yes', 'no', 'unclear', 'canceled'] as const).map((v, i) =>
          <label key={v}><input name="result" type="radio" checked={result === v} required onChange={() => setResult(v)}/>
            {['已发生', '未发生', '无法判定', '取消'][i]}</label>)}</div>
      </fieldset>}
      {binary && <><label className="check"><input type="checkbox" checked={known} onChange={e => setKnown(e.target.checked)}/>
        结果在截止前已公开或已知，剔除之后的判断</label>
        {known && <label>最早已知时间<em>{zone}</em><input type="datetime-local" name="knownAt" required max={localTime(q.due)}/></label>}</>}
      <label>{cancel ? '取消原因' : '核验说明'}<textarea name="note" rows={3} required maxLength={12000}
        placeholder={binary ? '你查到了什么？没有链接时将标为个人确认。' : '记录结果、证据或不能判定的原因。'}/></label>
      {!cancel && <LinkField label="结果来源链接"/>}
      <label className="check"><input type="checkbox" required/>{binary ? '我已自行核对证据，确认结算。' : '确认提交，无法判定与取消均不计分。'}提交后不能改写。</label>
      <Submit {...form} danger={cancel} disabled={!result}>{cancel ? '确认取消问题' : '确认结算'}</Submit>
    </form>
  </Modal>
}

export function ConfirmAction({ q, close, action }: Props & { action: 'reveal' | 'lock' }) {
  const { record } = useLab()
  const form = useSubmit()
  const show = action === 'reveal'
  return <Modal title={show ? '揭示 AI 判断' : '提前锁定预测'} close={close}>
    <form className="stack" onSubmit={form.submit(async () => {
      await record(q, { type: action })
      close()
    })}>
      <p>{show ? '将以当前个人判断和各模型的最新版本作为对照。查看后请明确选择保留或修订，再继续记录新判断。'
        : '如果答案已经公开，可以立即停止预测。锁定不可撤销，仍需到期后手动核验结果。'}</p>
      <Submit {...form}>{show ? <Eye/> : <LockKeyhole/>}{show ? '确认揭示' : '确认锁定'}</Submit>
    </form>
  </Modal>
}

export function ReviewDialog({ q, close }: Props) {
  const { record } = useLab()
  const form = useSubmit()
  return <Modal title="追加复盘" close={close}>
    <form className="stack" onSubmit={form.submit(async data => {
      await record(q, { type: 'review', note: field(data, 'note'), tags: data.getAll('tag').map(String) })
      close()
    })}>
      <fieldset><legend>分歧来自哪里？<em>可多选</em></legend>
        <div className="choices">{['基准率', '信息时差', '来源质量', '时间估计', '定义差异', '忽略反证', '盲从 AI', '过度自信'].map(tag =>
          <label key={tag}><input type="checkbox" name="tag" value={tag}/>{tag}</label>)}</div></fieldset>
      <label>复盘笔记<textarea name="note" rows={5} required maxLength={12000}
        placeholder="哪些证据被高估了？下次遇到同类问题，你会怎么判断？"/></label>
      <Submit {...form}>保存复盘</Submit>
    </form>
  </Modal>
}
