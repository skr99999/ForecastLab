import { z } from 'zod'

export const SELF = '我'
export const DAY = 86_400_000
const instant = z.number().int().min(0).max(253402300799999)
const required = (limit: number) => z.string().max(limit).refine(v => !!v.trim())
export const modelName = required(64).refine(v => v === v.trim() && v !== SELF && !/[\r\n]/.test(v))
export const probability = z.number().min(0).max(100)
export const url = z.string().max(2048).refine(value => {
  try {
    const u = new URL(value)
    return /^https?:\/\//i.test(value) && !u.username && !u.password && !/\s/.test(value)
  } catch { return false }
})
const links = z.array(url).max(30)
export const answerFields = {
  p: probability,
  reason: required(12000),
  counter: z.string().max(6000),
  original: z.string().max(60000),
  links,
}
const human = z.strictObject({
  type: z.literal('human'), at: instant, ...answerFields,
  phase: z.enum(['blind', 'seen', 'response', 'revision']),
  influences: z.array(modelName),
})
const ai = z.strictObject({
  type: z.literal('ai'), at: instant, ...answerFields,
  model: modelName, via: z.enum(['file', 'paste', 'manual']),
})
const resolution = z.strictObject({
  type: z.literal('resolve'), at: instant,
  result: z.enum(['yes', 'no', 'unclear', 'canceled']),
  method: z.enum(['source', 'user']),
  note: required(12000), links, knownAt: instant.nullable(),
})
const entry = z.discriminatedUnion('type', [
  human, ai, resolution,
  z.strictObject({ type: z.literal('reveal'), at: instant }),
  z.strictObject({ type: z.literal('lock'), at: instant }),
  z.strictObject({ type: z.literal('review'), at: instant, note: required(12000), tags: z.array(required(40)).max(20) }),
])
const header = z.strictObject({
  id: z.uuid(), at: instant, due: instant, title: required(280),
  topic: required(48), rule: required(6000), links,
})
export const schema = header.extend({ entries: z.array(entry) })

export type Header = z.infer<typeof header>
export type Question = z.infer<typeof schema>
export type Entry = z.infer<typeof entry>
export type Human = z.infer<typeof human>
export type AI = z.infer<typeof ai>
export type Forecast = Human | AI
export type Resolution = z.infer<typeof resolution>
export type Result = Resolution['result']
export type QuestionInput = Omit<Header, 'at' | 'id'>
type Untimed<T> = T extends Entry ? Omit<T, 'at'> : never
export type Action = Untimed<Entry>
export const isForecast = (e: Entry): e is Forecast => e.type === 'human' || e.type === 'ai'
export const author = (e: Forecast) => e.type === 'human' ? SELF : e.model
export const isBinary = (r: Result) => r === 'yes' || r === 'no'
export const stateLabels = {
  open: '进行中', due: '待核验', yes: '已发生', no: '未发生', unclear: '无法判定', canceled: '已取消',
}
export const resolutionOf = (q: Question) => q.entries.find(e => e.type === 'resolve')
export const revealed = (q: Question) => q.entries.some(e => e.type === 'reveal')
export const mine = (q: Question) => q.entries.filter(e => e.type === 'human')
export const models = (q: Question) => q.entries.filter(e => e.type === 'ai')
export const lastActivity = (q: Question) => q.entries.at(-1)?.at ?? q.at
export function status(q: Question, now: number) {
  return resolutionOf(q)?.result ?? (now >= q.due ? 'due' : 'open')
}
export function cutoff(q: Question) {
  return Math.min(q.due, resolutionOf(q)?.knownAt ?? Infinity,
    q.entries.find(e => e.type === 'lock')?.at ?? Infinity)
}
export function canPredict(q: Question, now: number) {
  return !resolutionOf(q) && now < cutoff(q)
}
export function awaitingResponse(q: Question) {
  return revealed(q) && !mine(q).some(e => e.phase === 'response')
}
// Adapted from Fatebook's forecastsAreHidden. A deliberate reveal records the
// exact boundary. Before it the UI receives no model probabilities or reasons.
export function hidden(q: Question) {
  return !resolutionOf(q) && !revealed(q)
}
export function visibleEntries(q: Question) {
  return hidden(q) ? q.entries.filter(e => e.type !== 'ai') : q.entries
}

