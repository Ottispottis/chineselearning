import { useEffect, useRef, useState } from 'preact/hooks'
import { UNITS, WORDS, type Word } from '../content/vocab'
import { MATCH_BOARD, MATCH_SECONDS, matchPool, matchReadiness, nextMatchWord, recordMatch, type MatchMode } from '../lib/match'
import { dayPoints, PAIRS_PER_DAY } from '../lib/progress'
import { hasRecording } from '../lib/recordings'
import { canHear, speak, stopSpeaking, unlockSpeech, useVoices } from '../lib/speech'
import { dayLog, dueToday, shuffle } from '../lib/srs'
import { getState, saveFailed, update, useStore, type State } from '../lib/store'
import { audioFor, Bubble, Icon, Listen, Meaning, Mixed, Panda, Pinyin } from './bits'
import { Finish, Frame } from './Session'
import './match.css'

const ROUND_MS = MATCH_SECONDS * 1000
const COUNT_STEP = 800
const COUNT = [
  { zh: '三', n: 3 },
  { zh: '二', n: 2 },
  { zh: '一', n: 1 },
]
/** Löydetty pari ehtii näkyä ennen kuin se poistuu. */
const FOUND_MS = 420
/** Väärän parin jälkeen pöytä on hetken lukossa, joten arvaaminen on hitaampaa kuin miettiminen. */
const LOCK_MS = 750
/** Ajan loputtua pöytä pysähtyy hetkeksi, ettei kiivas naputus osu tulossivun nappeihin. */
const OVER_MS = 1100
/**
 * Uudet parit jaetaan vasta, kun näin monta on löydetty. Yksitellen jaettuina uudet
 * laatat olisivat aina toistensa pari, ja pelkkä ilmestymispaikka kertoisi vastauksen.
 */
const DEAL_AFTER = 2
/** Jos kello on seissyt näin kauan, puhelin on nukkunut: aika ei ole kulunut pelaajalta. */
const ASLEEP_MS = 2000

const pairsText = (n: number) => (n === 1 ? '1 pari' : `${n} paria`)

/** Muistetaan sovelluksen sulkemiseen asti, jotta samaa tapaa ei tarvitse valita joka kerta. */
let lastMode: MatchMode = 'read'

interface Result {
  pairs: number
  longest: number
  /** Ennätys ennen tätä kierrosta */
  best: number
  points: number
  full: boolean
  missed: Word[]
}

type View = { kind: 'start' } | { kind: 'play'; pool: Word[] } | { kind: 'result'; result: Result }

