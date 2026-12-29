import { createRoot } from 'react-dom/client'
import { App } from './App'
import './ui/style.css'

createRoot(document.getElementById('root')!).render(<App/>)

if (import.meta.env.PROD && location.hostname !== 'forecastlab.local' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    console.warn('离线资源未能安装，请联网刷新后再试。')
  })
}
