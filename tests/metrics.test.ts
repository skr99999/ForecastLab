import { expect, it } from 'vitest'
import { append, DAY } from '../src/core/journal'
import { brier, buckets, impact, modelComparisons, pairOf, pairs, period, scores, summarize } from '../src/core/metrics'
import { human, model, q1, q2, q3, question, resolve, reveal, settled } from './fixtures'

it('二元 Brier 采用 0 到 1 的尺度，保持负向概率信息', () => {
  expect(brier(0, 0)).toBe(0)
  expect(brier(100, 0)).toBe(1)
  expect(brier(100, 1)).toBe(0)
  expect(brier(0, 1)).toBe(1)
  expect(brier(50, 1)).toBe(0.25)
  expect(brier(70, 1)).toBeCloseTo(.09, 12)
  expect(summarize([{ p: 60, y: 1 }, { p: 10, y: 0 }]).brier).toBeCloseTo(.085, 12)
})
it('校准曲线按平均事件概率与实际发生率作图，空箱留空', () => {
  expect(summarize([])).toMatchObject({ brier: null, ece: null, bias: null, gap: null })
  const stats = summarize([{ p: 10, y: 0 }, { p: 15, y: 1 }, { p: 100, y: 1 }])
  expect(stats.bins[0].rate).toBeNull()
  expect(stats.bins[1]).toMatchObject({ expected: 12.5, rate: 50, n: 2 })
  expect(stats.bins[9]).toMatchObject({ expected: 100, rate: 100, n: 1 })
  expect(stats.ece).toBeCloseTo(25)
  expect(stats.bias).toBeCloseTo(-25)
  expect(buckets([{ p: 0, y: 1 }])[0].rate).toBe(100)
})
it('事件偏差与方向过度自信不同，50% 没有押注方向', () => {
  const stats = summarize([{ p: 20, y: 1 }, { p: 80, y: 0 }, { p: 50, y: 1 }, { p: 50, y: 0 }])
  expect(stats.bias).toBe(0)
  expect(stats.gap).toBe(80)
  expect(stats.confidence[3]).toMatchObject({ expected: 80, rate: 0, n: 2 })
  expect(stats.accuracy).toBe(0)
  expect(summarize([{ p: 50, y: 0 }]).gap).toBeNull()
  expect(summarize([{ p: 15, y: 0 }]).accuracy).toBe(100)
})
it('每作者每题一次，可切换初版与末版，取消、模糊、待核验不计分', () => {
  const cases = [settled, q1, append(q1, [resolve('unclear')], 1000), append(q1, [resolve('canceled')], 500)]
  expect(scores(cases).map(x => x.p)).toEqual([99, 95])
  expect(scores(cases, true).map(x => x.p)).toEqual([40, 20])
  expect(scores([append(q3, [resolve('no', 300)], 1000)]).map(x => x.p)).toEqual([80, 70])
  expect(scores([append(q3, [resolve('yes', 1)], 1000)])).toHaveLength(0)
})
it('揭示快照与首次明确响应配对，后续更新不得污染收益', () => {
  const pair = pairOf(settled)!
  expect(pair.before.p).toBe(30)
  expect(pair.after.p).toBe(70)
  expect(pair.models.map(e => e.p)).toEqual([80])
  expect(pair.gain).toBeCloseTo(.4)
  const negative = append(q2, [resolve('no')], 1000)
  const kept = append(append(q1, [human(30, 'response')], 250), [resolve('yes')], 1000)
  const report = impact(pairs([settled, negative, kept]))
  expect(report).toMatchObject({ better: 1, worse: 1, kept: 1 })
  expect(report.gain).toBeCloseTo(0)
})
it('没有明确响应、提前获知或已看过答案的样本不进入对照', () => {
  const informed = append(question(), [human(30, 'seen'), model(40), reveal, human(40, 'response')], 30)
  expect(pairs([q2, append(q1, [resolve('yes')], 1000), append(q2, [resolve('no', 200)], 1000),
    append(informed, [resolve('yes')], 1000)])).toEqual([])
  expect(impact([]).gain).toBeNull()
})
it('每个 AI 只与同一批题的独立个人判断比较', () => {
  const solo = append(append(question(), [human(100)], 100), [resolve('no')], 1000)
  const [comparison] = modelComparisons([solo, settled])
  expect(comparison.n).toBe(1)
  expect(comparison.humanLoss).toBeCloseTo(.49)
  expect(comparison.brier).toBeCloseTo(.04)
  expect(comparison.spread).toBe(50)
})
it('周期按选中版本距截止的实际时长分类', () => {
  expect([7 * DAY, 7 * DAY + 1, 30 * DAY, 30 * DAY + 1, 90 * DAY + 1].map(period))
    .toEqual(['≤ 7 天', '7–30 天', '7–30 天', '30–90 天', '> 90 天'])
})

it('10,000 条合成记录与 scikit-learn 1.7.2 的数值一致', () => {
  // No observations on the internal bin edges. Edge ownership is tested separately.
  const records = Array.from({ length: 10000 }, (_, i) => ({
    p: ((193 * i) % 10000 + .5) / 100,
    y: ((37 * i + 13) % 997) / 997 < (i % 317) / 317 ? 1 as const : 0 as const,
  }))
  const stats = summarize(records)
  expect(stats.brier).toBeCloseTo(.3332663725, 12)
  expect(stats.ece).toBeCloseTo(25.12, 10)
  const observed = [49.7, 49.2, 49.5, 49.9, 49.7, 48.9, 49.2, 48.8, 49.8, 50.1]
  stats.bins.forEach((b, i) => {
    expect(b.n).toBe(1000)
    expect(b.expected).toBeCloseTo(5 + i * 10, 10)
    expect(b.rate).toBeCloseTo(observed[i], 10)
  })
})
