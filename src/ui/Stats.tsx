import { useState } from 'react'
import { Activity, ArrowRight, ChartNoAxesCombined, ChevronRight, CircleGauge, Flag, Scale } from 'lucide-react'
import { DAY, hidden, models, SELF } from '../core/journal'
import { groups, horizons, scores, summarize, type Score } from '../core/metrics'
import { CalibrationPlot, TrendPlot } from './Plots'
import { Empty, Metric, More, PageHeader, PanelTitle, pct, score, Segments, Select, signed, topics, useLab } from './shared'

export function NoScores({ compare = false }: { compare?: boolean }) {
  const { demo, switchSpace } = useLab()
  return <section className="panel">
    <Empty icon={ChartNoAxesCombined} title={compare ? '还没有可比较的记录' : '还没有可计分的判断'}>
      <p>{compare ? '在同一题中先写下自己的判断，再揭示模型并选择保留或修订。' : '至少需要一道已结算、结果明确且有有效预测的问题。'}</p>
      {!demo && <button className="btn" onClick={switchSpace}>体验合成示例<ArrowRight/></button>}
    </Empty>
  </section>
}

function Distribution({ data }: { data: Score[] }) {
  const info = summarize(data)
  const [selected, setSelected] = useState<number>()
  const [confidence, setConfidence] = useState<number>()
  const { go } = useLab()
  const bin = info.bins[selected ?? info.bins.reduce((a, b) => a.n > b.n ? a : b).index]
  const active = confidence === undefined ? bin : info.confidence[confidence - 5]
  const cases = data.filter(x => {
    if (confidence !== undefined && x.p === 50) return false
    const p = confidence === undefined ? x.p : Math.max(x.p, 100 - x.p)
    return Math.min(9, Math.floor(p / 10)) === active.index
  })
  return <>
    <div className="analysis-grid">
      <section className="panel calibration">
        <PanelTitle title="概率校准曲线" hint="点越大，题数越多。点在虚线下方表示高估发生率。"/>
        <CalibrationPlot bins={info.bins} selected={confidence === undefined ? bin.index : undefined}
          choose={i => { setSelected(i); setConfidence(undefined) }}/>
        <div className="bin-note">{bin.label} · {bin.n} 题<span>平均预测 {pct(bin.expected)}</span><span>实际发生 {pct(bin.rate)}</span></div>
      </section>
      <section className="panel confidence">
        <PanelTitle title="置信度与命中率" hint="按预测时更看好的一方分组，50% 无明确方向。"/>
        <div className="chart-key"><span><i/>实际命中</span><span><i className="marker"/>平均置信度</span></div>
        {info.confidence.map(b =>
          <button className="confidence-row" key={b.index} disabled={!b.n} aria-pressed={b.index === confidence}
            onClick={() => setConfidence(b.index)}>
            <span>{b.label}</span><div className="meter"><i style={{ width: (b.rate ?? 0) + '%' }}/>
              {b.n > 0 && <i className="tick" style={{ left: b.expected + '%' }}/>}</div>
            <b>{pct(b.rate)}</b><small>{b.n} 题</small>
          </button>)}
        <p className="muted">例如，预测发生概率 20%，表示对“不发生”有 80% 的把握。区间左闭右开，最后一档包含 100%。</p>
      </section>
    </div>
    <section className="panel bin-detail">
      <PanelTitle title={(confidence === undefined ? '发生概率' : '方向置信度') + ' ' + active.label + ' · ' + cases.length + ' 题'}
        hint={`平均${confidence === undefined ? '预测' : '把握'} ${pct(active.expected)}，实际${confidence === undefined ? '发生率' : '命中率'} ${pct(active.rate)}。选择上方的点或区间切换。`}/>
      <div className="scroll-rows">{cases.map(row => <button className="case-link" key={row.q.id} onClick={() => go('q/' + row.q.id)}>
        <span>{row.q.title}</span><b>{pct(row.p)}</b><span>{row.y ? '已发生' : '未发生'}</span><ChevronRight/>
      </button>)}</div>
    </section>
  </>
}

