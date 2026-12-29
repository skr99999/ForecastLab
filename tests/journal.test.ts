import { describe, expect, it } from 'vitest'
import { append, byAuthor, canPredict, hidden, makeQuestion, status, validate, visibleEntries, type Action } from '../src/core/journal'
import { independentPrompt, parseAnswers } from '../src/core/answers'
import { human, input, model, q1, q2, question, resolve, reveal, settled } from './fixtures'

describe('时间和不可回写的记录', () => {
  it('截止前一毫秒可提交，截止瞬间只能结算', () => {
    expect(() => makeQuestion(input, 1000)).toThrow()
    const q = append(question(), [human(100)], 999)
    expect(status(q, 999)).toBe('open')
    expect(status(q, 1000)).toBe('due')
    expect(() => append(q, [model(90)], 1000)).toThrow()
    expect(() => append(q, [human(0, 'revision')], 1001)).toThrow()
    expect(() => append(q, [resolve('yes')], 999)).toThrow()
    expect(status(append(q, [resolve('no')], 1000), 1000)).toBe('no')
  })
  it('同毫秒按追加顺序选择，保留每个模型的最初版本', () => {
    expect(byAuthor(q1.entries).get('Model A')?.p).toBe(80)
    expect(byAuthor(q1.entries, 101, true).get('Model A')?.p).toBe(40)
    expect(byAuthor(q1.entries, 100).size).toBe(0)
    expect(q1.entries).toHaveLength(5)
    expect(q2.entries).toHaveLength(6)
  })
  it('时钟回拨、未来记录、已关闭后操作被拒绝', () => {
    expect(() => append(q1, [human(20, 'response')], 50)).toThrow(/倒退/)
    expect(() => validate(q2, 199)).toThrow(/未来/)
    expect(() => append(settled, [resolve('no')], 1200)).toThrow()
    expect(() => append(settled, [human(20, 'revision')], 1200)).toThrow()
    expect(() => append(settled, [{ type: 'review', note: '时间估得太快', tags: [] }], 1200)).not.toThrow()
  })
  it('提前锁定后仍须等待，取消可以立即进行', () => {
    const locked = append(q2, [{ type: 'lock' }], 500)
    expect(canPredict(locked, 501)).toBe(false)
    expect(() => append(locked, [resolve('unclear')], 900)).toThrow()
    expect(() => append(locked, [model(2)], 900)).toThrow()
    const canceled = append(locked, [resolve('canceled')], 501)
    expect(status(canceled, 501)).toBe('canceled')
    expect(() => append(canceled, [resolve('yes')], 1100)).toThrow()
  })
  it.each([-1, 100.1, NaN, Infinity])('拒绝非法概率 %s', p => {
    expect(() => append(question(), [human(p)], 30)).toThrow()
  })
  it('拒绝空白标准、非网页链接、带凭据网址与无链接的凭来源结算', () => {
    expect(() => makeQuestion({ ...input, rule: '  ' }, 5)).toThrow()
    for (const link of ['javascript:alert(1)', 'data:text/html,x', 'https://a:b@host.org', 'https://a b.org']) {
      expect(() => makeQuestion({ ...input, links: [link] }, 5)).toThrow()
    }
    expect(() => append(q1, [{ ...resolve('yes'), method: 'source' } as Action], 1000)).toThrow()
    expect(() => append(q1, [resolve('no', 1001)], 1500)).toThrow()
  })
})

describe('独立判断和揭示', () => {
  it('文件可预存，题面和时间线无模型结论，手动录入不能抢先', () => {
    const q = append(question(), [model(83, 'Secret')], 20)
    expect(hidden(q)).toBe(true)
    expect(visibleEntries(q)).toEqual([])
    expect(independentPrompt(q)).not.toContain('Secret')
    expect(independentPrompt(q1)).not.toContain('公开计划与历史间隔')
    expect(() => append(question(), [model(10, '模型', 'manual')], 40)).toThrow()
    expect(() => append(q, [reveal], 40)).toThrow()
    expect(() => append(q, [human(20), reveal], 40)).not.toThrow()
  })
  it('看过手输内容后不能再改独立基线，首次决定前不得换为其他模型', () => {
    const q = append(question(), [human(35), model(50, 'A', 'manual')], 20)
    expect(() => append(q, [human(40, 'revision')], 30)).toThrow()
    expect(() => append(q1, [model(22)], 200)).toThrow()
    expect(() => append(q1, [reveal], 200)).toThrow()
    expect(() => append(q1, [human(30, 'revision')], 200)).toThrow()
    expect(() => append(q1, [human(30, 'response', ['Unknown'])], 200)).toThrow()
    expect(() => append(q2, [human(40, 'response')], 300)).toThrow()
    expect(hidden(q1)).toBe(false)
  })
  it('绑定题号并验证模型答卷，错误消息不回显隐藏内容', () => {
    const row = { questionId: q1.id, model: 'M', reason: '不能泄露的依据', p: 35 }
    const json = '```json\n' + JSON.stringify(row) + '\n```'
    expect(parseAnswers(json, q1, 'file')[0]).toMatchObject({ p: 35, model: 'M', original: json })
    for (const bad of [[row, row], { ...row, p: -5 }, { ...row, questionId: question().id }, { ...row, model: '我' }]) {
      expect(() => parseAnswers(JSON.stringify(bad), q1, 'file')).toThrow(/^答卷不匹配。[^泄]+$/)
    }
  })
})
