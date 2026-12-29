import { useEffect, useState } from 'react'
import { Archive, ArrowRight, BookOpen, Check, ChevronRight, Download, FileJson, FileText, HardDrive, Laptop, Shield, Smartphone, Table, Upload } from 'lucide-react'
import { decode, encode, type Format } from '../core/archive'
import { hidden, models, type Question } from '../core/journal'
import { mergePlan } from '../core/store'
import { date, Modal, More, PageHeader, PanelTitle, Submit, useLab, useSubmit } from './shared'

const formats = [
  { ext: 'json', title: 'JSON 完整备份', description: '推荐用于换机与长期归档', icon: FileJson, mime: 'application/json' },
  { ext: 'csv', title: 'CSV 事件表', description: '在表格软件中逐条分析', icon: Table, mime: 'text/csv' },
  { ext: 'md', title: 'Markdown 日志', description: '阅读复盘，附可恢复数据块', icon: FileText, mime: 'text/markdown' },
] as const
const desktop = location.hostname === 'forecastlab.local'

export function Backup() {
  const { questions, demo, switchSpace, restore, notify } = useLab()
  const [persistent, setPersistent] = useState<boolean>()
  const [preview, setPreview] = useState<{ incoming: Question[], plan: ReturnType<typeof mergePlan> }>()
  const [pending, setPending] = useState<Format>()
  const [seen, setSeen] = useState(false)
  const form = useSubmit()
  const confirm = useSubmit()
  const sealed = questions.some(q => hidden(q) && models(q).length)
  useEffect(() => { navigator.storage?.persisted?.().then(setPersistent).catch(() => {}) }, [])
  const download = (ext: Format) => form.run(async () => {
    const format = formats.find(f => f.ext === ext)!
    const blob = new Blob([await encode(questions, ext)], { type: format.mime + ';charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `forecastlab-${date(Date.now()).replaceAll('.', '-')}-${Date.now()}.${ext}`
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    setPending(undefined)
    notify('已请求下载，请在设备上确认文件已保存。')
  })
  if (demo) return <div className="page"><PageHeader title="数据与备份"/>
    <section className="panel"><PanelTitle title="示例空间仅用于体验"/>
      <p>此处所有数据都是合成的，刷新会重置。请返回个人空间进行备份或迁移。</p>
      <button className="btn primary" onClick={switchSpace}>返回我的记录<ArrowRight/></button>
    </section></div>
  return <div className="page">
    <PageHeader title="数据与备份" subtitle="所有格式均可完整恢复。文件包含明文预测和原始材料，请妥善保管。">
      <More to="help">迁移说明</More>
    </PageHeader>
    <section className="panel storage">
      <span className="tile"><HardDrive/></span>
      <div><h2>{desktop ? 'Windows 独立空间' : '本机浏览器空间'}</h2>
        <p>{questions.length} 个问题 · {questions.reduce((n, q) => n + q.entries.length, 0)} 条事件 · {persistent ? '已获持久存储许可' : '请定期备份'}</p>
        <small>不同设备、浏览器和桌面应用各自保存。清除应用或站点数据会删除记录。</small>
      </div>
      {navigator.storage?.persist && !persistent && <button className="btn" onClick={() => form.run(async () => {
        const ok = await navigator.storage.persist()
        setPersistent(ok)
        notify(ok ? '已获得持久存储许可，仍请定期备份。' : '浏览器未授予持久存储许可，请及时导出备份。')
      })}><Shield/>申请持久存储</button>}
    </section>
    <section className="panel">
      <PanelTitle title="导出本机记录" hint="保留原文件。编辑 CSV 或改动备份数据后将无法通过完整性检查。"/>
      <div className="export-grid">{formats.map(({ ext, title, description, icon: Icon }) =>
        <button key={ext} disabled={form.busy} onClick={() => sealed ? setPending(ext) : void download(ext)}>
          <Icon/><b>{title}</b><small>{description}</small><Download/></button>)}</div>
    </section>
    <section className="panel restore">
      <PanelTitle title="从备份恢复" hint="先检查格式、指纹、截止时间和版本顺序，确认后再写入。已有历史不会被覆盖。"/>
      <label className="file drop"><Upload/><b>选择 ForecastLab 备份</b><small>支持 .json、.csv 和 .md，文件只在本机读取</small>
        <input type="file" accept=".json,.csv,.md,.markdown" disabled={form.busy} onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (!file) return
          void form.run(async () => {
            const ext = file.name.split('.').pop()?.toLowerCase()
            const format = ext === 'markdown' ? 'md' : ext
            if (format !== 'json' && format !== 'csv' && format !== 'md') throw new Error('请选择 JSON、CSV 或 Markdown 文件。')
            const incoming = await decode(await file.text(), format)
            setPreview({ incoming, plan: mergePlan(questions, incoming) })
          })
        }}/>
      </label>
      {form.busy && <p role="status">正在本机校验数据…</p>}
      {form.error && <div className="error" role="alert">{form.error}</div>}
    </section>
    {preview && <Modal title="确认恢复" close={() => setPreview(undefined)}>
      <form className="stack" onSubmit={confirm.submit(async () => {
        await restore(preview.incoming)
        setPreview(undefined)
      })}>
        <div className="info"><Check/>完整性检查通过。请仅恢复你信任的备份，校验值无法证明来源。</div>
        <p>新增 {preview.plan.created} 题，补充 {preview.plan.extended} 题的后续记录，跳过 {preview.plan.skipped} 题。</p>
        {preview.plan.additions.length ? <Submit {...confirm}>确认导入</Submit>
          : <button type="button" className="btn" onClick={() => setPreview(undefined)}>没有新记录，关闭</button>}
      </form>
    </Modal>}
    {pending && <Modal title="备份中含未揭示的答卷" close={() => { setPending(undefined); setSeen(false) }}>
      <div className="stack"><p>备份会包含所有模型的原始回答。若你希望独立预测，请勿在提交前阅读文件中的答卷。</p>
        <label className="check"><input type="checkbox" checked={seen} onChange={e => setSeen(e.target.checked)}/>我了解文件中包含尚未揭示的内容</label>
        <button className="btn primary" disabled={!seen || form.busy} onClick={() => { void download(pending); setSeen(false) }}>继续下载</button></div>
    </Modal>}
  </div>
}

