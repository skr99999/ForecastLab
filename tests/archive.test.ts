import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { decode, encode } from '../src/core/archive'
import { append, makeQuestion } from '../src/core/journal'
import { mergePlan, openJournal } from '../src/core/store'
import { human, input, q1, q2, q3, question, settled } from './fixtures'

const special = makeQuestion({ ...input, title: '=2+2,"合成"\n测试', rule: '```</script> \r\n+-<img src=x>' }, 42)
const data = [special, append(settled, [{ type: 'review', note: '逗号,引号"\n下一行🙂', tags: ['忽视反证'] }], 2000)]
it.each(['json', 'csv', 'md'] as const)('%s 往返无损，空库与特殊字符均可还原', async format => {
  for (const qs of [data, []]) {
    const encoded = await encode(qs, format)
    expect(await decode(encoded, format)).toEqual(qs)
  }
})
it('电子表格公式转义，Markdown 中标签转义，拒绝修改、缺行、非法文件', async () => {
  const csv = await encode(data, 'csv')
  expect(csv).toContain("\"'=2+2")
  const md = await encode(data, 'md')
  expect(md.split('## 完整备份')[0]).not.toContain('<img')
  await expect(decode(csv.replace("'=2+2", '8'), 'csv')).rejects.toThrow()
  await expect(decode(csv.slice(0, csv.lastIndexOf('\r\n')), 'csv')).rejects.toThrow()
  await expect(decode(md.slice(0, -10), 'md')).rejects.toThrow()
  await expect(decode('{', 'json')).rejects.toThrow()
  const json = await encode(data, 'json')
  await expect(decode(json.replace('公开计划', '改写计划'), 'json')).rejects.toThrow(/校验/)
  await expect(decode(json, 'json', 500)).rejects.toThrow(/未来/)
})
it('拒绝同 ID 分叉及重复题，旧备份幂等，合法扩展只追加新行', () => {
  expect(mergePlan([q1], [q2]).additions).toHaveLength(1)
  expect(mergePlan([q3], [q2]).skipped).toBe(1)
  expect(() => mergePlan([q1], [{ ...q2, title: '改题' }])).toThrow(/分叉/)
  expect(() => mergePlan([], [q1, q2])).toThrow(/重复/)
})
it('两个窗口并发时只有一个同版本写入成功，陈旧视图不能覆盖历史', async () => {
  const name = crypto.randomUUID()
  const a = await openJournal(name), b = await openJournal(name)
  await a.create({ ...input, due: Date.now() + 60000 })
  const [q] = await b.read()
  const results = await Promise.allSettled([a.record(q, [human(35)]), b.record(q, [human(80)])])
  expect(results.filter(x => x.status === 'fulfilled')).toHaveLength(1)
  expect((await a.read())[0].entries.length).toBe(1)
  await expect(b.record(q, [human(2)])).rejects.toThrow(/窗口/)
  a.close()
  b.close()
})
it('导入是原子操作，关闭并重新打开数据库后仍可逐条还原', async () => {
  const name = crypto.randomUUID()
  const db = await openJournal(name)
  await db.merge([q1])
  await expect(db.merge([question(), { ...q2, title: '冲突' }])).rejects.toThrow()
  expect(await db.read()).toEqual([q1])
  await db.merge([settled])
  await db.merge([q1])
  db.close()
  const reopened = await openJournal(name)
  expect(await reopened.read()).toEqual([settled])
  reopened.close()
})