/** Pikapari-peli. unit rajaa sanat yhteen teemaan. */
export function Match({ unit, onExit }: { unit?: number; onExit: () => void }) {
  const [scope, setScope] = useState(unit)
  const [mode, setMode] = useState(lastMode)
  const [view, setView] = useState<View>({ kind: 'start' })
  const round = useRef(0)

  useEffect(() => window.scrollTo(0, 0), [])
  useEffect(() => stopSpeaking, [])

  /** Kutsutaan suoraan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const begin = (m: MatchMode) => {
    unlockSpeech()
    lastMode = m
    setMode(m)
    const [s, now] = [getState(), Date.now()]
    round.current++
    // Päivä on voinut vaihtua kierrosten välissä, ja silloin sanat odottavat taas kertausta.
    setView(matchReadiness(s, now, m, canHear, scope).ready ? { kind: 'play', pool: matchPool(s, now, m, canHear, scope) } : { kind: 'start' })
  }

  if (view.kind === 'play')
    return <Game key={round.current} mode={mode} pool={view.pool} onExit={onExit} onEnd={(result) => setView({ kind: 'result', result })} />
  if (view.kind === 'result') return <Outcome mode={mode} result={view.result} onAgain={() => begin(mode)} onExit={onExit} />
  return <Start unit={scope} first={mode} onStart={begin} onAll={() => setScope(undefined)} onExit={onExit} />
}

/* ---------- Aloitus ---------- */

/** Miksi peliä ei voi vielä pelata? Null, jos voi. */
function obstacle(s: State, mode: MatchMode, unit?: number): string | null {
  const state = matchReadiness(s, Date.now(), mode, canHear, unit)
  if (state.ready) return null
  const more = state.missing === 1 ? 'yksi sana' : `${state.missing} sanaa`
  switch (state.reason) {
    case 'due':
      return 'Osa sanoista odottaa vielä kertausta. Tee ensin päivän harjoitus, niin peli ei paljasta vastauksia.'
    case 'sound':
      return WORDS.some((w) => canHear(w.id))
        ? `Tähän tarvitaan vielä ${more}, jotka voi kuulla. Kokeile sillä välin lukemista.`
        : 'Kiinan ääntä ei löytynyt. Minä-välilehti kertoo, miten sen saa puhelimeen.'
    case 'words':
      return `Täällä pelataan sanoilla, jotka olet jo aloittanut. Opettele harjoituksessa vielä ${more}${unit === undefined ? '' : ' tästä teemasta'}, niin pääset pelaamaan.`
  }
}

const MODES: Array<{ mode: MatchMode; title: string; about: string }> = [
  { mode: 'read', title: 'Lue', about: 'Merkki ja suomennos' },
  { mode: 'listen', title: 'Kuuntele', about: 'Ääni ja merkki' },
]

interface StartProps {
  unit?: number
  first: MatchMode
  onStart: (mode: MatchMode) => void
  onAll: () => void
  onExit: () => void
}

function Start({ unit, first, onStart, onAll, onExit }: StartProps) {
  const s = useStore()
  useVoices() // kuunneltavat sanat selviävät vasta, kun äänet ovat latautuneet
  const why = { read: obstacle(s, 'read', unit), listen: obstacle(s, 'listen', unit) }
  const [mode, setMode] = useState<MatchMode>(() => (why[first] && !why.read ? 'read' : why[first] && !why.listen ? 'listen' : first))
  const problem = why[mode]
  const others = problem && unit !== undefined && !obstacle(s, mode)

  return (
    <div class="session match">
      <Top onClose={onExit} label="Sulje Pikapari" />
      <Frame
        title="Pikapari"
        class="match-start"
        footer={
          problem ? (
            <>
              {others && (
                <button type="button" class="secondary" onClick={onAll}>
                  Kaikki sanat
                </button>
              )}
              <button type="button" class="primary" onClick={onExit}>
                Takaisin
              </button>
            </>
          ) : (
            <button type="button" class="primary" onClick={() => onStart(mode)}>
              Aloita
            </button>
          )
        }
      >
        <p class="match-theme">{unit === undefined ? 'Kaikki aloittamasi sanat' : `${UNITS[unit].emoji} ${UNITS[unit].title}`}</p>
        <div class="match-hello">
          <Panda mood={problem ? 'sleepy' : 'happy'} size={124} />
          <div role="status">
            <Bubble>{problem ?? `Montako paria löydät ${MATCH_SECONDS} sekunnissa?`}</Bubble>
          </div>
        </div>
        <div class="match-modes" role="group" aria-label="Pelitapa">
          {MODES.map((m) => (
            <button key={m.mode} type="button" aria-pressed={mode === m.mode} class={why[m.mode] ? 'shut' : ''} onClick={() => setMode(m.mode)}>
              <span class="match-sample" aria-hidden="true">
                <i>{m.mode === 'read' ? <span lang="zh-CN">好</span> : <Speaker size={26} />}</i>
                <i>{m.mode === 'read' ? 'hyvä' : <span lang="zh-CN">好</span>}</i>
              </span>
              <b>{m.title}</b>
              <small>{m.about}</small>
              <span class="match-best">{s.best[m.mode] ? `Ennätys ${s.best[m.mode]}` : 'Ei ennätystä'}</span>
              {mode === m.mode && (
                <span class="badge" aria-hidden="true">
                  <Icon name="check" size={16} />
                </span>
              )}
            </button>
          ))}
        </div>
      </Frame>
    </div>
  )
}

const Top = ({ onClose, label, children }: { onClose: () => void; label: string; children?: preact.ComponentChildren }) => (
  <header>
    <button type="button" class="close" onClick={onClose} aria-label={label}>
      <Icon name="close" size={22} />
    </button>
    {children}
  </header>
)

const Speaker = ({ size }: { size: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" />
    <path d="M16 8.5q3 3.5 0 7M18.7 6q5 6 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
  </svg>
)

/* ---------- Peli ---------- */

type Side = 0 | 1
type Phase = 'ready' | 'play' | 'paused' | 'over'

interface Tile {
  word: Word | null
  look: 'idle' | 'right' | 'wrong'
  /** Vaihtuu joka jaossa, jotta uusi laatta tulee pöydälle omalla animaatiollaan. */
  id: number
  /** Jaon viive millisekunteina. Null, kun laatta on jo pöydällä eikä sitä enää jaeta. */
  delay: number | null
  plays: number
}

interface Round {
  phase: Phase
  tiles: [Tile[], Tile[]]
  picked: { side: Side; i: number } | null
  locked: boolean
  pairs: number
  streak: number
  longest: number
  /** Katkennut putki, kunnes seuraava pari löytyy */
  broke: number | null
  /** Pöydältä poistuneet parit edellisen jaon jälkeen */
  gone: number
  recent: Word[]
  missed: Map<Word, number>
  /** Aikaa jäljellä hetkellä, jolloin kello viimeksi käynnistyi tai pysähtyi */
  left: number
  startsAt: number
  endsAt: number
  seen: number
  saved: boolean
  say: string
}

const clock = () => performance.now()
const empty = (): Tile => ({ word: null, look: 'idle', id: 0, delay: 0, plays: 0 })
const column = () => Array.from({ length: MATCH_BOARD }, empty)

interface GameProps {
  mode: MatchMode
  pool: Word[]
  onEnd: (r: Result) => void
  onExit: () => void
}

function Game({ mode, pool, onEnd, onExit }: GameProps) {
  // Pelitilanne on viitteessä eikä tilassa: kaksi napautusta voi tulla ennen kuin ruutu ehtii
  // piirtyä uudelleen, ja jälkimmäisen pitää nähdä ensimmäisen vaikutus.
  const ref = useRef<Round | null>(null)
  const r = (ref.current ??= {
    phase: 'ready',
    tiles: [column(), column()],
    picked: null,
    locked: false,
    pairs: 0,
    streak: 0,
    longest: 0,
    broke: null,
    gone: 0,
    recent: [] as Word[],
    missed: new Map(),
    left: ROUND_MS,
    startsAt: clock() + COUNT.length * COUNT_STEP,
    endsAt: 0,
    seen: clock(),
    saved: false,
    say: '',
  })
  const [, redraw] = useState(0)
  const draw = () => redraw((n) => n + 1)
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>())
  const after = (ms: number, fn: () => void) => {
    const t = setTimeout(() => {
      timers.current.delete(t)
      fn()
      draw()
    }, ms)
    timers.current.add(t)
  }
  const ids = useRef(0)
  /** Painallus hoidettiin jo sormen osuessa, joten sitä seuraava click ohitetaan. */
  const pressed = useRef('')

  /** Kirjaa kierroksen kerran ja vain kerran. */
  const save = (): Result => {
    const result: Result = {
      pairs: r.pairs,
      longest: r.longest,
      best: getState().best[mode],
      points: 0,
      full: false,
      missed: [...r.missed].sort((a, b) => b[1] - a[1]).map(([w]) => w),
    }
    if (r.saved) return result
    r.saved = true
    const now = Date.now()
    update((s) => {
      const next = recordMatch(s, mode, r.pairs, now)
      const today = dayLog(next, now)
      result.best = s.best[mode]
      result.points = dayPoints(today) - dayPoints(dayLog(s, now))
      result.full = today.pairs >= PAIRS_PER_DAY
      return next
    })
    return result
  }

  /** Kesken jääneestäkin kierroksesta saa löydetyt parit, ja ennätys on ennätys, jos se syntyi vajaassa ajassa. */
  const quit = () => {
    if (r.pairs) save()
    r.saved = true
  }

  const leave = () => {
    quit() // ennen etusivun piirtämistä, jotta uudet pisteet näkyvät siellä heti
    onExit()
  }

  const finish = () => {
    if (r.phase === 'over') return
    r.phase = 'over'
    r.picked = null
    r.left = 0
    r.say = `Aika loppui. Löysit ${pairsText(r.pairs)}.`
    const result = save()
    after(OVER_MS, () => onEnd(result))
  }

  const pause = (at = clock()) => {
    if (r.phase !== 'play' && r.phase !== 'ready') return
    if (r.phase === 'play') r.left = Math.max(0, r.endsAt - at)
    if (r.phase === 'play' && r.left === 0) return finish()
    r.phase = 'paused'
    r.picked = null
    stopSpeaking()
  }

  const resume = () => {
    unlockSpeech()
    r.phase = 'ready'
    r.seen = clock()
    r.startsAt = r.seen + COUNT.length * COUNT_STEP
    draw()
  }

  const deal = () => {
    const s = getState()
    const holes = r.tiles.map((col) => shuffle(col.flatMap((t, i) => (t.word ? [] : [i]))))
    const board = r.tiles[0].flatMap((t) => t.word ?? [])
    const fresh: Word[] = []
    while (fresh.length < holes[0].length) {
      const w = nextMatchWord(s, pool, [...board, ...fresh], r.recent)
      if (!w) break
      fresh.push(w)
    }
    // Ilmestymisjärjestys arvotaan erikseen, ettei sekään paljasta paria.
    const order = shuffle(Array.from({ length: fresh.length * 2 }, (_, i) => i))
    fresh.forEach((word, i) => {
      for (const side of [0, 1] as const)
        r.tiles[side][holes[side][i]] = { word, look: 'idle', id: ++ids.current, delay: order[i * 2 + side] * 35, plays: 0 }
    })
    r.gone = 0
  }

  /** Saattaa kellon ajan tasalle. Aika lasketaan aina kellonajasta, ei ajastimen kierroksista. */
  const sync = () => {
    const t = clock()
    if (t - r.seen > ASLEEP_MS) pause(r.seen)
    r.seen = t
    if (r.phase === 'ready' && t >= r.startsAt) {
      r.phase = 'play'
      r.endsAt = t + r.left
      if (!r.pairs && !r.tiles[0].some((x) => x.word)) deal()
    }
    if (r.phase === 'play' && t >= r.endsAt) finish()
  }

  const seconds = r.phase === 'play' ? Math.max(0, Math.ceil((r.endsAt - clock()) / 1000)) : Math.ceil(r.left / 1000)
  const count = r.phase === 'ready' ? COUNT[Math.max(0, COUNT.length - Math.max(1, Math.ceil((r.startsAt - clock()) / COUNT_STEP)))] : null

  useEffect(() => {
    let shown = ''
    const tick = setInterval(() => {
      sync()
      const t = clock()
      const now = `${r.phase} ${Math.ceil((r.phase === 'ready' ? r.startsAt - t : r.endsAt - t) / (r.phase === 'ready' ? COUNT_STEP : 1000))}`
      if (now === shown) return
      shown = now
      if (now === 'play 10') r.say = '10 sekuntia jäljellä.'
      draw()
    }, 50)
    const onHide = () => {
      if (!document.hidden) return
      pause()
      draw()
    }
    // Sivulta poistuttaessa paluuta ei ehkä tule, joten parit talletetaan heti.
    const onLeave = () => {
      if (r.phase !== 'over' && r.pairs) finish()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onLeave)
    return () => {
      clearInterval(tick)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onLeave)
      timers.current.forEach(clearTimeout)
      quit()
    }
  }, [])

  // Lähtölaskenta kiinaksi. Numeroa ei paljasteta, jos sitä kysytään vielä tänään.
  const [zhCount] = useState(() => !dueToday(getState(), Date.now(), canHear).some((d) => COUNT.some((c) => c.zh === d.word.id)))
  useEffect(() => {
    if (count && zhCount && hasRecording(count.zh)) speak(count.zh, { rate: 1 })
  }, [count])

  const tap = (side: Side, i: number) => {
    sync()
    const tile = r.tiles[side][i]
    if (r.phase !== 'play' || r.locked || !tile.word || tile.look !== 'idle') return
    const sound = mode === 'listen' && side === 0
    const unheard = sound && !tile.plays
    if (sound) {
      tile.plays++
      speak(audioFor(tile.word))
    }
    const first = r.picked
    // Ääntä, jota ei ole vielä kuultu, ei voi vahingossa vastata: ensimmäinen painallus vain soittaa.
    if (!first || first.side === side || unheard) {
      const again = first?.side === side && first.i === i && !sound
      r.picked = again ? null : { side, i }
      return draw()
    }
    r.picked = null
    const other = r.tiles[first.side][first.i]
    const word = (side ? other : tile).word!
    if (other.word === tile.word) found(word, tile, other)
    else missed(other.word!, tile.word, tile, other)
    draw()
  }

  const found = (word: Word, ...both: Tile[]) => {
    for (const t of both) t.look = 'right'
    r.pairs++
    r.streak++
    r.longest = Math.max(r.longest, r.streak)
    r.broke = null
    r.say = `Oikein: ${word.hanzi}, ${word.fi}. ${pairsText(r.pairs)}.`
    if (mode === 'read') speak(audioFor(word))
    after(FOUND_MS, () => {
      for (const t of both) t.word = null
      r.recent.push(word)
      r.gone++
      const live = r.tiles[0].some((t) => t.word && t.look === 'idle')
      if (r.phase !== 'over' && (r.gone >= DEAL_AFTER || !live)) deal()
    })
  }

  /** first on se, jolle paria haettiin, joten juuri se kaipaa eniten kertausta. */
  const missed = (first: Word, second: Word, ...both: Tile[]) => {
    for (const t of both) Object.assign(t, { look: 'wrong', delay: null })
    r.broke = r.streak
    r.streak = 0
    r.locked = true
    r.missed.set(first, (r.missed.get(first) ?? 0) + 2)
    r.missed.set(second, (r.missed.get(second) ?? 0) + 1)
    r.say = `Väärin: ${first.hanzi} ja ${second.hanzi} eivät ole pari.`
    after(LOCK_MS, () => {
      for (const t of both) t.look = 'idle'
      r.locked = false
    })
  }

  const open = r.phase === 'play' || r.phase === 'over'
  const ending = open && seconds <= 10
  const slots = (side: Side, name: string) => (
    <div class="match-col" role="group" aria-label={name}>
      {r.tiles[side].map((t, i) => (
        <button
          key={i}
          type="button"
          class={`slot ${open && t.word ? t.look : 'empty'}`}
          aria-pressed={r.picked?.side === side && r.picked.i === i}
          aria-disabled={!open || r.locked || !t.word || t.look !== 'idle'}
          aria-label={!open || !t.word ? 'Tyhjä paikka' : mode === 'listen' && !side ? `Ääni ${i + 1}${t.plays ? '' : ', ei vielä kuunneltu'}` : undefined}
          onPointerDown={(e) => {
            if (e.button) return
            pressed.current = `${side}${i}`
            tap(side, i)
          }}
          onPointerCancel={() => (pressed.current = '')}
          onClick={(e) => {
            // Näppäimistö ja ruudunlukija lähettävät pelkän clickin.
            const done = e.detail > 0 && pressed.current === `${side}${i}`
            pressed.current = ''
            if (!done) tap(side, i)
          }}
        >
          {open && t.word && <Face key={t.id} tile={t} word={t.word} kind={side ? (mode === 'read' ? 'fi' : 'zh') : mode === 'read' ? 'zh' : 'sound'} />}
        </button>
      ))}
    </div>
  )

  return (
    <div class="session match playing">
      <Top
        label="Keskeytä peli"
        onClose={() => {
          pause()
          draw()
        }}
      >
        <div class={`bar ${ending ? 'ending' : ''}`} aria-hidden="true">
          <i style={{ width: `${((r.phase === 'play' ? seconds - 1 : r.left / 1000) / MATCH_SECONDS) * 100}%` }} />
        </div>
        <span class={`match-clock ${ending ? 'ending' : ''}`} role="timer" aria-label={`${seconds} sekuntia jäljellä`}>
          <span key={ending ? seconds : 0}>{seconds}</span>
        </span>
      </Top>

      <Streak round={r} mode={mode} />

      <div class={`match-board ${mode} ${r.locked ? 'locked' : ''} ${r.phase}`}>
        {slots(0, mode === 'read' ? 'Merkit' : 'Äänet')}
        {slots(1, mode === 'read' ? 'Suomennokset' : 'Merkit')}
        {count && (
          <div class="match-over" aria-hidden="true">
            <div class="match-count" key={count.n}>
              {zhCount && (
                <span class="cell" lang="zh-CN">
                  {count.zh}
                </span>
              )}
              <b>{count.n}</b>
            </div>
          </div>
        )}
        {r.phase === 'paused' && <Paused pairs={r.pairs} seconds={seconds} onResume={resume} onQuit={leave} />}
        {r.phase === 'over' && (
          <div class="match-over" aria-hidden="true">
            <b class="match-stop">Aika!</b>
          </div>
        )}
      </div>
      <p class="sr" role="status">
        <Mixed text={r.say} />
      </p>
    </div>
  )
}

