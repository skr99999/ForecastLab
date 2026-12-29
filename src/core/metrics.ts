import {
  byAuthor, cutoff, DAY, isBinary, resolutionOf, SELF,
  type AI, type Forecast, type Human, type Question,
} from './journal'

export type Outcome = 0 | 1
type Datum = { p: number, y: Outcome }
export type Score = Datum & {
  q: Question, forecast: Forecast, name: string, loss: number, horizon: string, resolvedAt: number,
}
export type Pair = {
  q: Question, before: Human, after: Human, models: AI[], y: Outcome,
  prior: number, post: number, gain: number,
}

export const horizons = ['≤ 7 天', '7–30 天', '30–90 天', '> 90 天']
export function period(ms: number) {
  return horizons[Number(ms > 7 * DAY) + Number(ms > 30 * DAY) + Number(ms > 90 * DAY)]
}
export const mean = (xs: number[]) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null

// Adapted from Prognos, server/scoring.ts (MIT, see THIRD_PARTY_NOTICES).
// Inputs are validated percentages. Only binary resolutions enter this module.
export function brier(p: number, y: Outcome) {
  return ((p - 100 * y) / 100) ** 2
}

export function buckets(data: Datum[]) {
  const groups = Array.from({ length: 10 }, (): Datum[] => [])
  for (const item of data) {
    const index = Math.min(9, Math.floor(item.p / 10))
    groups[index].push(item)
  }
  return groups.map((items, index) => ({
    index, label: `${index * 10}–${(index + 1) * 10}%`, n: items.length,
    expected: mean(items.map(x => x.p)), rate: mean(items.map(x => x.y * 100)),
  }))
}
export type Bucket = ReturnType<typeof buckets>[number]

// Fold both directions into confidence. A tie has a Brier score but no chosen side.
function directions(data: Datum[]): Datum[] {
  return data.filter(x => x.p !== 50).map(({ p, y }) =>
    p > 50 ? { p, y } : { p: 100 - p, y: y === 1 ? 0 : 1 })
}

export function summarize(data: Datum[]) {
  const bins = buckets(data)
  const choices = directions(data)
  return {
    n: data.length,
    brier: mean(data.map(x => brier(x.p, x.y))),
    bias: mean(data.map(x => x.p - x.y * 100)),
    gap: mean(choices.map(x => x.p - x.y * 100)),
    ece: data.length ? bins.reduce((total, bin) =>
      total + bin.n * Math.abs((bin.expected ?? 0) - (bin.rate ?? 0)), 0) / data.length : null,
    accuracy: mean(choices.map(x => x.y * 100)),
    confidence: buckets(choices).slice(5), bins,
  }
}

export function scores(questions: Question[], first = false): Score[] {
  const rows: Score[] = []
  for (const q of questions) {
    const r = resolutionOf(q)
    if (!r || !isBinary(r.result)) continue
    const y = r.result === 'yes' ? 1 : 0
    for (const [name, forecast] of byAuthor(q.entries, cutoff(q), first)) {
      rows.push({
        q, name, forecast, p: forecast.p, y, loss: brier(forecast.p, y),
        horizon: period(q.due - forecast.at), resolvedAt: r.at,
      })
    }
  }
  return rows
}

// Use the last independent view immediately before the first reveal, and the
// first explicit decision after it. Later news or model updates never replace them.
export function pairOf(q: Question): Pair | null {
  const r = resolutionOf(q)
  if (!r || !isBinary(r.result)) return null
  const split = q.entries.findIndex(e => e.type === 'reveal')
  if (split < 0) return null
  const earlier = q.entries.slice(0, split)
  const initial = earlier.find(e => e.type === 'human')
  const after = q.entries.find((e): e is Human => e.type === 'human' && e.phase === 'response')
  if (initial?.phase !== 'blind' || !after || after.at >= cutoff(q)) return null
  const views = byAuthor(earlier)
  const before = views.get(SELF) as Human
  const models = [...views.values()].filter((e): e is AI => e.type === 'ai')
  const y = r.result === 'yes' ? 1 : 0
  const prior = brier(before.p, y), post = brier(after.p, y)
  return { q, before, after, models, y, prior, post, gain: prior - post }
}

export function pairs(questions: Question[]) {
  return questions.map(pairOf).filter((p): p is Pair => !!p)
}
export function impact(data: Pair[]) {
  const better = data.filter(x => x.gain > 0).length
  const worse = data.filter(x => x.gain < 0).length
  return {
    better, worse, kept: data.length - better - worse,
    prior: mean(data.map(x => x.prior)), post: mean(data.map(x => x.post)),
    gain: mean(data.map(x => x.gain)),
  }
}
export function groups<T>(items: T[], key: (item: T) => string) {
  const result = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    if (!result.has(k)) result.set(k, [])
    result.get(k)!.push(item)
  }
  return [...result]
}

// Compare each model with the same person's pre-reveal view on matched questions.
export function modelComparisons(questions: Question[]) {
  const rows = questions.flatMap(q => {
    const r = resolutionOf(q)
    if (!r || !isBinary(r.result)) return []
    const reveal = q.entries.findIndex(e => e.type === 'reveal')
    const eligible = reveal === -1 ? q.entries : q.entries.slice(0, reveal)
    const views = byAuthor(eligible, cutoff(q))
    const self = views.get(SELF)
    if (!self || eligible.find(e => e.type === 'human')?.phase !== 'blind') return []
    const y: Outcome = r.result === 'yes' ? 1 : 0
    return [...views].filter(([name]) => name !== SELF).map(([name, e]) => ({
      name, p: e.p, y, human: self.p, q,
    }))
  })
  return groups(rows, x => x.name).map(([name, data]) => ({
    name, data, ...summarize(data),
    humanLoss: mean(data.map(x => brier(x.human, x.y)))!,
    spread: mean(data.map(x => Math.abs(x.p - x.human)))!,
  }))
}
