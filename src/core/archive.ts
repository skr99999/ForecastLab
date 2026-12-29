import Papa from 'papaparse'
import { z } from 'zod'
import { author, isForecast, stateLabels, validate, type Entry, type Question } from './journal'

const FORMAT = 'ForecastLab/v1'
export type Format = 'json' | 'csv' | 'md'
const iso = (time: number) => new Date(time).toISOString()
const header = z.strictObject({
  format: z.literal(FORMAT), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  questions: z.array(z.unknown()),
})

async function checksum(questions: Question[]) {
  const data = new TextEncoder().encode(JSON.stringify({ format: FORMAT, questions }))
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('')
}

const fields = ['question_id', 'seq', 'event', 'recorded_utc', 'title', 'topic',
  'deadline_utc', 'author', 'probability_pct', 'reason_or_note', 'links', 'outcome', 'record_json']
function csvRows(questions: Question[], sha256: string) {
  const table: string[][] = [fields, [FORMAT, sha256, ...Array<string>(fields.length - 2).fill('')]]
  for (const { entries, ...q } of questions) {
    const prefix = (seq: number, kind: string, time: number) =>
      [q.id, String(seq), kind, iso(time), q.title, q.topic, iso(q.due)]
    table.push([...prefix(0, 'question', q.at), '', '', q.rule, q.links.join(' '), '', JSON.stringify(q)])
    entries.forEach((e, i) => {
      const forecast = isForecast(e)
      table.push([...prefix(i + 1, e.type, e.at),
        forecast ? author(e) : '', forecast ? String(e.p) : '',
        forecast ? e.reason : 'note' in e ? e.note : '', 'links' in e ? e.links.join(' ') : '',
        e.type === 'resolve' ? e.result : '', JSON.stringify(e)])
    })
  }
  // Preserve the verbatim value in record_json while protecting spreadsheet cells.
  return table.map(row => row.map(value => /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]|^[\t\r\n]/.test(value) ? "'" + value : value))
}

function fromCSV(text: string) {
  const result = Papa.parse<string[]>(text, { delimiter: ',', skipEmptyLines: true })
  const [columns, meta, ...rows] = result.data
  if (result.errors.length || columns?.join() !== fields.join() || meta?.[0] !== FORMAT) {
    throw new Error('CSV 表头或格式不匹配。')
  }
  const questions: Question[] = []
  for (const row of rows) {
    const data = JSON.parse(row.at(-1)!)
    if (row[2] === 'question') questions.push({ ...data, entries: [] })
    else questions.at(-1)!.entries.push(data)
  }
  if (JSON.stringify(result.data) !== JSON.stringify(csvRows(questions, meta[1]))) {
    throw new Error('CSV 列或顺序已变化。请使用未被表格软件改写的备份。')
  }
  return { format: FORMAT, sha256: meta[1], questions }
}

const escape = (s: string) => s.replace(/[&]/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/([\\`*_{}\[\]()#+.!|~\-])/g, '\\$1').replace(/[\r\n]+/g, ' ')
function eventText(e: Entry) {
  if (isForecast(e)) {
    const context = e.type === 'human' ? e.phase : e.via
    const influence = e.type === 'human' && e.influences.length ? ' · 参考 ' + e.influences.join('、') : ''
    return `${author(e)} · ${e.p}% (${context}) · ${e.reason}${e.counter ? ' · 反证 ' + e.counter : ''}${influence}`
  }
  if (e.type === 'resolve') return `${stateLabels[e.result]} · ${e.note} · ${e.method === 'user' ? '个人确认' : '附来源'}${e.knownAt === null ? '' : ' · 结果已知于 ' + iso(e.knownAt)}`
  if (e.type === 'review') return `复盘 · ${e.tags.join('、')} · ${e.note}`
  return e.type === 'lock' ? '提前锁定' : '揭示 AI 答卷'
}

const marker = '\n```json forecastlab-v1\n'
function markdown(questions: Question[], json: string) {
  const lines = ['# ForecastLab · 预测日志', '', '所有时间均为 UTC。文末的 JSON 数据块用于完整恢复。', '']
  for (const q of questions) {
    lines.push('## ' + escape(q.title), '', escape(q.topic) + ' · 截止 ' + iso(q.due), '',
      '核验规则　' + escape(q.rule), '', ...q.links.map(link => '- ' + escape(link)), '')
    for (const e of q.entries) {
      lines.push(`- ${iso(e.at)}　${escape(eventText(e))}`)
      if ('links' in e) for (const link of e.links) lines.push('  - ' + escape(link))
    }
    lines.push('')
  }
  return lines.join('\n') + '\n## 完整备份\n' + marker + json.replace(/`/g, '\\u0060') + '\n```\n'
}

export async function encode(questions: Question[], format: Format) {
  const records = questions.map(q => validate(q, Number.MAX_SAFE_INTEGER))
  const sha256 = await checksum(records)
  if (format === 'csv') return '\uFEFF' + Papa.unparse(csvRows(records, sha256), { quotes: true })
  const json = JSON.stringify({ format: FORMAT, sha256, questions: records }, null, 2)
  return format === 'json' ? json : markdown(records, json)
}

export async function decode(text: string, format: Format, now = Date.now()) {
  const input = text.replace(/^\uFEFF/, '')
  let raw: unknown
  try {
    if (format === 'csv') raw = fromCSV(input)
    else if (format === 'md') {
      const sections = input.replace(/\r\n/g, '\n').split(marker)
      if (sections.length !== 2 || !sections[1].trimEnd().endsWith('```')) throw new Error()
      raw = JSON.parse(sections[1].trimEnd().slice(0, -3))
    } else raw = JSON.parse(input)
  } catch {
    throw new Error('文件不完整或不是 ForecastLab 备份，请检查文件类型和内容。')
  }
  const result = header.safeParse(raw)
  if (!result.success) throw new Error('无法识别此备份版本。AI 答卷请在对应题目中导入。')
  const questions = result.data.questions.map(q => validate(q, now))
  if (new Set(questions.map(q => q.id)).size !== questions.length) throw new Error('备份中存在重复题号。')
  if (await checksum(questions) !== result.data.sha256) throw new Error('校验失败，数据可能已被修改或损坏。')
  return questions
}
