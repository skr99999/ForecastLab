import { append, DAY, lastActivity, makeQuestion, type Action, type Question, type Result } from './core/journal'

// This sandbox is created entirely in memory. All organizations, models,
// outcomes, probabilities and evidence below are fictional.
const projects = ['远岚', '星桥', '松果', '方舟', '晴川', '雨燕', '微光', '白鹭', '初阳', '禾木', '纸鸢', '朔风', '映月', '青桐', '知秋']
const cases = [
  ['技术发布', '会如期发布首个稳定版吗？', '只认官网发布的正式版，不含内测和候选版本。',
    '上一个版本按时交付，这次路线图也没变。', '版本冻结已完成，发布说明也已起草。', '两项兼容性问题还没有关闭。'],
  ['开源生态', '仓库的星标会达到 1 万吗？', '以截止时公开仓库的星标数量为准，达到 10,000 即算发生。',
    '按过去四周的净增速度，刚好能过线。', '开发者大会可能带来第二轮传播。', '首周关注度很高，但之后增速持续下降。'],
  ['科研进展', '的数据集会按计划开放下载吗？', '任何人均可从项目主页下载完整数据才算发生，申请表不算。',
    '论文已经录用，但数据发布可能滞后。', '校验文件已出现，说明发布准备接近完成。', '授权审核的完成时间仍未明确。'],
  ['产品交付', '团队会完成首批 500 台交付吗？', '只计签收的设备，以截止时的签收清单为准。',
    '试产良率稳定，物流环节是最大变量。', '现有产线已经具备足够产能。', '近两批物流都比计划晚了至少一周。'],
]
const choices = [82, 37, 72, 15, 91, 52, 69, 42, 24, 88, 60, 35, 95, 19, 77, 55, 46, 62, 9, 79, 31, 86, 53, 67, 29, 74, 16, 64, 93, 58, 43, 81]
const results = [1, 0, 0, 0, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0, 1]
const reviews: Record<number, [string[], string]> = {
  1: [['基准率', '忽略反证'], '把大会带来的关注当成持续增长。下次单独估计会后七天的净增量。'],
  2: [['来源质量'], '出现校验文件能说明数据已经备好，却不能证明授权已经完成。'],
  3: [['时间估计'], 'Nova 提醒我核对运输时长。下一次从签收日倒推最晚发货日。'],
  4: [['忽略反证'], '我起初只关注路线图，后来发现兼容性问题确实能阻塞发布。'],
  5: [['基准率'], '只用近期平均增速会漏掉发布大会造成的短期变化。'],
  6: [['来源质量', '信息时差'], '审批页面更新滞后。把没有公告当成尚未审批，低估了如期开放的概率。'],
  7: [['时间估计'], '关注生产进度后提高了概率。下次要先核对各批次的在途数量。'],
  11: [['时间估计', '定义差异'], '看到产能上升就提高了判断。题目要求签收，应该单独估计运输时间。'],
}

export const practiceId = '00000000-0000-4000-8000-000000000045'
export const practiceEvidence = '模拟签收单显示，截止时共发出 514 台，已签收 486 台，其余 28 台在途。'

function practice(today: number) {
  const at = today - 60000
  const q = makeQuestion({
    title: '「杉木」团队能在截止前交付首批 500 台设备吗？',
    topic: '产品交付', due: today + 4 * DAY, links: [],
    rule: '只计截止前已签收的设备。现在有 420 台已签收，另有 50 台在途，仓库每天可发出 20 台。过去一周物流耗时 1 至 4 天。',
  }, at, practiceId)
  const common = { type: 'ai', via: 'file', original: '' } as const
  return append(q, [
    { ...common, links: [], model: 'Atlas', p: 78, reason: '距离目标差 80 台。若 50 台在途设备准时到达，只需前两天发出的 40 台中有 30 台按时签收。', counter: '在途单集中在慢线路时，会低估延期风险。' },
    { ...common, links: [], model: 'Nova', p: 35, reason: '发出和签收有时差。若按 3 天运输周期估计，新增批次中约 20 台能赶上，即使在途单全到也只有 490 台。', counter: '如果大量订单走次日达，现有假设偏保守。' },
  ], at + 1000)
}

// Only the in-memory exercise can advance to its synthetic deadline.
export function recordDemo(q: Question, actions: Action[], now: number) {
  const ending = q.id === practiceId && actions.some(a => a.type === 'resolve' && a.result === 'no')
  return append(q, actions, Math.max(now, lastActivity(q), ending ? q.due : 0))
}

export function demoData(now: number): Question[] {
  const today = Math.floor(now / DAY) * DAY
  function build(i: number, due: number, result?: Result, steps = 4) {
    const [topic, title, rule, reason, positive, negative] = cases[i % 4]
    const id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}` as const
    const at = Math.min(due - [5, 21, 55, 125, 12][i % 5] * DAY, today - 8 * DAY)
    let q = makeQuestion({
      title: `「${projects[Math.floor(i / 4) % projects.length]}」${title}`, topic,
      rule, links: ['https://example.org/'],
      due,
    }, at, id)
    const p = choices[i % choices.length]
    const a = Math.min(98, p + 10 + i % 11)
    const b = Math.max(4, p - 12 - i % 9)
    const common = { links: [], original: '' }
    const first: Action = { ...common, type: 'human', p, phase: 'blind', influences: [], reason, counter: negative }
    const models: Action[] = [
      { ...common, type: 'ai', model: 'Atlas', p: a, reason: positive, counter: negative, via: 'file' },
      { ...common, type: 'ai', model: 'Nova', p: b, reason: negative, counter: positive, via: 'file' },
    ]
    if (steps >= 1) q = append(q, [first], at + 60000)
    if (steps >= 2) q = append(q, models, at + 180000)
    if (steps >= 3) q = append(q, [{ type: 'reveal' }], at + 240000)
    if (steps >= 4) {
      const hold = i % 6 === 2
      const up = i % 5 === 1 ? !results[i % 32] : !!results[i % 32]
      q = append(q, [{
        ...first, phase: 'response', p: hold ? p : Math.round((p + (up ? a : b)) / 2),
        reason: hold ? '模型没有提供足以改变判断的新证据。' : up ? positive : negative,
        influences: hold ? [] : [up ? 'Atlas' : 'Nova'],
      }], at + 400000)
      if (i % 3 === 0) q = append(q, [{ ...first, phase: 'revision',
        reason: '进度更新后，重新估计剩余时间。', p: Math.min(99, p + 4) }], at + DAY)
    }
    if (result) {
      q = append(q, [{ type: 'resolve', result, method: 'user', links: [], knownAt: null,
        note: '合成演示结果。所有数据均为虚构，未进行外部核验。' }], due + 3600000)
      if (reviews[i]) {
        const [tags, note] = reviews[i]
        q = append(q, [{ type: 'review', tags, note }], due + 7200000)
      }
    }
    return q
  }
  return [
    ...results.map((r, i) => build(i, today - (4 + i * 7) * DAY, r ? 'yes' : 'no')),
    build(32, today - 260 * DAY, 'unclear'), build(35, today - 254 * DAY, 'canceled'),
    build(38, today - 2 * DAY), build(41, today - DAY),
    practice(today), build(51, today + 13 * DAY, undefined, 1),
    build(54, today + 2 * DAY, undefined, 3), build(57, today + 35 * DAY),
  ]
}
