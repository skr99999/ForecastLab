import { it, expect } from 'vitest'
import { demoData } from '../src/demo'
import { hidden, status } from '../src/core/journal'
import { pairs, scores } from '../src/core/metrics'

it('演示场景均为合成，数据覆盖所有状态、盲测和时间修订', () => {
  const now = Date.UTC(2026, 11, 29, 11)
  const data = demoData(now)
  expect(data).toHaveLength(40)
  expect(new Set(data.map(q => q.title)).size).toBe(data.length)
  expect(new Set(data.map(q => q.id)).size).toBe(data.length)
  expect(data.filter(q => status(q, now) === 'due')).toHaveLength(2)
  expect(data.some(hidden)).toBe(true)
  expect(scores(data)).toHaveLength(96)
  expect(pairs(data)).toHaveLength(32)
})
