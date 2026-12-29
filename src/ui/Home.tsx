import { ArrowDownToLine, ArrowRight, ArrowUpRight, BrainCircuit, CheckCheck, ChevronRight,
  CircleGauge, Clock3, FlaskConical, GitBranch, LockKeyhole, Plus, Rocket, Scale, Target } from 'lucide-react'
import { lastActivity, SELF, status, type Question } from '../core/journal'
import { impact, pairs, scores, summarize } from '../core/metrics'
import { Metric, More, NewButton, PageHeader, PanelTitle, score, signed, useLab } from './shared'
import { TrendPlot } from './Plots'
import { QuestionRows } from './Log'

const templates = [
  { icon: Rocket, topic: '技术发布', title: '项目 X 会在截止前发布 2.0 正式版吗？',
    rule: '以项目官网的发布记录为准。仅计公开可用的正式版，不含邀请测试、预览版或候选版。' },
  { icon: GitBranch, topic: '开源生态', title: '仓库 X 的 GitHub 星标数会达到 1 万吗？',
    rule: '查看截止时该仓库的公开星标数或可核验的存档，达到 10,000 即算发生。缺少可靠记录则无法判定。' },
  { icon: Target, topic: '个人计划', title: '我会在截止前完成 12 次跑步吗？',
    rule: '按运动应用中的记录核对，从建题到截止前，每次跑步至少 3 千米，同一活动不重复计入。' },
]

function Illustration() {
  return <svg className="illustration" viewBox="0 0 488 274" role="img" aria-label="合成示意图，个人判断与两个模型的概率轨迹">
    <defs>
      <pattern id="small-grid" width="32" height="32" patternUnits="userSpaceOnUse">
        <circle fill="#ddfff0" opacity=".28" cx="3" cy="3" r="1.1"/>
      </pattern>
      <linearGradient id="fade"><stop stopColor="white" stopOpacity="0"/><stop offset=".32" stopColor="white"/></linearGradient>
      <mask id="grid-mask"><rect width="100%" height="100%" fill="url(#fade)"/></mask>
      <linearGradient id="wash" x2="0" y2="1"><stop stopColor="#bfff9f" stopOpacity=".26"/><stop offset="1" stopColor="#a5ffb9" stopOpacity="0"/></linearGradient>
    </defs>
    <rect mask="url(#grid-mask)" fill="url(#small-grid)" width="100%" height="100%"/>
    <path d="M5 215 C70 215 82 138 146 151 S209 121 255 119 S313 102 347 105 L347 261 H5Z" fill="url(#wash)"/>
    {[84, 146, 255, 347].map(x => <path key={x} d={`M${x} 36 V246`} stroke="#d7f5e9" strokeOpacity=".2" strokeDasharray="3 6"/>)}
    <g fill="none" strokeWidth="2.5" strokeLinecap="round">
      <path d="M5 215 C70 215 82 138 146 151 S209 121 255 119 S313 102 347 105" stroke="#c7f599" strokeWidth="3.4"/>
      <path d="M146 151 C185 152 205 77 255 79 S303 55 347 49" stroke="#91c5ff" strokeDasharray="6 6"/>
      <path d="M146 151 C190 149 199 191 255 182 S294 196 347 191" stroke="#ffb985" strokeDasharray="6 6"/>
    </g>
    {[[146,151],[255,119]].map(([x,y]) => <circle key={x} cx={x} cy={y} r={5} fill="#20443f" stroke="#ccfaa0" strokeWidth={2.5}/>)}
    {(['模型 A', '我', '模型 B']).map((name, i) => <g key={name} transform={`translate(347,${[49,105,191][i]})`}>
      <circle r={13} fill={['#91c5ff','#c7f599','#ffb985'][i]} opacity=".15"/>
      <circle r={5.5} stroke="#183c38" strokeWidth={2} fill={['#91c5ff','#c7f599','#ffb985'][i]}/>
      <text x={22} y={5} fill="#e8f5ef" fontSize={13}>{name}</text>
      <text x={75} y={5} fill={['#a7d2ff','#cdfda1','#ffc49a'][i]} fontWeight={800} fontSize={17}>{[82,65,38][i]}%</text>
    </g>)}
    <text x="347" y="257" fontSize={11} fill="#b9d4cb">合成数据示意</text>
  </svg>
}

