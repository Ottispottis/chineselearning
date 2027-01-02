import { useState } from 'preact/hooks'
import { Grammar } from './Grammar'
import { Home } from './Home'
import { Match } from './Match'
import { Numbers } from './Numbers'
import { Celebrations } from './Rewards'
import { Sentences } from './Sentences'
import { Session } from './Session'
import { Speak } from './Speak'
import { Stories } from './Stories'
import { Tones } from './Tones'
import { Tricky } from './Tricky'
import { Words } from './Words'
import { Write } from './Write'
import { Settings } from './Settings'

/** Harjoitukset, jotka peittävät koko näytön ja voi rajata yhteen teemaan. */
const GAMES = { match: Match, speak: Speak, build: Sentences, write: Write, rescue: Tricky, grammar: Grammar, number: Numbers }
export type Game = keyof typeof GAMES | 'story'

type Tab = 'home' | 'tones' | 'words' | 'settings'

const TABS: Array<[Tab, string, string]> = [
  ['home', '学', 'Opi'],
  ['tones', '听', 'Toonit'],
  ['words', '字', 'Sanat'],
  ['settings', '我', 'Minä'],
]

export function App() {
  const [tab, setTab] = useState<Tab>('home')
  const [mode, setMode] = useState<'tabs' | 'session' | 'tones' | Game>('tabs')
  const [unit, setUnit] = useState<number>()
  /** Sanakirjasta valittu yksittäinen sana (Puhu ja Piirrä) */
  const [word, setWord] = useState<string>()
  const go = (t: Tab) => {
    setTab(t)
    window.scrollTo(0, 0)
  }

  if (mode === 'session') return <Session onExit={() => setMode('tabs')} />
  // Tarinoista pääsee suoraan päivän kertauksiin, joten niillä on yksi kulkutie enemmän.
  if (mode === 'story') return <Stories unit={unit} onExit={() => setMode('tabs')} onReview={() => setMode('session')} />
  if (mode in GAMES) {
    const Play = GAMES[mode as keyof typeof GAMES]
    return <Play unit={unit} word={word} onExit={() => setMode('tabs')} />
  }

  const play = (game: Game, u?: number, w?: string) => {
    setUnit(u)
    setWord(w)
    setMode(game)
  }

  return (
    <>
      <main>
        {tab === 'home' && <Home onStart={() => setMode('session')} onPlay={play} onTones={() => go('tones')} onSettings={() => go('settings')} />}
        {tab === 'tones' && <Tones onPlaying={(p) => setMode(p ? 'tones' : 'tabs')} />}
        {tab === 'words' && <Words onPlay={play} onReview={() => setMode('session')} />}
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