function Face({ tile, word, kind }: { tile: Tile; word: Word; kind: 'zh' | 'fi' | 'sound' }) {
  return (
    <span
      class={`face ${kind} n${word.hanzi.length} ${tile.delay === null ? '' : 'deal'}`}
      style={tile.look === 'idle' && tile.delay ? { animationDelay: `${tile.delay}ms` } : undefined}
      lang={kind === 'zh' ? 'zh-CN' : undefined}
    >
      {kind === 'zh' && word.hanzi}
      {kind === 'fi' && <Meaning text={word.fi} />}
      {kind === 'sound' &&
        (tile.look === 'right' ? (
          <Pinyin text={word.pinyin} />
        ) : (
          <span class={`match-sound ${tile.plays ? 'heard' : ''}`}>
            {tile.plays > 0 && <i key={tile.plays} class="wave" />}
            <Speaker size={30} />
          </span>
        ))}
      {tile.look !== 'idle' && (
        <span class="badge" lang="fi">
          <Icon name={tile.look === 'right' ? 'check' : 'close'} size={16} />
        </span>
      )}
      {tile.look === 'right' && (
        <span class="match-bits" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
      )}
    </span>
  )
}

const JOINTS = 10
const PRAISE: Array<[number, string]> = [
  [15, '太好了!'],
  [10, '很好!'],
  [5, '好!'],
]

