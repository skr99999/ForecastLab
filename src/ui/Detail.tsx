import { useState } from 'react'
import { ArrowLeft, ArrowRight, Bot, Check, CircleCheck, CircleX,
  Clock3, Eye, FilePlus2, History, LockKeyhole, MessageSquareText, PenLine, Plus,
  ShieldCheck, Unlock, UserRound } from 'lucide-react'
import { author, awaitingResponse, byAuthor, canPredict, cutoff, hidden, isBinary, isForecast, mine, models,
  resolutionOf, SELF, stateLabels, status, visibleEntries, type Entry, type Forecast, type Question } from '../core/journal'
import { brier, pairOf } from '../core/metrics'
import { practiceEvidence, practiceId } from '../demo'
import { ConfirmAction, HumanForm, ModelDialog, PromptDialog, ResolveDialog, ReviewDialog } from './Forms'
import { Links, Modal, PanelTitle, exactPct, recordTime, score, Segments, signed, stamp, State, Submit, tone, useLab, useSubmit, zone } from './shared'
import { HistoryPlot } from './Plots'

type DialogKind = 'prompt' | 'model' | 'revision' | 'response' | 'keep' | 'reveal' | 'lock' | 'resolve' | 'cancel' | 'review'
type Open = (kind: DialogKind) => void

function Dialog({ kind, q, close }: { kind: DialogKind, q: Question, close: () => void }) {
  const props = { q, close }
  switch (kind) {
    case 'prompt': return <PromptDialog {...props}/>
    case 'model': return <ModelDialog {...props}/>
    case 'lock': case 'reveal': return <ConfirmAction action={kind} {...props}/>
    case 'resolve': case 'cancel': return <ResolveDialog cancel={kind === 'cancel'} {...props}/>
    case 'review': return <ReviewDialog {...props}/>
    default: return <Modal title={kind === 'keep' ? '保留原判断' : kind === 'response' ? '参考 AI 后修订' : '追加个人判断'} close={close}>
      <HumanForm {...props} mode={kind}/>
    </Modal>
  }
}

export function Identity({ name }: { name: string }) {
  return <span className={'identity' + (name === SELF ? ' me' : '')}>
    {name === SELF ? <UserRound/> : <Bot/>}{name}</span>
}

function Evidence({ e }: { e: Forecast }) {
  return <>
    <p className="verbatim">{e.reason}</p>
    {e.counter && <div className="counter"><b>反证与条件</b><p className="verbatim">{e.counter}</p></div>}
    {e.type === 'human' && e.influences.length > 0 && <p className="muted">参考了 {e.influences.join('、')}</p>}
    <Links links={e.links}/>
    {e.original && <details className="original"><summary>查看原文</summary><pre>{e.original}</pre></details>}
  </>
}

const humanPhase = { blind: '独立首判', seen: '非盲首判', response: '揭示后决定', revision: '个人修订' }

function EvidenceGrid({ q }: { q: Question }) {
  const [view, setView] = useState('揭示时')
  const split = q.entries.findIndex(e => e.type === 'reveal')
  const entries = visibleEntries(q)
  const later = split !== -1 && q.entries.slice(split + 1).some(isForecast)
  const showSplit = split !== -1 && view === '揭示时'
  const values = byAuthor(showSplit ? entries.slice(0, split) : entries)
  const me = values.get(SELF)
  const resolved = resolutionOf(q)
  const sorted = [...values.values()].sort((a, b) => Number(a.type === 'ai') - Number(b.type === 'ai') || b.p - a.p)
  if (!sorted.length) return null
  return <section className="panel comparisons">
    <PanelTitle title={sorted.length === 1 ? '判断依据' : '判断依据对照'}
      hint={sorted.length > 1 && me ? '概率差以同一视图中的个人判断为基准' : undefined}>
      {later && <Segments values={['揭示时', '最新版本']} value={view} change={setView}/>}
    </PanelTitle>
    <div className="forecast-grid">{sorted.map(e => {
      const name = author(e)
      return <article className={'forecast-card ' + (name === SELF ? 'self' : '')} key={name}>
        <div className="row"><Identity name={name}/><small>v{entries.slice(0, entries.indexOf(e) + 1)
          .filter(x => isForecast(x) && author(x) === name).length}</small></div>
        <div className="forecast-value"><strong>{exactPct(e.p)}</strong>
          {me && me !== e && <span>{signed(e.p - me.p)} 个百分点</span>}</div>
        <div className="meter"><i style={{ width: exactPct(e.p) }}/></div>
        <small>{stamp(e.at)} · {e.type === 'human' ? humanPhase[e.phase] : '模型判断'}</small>
        <Evidence e={e}/>
        {resolved && isBinary(resolved.result) && <small className="annotation">
          {e.at >= cutoff(q) ? '结果已知后记录 · 不计分' : '此版本 Brier ' + score(brier(e.p, resolved.result === 'yes' ? 1 : 0), 4)}
        </small>}
      </article>
    })}</div>
  </section>
}

