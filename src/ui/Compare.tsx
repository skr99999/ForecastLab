import { useState } from 'react'
import { ArrowRight, ChevronRight, CircleHelp, Equal, Lightbulb, TrendingDown, TrendingUp } from 'lucide-react'
import { isBinary, mine, resolutionOf, type Question } from '../core/journal'
import { groups, impact, modelComparisons, pairs, type Pair } from '../core/metrics'
import { NoScores } from './Stats'
import { Identity } from './Detail'
import { Metric, More, PageHeader, PanelTitle, exactPct, score, Segments, Select, signed, tone, topics, useLab } from './shared'

function Effects({ data }: { data: Pair[] }) {
  const stats = impact(data)
  return <>
    <section className="metrics">
      <Metric icon={Lightbulb} label="平均 Brier 改善" color="mint" value={<span className={tone(stats.gain)}>{signed(stats.gain, 3)}</span>}
        hint={`揭示前 ${score(stats.prior)} → 之后 ${score(stats.post)}`}/>
      <Metric icon={TrendingUp} label="改善" value={stats.better} hint="修改后更接近实际结果"/>
      <Metric icon={Equal} label="不变" color="violet" value={stats.kept} hint="明确选择保留，也计入均值"/>
      <Metric icon={TrendingDown} label="变差" color="gold" value={stats.worse} hint="修改后偏离实际结果"/>
    </section>
    <div className="info"><CircleHelp/>前后对照包含 {data.length} 题。比较揭示前最后一次独立判断和揭示后的首次明确决定，正值表示改善。同期新信息也会影响决定，不能据此证明 AI 的因果作用。</div>
  </>
}

function MatchedModels({ questions, data }: { questions: Question[], data: Pair[] }) {
  const { go } = useLab()
  const [selected, setSelected] = useState('')
  const models = modelComparisons(questions)
  const active = models.find(x => x.name === selected)
  if (!models.length) return null
  return <section className="panel">
    <PanelTitle title="同题表现与分歧" hint="各模型只与做过相同题目的独立个人判断比较。优先使用揭示时的版本，未揭示则取有效末版。"/>
    <div className="table-wrap"><table>
      <thead><tr><th>模型</th><th>同题数</th><th>模型 Brier ↓</th><th>我的 Brier ↓</th><th>事件偏差</th><th>平均分歧</th><th>被参考</th></tr></thead>
      <tbody>{models.map(m => <tr key={m.name}>
        <th><button className="text-btn" aria-expanded={selected === m.name} onClick={() => setSelected(selected === m.name ? '' : m.name)}>
          <Identity name={m.name}/><ChevronRight/></button></th>
        <td>{m.n}</td><td>{score(m.brier)}</td><td>{score(m.humanLoss)}</td>
        <td>{signed(m.bias)} pp</td><td>{m.spread.toFixed(1)} pp</td>
        <td>{data.filter(p => p.after.influences.includes(m.name)).length} 题</td>
      </tr>)}</tbody>
    </table></div>
    <p className="muted">事件偏差为正表示高估发生率。平均分歧为模型与个人概率的平均绝对差，pp 表示百分点。点击模型名可回看分歧最大的题。</p>
    {active && <div className="subrows">
      <h3>{active.name} 与我的分歧</h3>
      {[...active.data].sort((a, b) => Math.abs(b.p - b.human) - Math.abs(a.p - a.human)).slice(0, 8)
        .map(x => <button className="case-link" key={x.q.id} onClick={() => go('q/' + x.q.id)}>
          <span>{x.q.title}</span><b>我 {exactPct(x.human)}</b><span>AI {exactPct(x.p)}</span><ChevronRight/>
        </button>)}
    </div>}
  </section>
}