/** Putki kasvaa kuin bambu, nivel kerrallaan. Kymmenen jälkeen sama varsi kasvaa kultaisena. */
function Streak({ round: r, mode }: { round: Round; mode: MatchMode }) {
  const n = r.streak
  const praise = PRAISE.find(([min]) => n >= min)?.[1]
  const gold = n > JOINTS ? n - JOINTS : 0
  const wrong = r.broke !== null
  return (
    <div class="match-row" aria-hidden="true">
      <div class={`match-panda ${wrong ? 'no' : n ? 'ok' : ''}`} key={`${r.pairs} ${wrong} ${r.missed.size}`}>
        <Panda mood={wrong ? 'oops' : n ? 'happy' : 'calm'} size={54} />
      </div>
      <div class="match-streak">
        <p>
          {wrong ? (
            r.broke! >= 3 ? (
              'Putki katkesi. Uusi alkuun!'
            ) : (
              'Ei ihan, mieti rauhassa.'
            )
          ) : n >= 2 ? (
            <>
              <b>{n} putkeen</b>
              {praise && (
                <span lang="zh-CN" key={praise}>
                  {praise}
                </span>
              )}
            </>
          ) : mode === 'read' ? (
            'Merkki ja suomennos yhteen'
          ) : (
            'Ääni ja merkki yhteen'
          )}
        </p>
        <div class="match-bamboo">
          {Array.from({ length: JOINTS }, (_, i) => (
            <i key={i} class={i < gold ? 'on gold' : i < n ? 'on' : ''} />
          ))}
        </div>
      </div>
      <div class="match-pairs">
        <b key={r.pairs}>{r.pairs}</b>
        <small>{r.pairs === 1 ? 'pari' : 'paria'}</small>
      </div>
    </div>
  )
}

