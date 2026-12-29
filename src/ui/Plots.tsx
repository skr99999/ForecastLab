import { useId, useRef, useState, useEffect, type PointerEvent } from 'react'
import { author, isForecast, SELF, type Entry } from '../core/journal'
import { groups, mean, type Bucket, type Score } from '../core/metrics'
import { date, pct, score, stamp } from './shared'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(420)
  useEffect(() => {
    const obs = new ResizeObserver(([box]) => setWidth(Math.max(220, Math.round(box.contentRect.width))))
    obs.observe(ref.current!)
    return () => obs.disconnect()
  }, [])
  return { ref, width }
}
const axis = [0, 25, 50, 75, 100]

export function CalibrationPlot({ bins, selected, choose }: {
  bins: Bucket[], selected?: number, choose: (i: number) => void
}) {
  const { ref, width } = useWidth()
  const height = Math.min(width * .75, 322)
  const x = (v: number) => 40 + (width - 66) * v / 100
  const y = (v: number) => height - 28 - (height - 50) * v / 100
  const points = bins.filter(b => b.n)
  return <div className="plot" ref={ref}>
    <div className="chart-key"><span>实际发生率 ↑</span><span><i className="dash"/>理想校准</span></div>
    <svg width="100%" height={height} role="group" aria-label="校准曲线，按概率分箱查看对应问题">
      {axis.map(n => <g key={n}>
        <path className="grid" d={`M${x(0)} ${y(n)} H${x(100)} M${x(n)} ${y(0)} V${y(100)}`}/>
        <text textAnchor="end" x={x(0)-10} y={y(n)+4}>{n}%</text>
        <text textAnchor="middle" x={x(n)} y={y(0)+20}>{n}%</text>
      </g>)}
      <path className="ideal" d={`M${x(0)} ${y(0)} L${x(100)} ${y(100)}`}/>
      <polyline className="curve" points={points.map(b => x(b.expected!) + ',' + y(b.rate!)).join(' ')}/>
      {points.map(b => <g key={b.index} className="point" role="button" tabIndex={0}
        aria-label={`${b.label}，${b.n} 题，实际发生率 ${pct(b.rate)}`}
        aria-pressed={selected === b.index}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(b.index) } }}
        onClick={() => choose(b.index)}>
        <title>{b.label} · {b.n} 题 · 平均 {pct(b.expected)} · 实际 {pct(b.rate)}</title>
        <circle cx={x(b.expected!)} cy={y(b.rate!)} r={15} fill="transparent"/>
        <circle className="dot" cx={x(b.expected!)} cy={y(b.rate!)} r={Math.min(12, 4 + Math.sqrt(b.n))}/>
      </g>)}
    </svg>
    <small className="axis-caption">平均预测概率 →</small>
  </div>
}