function PairsTable({ data }: { data: Pair[] }) {
  const [filter, setFilter] = useState('全部')
  const [model, setModel] = useState('')
  const [cause, setCause] = useState('')
  const { go } = useLab()
  const rows = data.map(pair => ({
    ...pair, tags: [...new Set(pair.q.entries.flatMap(e => e.type === 'review' ? e.tags : []))],
  }))
  const causes = groups(rows.flatMap(x => x.tags), tag => tag).sort((a, b) => b[1].length - a[1].length)
  const shown = rows.filter(x => (filter === '全部' || (x.gain > 0 ? '改善' : x.gain < 0 ? '变差' : '不变') === filter)
    && (!model || x.after.influences.includes(model)) && (!cause || x.tags.includes(cause)))
    .sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain))
  const named = [...new Set(data.flatMap(x => x.after.influences))]
  const effect = impact(shown)
  return <section className="panel">
    <PanelTitle title="逐题复盘" hint="按分差绝对值排序。点击题目，回看当时的模型依据和你的理由。">
      <Segments values={['全部', '改善', '不变', '变差']} value={filter} change={setFilter}/>
    </PanelTitle>
    {causes.length > 0 && <div className="review-tags" role="group" aria-label="按复盘标记的分歧原因筛选">
      <small>分歧原因</small>
      <button className="tag" aria-pressed={!cause} onClick={() => setCause('')}>不限</button>
      {causes.map(([tag, list]) => <button key={tag} className="tag" aria-pressed={tag === cause}
        onClick={() => setCause(tag === cause ? '' : tag)}>{tag} · {list.length} 题</button>)}
    </div>}
    <div className="toolbar">
      <Select label="按标记参考的模型筛选" value={model} onChange={setModel} options={named} all="全部参考记录"/>
      <small role="status">筛选后 {shown.length} 题 · 平均改善 {signed(effect.gain, 3)}{model ? ' · 仅统计你主动勾选的模型，同题可多选' : ''}</small>
    </div>
    {cause && <p className="muted">「{cause}」中改善 {effect.better} 题，保留 {effect.kept} 题，变差 {effect.worse} 题。原因由你事后标记，同一原因每题只计一次。</p>}
    {!shown.length && <p className="muted">这些条件下没有记录，试着放宽筛选。</p>}
    <div className="pair-list">{shown.map(x =>
      <button key={x.q.id} className="pair-row" onClick={() => go('q/' + x.q.id)}>
        <div className="q-main"><strong>{x.q.title}</strong>
          <small>{x.q.topic} · {x.y ? '已发生' : '未发生'} · {x.after.influences.length ? '参考 ' + x.after.influences.join('、') : '未标记参考模型'}
            {x.tags.length > 0 && ' · ' + x.tags.join('、')}</small></div>
        <span>{exactPct(x.before.p)} <ArrowRight/> {exactPct(x.after.p)}</span>
        <b className={tone(x.gain)}>{signed(x.gain, 3)}</b><ChevronRight/>
      </button>)}</div>
  </section>
}

export function Compare() {
  const { questions } = useLab()
  const [topic, setTopic] = useState('')
  const filtered = questions.filter(q => !topic || q.topic === topic)
  const data = pairs(filtered)
  const settled = filtered.filter(q => {
    const r = resolutionOf(q)
    return r && isBinary(r.result)
  })
  const seen = settled.filter(q => mine(q)[0]?.phase === 'seen').length
  return <div className="page compare">
    <PageHeader title="人机对照" subtitle="看过 AI 的依据后，改变判断有帮助吗？">
      <Select label="筛选主题" options={topics(questions)} value={topic} onChange={setTopic} all="全部主题"/>
    </PageHeader>
    {data.length ? <Effects data={data}/> : <NoScores compare/>}
    <MatchedModels questions={filtered} data={data}/>
    {data.length > 0 && <PairsTable key={topic} data={data}/>}
    {settled.length > 0 && <section className="panel">
      <PanelTitle title="哪些题没有纳入前后比较？"><More to="help">了解规则</More></PanelTitle>
      <p className="muted">共 {settled.length} 题结果明确，其中 {seen} 题在首判前已看过模型，{settled.length - data.length - seen} 题缺少有效的独立判断、揭示或首次决定。这些题不会被当作“没有改善”。</p>
    </section>}
  </div>
}