function Paused({ pairs, seconds, onResume, onQuit }: { pairs: number; seconds: number; onResume: () => void; onQuit: () => void }) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus({ preventScroll: true }), [])
  return (
    <div class="match-over">
      <div class="card match-pause" role="dialog" aria-label="Tauko">
        <Panda mood="sleepy" size={92} />
        <h2>Tauko</h2>
        <p class="note">
          Kello seisoo, ja aikaa on {seconds} s.
          {pairs > 0 && ` Saat löytämäsi ${pairsText(pairs)}, vaikka lopettaisit.`}
        </p>
        <button type="button" class="primary" ref={button} onClick={onResume}>
          Jatka
        </button>
        <button type="button" class="secondary" onClick={onQuit}>
          Lopeta peli
        </button>
      </div>
    </div>
  )
}

/* ---------- Tulos ---------- */

/** Näin monta sekaannusta jaksaa vielä katsoa läpi. Pahimmat ovat ensin. */
const MISSED_SHOWN = 8

function Outcome({ mode, result, onAgain, onExit }: { mode: MatchMode; result: Result; onAgain: () => void; onExit: () => void }) {
  const { pairs, longest, best, points, full } = result
  const record = pairs > best
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const missed = result.missed.slice(0, MISSED_SHOWN)
  const where = mode === 'read' ? 'lukemisessa' : 'kuuntelussa'

  return (
    <div class="session summary match match-result">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Kierros päättyi
        </h1>
        {pairs ? <Finish /> : <Panda mood="calm" size={120} />}
        <Bubble zh={!pairs ? '加油!' : record ? '太好了!' : '很好!'}>
          {!pairs ? (
            'Ei haittaa! Katso sanat rauhassa ja kokeile uudelleen.'
          ) : record ? (
            best ? (
              <>
                <b>Uusi ennätys {where}!</b> Edellinen oli {best}.
              </>
            ) : (
              <b>Ensimmäinen ennätyksesi {where}!</b>
            )
          ) : pairs === best ? (
            'Sivusit ennätystäsi. Ensi kerralla se menee rikki!'
          ) : (
            `Hieno kierros! Ennätyksesi on ${best}.`
          )}
        </Bubble>
        {pairs > 0 && (
          <div class="counts card">
            <div>
              <b>{pairs}</b> {pairs === 1 ? 'pari' : 'paria'}
            </div>
            <div>
              <b>{longest}</b> pisin putki
            </div>
            <div>
              <b>+{points}</b> {points === 1 ? 'piste' : 'pistettä'}
            </div>
          </div>
        )}
        {full && pairs > 0 && <p class="note">Päivän pisteet Pikaparista ovat täynnä. Lisää saa huomenna, mutta pelata voi aina.</p>}
        {missed.length > 0 && (
          <section class="match-missed">
            <h2>Nämä menivät sekaisin</h2>
            <ul class="card">
              {missed.map((w) => (
                <li key={w.id}>
                  <Listen text={audioFor(w)} label={`Kuuntele ${w.hanzi}`} />
                  <span class="w-zh" lang="zh-CN">
                    {w.hanzi}
                  </span>
                  <span class="w-mid">
                    <Pinyin text={w.pinyin} />
                    <span>{w.fi}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {pairs > 0 && !missed.length && <p class="note">Ei yhtään väärää paria. Upeaa!</p>}
        {saveFailed && (
          <p class="alert" role="alert">
            Tulosta ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.
          </p>
        )}
      </div>
      <footer class="actions">
        <button type="button" class="secondary" onClick={onAgain}>
          Uudestaan
        </button>
        <button type="button" class="primary" onClick={onExit}>
          Valmis
        </button>
      </footer>
    </div>
  )
}
