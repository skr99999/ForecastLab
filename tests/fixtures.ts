// Entirely synthetic cases. Milliseconds are intentionally small to test the boundary.
import { append, makeQuestion, type Action, type Result } from '../src/core/journal'

export const input = {
  title: '合成测试 · 项目会在截止前发布吗？', topic: '研发', due: 1000,
  rule: '以示例项目登记的稳定版本为准，不计预览版。', links: ['https://example.org/releases'],
}
export const question = () => makeQuestion(input, 10)
const evidence = { reason: '公开计划与历史间隔', counter: '回归测试失败', original: '', links: [] }
export const human = (p: number, phase: 'blind' | 'seen' | 'revision' | 'response' = 'blind', influences: string[] = []): Action =>
  ({ type: 'human', ...evidence, p, phase, influences })
export const model = (p: number, name = 'Model A', via: 'manual' | 'file' = 'file'): Action =>
  ({ type: 'ai', ...evidence, p, model: name, via })
export const resolve = (result: Result, knownAt: number | null = null): Action =>
  ({ type: 'resolve', result, knownAt, method: 'user', links: [], note: '仅为合成场景' })
export const reveal: Action = { type: 'reveal' }
export const q1 = append(question(), [model(40), human(20), human(30, 'revision'), model(80), reveal], 100)
export const q2 = append(q1, [human(70, 'response', ['Model A'])], 200)
export const q3 = append(q2, [human(95, 'revision'), model(99)], 300)
export const settled = append(q3, [resolve('yes')], 1000)