// Fatebook's getMostRecentForecastPerUser, adapted to an ordered journal.
// The later sequence number wins when two records share a millisecond.
export function byAuthor(entries: Entry[], before = Infinity, first = false) {
  const values = new Map<string, Forecast>()
  for (const e of entries) {
    if (!isForecast(e) || e.at >= before) continue
    const key = author(e)
    if (!first || !values.has(key)) values.set(key, e)
  }
  return values
}

function ensure(ok: unknown, message: string): asserts ok {
  if (!ok) throw new Error(message)
}

// Replay the same state machine for local writes and restored histories.
export function validate(value: unknown, now: number): Question {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join('.')
    throw new Error(`记录格式有误（${field || '题目'}），请检查内容、概率和来源链接。`)
  }
  const q = parsed.data
  ensure(q.at < q.due, '截止时间必须晚于建题时间。')
  let last = q.at
  let resolved = false
  let locked = false
  let shown = false
  let responded = false
  let hasHuman = false
  let manual = false
  const names = new Set<string>()
  for (const e of q.entries) {
    ensure(e.at >= last, '记录时间不能倒退，请检查设备时钟。')
    last = e.at
    if (e.type === 'review') {
      ensure(resolved, '结算后才能追加复盘。')
      continue
    }
    ensure(!resolved, '已结算的问题只能追加复盘。')
    if (e.type === 'resolve') {
      ensure(e.result === 'canceled' || e.at >= q.due, '尚未到期，不能提前结算。')
      ensure(e.method !== 'source' || e.links.length > 0, '请提供核验来源链接。')
      ensure(e.knownAt === null || (isBinary(e.result) && e.knownAt <= q.due),
        '结果提前公开的时间不能晚于截止时间。')
      resolved = true
      continue
    }
    ensure(!locked && e.at < q.due, '预测已锁定或到期，不能再追加判断。')
    if (e.type === 'lock') {
      locked = true
    } else if (e.type === 'ai') {
      ensure(hasHuman || e.via === 'file', '手动录入模型前请先锁定你的判断。')
      ensure(!shown || responded, '请先记录你对已揭示答案的决定。')
      manual ||= e.via !== 'file'
      names.add(e.model)
    } else if (e.type === 'reveal') {
      ensure(hasHuman && names.size > 0 && !shown, '先提交个人判断和模型答卷，每题只能首次揭示一次。')
      shown = true
    } else {
      if (!hasHuman) {
        ensure(e.phase === 'blind' || e.phase === 'seen', '请先提交初次判断。')
      } else if (shown && !responded) {
        ensure(e.phase === 'response', '揭示后请明确记录保留或修订。')
        responded = true
      } else {
        ensure(e.phase === 'revision' && (!manual || shown), '请先揭示已手动录入的答卷，独立判断已锁定。')
      }
      ensure(e.influences.every(n => e.phase === 'response' && names.has(n))
        && new Set(e.influences).size === e.influences.length, '只能标记当时已揭示的模型。')
      hasHuman = true
    }
  }
  ensure(last <= now, '记录时间在未来，请检查设备时钟。')
  return q
}

export function makeQuestion(input: QuestionInput, now: number, id = crypto.randomUUID()): Question {
  return validate({ ...input, id, at: now, entries: [] }, now)
}
export function append(q: Question, actions: Action[], now: number): Question {
  ensure(actions.length > 0, '没有可保存的内容。')
  return validate({ ...q, entries: [...q.entries, ...actions.map(e => ({ ...e, at: now }))] }, now)
}
