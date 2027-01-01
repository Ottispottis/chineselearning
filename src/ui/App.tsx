import { useState } from 'preact/hooks'
import { Home } from './Home'
import { Match } from './Match'
import { Celebrations } from './Rewards'
import { Session } from './Session'
import { Tones } from './Tones'
import { Words } from './Words'
import { Settings } from './Settings'

type Tab = 'home' | 'tones' | 'words' | 'settings'

const TABS: Array<[Tab, string, string]> = [
  ['home', '学', 'Opi'],
  ['tones', '听', 'Toonit'],
  ['words', '字', 'Sanat'],
  ['settings', '我', 'Minä'],
]

export function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [mode, setMode] = useState<'tabs' | 'session' | 'game' | 'match'>('tabs')
  const [unit, setUnit] = useState<number>()
  const go = (t: Tab) => {
    setTab(t)
    window.scrollTo(0, 0)
  }

  if (mode === 'session') return <Session onExit={() => setMode('tabs')} />
  if (mode === 'match') return <Match unit={unit} onExit={() => setMode('tabs')} />

  const startMatch = (u?: number) => {
    setUnit(u)
    setMode('match')
  }

  return (
    <>
      <main>
        {tab === 'home' && <Home onStart={() => setMode('session')} onMatch={startMatch} onTones={() => go('tones')} onSettings={() => go('settings')} />}
        {tab === 'tones' && <Tones onPlaying={(p) => setMode(p ? 'game' : 'tabs')} />}
        {tab === 'words' && <Words />}
        {tab === 'settings' && <Settings />}
      </main>
      {mode === 'tabs' && (
        <nav class="tabs" aria-label="Päävalikko">
          {TABS.map(([id, zh, fi]) => (
            <button key={id} type="button" class={tab === id ? 'on' : ''} aria-current={tab === id ? 'page' : undefined} onClick={() => go(id)}>
              <span lang="zh-CN" aria-hidden="true">
                {zh}
              </span>
              {fi}
            </button>
          ))}
        </nav>
      )}
      {mode === 'tabs' && <Celebrations />}
    </>
  )
}