const guide = [
  ['怎样写一道能核验的题？', '只问一个可以用“是”或“否”回答的事件。明确时间、来源和边界，例如“只认官网公开的正式版本，不含测试版”。时间按设备本地时区输入，跨设备按同一绝对时刻换算。建题后不能改题，写错时可以取消再建。'],
  ['怎样让各个模型独立判断？', '先提交自己的概率和理由。复制题目中的独立提示词，分别打开各模型的新对话，不转发前一位的答案。将输出作为 JSON 粘贴或手动记录，统一使用准确的模型版本名。软件不自动调用模型。也可先由他人准备答卷文件，在你作答前密封导入。'],
  ['哪一次修改能算作 AI 后的决定？', '揭示时固定你最近一次独立判断和每个模型的最新版本。随后明确选保留或修订，记录理由。每题改善 = 揭示前 Brier − 首次决定 Brier。未回应、提前看过模型或结果已知后的决定不会计入。后续修订只影响末版评分。相关变化不足以证明因果作用。'],
  ['到期后没有可靠结果怎么办？', '没有证据时继续待核验。标准含糊可以标为无法判定，题面写错或不再适用可以取消，这两类均不计分。系统不检查外部网页。来源由你核验，没附链接时标记为个人确认。若答案提前公开，可提前锁定，结算时填入最早已知时间。'],
  ['Brier 分数怎么算？', '把百分数除以 100 得到 p。发生时 y = 1，未发生时 y = 0。每题损失是 (p − y)²，所有有效题等权平均，越低越好。70% 的预测若发生得 0.09，若未发生得 0.49。每个预测者每题只计一版，默认取有效末版。'],
  ['怎么读校准曲线和置信偏差？', '按发生概率分 10 档，用档内平均概率和实际发生率画点。ECE 是各档绝对差按题数加权的平均。事件偏差是预测概率减实际发生率。方向置信偏差是对更看好的一方的平均把握减去命中率，50% 排除。pp 是百分点，空档没有估计。'],
  ['在哪些设备上使用？', 'Windows 版把数据存在当前用户的独立 WebView2 空间。手机通过 HTTPS 打开网页，可在浏览器菜单或分享菜单中添加到主屏幕。请在最终使用的入口录入，先联网打开一次再验证离线可用。网页、桌面端和不同设备之间不会自动同步。'],
  ['怎样安全换机？', '在旧设备导出 JSON，保管好明文文件。在新设备的“数据与备份”中选文件，确认新增或补充的数量。核对问题和时间线后再停用旧设备。旧备份不会回滚现有历史。请避免在两台设备上同时更新同一题，分叉会被拒绝。'],
  ['历史真的不能改吗？', '应用只追加事件，导入会校验指纹与时间顺序。密封仅是界面隐藏，不是加密。设备时钟和本地数据库由设备拥有者控制，离线文件也可被重新生成。此工具适用于个人训练，不提供第三方防篡改证明。'],
]
export function Help() {
  const { go } = useLab()
  return <div className="page">
    <PageHeader title="使用指南" subtitle="从第一道预测到复盘自己的判断。"/>
    <section className="panel help">
      {guide.map(([title, body], i) => <details key={title} open={i === 0}>
        <summary>{i === 6 ? <Smartphone/> : i === 7 ? <Archive/> : i === 8 ? <Laptop/> : <BookOpen/>}{title}<ChevronRight/></summary>
        <p>{body}</p></details>)}
    </section>
    <div className="actions"><button className="btn" onClick={() => go('backup')}>数据与备份</button>
      <a className="text-btn" href="https://github.com/skr99999/ForecastLab" target="_blank" rel="noopener noreferrer">项目与文档<ArrowRight/></a></div>
  </div>
}