export function TrendPlot({ data }: { data: Score[] }) {
  const { ref, width } = useWidth()
  const fill = useId()
  const [focus, setFocus] = useState<number>()
  const sorted = [...data].sort((a, b) => a.resolvedAt - b.resolvedAt)
  const points = sorted.map((s, i) => ({ s, avg: mean(sorted.slice(Math.max(0, i - 9), i + 1).map(v => v.loss))! }))
    .slice(-60)
  const n = points.length
  const high = Math.min(1, Math.max(.4, Math.ceil(Math.max(...points.map(p => p.avg)) * 5) / 5))
  const x = (i: number) => 38 + (width - 60) * (n === 1 ? .5 : i / (n - 1))
  const y = (v: number) => 185 - v / high * 164
  const path = points.map((p, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(p.avg)).join(' ')
  const index = Math.min(focus ?? n - 1, n - 1)
  const current = points[index]
  const step = Math.max(1, Math.ceil(n / (width < 400 ? 3 : 6)))
  function focusPoint(e: PointerEvent<SVGSVGElement>) {
    const fraction = (e.clientX - e.currentTarget.getBoundingClientRect().left - 38) / (width - 60)
    setFocus(Math.max(0, Math.min(n - 1, Math.round(fraction * (n - 1)))))
  }
  return <div className="plot trend" ref={ref}>
    {current ? <>
      <div className="chart-key"><span><i/>滚动 Brier</span><small>{date(current.s.resolvedAt)}　<b>{score(current.avg)}</b></small></div>
      <svg width="100%" height={216} tabIndex={0} role="slider" aria-label="按结算顺序查看滚动 Brier"
        aria-valuemin={1} aria-valuemax={n} aria-valuenow={index + 1} aria-valuetext={stamp(current.s.resolvedAt) + ' ' + score(current.avg)}
        onKeyDown={e => {
          if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
            e.preventDefault()
            setFocus(Math.max(0, Math.min(n - 1, index + (e.key === 'ArrowLeft' ? -1 : 1))))
          }
        }}
        onPointerDown={focusPoint} onPointerMove={focusPoint}
        onPointerLeave={e => { if (e.pointerType === 'mouse') setFocus(undefined) }}>
        <defs><linearGradient id={fill} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#26b689" stopOpacity=".24"/><stop offset="100%" stopColor="#26b689" stopOpacity=".01"/>
        </linearGradient></defs>
        {axis.map(a => <g key={a}>
          <path className="grid" d={`M38 ${y(a * high / 100)} H${width - 22}`}/>
          <text x={0} y={y(a * high / 100) + 4}>{(a * high / 100).toFixed(2)}</text>
        </g>)}
        <path d={`${path} V185 H${x(0)} Z`} fill={`url(#${fill})`}/>
        <path className="curve" d={path}/>
        {points.map((p, i) => (i === n - 1 || (i % step === 0 && n - 1 - i >= step * .68)) &&
          <text key={i} x={x(i)} y={208} textAnchor="middle">{date(p.s.resolvedAt).slice(5)}</text>)}
        <path className="guide" d={`M${x(index)} 15 V185`}/>
        <circle className="dot" cx={x(index)} cy={y(current.avg)} r="5.5"/>
      </svg>
    </> : <div className="chart-empty"><p>结算第一题后，这里会显示你的分数变化。</p></div>}
  </div>
}

export function HistoryPlot({ entries }: { entries: Entry[] }) {
  const { ref, width } = useWidth()
  const events = entries.filter(isForecast)
  const colors = ['#765ec4', '#d0852d', '#3675b0', '#b65778', '#81955c']
  const series = groups(events, author)
  const start = events[0].at, end = events.at(-1)!.at
  const x = (at: number) => 45 + (width - 94) * (end === start ? .5 : (at - start) / (end - start))
  const y = (p: number) => 135 - 1.2 * p
  const color = (name: string, i: number) => name === SELF ? '#008361' : colors[i % colors.length]
  return <div ref={ref} className="plot history-plot">
    <div className="chart-key">{series.map(([name], i) =>
      <span key={name}><i style={{ background: color(name, i) }}/>{name}</span>)}</div>
    <svg width="100%" height={170} role="img" aria-label="各版本预测概率随时间的阶梯图，详见下方时间线">
      {[0, 50, 100].map(n => <g key={n}>
        <path className="grid" d={`M45 ${y(n)} H${width - 44}`}/><text x={0} y={y(n)+4}>{n}%</text>
      </g>)}
      {series.map(([name, changes], i) => <g key={name}>
        <path fill="none" stroke={color(name, i)} strokeWidth={2}
          d={changes.map((e, j) => j ? `H${x(e.at)} V${y(e.p)}` : `M${x(e.at)} ${y(e.p)}`).join(' ') + ' H' + x(end)}/>
        {changes.map((e, j) => <circle key={j} cx={x(e.at)} cy={y(e.p)} r={4} fill={color(name, i)}>
          <title>{name} · {stamp(e.at)} · {pct(e.p)}</title></circle>)}
      </g>)}
      <text x={45} y={158} textAnchor="middle">{stamp(start).slice(5)}</text>
      <text x={width-49} y={158} textAnchor="middle">{stamp(end).slice(5)}</text>
    </svg>
  </div>
}