function Welcome() {
  const { start, switchSpace, go } = useLab()
  return <>
    <section className="hero">
      <div className="hero-copy">
        <span><FlaskConical/>个人预测实验室</span>
        <h2>AI 让你的判断更准了吗？</h2>
        <p>先独立写下概率，再对照各模型的理由。<br/>结果揭晓后，看看哪一次改主意帮到了你。</p>
        <div className="actions"><button className="btn lime" onClick={() => start()}><Plus/>创建第一条预测</button>
          <button className="hero-link" onClick={switchSpace}>体验合成示例<ArrowRight/></button></div>
      </div>
      <Illustration/>
    </section>
    <section className="starter">
      <PanelTitle title="从一个问题开始" hint="选择模板后，可修改题目和核验标准。"/>
      <div className="templates">{templates.map(({ icon: Icon, ...seed }) =>
        <button className="panel template" key={seed.topic} onClick={() => start(seed)}>
          <div className="row"><span className="tile"><Icon/></span><ArrowUpRight/></div>
          <h3>{seed.topic}</h3><p>{seed.title}</p>
        </button>)}</div>
    </section>
    <div className="welcome-foot">
      <LockKeyhole/><span>预测仅保存在本机。换设备前，请先导出备份。</span>
      <button className="text-btn" onClick={() => go('backup')}>数据与备份<ChevronRight/></button>
    </div>
  </>
}

function Overview({ questions }: { questions: Question[] }) {
  const { now, go } = useLab()
  const open = questions.filter(q => status(q, now) === 'open')
  const due = questions.filter(q => status(q, now) === 'due')
  const personal = scores(questions).filter(x => x.name === SELF)
  const stats = summarize(personal)
  const compared = pairs(questions)
  const change = impact(compared)
  const recent = [...questions].sort((a, b) => lastActivity(b) - lastActivity(a))
  const updated = questions.flatMap(q => q.entries.filter(e => e.type === 'human' && e.phase !== 'blind' && e.phase !== 'seen')).length
  return <>
    <section className="metrics">
      <Metric icon={Clock3} label="进行中" value={open.length} hint={`共 ${questions.length} 题 · ${updated} 次追记`}/>
      <Metric icon={CheckCheck} color="gold" label="待核验" value={due.length} hint={due.length ? '已截止，等待你核对' : '暂无到期问题'}/>
      <Metric icon={CircleGauge} color="mint" label="我的 Brier 分数" value={score(stats.brier)} hint={`已计分 ${stats.n} 题 · 越低越好`}/>
      <Metric icon={Scale} color="violet" label="方向置信偏差" value={stats.gap === null ? '—' : <>{signed(stats.gap)}<em> pp</em></>}
        hint="正值表示过度自信"/>
    </section>
    <div className="overview-grid">
      <section className="panel"><PanelTitle title="判断表现" hint="按结算顺序 · 每点取最近至多 10 题">
        <More to="stats">概率校准</More>
      </PanelTitle><TrendPlot data={personal}/></section>
      <section className="panel impact">
        <div className="row"><h2>AI 对判断的影响</h2><BrainCircuit/></div>
        <div className="impact-figure"><strong>{signed(change.gain, 3)}</strong><span>平均 Brier 改善</span></div>
        {compared.length ? <>
          <div className="impact-bar">{[change.better, change.kept, change.worse].map((n, i) =>
            <span key={i} style={{ flex: n, display: n ? undefined : 'none' }}/>)}</div>
          <div className="impact-key"><span>改善 {change.better}</span><span>不变 {change.kept}</span><span>变差 {change.worse}</span></div>
          <p>同题对照 {compared.length} 题，正值代表看过 AI 后更准。</p></> :
          <p>先锁定个人概率，再揭示模型回答并记录决定。核验后在这里查看前后分差。</p>}
        <button onClick={() => go('compare')}>查看人机对照<ArrowRight/></button>
      </section>
    </div>
    <section className="panel"><PanelTitle title="最近更新"><More to="log">全部预测</More></PanelTitle>
      <QuestionRows questions={recent.slice(0, 5)}/>
    </section>
  </>
}

export function Home() {
  const { questions, now, go } = useLab()
  const today = new Date(now).toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })
  return <div className="page home">
    <PageHeader title="判断概览" subtitle={today}>
      {!questions.length && <button className="btn restore-btn" onClick={() => go('backup')}><ArrowDownToLine/>导入备份</button>}
      <NewButton/>
    </PageHeader>
    {questions.length ? <Overview questions={questions}/> : <Welcome/>}
  </div>
}
