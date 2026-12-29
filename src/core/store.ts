import { openDB, type DBSchema } from 'idb'
import { append, makeQuestion, validate, type Action, type Entry, type Header,
  type Question, type QuestionInput } from './journal'

type Row = { id: string, seq: number, data: Header | Entry }
interface LabDB extends DBSchema {
  events: { key: [string, number], value: Row }
}

function rows(q: Question): Row[] {
  const { entries, ...head } = q
  return [head, ...entries].map((data, seq) => ({ id: q.id, seq, data }))
}

function assemble(records: Row[]) {
  const books = new Map<string, Question>()
  for (const { id, seq, data } of records) {
    if (seq === 0 && 'id' in data && data.id === id) {
      books.set(id, { ...data, entries: [] })
    } else {
      const q = books.get(id)
      if (!q || seq !== q.entries.length + 1 || !('type' in data)) {
        throw new Error('本机记录序号不连续，已停止写入。请保留站点数据并检查备份。')
      }
      q.entries.push(data)
    }
  }
  return Array.from(books.values(), q => validate(q, Number.MAX_SAFE_INTEGER))
}

export function mergePlan(local: Question[], incoming: Question[]) {
  const current = new Map(local.map(q => [q.id, q]))
  const seen = new Set<string>()
  const additions: Row[] = []
  let created = 0, extended = 0, skipped = 0
  for (const q of incoming) {
    if (seen.has(q.id)) throw new Error('备份中存在重复题号。')
    seen.add(q.id)
    const old = current.get(q.id)
    const prior = old ? rows(old) : []
    const next = rows(q)
    for (let i = 0; i < Math.min(prior.length, next.length); i++) {
      if (JSON.stringify(prior[i]) !== JSON.stringify(next[i])) {
        throw new Error('同一题的历史出现分叉。已拒绝整个导入，本机记录保持不变。')
      }
    }
    if (!old) created++
    else if (next.length > prior.length) extended++
    else skipped++
    for (const row of next.slice(prior.length)) additions.push(row)
  }
  return { additions, created, extended, skipped }
}

export async function openJournal(name = 'forecastlab-v1') {
  const db = await openDB<LabDB>(name, 1, {
    upgrade(db) { db.createObjectStore('events', { keyPath: ['id', 'seq'] }) },
    blocking() { db.close() },
  })

  // The store only supports append. Check the version and write in one
  // transaction so two tabs cannot overwrite or silently rebase a draft.
  async function write(plan: (local: Question[]) => Row[], id?: string) {
    const tx = db.transaction('events', 'readwrite', { durability: 'strict' })
    try {
      const range = id ? IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]) : undefined
      const additions = plan(assemble(await tx.store.getAll(range)))
      await Promise.all(additions.map(row => tx.store.add(row)))
      await tx.done
    } catch (err) {
      try { tx.abort() } catch { /* already aborted by IndexedDB */ }
      await tx.done.catch(() => {})
      throw err
    }
  }
  return {
    async read() { return assemble(await db.getAll('events')) },
    async create(input: QuestionInput, first?: Action) {
      const id = crypto.randomUUID()
      await write(() => {
        const now = Date.now()
        const q = makeQuestion(input, now, id)
        return rows(first ? append(q, [first], now) : q)
      }, id)
      return id
    },
    async record(q: Question, actions: Action[]) {
      await write(([actual]) => {
        if (!actual || actual.entries.length !== q.entries.length) {
          throw new Error('另一个窗口已更新本题，请关闭表单，查看新版本后再提交。')
        }
        return rows(append(actual, actions, Date.now())).slice(q.entries.length + 1)
      }, q.id)
    },
    async merge(incoming: Question[]) {
      await write(local => mergePlan(local, incoming.map(q => validate(q, Date.now()))).additions)
    },
    close() { db.close() },
  }
}
export type Journal = Awaited<ReturnType<typeof openJournal>>