function Breakdowns({ data }: { data: Score[] }) {
  const [by, setBy] = useState('按主题')
  const rows = groups(data, x => by === '按主题' ? x.q.topic : x.horizon)
    .map(([key, records]) => ({ key, ...summarize(records) }))
    .sort((a, b) => by === '按主题' ? b.n - a.n : horizons.indexOf(a.key) - horizons.indexOf(b.key))
  const high = rows.filter(r => r.gap !== null && r.gap > 0).sort((a, b) => b.gap! - a.gap!)[0]
  return <section className="panel">
    <PanelTitle title="判断偏差" hint="周期取所选判断距离题目截止的实际时长。单位 pp 为百分点。">
      <Segments values={['按主题', '按预测周期']} value={by} change={setBy}/>
    </PanelTitle>
    <div className="table-wrap" tabIndex={0} role="region" aria-label="判断偏差表"><table><thead><tr><th>{by.slice(1)}</th><th>题数</th><th>Brier ↓</th><th>事件偏差</th><th>方向置信偏差</th><th>方向命中率</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.key}><th>{row.key}</th><td>{row.n}</td><td>{score(row.brier)}</td>
        <td>{signed(row.bias)} pp</td><td className={(row.gap ?? 0) > 0 ? 'bad' : ''}>{row.gap === null ? '—' : signed(row.gap) + ' pp'}</td><td>{pct(row.accuracy)}</td></tr>)}</tbody>
    </table></div>
    {high && <p className="info"><Flag/>在「{high.key}」中，平均把握比实际命中率高 {signed(high.gap).replace('+', '')} 个百分点。{high.n < 10 ? '该组不足 10 题，值得回看具体依据，暂不宜概括为稳定偏差。' : '可以先检查高把握却判断错误的题。'}</p>}
  </section>
}

export function Stats() {
  const { questions, now } = useLab()
  const [actor, setActor] = useState(SELF)
  const [topic, setTopic] = useState('')
  const [period, setPeriod] = useState('')
  const [window, setWindow] = useState('全部时间')
  const [version, setVersion] = useState('截止前末版')
  const names = [...new Set([SELF, ...questions.filter(q => !hidden(q)).flatMap(q => models(q).map(e => e.model))])]
  const since = window === '全部时间' ? 0 : now - (window === '近 90 天' ? 90 : 365) * DAY
  const rows = scores(questions, version === '首次判断').filter(s => s.name === actor && (!topic || s.q.topic === topic) &&
    (!period || period === s.horizon) && s.resolvedAt >= since)
  const stats = summarize(rows)
  return <div className="page">
    <PageHeader title="概率校准" subtitle="每个预测者每题只计一次。筛选范围覆盖本页所有图表。">
      <More to="help">评分说明</More>
    </PageHeader>
    <div className="toolbar filters">
      <Select label="选择预测者" value={actor} onChange={setActor} options={names}/>
      <Select label="选择主题" value={topic} onChange={setTopic} all="全部主题" options={topics(questions)}/>
      <Select label="预测周期" value={period} onChange={setPeriod} all="全部周期" options={horizons}/>
      <Select label="结算时间" value={window} onChange={setWindow} options={['全部时间', '近 90 天', '近 365 天']}/>
      <Segments values={['首次判断', '截止前末版']} value={version} change={setVersion}/>
    </div>
    {rows.length ? <>
      <section className="metrics">
        <Metric icon={CircleGauge} color="mint" label="Brier 分数" value={score(stats.brier)} hint={`计分 ${stats.n} 题 · 越低越好`}/>
        <Metric icon={Activity} label="校准误差 ECE" value={pct(stats.ece)} hint="各概率档绝对误差加权平均"/>
        <Metric icon={Flag} color="gold" label="事件偏差" value={<>{signed(stats.bias)}<em> pp</em></>} hint="正值表示高估发生率"/>
        <Metric icon={Scale} color="violet" label="方向置信偏差" value={stats.gap === null ? '—' : <>{signed(stats.gap)}<em> pp</em></>} hint="正值表示过度自信"/>
      </section>
      {stats.n < 10 && <div className="warning">当前仅 {stats.n} 题。分箱结果容易受单题影响，暂不宜推断长期表现。</div>}
      <Distribution key={JSON.stringify([topic, actor, period, version, window, rows.length])} data={rows}/>
      <Breakdowns data={rows}/>
      <section className="panel"><PanelTitle title="判断表现随时间变化" hint="按结算顺序显示最近 60 个点，每点取最近至多 10 题。"/>
        <TrendPlot data={rows}/></section>
    </> : <NoScores/>}
  </div>
}
