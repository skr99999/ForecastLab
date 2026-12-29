import { z } from 'zod'
import { answerFields, modelName, type Action, type Question } from './journal'

export function independentPrompt(q: Question) {
  return `请作为独立预测者，只根据本题和你能核查的信息估计事件发生概率。不要猜测我的立场或其他模型的答案。区分已核实事实、假设和缺失信息，无法联网请明确说明，切勿虚构来源。
题目：${q.title}
预测截止（UTC）：${new Date(q.due).toISOString()}
判定标准：${q.rule}
${q.links.length ? '参考来源：' + q.links.join(' ') : ''}
请仅返回一个合法 JSON 对象。model 填实际模型名及版本，p 填 0 到 100 的数字（百分数），reason 说明基准率与关键论据，counter 写最有力的反证或改变判断的条件，links 仅列真实可核查的 http(s) 链接，没有则用 []。保留原 questionId。
{"questionId":"${q.id}","model":"模型与版本","p":null,"reason":"","counter":"","links":[]}`
}

const answer = z.strictObject({
  questionId: z.uuid(), model: modelName, p: answerFields.p,
  reason: answerFields.reason, counter: answerFields.counter.optional(),
  links: answerFields.links.optional(),
})

export function parseAnswers(text: string, q: Question, via: 'file' | 'paste'): Action[] {
  try {
    const value: unknown = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
    const rows = z.array(answer).min(1).max(50).parse(Array.isArray(value) ? value : [value])
    if (new Set(rows.map(x => x.model)).size !== rows.length || rows.some(x => x.questionId !== q.id)) {
      throw new Error()
    }
    return rows.map(({ model, p, reason, counter, links }, i) => ({
      type: 'ai', via, model, p, reason, counter: counter ?? '', links: links ?? [],
      original: rows.length === 1 ? text : JSON.stringify(rows[i], null, 2),
    }))
  } catch {
    // Never echo invalid data: a validation message can itself spoil a blind trial.
    throw new Error('答卷不匹配。请使用本题提示词，检查 questionId、模型名、概率（0–100）、依据和链接，同一批次模型名不能重复。')
  }
}
