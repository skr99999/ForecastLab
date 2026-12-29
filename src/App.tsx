import { useEffect, useRef, useState } from 'react'
import {
  Archive, BookOpen, ChartNoAxesCombined, Check, ChevronRight, CircleHelp, ClipboardCheck, Database,
  FlaskConical, Home as HomeIcon, Menu, PanelLeftClose, Plus, ShieldCheck, Split, TriangleAlert,
} from 'lucide-react'
import { makeQuestion, status, type Question } from './core/journal'
import { openJournal, type Journal } from './core/store'
import { demoData, practiceId, recordDemo } from './demo'
import { Context, message, Modal, useLab, type Lab, type Seed } from './ui/shared'
import { NewQuestion } from './ui/Forms'
import { Home } from './ui/Home'
import { Log } from './ui/Log'
import { Detail } from './ui/Detail'
import { Stats } from './ui/Stats'
import { Compare } from './ui/Compare'
import { Backup, Help } from './ui/Data'

const items = [
  { key: 'home', icon: HomeIcon, label: '判断概览', short: '概览' },
  { key: 'log', icon: BookOpen, label: '预测日志', short: '日志' },
  { key: 'resolve', icon: ClipboardCheck, label: '结果核验', short: '核验' },
  { key: 'stats', icon: ChartNoAxesCombined, label: '概率校准', short: '校准' },
  { key: 'compare', icon: Split, label: '人机对照', short: '对照' },
  { key: 'backup', icon: Archive, label: '数据与备份', short: '备份' },
  { key: 'help', icon: CircleHelp, label: '使用指南', short: '指南' },
]

function Logo() {
  const { go } = useLab()
  return <button className="logo" onClick={() => go('home')}>
    <img src="./mark.svg" width="35" height="35" alt=""/>ForecastLab
  </button>
}

function Navigation({ page }: { page: string }) {
  const { go, demo, switchSpace, start, questions, now } = useLab()
  const [menu, setMenu] = useState(false)
  const due = questions.filter(q => status(q, now) === 'due').length
  const render = (i: number, small = false) => {
    const { key, label, icon: Icon, short } = items[i]
    const active = key === page || (page === 'q' && key === 'log')
    return <button key={key} aria-current={active ? 'page' : undefined} onClick={() => { setMenu(false); go(key) }}>
      <Icon/>{small ? short : label}{key === 'resolve' && due > 0 && <span className="count">{due}</span>}
    </button>
  }
  const changeSpace = () => { setMenu(false); switchSpace() }
  const content = <>
    <div className="space"><span className="status-dot"/>{demo ? '合成示例' : '我的记录'}</div>
    <nav aria-label="工作区">{[0,1,2].map(i => render(i))}
      <h4>分析与复盘</h4>{[3,4].map(i => render(i))}</nav>
    <div className="side-bottom">
      <button className="switch" onClick={changeSpace}>{demo ? <PanelLeftClose/> : <FlaskConical/>}
        {demo ? '返回我的记录' : '体验合成示例'}<ChevronRight/></button>
      <nav aria-label="工具">{render(5)}{render(6)}</nav>
      <div className="private"><ShieldCheck/>{demo ? '临时示例空间' : '仅保存在本机'}</div>
    </div>
  </>
  return <>
    <aside className="sidebar"><Logo/>{content}</aside>
    <header className="mobile-header">
      <button className="icon" aria-label="打开菜单" onClick={() => setMenu(true)}><Menu/></button><Logo/>
      <button className="icon create" onClick={() => start()} aria-label="新建预测"><Plus/></button>
    </header>
    <nav className="mobile-tabs" aria-label="手机导航">{[0,1,2,3,4].map(i => render(i, true))}</nav>
    {menu && <Modal title="ForecastLab" close={() => setMenu(false)}><div className="menu">{content}</div></Modal>}
  </>
}

function Page({ route }: { route: string }) {
  const { questions, go } = useLab()
  const [page, id] = route.split('/')
  switch (page) {
    case 'q': {
      const q = questions.find(q => q.id === id)
      return q ? <Detail q={q}/> : <section className="panel">
        <h2>当前空间中没有这道题</h2><button className="btn" onClick={() => go('log')}>返回日志</button>
      </section>
    }
    case 'log': return <Log/>
    case 'resolve': return <Log due/>
    case 'stats': return <Stats/>
    case 'compare': return <Compare/>
    case 'backup': return <Backup/>
    case 'help': return <Help/>
    default: return <Home/>
  }
}

