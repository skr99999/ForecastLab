import { useState } from 'react'
import { ArrowRight, Bot, BookOpen, CheckCheck, ChevronRight, Clock3, LockKeyhole, Search } from 'lucide-react'
import { DAY, hidden, isBinary, lastActivity, mine, models, status, type Question } from '../core/journal'
import { Empty, NewButton, PageHeader, PanelTitle, exactPct, Select, stamp, State, topics, useLab } from './shared'

export function QuestionRows({ questions }: { questions: Question[] }) {
  const { go } = useLab()
  const [limit, setLimit] = useState(30)
  return <>
    <div className="questions">
      <div className="q-row table-head"><span>预测问题</span><span>我的判断</span><span>AI 对照</span><span>截止时间</span><span>状态</span></div>
      {questions.slice(0, limit).map(q => {
        const own = mine(q).at(-1)
        const count = new Set(models(q).map(m => m.model)).size
        return <button className="q-row" key={q.id} onClick={() => go('q/' + q.id)}>
          <span className="q-main"><strong>{q.title}</strong><small>{q.topic} · {q.entries.filter(e => e.type === 'human').length} 次个人判断</small></span>
          <span className="q-p">{own ? exactPct(own.p) : '未作答'}{own && <span className="meter"><i style={{ width: exactPct(own.p) }}/></span>}</span>
          <span className="q-ai">{count ? <>{hidden(q) ? <LockKeyhole/> : <Bot/>}{count} 个模型</> : '—'}</span>
          <span className="q-due"><Clock3/>{stamp(q.due)}</span>
          <State q={q}/><ChevronRight className="q-chevron"/>
        </button>
      })}
    </div>
    {questions.length > limit && <button className="btn load" onClick={() => setLimit(limit + 30)}>再显示 30 条</button>}
  </>
}

const filters = ['全部', '进行中', '待核验', '已结算', '无法判定', '已取消']
export function Log({ due = false }: { due?: boolean }) {
  const { questions, now, go } = useLab()
  const [tab, setTab] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [topic, setTopic] = useState('')
  const [order, setOrder] = useState('最近更新')
  const visible = questions.filter(q => {
    const text = (q.title + ' ' + q.topic + ' ' + q.rule).toLowerCase()
    return (!topic || topic === q.topic) && text.includes(keyword.trim().toLowerCase())
  })
  const buckets = filters.map((_, i) => visible.filter(q => {
    const s = status(q, now)
    return i === 0 || (i === 3 ? isBinaryState(s) : ['all', 'open', 'due', '', 'unclear', 'canceled'][i] === s)
  }))
  const filtered = buckets[due ? 2 : tab].sort((a, b) => due || order === '最早截止'
    ? a.due - b.due : lastActivity(b) - lastActivity(a))
  const upcoming = buckets[1].filter(q => q.due <= now + 7 * DAY).sort((a, b) => a.due - b.due)
  return <div className="page">
    <PageHeader title={due ? '结果核验' : '预测日志'} subtitle={due
      ? '到期只锁定判断。请根据原定标准逐题核对，不自动判定结果。'
      : `共 ${questions.length} 道问题 · 每次概率与依据的修订都有独立记录`}>
      {!due && <NewButton/>}
    </PageHeader>
    <section className="panel ledger">
      {due ? <PanelTitle title={`等待核验 · ${filtered.length}`}/> :
        <div className="tabs">{filters.map((f, i) =>
          <button key={f} aria-pressed={tab === i} onClick={() => setTab(i)}>{f} <span>{buckets[i].length}</span></button>)}</div>}
      <div className="toolbar">
        <label className="search"><Search/><input type="search" aria-label="搜索问题" value={keyword}
          onChange={e => setKeyword(e.target.value)} placeholder="搜索问题、主题或核验标准"/></label>
        <Select label="筛选主题" options={topics(questions)} all="全部主题" value={topic} onChange={setTopic}/>
        {!due && <Select label="排序方式" options={['最近更新', '最早截止']} value={order} onChange={setOrder}/>}
      </div>
      {filtered.length ? <QuestionRows questions={filtered}/> :
        <Empty icon={due ? CheckCheck : BookOpen} title={due ? '当前没有待核验的问题' : '这里还没有符合条件的预测'}>
          {due ? <button className="text-btn" onClick={() => go('log')}>查看预测日志<ArrowRight/></button>
            : (keyword || topic || tab !== 0) ? <button className="btn" onClick={() => { setKeyword(''); setTopic(''); setTab(0) }}>清除筛选</button>
              : <NewButton label="创建第一条预测"/>}
        </Empty>}
    </section>
    {due && upcoming.length > 0 && <section className="panel">
      <PanelTitle title="未来 7 天截止" hint="如果结果已经公开，可以提前锁定预测。"/>
      <QuestionRows questions={upcoming}/>
    </section>}
  </div>
}
function isBinaryState(s: ReturnType<typeof status>) {
  return s !== 'open' && s !== 'due' && isBinary(s)
}