function EntryInfo({ e, q }: { e: Entry, q: Question }) {
  if (isForecast(e)) {
    const prior = q.entries.slice(0, q.entries.indexOf(e)).filter((x): x is Forecast => isForecast(x) && author(x) === author(e))
    const last = prior.at(-1)
    return <>
      <div className="event-meta"><Identity name={author(e)}/><small>v{prior.length + 1}</small>
        <b>{last && <>{exactPct(last.p)} <ArrowRight/> </>}{exactPct(e.p)}</b>
        <span>{e.type === 'human' ? humanPhase[e.phase] : ({ file: '文件导入', paste: '粘贴答卷', manual: '手动记录' })[e.via]}</span>
        {e.at >= cutoff(q) && <span className="bad">不计分</span>}</div>
      <Evidence e={e}/>
    </>
  }
  if (e.type === 'review') return <><b>复盘笔记</b> {e.tags.map(tag => <span className="tag" key={tag}>{tag}</span>)}
    <p className="verbatim">{e.note}</p></>
  if (e.type === 'resolve') return <><b>结算 · {stateLabels[e.result]}</b><p className="verbatim">{e.note}</p><Links links={e.links}/></>
  return <b>{e.type === 'reveal' ? '揭示 AI 答卷，固定对照版本' : '提前锁定，不再接受预测'}</b>
}

function Timeline({ q }: { q: Question }) {
  const entries = visibleEntries(q)
  return <section className="panel history"><PanelTitle title="版本时间线" hint={'本地时间 · ' + zone}>
    <History/></PanelTitle>
    {entries.filter(isForecast).length > byAuthor(entries).size && <HistoryPlot entries={entries}/>}
    <ol>{entries.toReversed().map((e, i) =>
      <li key={entries.length - i}><time dateTime={new Date(e.at).toISOString()} title={new Date(e.at).toISOString()}>{recordTime(e.at)}</time>
        <div><EntryInfo e={e} q={q}/></div></li>)}
      <li><time>{recordTime(q.at)}</time><b>创建问题，固定核验标准</b></li>
    </ol>
  </section>
}

function EndPractice({ q }: { q: Question }) {
  const { record } = useLab()
  const [show, setShow] = useState(false)
  const form = useSubmit()
  return <section className="panel callout"><ShieldCheck/><div>
    <h2>{show ? '模拟截止 · 核对签收数' : '你的决定已记录'}</h2>
    <p>{show ? practiceEvidence : '仅此合成练习可以跳至截止时刻，查看材料后立即复盘。'}</p>
    {show && <p>按签收数计算，未达到 500 台。</p>}
  </div>
    {show ? <form onSubmit={form.submit(async () => {
      await record(q, { type: 'resolve', result: 'no', method: 'user', note: practiceEvidence, links: [], knownAt: null })
    })}><Submit {...form}>确认模拟结果 · 未发生</Submit></form>
      : <button className="btn primary" onClick={() => setShow(true)}>查看模拟核验材料</button>}
  </section>
}

