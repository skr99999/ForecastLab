import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowRight, ChevronDown, ExternalLink, LoaderCircle, Plus, X, type LucideIcon } from 'lucide-react'
import { stateLabels, status, url, type Action, type Question, type QuestionInput } from '../core/journal'

export type Seed = Partial<QuestionInput>
export type Lab = {
  questions: Question[], demo: boolean, now: number,
  go: (page: string) => void, switchSpace: () => void, start: (seed?: Seed) => void,
  create: (input: QuestionInput) => Promise<void>,
  record: (q: Question, ...actions: Action[]) => Promise<void>,
  restore: (incoming: Question[]) => Promise<void>,
  notify: (message: string) => void,
}
export const Context = createContext<Lab | null>(null)
export const useLab = () => useContext(Context)!
// Round only for display. Avoid binary floating point nudging decimal ties down.
function rounded(n: number, digits: number) {
  const scale = 10 ** digits
  return Math.sign(n) * Math.round(Number((Math.abs(n) * scale).toPrecision(14))) / scale
}
export const pct = (p: number | null) => p === null ? '—' : rounded(p, 1) + '%'
export const exactPct = (p: number) => String(p) + '%'
export const signed = (n: number | null, digits = 1) => n === null ? '—'
  : (rounded(n, digits) > 0 ? '+' : '') + rounded(n, digits).toFixed(digits)
export const score = (n: number | null, digits = 3) => n === null ? '—' : rounded(n, digits).toFixed(digits)
export const tone = (n: number | null) => !n ? '' : n > 0 ? 'good' : 'bad'
export const pad = (v: number) => String(v).padStart(2, '0')
export const date = (t: number) => {
  const d = new Date(t)
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}
export const time = (t: number) => {
  const d = new Date(t)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const stamp = (t: number) => date(t) + ' ' + time(t)
export const recordTime = (t: number) => stamp(t) + ':' + pad(new Date(t).getSeconds())
export const localTime = (t: number) => date(t).replaceAll('.', '-') + 'T' + time(t)
export const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
export function fromLocal(v: string) {
  const t = new Date(v).getTime()
  if (!Number.isFinite(t) || localTime(t) !== v) throw new Error('请检查本地日期与时间。')
  return t
}
export function readLinks(v: string) {
  const values = [...new Set(v.split(/\s+/).filter(Boolean))]
  if (values.length > 30 || !values.every(value => url.safeParse(value).success)) {
    throw new Error('每行填写一个完整的 http:// 或 https:// 链接，最多 30 个。')
  }
  return values
}
export function message(error: unknown) {
  if (error instanceof DOMException && error.name === 'QuotaExceededError') return '本机存储已满，写入失败。请先导出备份。'
  return error instanceof Error ? error.message : '操作未完成，请重试。'
}

export function PageHeader({ title, subtitle, children }: { title: string, subtitle?: string, children?: ReactNode }) {
  return <header className="page-header"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
    {children && <div className="actions">{children}</div>}</header>
}
export function NewButton({ label = '新建预测' }: { label?: string }) {
  const { start } = useLab()
  return <button className="btn primary" onClick={() => start()}><Plus/>{label}</button>
}
export function More({ to, children }: { to: string, children: ReactNode }) {
  const { go } = useLab()
  return <button className="text-btn" onClick={() => go(to)}>{children}<ArrowRight/></button>
}
export function PanelTitle({ title, hint, children }: { title: string, hint?: string, children?: ReactNode }) {
  return <div className="panel-title"><div><h2>{title}</h2>{hint && <p>{hint}</p>}</div>{children}</div>
}
export function State({ q }: { q: Question }) {
  const { now } = useLab()
  const s = status(q, now)
  return <span className={'state ' + s}>{s === 'open' && q.entries.some(e => e.type === 'lock') ? '已锁定' : stateLabels[s]}</span>
}
export function Metric({ label, value, hint, icon: Icon, color = '' }: {
  label: string, value: ReactNode, hint: string, icon: LucideIcon, color?: string
}) {
  return <div className={'metric ' + color}><div><span>{label}</span><Icon/></div>
    <strong>{value}</strong><small>{hint}</small></div>
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon, title: string, children: ReactNode }) {
  return <div className="empty"><span className="tile"><Icon/></span><h2>{title}</h2>{children}</div>
}

export function Modal({ title, close, children, wide = false }: {
  title: string, close: () => void, children: ReactNode, wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const node = ref.current!
    node.showModal()
    return () => node.close()
  }, [])
  return <dialog ref={ref} onCancel={close} aria-label={title} className={wide ? 'wide' : ''}>
    <div className="modal-head"><h2>{title}</h2><button className="icon" aria-label="关闭" onClick={close}><X/></button></div>
    <div className="modal-body">{children}</div>
  </dialog>
}

export function useSubmit() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setError('')
    setBusy(true)
    try { await fn() } catch (err) { setError(message(err)) }
    finally { setBusy(false) }
  }
  const submit = (fn: (data: FormData) => Promise<void>) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void run(() => fn(data))
  }
  return { busy, error, run, submit }
}
export function Submit({ children, error, busy, danger = false, disabled = false }: {
  children: ReactNode, error: string, busy: boolean, danger?: boolean, disabled?: boolean
}) {
  return <>
    {error && <p className="error" role="alert">{error}</p>}
    <button type="submit" className={'btn submit ' + (danger ? 'danger' : 'primary')} disabled={busy || disabled}>
      {busy ? <LoaderCircle className="spin"/> : children}
    </button>
  </>
}
export function Links({ links }: { links: string[] }) {
  if (!links.length) return null
  return <div className="links">{links.map((link, i) =>
    <a href={link} key={i} target="_blank" rel="noopener noreferrer" title={link}>
      <ExternalLink/>{new URL(link).hostname}{links.length > 1 ? ' · ' + (i + 1) : ''}
    </a>)}</div>
}
export function LinkField({ label = '来源链接', required = false }: { label?: string, required?: boolean }) {
  return <label>{label}{!required && <em>选填</em>}<textarea rows={2} name="links" required={required}
    placeholder="https://…  多条链接请分行填写" autoCapitalize="none" spellCheck={false}/></label>
}
export function Select({ label, value, onChange, options, all }: {
  label: string, value: string, onChange: (value: string) => void, options: string[], all?: string
}) {
  return <span className="select"><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {all && <option value="">{all}</option>}
    {options.map(option => <option key={option}>{option}</option>)}
  </select><ChevronDown/></span>
}
export function Segments<T extends string>({ values, value, change }: {
  values: readonly T[], value: T, change: (v: T) => void
}) {
  return <div className="segments">{values.map(v =>
    <button type="button" key={v} aria-pressed={value === v} onClick={() => change(v)}>{v}</button>)}</div>
}
export const topics = (questions: Question[]) => [...new Set(questions.map(q => q.topic))].sort()