export function App() {
  const [hash, setHash] = useState(location.hash)
  const demo = hash.startsWith('#/demo/')
  const route = hash.replace(/^#\/(demo\/)?/, '') || 'home'
  const [now, setNow] = useState(Date.now)
  const [db, setDb] = useState<Journal>()
  const [saved, setSaved] = useState<Question[]>([])
  const [sample, setSample] = useState<Question[]>(() => demo ? demoData(Date.now()) : [])
  const [fault, setFault] = useState('')
  const [seed, setSeed] = useState<Seed>()
  const [toast, setToast] = useState('')
  const channel = useRef<BroadcastChannel | null>(null)
  const questions = demo ? sample : saved
  useEffect(() => {
    let store: Journal | undefined
    const refresh = () => {
      setNow(Date.now())
      store?.read().then(setSaved).catch(e => setFault(message(e)))
    }
    const onHash = () => {
      setSeed(undefined)
      if (location.hash.startsWith('#/demo/')) setSample(s => s.length ? s : demoData(Date.now()))
      setHash(location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    window.addEventListener('focus', refresh)
    if ('BroadcastChannel' in window) {
      channel.current = new BroadcastChannel('forecastlab-changes')
      channel.current.onmessage = refresh
    }
    openJournal().then(async journal => {
      store = journal
      setSaved(await journal.read())
      setDb(journal)
    }).catch(e => setFault(message(e)))
    return () => {
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('focus', refresh)
      channel.current?.close()
      store?.close()
    }
  }, [])
  useEffect(() => {
    const next = questions.reduce((t, q) => q.due > now ? Math.min(t, q.due) : t, now + 60000)
    const timer = setTimeout(() => setNow(Date.now()), Math.max(30, next - Date.now() + 1))
    return () => clearTimeout(timer)
  }, [now, questions])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 3400)
    return () => clearTimeout(timer)
  }, [toast])

  if (fault && !demo) return <div className="fatal"><TriangleAlert/><h2>无法安全打开本机记录</h2>
    <p>{fault}</p><p>请保留站点数据，检查浏览器存储权限后重新载入。不会自动创建临时记录。</p>
    <button className="btn" onClick={() => location.reload()}>重新载入</button></div>
  if (!db && !demo) return <div className="fatal"><Database/>正在读取本机记录…</div>
  const refresh = async () => {
    setSaved(await db!.read())
    channel.current?.postMessage('refresh')
    setNow(Date.now())
  }
  const go = (page: string) => { location.hash = '#/' + (demo ? 'demo/' : '') + page }
  const lab: Lab = {
    questions, demo, go, now, notify: setToast, start: value => setSeed(value ?? {}),
    switchSpace: () => { location.hash = demo ? '#/home' : '#/demo/home' },
    async create(input) {
      let id: string
      if (demo) {
        const q = makeQuestion(input, Date.now())
        id = q.id
        setSample([q, ...sample])
      } else {
        id = await db!.create(input)
        await refresh()
      }
      go('q/' + id)
      setToast(demo ? '已创建临时示例题' : '问题已保存，核验标准已固定')
    },
    async record(q, ...actions) {
      if (demo) {
        const next = recordDemo(q, actions, Date.now())
        setSample(sample.map(item => item.id === q.id ? next : item))
      } else {
        await db!.record(q, actions)
        await refresh()
      }
      setNow(Date.now())
      setToast(demo ? '已记录到临时示例' : '已追加记录，历史版本已保留')
    },
    async restore(incoming) {
      if (demo) throw new Error('示例空间无法导入个人记录。')
      await db!.merge(incoming)
      await refresh()
      setToast('恢复完成，可在预测日志中查看')
    },
  }
  return <Context.Provider value={lab}>
    <Navigation page={route.split('/')[0]}/>
    <main>
      {demo && <div className="demo-bar"><FlaskConical/><span>合成示例 · 刷新重置</span>
        {route === 'home' && <button onClick={() => go('q/' + practiceId)}>试做一题</button>}
        <button onClick={lab.switchSpace}>返回我的记录</button></div>}
      <Page key={hash} route={route}/>
    </main>
    {seed && <NewQuestion seed={seed} close={() => setSeed(undefined)}/>}
    {toast && <div role="status" className="toast"><Check/>{toast}</div>}
  </Context.Provider>
}