function DecisionStrip({ q, open }: { q: Question, open: Open }) {
  const { now, demo } = useLab()
  const r = resolutionOf(q)
  const pair = pairOf(q)
  const response = mine(q).find(e => e.phase === 'response')
  const initial = mine(q)[0]
  const blind = initial?.phase === 'blind'
  if (r) return <section className="panel result">
    <PanelTitle title={isBinary(r.result) ? '已结算 · ' + stateLabels[r.result] : stateLabels[r.result]}
      hint={stamp(r.at) + ' · ' + (r.method === 'source' ? '由用户核验来源' : '个人确认')}>
      <button className="btn" onClick={() => open('review')}><PenLine/>追加复盘</button>
    </PanelTitle>
    <p className="verbatim">{r.note}</p><Links links={r.links}/>
    {r.knownAt !== null && <p className="warning">结果在 {stamp(r.knownAt)} 已知。该时刻起的判断保留但不计分。</p>}
    {pair && <div className="gain-strip">
      <div><small>揭示前</small><b>{exactPct(pair.before.p)}</b> · {score(pair.prior, 4)}</div><ArrowRight/>
      <div><small>首次决定</small><b>{exactPct(pair.after.p)}</b> · {score(pair.post, 4)}</div>
      <div><small>本题 Brier 改善</small><b className={tone(pair.gain)}>{signed(pair.gain, 4)}</b></div>
    </div>}
    {pair && <div className="decision-note"><b>{pair.gain === 0 ? '当时为什么保留' : '当时为什么修订'}</b>
      {pair.after.influences.length > 0 && <small>参考 {pair.after.influences.join('、')}</small>}
      <p className="verbatim">{pair.after.reason}</p></div>}
    {!pair && <p className="muted">{isBinary(r.result)
      ? '没有完整有效的盲测前后记录，本题不纳入 AI 改善统计。' : '本题不参与任何评分。'}</p>}
  </section>

  if (status(q, now) === 'due') return <section className="panel callout due">
    <Clock3/><div><h2>截止时间已过，等待核验</h2><p>请查阅原始来源。证据不充分时，可继续等待或标为无法判定。</p></div>
    <button className="btn primary" onClick={() => open('resolve')}><ShieldCheck/>核验结果</button>
  </section>
  if (!canPredict(q, now)) return <div className="info"><LockKeyhole/>已提前锁定。到期后可手动核验结果。</div>
  if (!initial) return <section className="panel first-prediction">
    <div><PanelTitle title="先写下你的判断" hint="记录后可以修订，原始版本将一直保留。"/>
      <HumanForm q={q} mode="first" close={() => {}}/></div>
    <aside><span className="tile"><LockKeyhole/></span>
      <h3>独立预测</h3>
      <p>{models(q).length ? `已密封 ${models(q).length} 份模型答卷，提交自己的判断后可以揭示。`
        : '先写下你的概率和依据。可以稍后手动录入各模型的回答，也可以预先导入他人准备的文件。'}</p>
      <button className="btn" onClick={() => open('prompt')}><MessageSquareText/>独立提示词</button>
      <button className="btn" onClick={() => open('model')}><FilePlus2/>密封导入答卷</button>
    </aside>
  </section>
  const count = models(q).length
  const manual = models(q).some(e => e.via !== 'file')
  if (hidden(q)) return <section className="panel callout">
    <LockKeyhole/><div><h2>{count ? `已密封 ${count} 份 AI 答卷` : '等待模型判断'}</h2>
      <p>{blind ? '已保存你的独立判断。' : '已标记为提前看过 AI，不纳入独立对照。'}{count ? '可以继续添加模型或揭示结果。' : '用相同的提示词向不同模型提问。'}</p>
      <div className="inline-tools"><button onClick={() => open('prompt')}>复制独立提示词</button>
        {!manual && <button onClick={() => open('revision')}>追加个人判断</button>}</div></div>
    <div className="actions"><button className={'btn' + (count ? '' : ' primary')} onClick={() => open('model')}><Plus/>录入模型</button>
      {count > 0 && <button className="btn primary" onClick={() => open('reveal')}><Eye/>揭示 AI 判断</button>}</div>
  </section>
  if (awaitingResponse(q)) return <section className="panel callout"><Unlock/>
    <div><h2>看过分歧后，你会改主意吗？</h2><p>请先对照下方依据。{blind ? '这次决定将用于结算后的前后比较。' : '本题非盲测，仅记录决定。'}</p></div>
    <div className="actions"><button className="btn" onClick={() => open('keep')}><Check/>保留原判断</button>
      <button className="btn primary" onClick={() => open('response')}><PenLine/>修订判断</button></div>
  </section>
  if (demo && q.id === practiceId) return <EndPractice q={q}/>
  return <section className="panel callout"><CircleCheck/>
    <div><h2>已记录首次决定 · {exactPct(response!.p)}</h2>
      <p>可以继续追加新判断，首次决定将保持不变。</p><div className="inline-tools"><button onClick={() => open('prompt')}>复制独立提示词</button></div></div>
    <div className="actions"><button className="btn" onClick={() => open('model')}><Bot/>录入模型</button>
      <button className="btn primary" onClick={() => open('revision')}><Plus/>追加个人判断</button></div>
  </section>
}

export function Detail({ q }: { q: Question }) {
  const { go, now } = useLab()
  const [dialog, setDialog] = useState<{ kind: DialogKind, snapshot: Question }>()
  const open = (kind: DialogKind) => setDialog({ kind, snapshot: q })
  const r = resolutionOf(q)
  return <div className="detail page">
    <button onClick={() => go('log')} className="back"><ArrowLeft/>预测日志</button>
    <div className="question">
      <div className="meta"><State q={q}/><span>{q.topic}</span><span>{stamp(q.due)} 截止 · {zone}</span></div>
      <h1>{q.title}</h1><div className="criteria"><b>核验标准</b><p className="verbatim">{q.rule}</p></div><Links links={q.links}/>
    </div>
    <DecisionStrip q={q} open={open}/>
    <EvidenceGrid q={q}/>
    {q.entries.length > 0 && <Timeline q={q}/>}
    {!r && <div className="extra-actions">
      {canPredict(q, now) && <button onClick={() => open('lock')}><LockKeyhole/>提前锁定</button>}
      <button onClick={() => open('cancel')}><CircleX/>取消问题</button>
    </div>}
    {dialog && <Dialog q={dialog.snapshot} kind={dialog.kind} close={() => setDialog(undefined)}/>}
  </div>
}
