import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { STORIES, type Story, type StoryLine, type Who } from '../content/stories'
import { UNITS } from '../content/vocab'
import { check, prepareListener, useListener } from '../lib/listener'
import { canRecord, forgetOwn, leaveMic, MicError, record, type MicProblem } from '../lib/mic'
import { plainSentence, sentencePinyin } from '../lib/pinyin'
import { STORIES_PER_DAY } from '../lib/practice'
import { totalPoints } from '../lib/progress'
import { fetchRecording, hasRecording, onRecordingEnd, onRecordingsChange, recordingLoaded } from '../lib/recordings'
import { judge, type Mark } from '../lib/speakcheck'
import { canHear, speak, stopSpeaking, unlockSpeech, useVoices } from '../lib/speech'
import { dayLog, hasListen } from '../lib/srs'
import { getState, saveFailed, update, useStore } from '../lib/store'
import {
  askedQuestions,
  dueInStory,
  finishedCount,
  freshStory,
  isFinished,
  isOpen,
  lineKey,
  missingWords,
  nextStory,
  recordedToday,
  recordStory,
  rolesOf,
  roughLength,
  speakerOf,
  spokenLine,
  tokensOf,
  type Token,
} from '../lib/stories'
import { Bubble, Icon, Listen, ListenWord, Meaning, Panda, Pinyin, Seal } from './bits'
import { Gain } from './Rewards'
import { Finish, Frame, Verdict, verdictClass } from './Session'
import { Cover, Face, nameOf } from './StoryArt'
import './stories.css'

/* ---------- Pinyin päälle ja pois ---------- */

// Sama asetus kuin Lauseissa (Sentences.tsx).
const PINYIN_KEY = 'kiinaa.lauseet.pinyin'

function usePinyin(): [boolean, () => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(PINYIN_KEY) !== 'pois'
    } catch {
      return true
    }
  })
  const toggle = () => {
    setOn(!on)
    try {
      localStorage.setItem(PINYIN_KEY, on ? 'pois' : 'on')
    } catch {
      // Valinta on voimassa tämän tarinan.
    }
  }
  return [on, toggle]
}

/* ---------- Rivien soittaminen ---------- */

/** Tauko rivien välissä, kun kaikki soitetaan peräkkäin. */
const GAP = 550
/** Jos äänite ei ala tai lopu, jatketaan silti tämän jälkeen. */
const STUCK = 5000

interface Lines {
  /** Juuri nyt kuuluva rivi */
  at: number | null
  /** Soitetaanko peräkkäin kaikki? */
  all: boolean
  play: (i: number, opts?: { all?: boolean; onEnd?: () => void }) => void
  stop: () => void
}

/** Soittaa tarinan rivejä: yhden tai kaikki. Pysähtyy, kun sovellus menee taustalle. */
function useLines(story: Story, slow: boolean, onLine?: (i: number) => void): Lines {
  const [now, setNow] = useState<{ at: number | null; all: boolean }>({ at: null, all: false })
  const run = useRef(0)
  const clean = useRef(() => {})
  const pace = useRef(slow)
  pace.current = slow
  const line = useRef(onLine)
  line.current = onLine

  const halt = () => {
    run.current++
    clean.current()
    clean.current = () => {}
  }
  const stop = () => {
    halt()
    stopSpeaking()
    setNow({ at: null, all: false })
  }

  const play: Lines['play'] = (i, { all = false, onEnd } = {}) => {
    halt()
    const mine = run.current
    const { zh } = story.lines[i]
    const key = lineKey(story, story.lines[i])
    setNow({ at: i, all })
    line.current?.(i)
    const done = () => {
      if (mine !== run.current) return
      clean.current()
      if (all && i + 1 < story.lines.length) {
        const timer = setTimeout(() => play(i + 1, { all, onEnd }), GAP)
        clean.current = () => clearTimeout(timer)
      } else {
        setNow({ at: null, all: false })
        onEnd?.()
      }
    }
    const off = onRecordingEnd((k) => k === key && done())
    // Puhelimen ääni ei kerro loppuaan, joten sen kesto arvioidaan.
    const timer = setTimeout(done, roughLength(zh, pace.current) + (hasRecording(key) ? STUCK : 0))
    clean.current = () => {
      off()
      clearTimeout(timer)
    }
    speak(plainSentence(zh), { recording: key, rate: pace.current ? 0.55 : undefined })
  }

  useEffect(() => {
    const onHide = () => document.hidden && stop()
    document.addEventListener('visibilitychange', onHide)
    addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      removeEventListener('pagehide', stop)
      halt()
      stopSpeaking()
    }
  }, [])

  return { ...now, play, stop }
}

/** Onko tarinan ääni perillä? Ensimmäisellä käynnillä paketti voi olla vielä matkalla. */
function useAudioReady(story: Story): boolean {
  const key = lineKey(story, story.lines[story.lines.length - 1])
  const ready = () => recordingLoaded(key) || !hasRecording(key)
  const [ok, setOk] = useState(ready)
  useEffect(() => {
    const look = () => setOk(ready())
    look()
    fetchRecording(key)
    return onRecordingsChange(look)
  }, [key])
  return ok
}

/* ---------- Pienet osat ---------- */

const PlayIcon = ({ size = 20 }: { size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 4.5v15L19.5 12z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
  </svg>
)
const PauseIcon = ({ size = 20 }: { size?: number }) => (
  <svg class="icon" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M8 5.5v13M16 5.5v13" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" />
  </svg>
)
const MicIcon = ({ size }: { size: number }) => (
  <svg class="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
    <rect x="8.8" y="2.8" width="6.4" height="11.4" rx="3.2" fill="currentColor" />
    <path d="M5.4 11.2a6.6 6.6 0 0 0 13.2 0M12 17.8v3.2M8.8 21h6.4" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" />
  </svg>
)
/** Kilpikonna = hidas. */
const SlowIcon = () => (
  <svg class="icon" viewBox="0 0 32 24" width="32" height="24" aria-hidden="true">
    <path d="M4 17Q4 6 14 6Q23 6 24 17Z" fill="currentColor" />
    <path d="M24 15q1 -6 5 -5q3 1 1 5q-2 2 -6 2M8 17v3M20 17v3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
  </svg>
)

const Top = ({ onClose, label, children }: { onClose: () => void; label: string; children?: ComponentChildren }) => (
  <header>
    <button type="button" class="close" onClick={onClose} aria-label={label}>
      <Icon name="close" size={22} />
    </button>
    {children}
  </header>
)

const PinyinButton = ({ on, onClick }: { on: boolean; onClick: () => void }) => (
  <button type="button" class="lause-pinyin" aria-pressed={on} aria-label="Näytä pinyin" onClick={onClick}>
    pīn
  </button>
)

const Progress = ({ value, total, label }: { value: number; total: number; label: string }) => (
  <div class="bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value}>
    <i style={{ width: `${(value / total) * 100}%` }} />
  </div>
)

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/* ---------- Tarinat: hylly ja kirja ---------- */

interface StoriesProps {
  /** Teeman oma tarina avataan suoraan. */
  unit?: number
  onExit: () => void
  /** Päivän kertaukset */
  onReview: () => void
}

export function Stories({ unit, onExit, onReview }: StoriesProps) {
  const [open, setOpen] = useState<Story | null>(() => STORIES.find((x) => x.unit === unit) ?? null)
  const shelf = useRef(0)
  useEffect(() => window.scrollTo(0, 0), [])
  if (open)
    return (
      <Book
        key={open.id}
        story={open}
        onClose={() => (unit === undefined ? setOpen(null) : onExit())}
        onOpen={setOpen}
        onReview={onReview}
      />
    )
  return <Shelf onOpen={setOpen} onExit={onExit} scroll={shelf} />
}

const PER_ROW = 3

function Shelf({ onOpen, onExit, scroll }: { onOpen: (x: Story) => void; onExit: () => void; scroll: { current: number } }) {
  const s = useStore()
  const stage = useRef<HTMLDivElement>(null)
  const { read, fresh, next } = useMemo(() => ({ read: finishedCount(s), fresh: freshStory(s), next: nextStory(s) }), [s])
  const missing = next && !fresh ? missingWords(s, next).length : 0
  // Hyllylle palataan samaan kohtaan, josta kirja otettiin.
  useLayoutEffect(() => {
    if (stage.current) stage.current.scrollTop = scroll.current
  }, [])
  const open = (x: Story) => {
    scroll.current = stage.current?.scrollTop ?? 0
    onOpen(x)
  }
  const rows = Array.from({ length: Math.ceil(STORIES.length / PER_ROW) }, (_, i) => STORIES.slice(i * PER_ROW, (i + 1) * PER_ROW))
  return (
    <div class="session lause tarina">
      <Top onClose={onExit} label="Sulje Tarinat">
        <h1 class="shelf-title">Tarinat</h1>
        <span class="shelf-count">
          {read}/{STORIES.length} luettu
        </span>
      </Top>
      <div class="stage shelf" ref={stage}>
        {fresh ? (
          <button type="button" class="shelf-next" onClick={() => open(fresh)}>
            <span class="shelf-pic">
              <Cover story={fresh} still />
            </span>
            <span>
              <em>{read ? 'Seuraava tarina' : 'Aloita tästä'}</em>
              <b>{fresh.fi}</b>
              <small>{fresh.intro}</small>
            </span>
            <Icon name="chevron" size={20} />
          </button>
        ) : (
          <div class="shelf-wait">
            <Panda mood={next ? 'calm' : 'happy'} size={76} />
            <Bubble>
              {next
                ? `${next.fi} aukeaa, kun olet aloittanut vielä ${count(missing, 'sanan', 'sanaa')}.${read ? ' Luettuihin voi palata milloin vain.' : ''}`
                : 'Olet lukenut kaikki tarinat! Vanhaan tarinaan on hauska palata, kun se tuntuu jo helpolta.'}
            </Bubble>
          </div>
        )}
        {rows.map((row, r) => (
          <ul key={r} class="shelf-row" aria-label={`Hylly ${r + 1}`}>
            {row.map((x) => {
              const done = isFinished(s, x)
              const ready = isOpen(s, x)
              const status = done ? 'luettu' : x === fresh ? 'uusi' : ready ? 'auki' : 'lukittu'
              return (
                <li key={x.id}>
                  <button type="button" class={`book ${status}`} onClick={() => open(x)} aria-label={`${x.fi}, ${status}`}>
                    <span class="book-cover">
                      <Cover story={x} book still />
                      {done && <Seal zh="读" />}
                      {!ready && (
                        <span class="book-mark">
                          <Icon name="lock" size={15} />
                        </span>
                      )}
                      {!done && ready && <span class="book-new">Uusi</span>}
                    </span>
                    <span class="book-name">{x.fi}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        ))}
        <p class="note shelf-note">Jokaisella teemalla on oma tarinansa. Se aukeaa, kun teeman kaikki sanat on aloitettu.</p>
      </div>
    </div>
  )
}

type Phase = 'cover' | 'listen' | 'read' | 'quiz' | 'end' | 'role'

interface BookProps {
  story: Story
  onClose: () => void
  onOpen: (x: Story) => void
  onReview: () => void
}

function Book({ story, onClose, onOpen, onReview }: BookProps) {
  const [phase, setPhase] = useState<Phase>('cover')
  const [pinyin, togglePinyin] = usePinyin()
  const [slow, setSlow] = useState(false)
  const [result, setResult] = useState({ right: 0, before: 0, fresh: false })

  const finish = (right: number) => {
    const before = totalPoints(getState())
    const now = Date.now()
    const fresh = !recordedToday(getState(), story, now)
    update((s) => recordStory(s, story, right === story.questions.length, now))
    setResult({ right, before, fresh })
    setPhase('end')
  }

  const shared = { story, pinyin, onPinyin: togglePinyin, slow, onSlow: () => setSlow(!slow), onClose }
  /** Kutsutaan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const go = (p: Phase) => () => {
    unlockSpeech()
    setPhase(p)
  }

  if (phase === 'listen') return <FirstListen {...shared} onNext={go('read')} />
  if (phase === 'read') return <Reading {...shared} onNext={go('quiz')} />
  if (phase === 'quiz') return <Quiz story={story} onClose={onClose} onEnd={finish} />
  if (phase === 'role') return <Role {...shared} onDone={() => setPhase('cover')} />
  if (phase === 'end') return <End story={story} {...result} onClose={onClose} onOpen={onOpen} onRole={go('role')} />
  return <CoverPage story={story} onListen={go('listen')} onRead={go('read')} onRole={go('role')} onReview={onReview} onClose={onClose} />
}

/* ---------- Kansi ---------- */

interface CoverPageProps {
  story: Story
  onListen: () => void
  onRead: () => void
  onRole: () => void
  onReview: () => void
  onClose: () => void
}

const Picture = ({ story, playing = false }: { story: Story; playing?: boolean }) => (
  <div class={`picture ${playing ? 'playing' : ''}`}>
    <Cover story={story} />
  </div>
)

const Title = ({ story }: { story: Story }) => (
  <p class="tale-zh" lang="zh-CN">
    {plainSentence(story.zh)}
  </p>
)

function CoverPage({ story, onListen, onRead, onRole, onReview, onClose }: CoverPageProps) {
  const s = useStore()
  const voices = useVoices()
  const { missing, done, due } = useMemo(() => {
    const done = isFinished(s, story)
    return { done, missing: done ? [] : missingWords(s, story), due: dueInStory(s, story, Date.now(), canHear) }
  }, [s, voices.length])
  const unit = UNITS[story.unit]
  const locked = missing.length > 0

  return (
    <div class="session lause tarina">
      <Top onClose={onClose} label="Sulje tarina" />
      <Frame
        title={story.fi}
        class="tale-cover"
        footerClass={done && !locked ? 'tale-again' : ''}
        footer={
          locked ? (
            <button type="button" class="primary" onClick={onClose}>
              Selvä
            </button>
          ) : done ? (
            <>
              <button type="button" class="secondary" onClick={onListen}>
                Kuuntele
              </button>
              {story.kind === 'dialogue' && (
                <button type="button" class="secondary" onClick={onRole}>
                  Ota rooli
                </button>
              )}
              <button type="button" class="primary" onClick={onRead}>
                Lue uudelleen
              </button>
            </>
          ) : (
            <>
              <button type="button" class="secondary" onClick={onRead}>
                Suoraan tekstiin
              </button>
              <button type="button" class="primary" onClick={onListen}>
                Kuuntele ensin
              </button>
            </>
          )
        }
      >
        <Title story={story} />
        <Picture story={story} />
        {locked ? (
          <section class="tale-locked card">
            <p>
              <Icon name="lock" size={18} /> <b>Aloita vielä {count(missing.length, 'sana', 'sanaa')}.</b> Ne tulevat vastaan, kun teet päivän harjoituksia. Sitten ymmärrät tarinan alusta loppuun.
            </p>
            <ul class="taste">
              {missing.slice(0, 6).map((w) => (
                <li key={w.id}>
                  <span lang="zh-CN">{w.hanzi}</span> {w.fi.replace(/ ?\(.*\)/, '') || w.fi}
                </li>
              ))}
              {missing.length > 6 && <li>ja {missing.length - 6} muuta</li>}
            </ul>
          </section>
        ) : (
          <>
            <p class="tale-intro">{story.intro}</p>
            <p class="tale-theme note">
              <span aria-hidden="true">{unit.emoji}</span> {unit.title}
              <br />
              {story.kind === 'dialogue' ? 'Vuoropuhelu' : 'Kertomus'}
              {done && ' · luettu'}
            </p>
            {due > 0 && (
              <div class="alert calm tale-due">
                <p>
                  <b>{count(due, 'tarinan sana', 'tarinan sanaa')} odottaa tänään kertausta.</b> Kertaa ensin, niin lukeminen ei paljasta vastauksia.
                </p>
                <button type="button" class="link" onClick={onReview}>
                  Kertaa ensin
                </button>
              </div>
            )}
          </>
        )}
      </Frame>
    </div>
  )
}

/* ---------- Ensin pelkkä ääni ---------- */

interface PhaseProps {
  story: Story
  pinyin: boolean
  onPinyin: () => void
  slow: boolean
  onSlow: () => void
  onClose: () => void
}

const SlowButton = ({ slow, onSlow }: { slow: boolean; onSlow: () => void }) => (
  <button type="button" class="tale-slow" aria-pressed={slow} onClick={onSlow}>
    <SlowIcon />
    Hidas
  </button>
)

function FirstListen({ story, slow, onSlow, onClose, onNext }: PhaseProps & { onNext: () => void }) {
  const [reached, setReached] = useState(0)
  const [heard, setHeard] = useState(false)
  const lines = useLines(story, slow, (i) => setReached(i))
  const ready = useAudioReady(story)
  const begun = useRef(false)
  const from = (i: number) => lines.play(i, { all: true, onEnd: () => setHeard(true) })
  // Soitto alkaa itsestään, kun ääni on perillä: tähän tultiin napauttamalla Kuuntele.
  useEffect(() => {
    if (!ready || begun.current || document.hidden) return
    begun.current = true
    from(0)
  }, [ready])

  const who = lines.at === null ? null : speakerOf(story, story.lines[lines.at])
  const playing = lines.at !== null || lines.all
  const message = !ready
    ? 'Haetaan ääntä…'
    : playing
      ? who
        ? nameOf(who)
        : 'Kertoja'
      : heard
        ? 'Mitä luulet, että tapahtui?'
        : 'Tauolla'
  return (
    <div class="session lause tarina">
      <Top onClose={onClose} label="Sulje tarina">
        <Progress value={heard && !playing ? story.lines.length : reached + (playing ? 1 : 0)} total={story.lines.length} label="Kuunneltu" />
      </Top>
      <Frame
        title="Kuuntele kuvan kanssa"
        class="tale-cover tale-listen"
        footer={
          <button type="button" class={heard ? 'primary' : 'secondary'} onClick={onNext}>
            {heard ? 'Lue teksti' : 'Siirry tekstiin'}
          </button>
        }
      >
        <Title story={story} />
        <Picture story={story} playing={playing} />
        <div class="tale-speaker" role="status">
          <span class={`tale-face ${playing ? 'on' : ''}`} key={who ?? 'none'}>
            {who ? <Face who={who} size={46} mood="happy" /> : <span class="tale-open" aria-hidden="true">📖</span>}
          </span>
          <b>{message}</b>
        </div>
        <div class="tale-controls">
          <button type="button" class="round tale-restart" onClick={() => from(0)} disabled={!ready} aria-label="Alusta">
            <svg class="icon" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 12a7.5 7.5 0 1 0 2.6 -5.700M5 3.500v4.500h4.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <button type="button" class="tale-play" disabled={!ready} onClick={() => (playing ? lines.stop() : from(heard ? 0 : reached))} aria-label={playing ? 'Tauko' : heard ? 'Kuuntele uudelleen' : 'Jatka kuuntelua'}>
            {playing ? <PauseIcon size={38} /> : <PlayIcon size={38} />}
          </button>
          <SlowButton slow={slow} onSlow={onSlow} />
        </div>
        <p class="note tale-tip">{heard ? 'Tarkista arvauksesi tekstistä. Kaikkea ei tarvinnut ymmärtää.' : 'Yritä seurata juonta. Yksittäinen sana saa mennä ohi.'}</p>
      </Frame>
    </div>
  )
}

/* ---------- Lukeminen ---------- */

interface Picked {
  line: number
  word: number
  token: Token
}

/** Rivin sanat napeissa. Selitetty sana on alleviivattu pisteillä. */
function Words({ tokens, pinyin, picked, onPick }: { tokens: Token[]; pinyin: boolean; picked: number | null; onPick?: (i: number) => void }) {
  // Välimerkki kuuluu edellisen sanan perään eikä saa jäädä rivin alkuun.
  const groups: Array<{ i: number; token: Token; after: string }> = []
  tokens.forEach((token, i) => (token.punct ? (groups[groups.length - 1].after += token.text) : groups.push({ i, token, after: '' })))
  return (
    <p class={`words-line ${pinyin ? '' : 'nopin'}`} lang="zh-CN">
      {groups.map(({ i, token, after }) => {
        const inner = (
          <>
            {pinyin && <Pinyin text={token.pinyin} />}
            <span class={`zh ${token.word ? '' : 'gloss'}`}>{token.text}</span>
          </>
        )
        return (
          <span key={i} class="wd">
            {onPick ? (
              <button type="button" class={picked === i ? 'on' : ''} aria-pressed={picked === i} aria-label={token.text} onClick={() => onPick(i)}>
                {inner}
              </button>
            ) : (
              <span class="plain">{inner}</span>
            )}
            {after && <span class="punct">{after}</span>}
          </span>
        )
      })}
    </p>
  )
}

/** Puhujan puoli: Aino oikealla, tai jos häntä ei ole, Tuantuan. */
const rightSide = (story: Story): Who => (story.lines.some((l) => l.who === 'aino') ? 'aino' : 'tuan')

interface RowProps {
  story: Story
  line: StoryLine
  i: number
  pinyin: boolean
  playing: boolean
  picked: number | null
  onPick: (i: number) => void
  onPlay: () => void
}

function Row({ story, line, i, pinyin, playing, picked, onPick, onPlay }: RowProps) {
  const [open, setOpen] = useState(false)
  const tokens = useMemo(() => tokensOf(story, line.zh), [line])
  const { who } = line
  return (
    <li class={`row ${who ? (who === rightSide(story) ? 'right' : 'left') : 'teller'} ${playing ? 'now' : ''}`} data-line={i} aria-current={playing ? 'true' : undefined}>
      {who && (
        <span class="row-face">
          <Face who={who} size={40} mood={playing ? 'happy' : 'calm'} />
        </span>
      )}
      <div class="row-body">
        {who && <span class="row-name">{nameOf(who)}</span>}
        <Words tokens={tokens} pinyin={pinyin} picked={picked} onPick={onPick} />
        <div class="row-tools">
          <button type="button" class="row-play" onClick={onPlay} aria-label={`${playing ? 'Lopeta' : 'Kuuntele'} rivi ${i + 1}`}>
            {playing ? <span class="eq" aria-hidden="true"><i /><i /><i /></span> : <PlayIcon size={17} />}
          </button>
          <button type="button" class={`row-fi ${open ? 'open' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? line.fi : 'Suomeksi'}
          </button>
        </div>
      </div>
    </li>
  )
}

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Vierittää rivin näkyviin vain, jos se ei jo näy. bottom = alareunaa peittävä osa. */
function reveal(stage: HTMLElement | null, i: number, bottom = 0) {
  const row = stage?.querySelector<HTMLElement>(`[data-line="${i}"]`)
  if (!stage || !row) return
  const [a, b] = [stage.getBoundingClientRect(), row.getBoundingClientRect()]
  const low = a.bottom - 20 - bottom
  const move = b.bottom > low ? Math.min(b.bottom - low, b.top - a.top - 12) : b.top < a.top + 8 ? b.top - a.top - 12 : 0
  if (Math.abs(move) > 1) stage.scrollBy({ top: move, behavior: calm() ? 'auto' : 'smooth' })
}

function Reading({ story, pinyin, onPinyin, slow, onSlow, onClose, onNext }: PhaseProps & { onNext: () => void }) {
  const last = story.lines.length - 1
  // Ensimmäisellä kerralla rivit ilmestyvät yksi kerrallaan, uudelleen luettaessa kaikki ovat heti esillä.
  const [known] = useState(() => isFinished(getState(), story))
  const [shown, setShown] = useState(known ? last : 0)
  const [picked, setPicked] = useState<Picked | null>(null)
  const stage = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const lines = useLines(story, slow, (i) => setShown((n) => Math.max(n, i)))
  const resume = useRef(0)
  if (lines.at !== null) resume.current = lines.at
  const ready = useAudioReady(story)
  const begun = useRef(known)

  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (begun.current || !ready || document.hidden) return
    begun.current = true
    lines.play(0)
  }, [ready])
  // Uusi tai soiva rivi pidetään näkyvissä.
  useLayoutEffect(() => {
    if (shown > 0 && !known) reveal(stage.current, shown)
  }, [shown])
  useLayoutEffect(() => {
    if (lines.at !== null) reveal(stage.current, lines.at)
  }, [lines.at])
  useLayoutEffect(() => {
    if (picked) reveal(stage.current, picked.line, Math.max(0, (card.current?.offsetHeight ?? 0) - 92))
  }, [picked])

  const pick = (line: number, word: number) => {
    lines.stop()
    if (picked?.line === line && picked.word === word) return setPicked(null)
    const token = tokensOf(story, story.lines[line].zh)[word]
    setPicked({ line, word, token })
    // Kieliopillinen pikkusana kuullaan vain lauseessa, joten se ei soi yksin.
    if (!token.word || hasListen(token.text)) speak(token.text)
  }
  const play = (i: number, all = false) => {
    setPicked(null)
    unlockSpeech()
    lines.play(i, { all })
  }
  const playing = lines.all
  const end = shown >= last
  const next = () => {
    if (end) {
      lines.stop()
      return onNext()
    }
    play(shown + 1)
    setShown(shown + 1)
  }

  return (
    <div
      class="session lause tarina playing"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && picked) setPicked(null)
      }}
    >
      <Top onClose={onClose} label="Sulje tarina">
        <Progress value={shown + 1} total={story.lines.length} label="Luettu" />
        <PinyinButton on={pinyin} onClick={onPinyin} />
      </Top>
      <div class="stage tale-read" ref={stage}>
        <h1 class="task" ref={heading} tabIndex={-1}>
          {story.fi}
        </h1>
        <p class="note tale-help">Napauta sanaa, niin näet sen merkityksen.{story.extra.length > 0 && ' Pisteviiva kertoo, että sana on uusi.'}</p>
        <ol class="rows">
          {story.lines.slice(0, shown + 1).map((l, i) => (
            <Row
              key={i}
              story={story}
              line={l}
              i={i}
              pinyin={pinyin}
              playing={lines.at === i}
              picked={picked?.line === i ? picked.word : null}
              onPick={(w) => pick(i, w)}
              onPlay={() => (lines.at === i ? lines.stop() : play(i))}
            />
          ))}
        </ol>
      </div>
      <footer class="actions tale-bar">
        <button
          type="button"
          class="tale-all"
          aria-label={playing ? 'Tauko' : 'Soita kaikki'}
          onClick={() => (playing ? lines.stop() : play(end && resume.current >= last ? 0 : Math.min(resume.current, shown), true))}
        >
          {playing ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
          <span>{playing ? 'Tauko' : 'Kaikki'}</span>
        </button>
        <SlowButton slow={slow} onSlow={onSlow} />
        <button type="button" class="primary" onClick={next}>
          {end ? 'Kysymyksiin' : 'Jatka'}
        </button>
      </footer>
      <div ref={card} role="status" class="tale-card-room">
        {picked && <WordCard key={`${picked.line}.${picked.word}`} token={picked.token} onClose={() => setPicked(null)} />}
      </div>
    </div>
  )
}

/** Sanan merkitys alareunassa. Peittää napit hetkeksi, joten teksti ei liiku. */
function WordCard({ token, onClose }: { token: Token; onClose: () => void }) {
  return (
    <section class="tale-card" aria-label="Sana">
      <div class="tale-word">
        <strong lang="zh-CN">{token.text}</strong>
        <div>
          <Pinyin text={token.word?.pinyin ?? token.pinyin} contours />
          <p>
            <Meaning text={token.fi} />
          </p>
        </div>
      </div>
      <div class="tale-card-tools">
        {token.word ? <ListenWord word={token.word} /> : <Listen text={token.text} />}
        <button type="button" class="link" onClick={onClose}>
          Sulje
        </button>
      </div>
    </section>
  )
}

/* ---------- Kysymykset ---------- */

/** Yksi rivi ääntämisen ja suomennoksen kanssa: kysymyksen perustelu. */
function Evidence({ story, line }: { story: Story; line: StoryLine }) {
  const lookup = (h: string) => tokensOf(story, h)[0]?.pinyin
  const who = speakerOf(story, line)
  return (
    <div class="lause-solution tale-proof">
      <Listen text={plainSentence(line.zh)} label="Kuuntele rivi" onPlay={() => speak(plainSentence(line.zh), { recording: lineKey(story, line) })} />
      <div>
        <p class="ex-zh" lang="zh-CN">
          {plainSentence(line.zh)}
        </p>
        <p class="ex-py" lang="zh-Latn">
          {sentencePinyin(line.zh, lookup)}
        </p>
        <p>
          {line.who && who && <b>{nameOf(who)}: </b>}
          {line.fi}
        </p>
      </div>
    </div>
  )
}

function Quiz({ story, onClose, onEnd }: { story: Story; onClose: () => void; onEnd: (right: number) => void }) {
  const [questions] = useState(() => askedQuestions(story))
  const [at, setAt] = useState(0)
  const right = useRef(0)
  useEffect(() => stopSpeaking, [])
  const next = (ok: boolean) => {
    stopSpeaking()
    if (ok) right.current++
    if (at + 1 < questions.length) setAt(at + 1)
    else onEnd(right.current)
  }
  return (
    <div class="session lause tarina">
      <Top onClose={onClose} label="Lopeta kysymykset">
        <Progress value={at} total={questions.length} label="Kysymykset" />
      </Top>
      <Ask key={at} story={story} question={questions[at]} onNext={next} />
    </div>
  )
}

function Ask({ story, question, onNext }: { story: Story; question: ReturnType<typeof askedQuestions>[number]; onNext: (ok: boolean) => void }) {
  const [picked, setPicked] = useState<string | null>(null)
  const ok = picked === null ? null : picked === question.right
  return (
    <Frame
      title={question.q}
      class={`tale-ask ${picked ? 'checked' : ''}`}
      footerClass="lause-foot"
      footer={
        <div class={`actions ${verdictClass(ok)}`}>
          <Verdict state={ok} text={ok ? 'Oikein!' : 'Ei ihan.'} note={
              ok === false && (
                <>
                  Oikea vastaus: <b>{question.right}</b>
                </>
              )
            } onNext={() => onNext(!!ok)}>
            {ok === false && <Evidence story={story} line={story.lines[question.line]} />}
          </Verdict>
        </div>
      }
    >
      <div class="tale-thumb">
        <Cover story={story} still />
      </div>
      <div class="options lause-options">
        {question.options.map((o) => {
          const good = picked !== null && o === question.right
          const bad = picked === o && !good
          return (
            <button key={o} type="button" disabled={picked !== null} class={picked === null ? '' : good ? 'right' : bad ? 'wrong' : 'dim'} onClick={() => setPicked(o)}>
              {o}
              {(good || bad) && (
                <span class="badge">
                  <Icon name={good ? 'check' : 'close'} size={16} />
                  <span class="sr">{good ? 'oikea vastaus' : 'vastauksesi'}</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Frame>
  )
}

/* ---------- Lopetus ---------- */

interface EndProps {
  story: Story
  right: number
  before: number
  /** Kirjattiinko tarina nyt (kerran päivässä)? */
  fresh: boolean
  onClose: () => void
  onOpen: (x: Story) => void
  onRole: () => void
}

function End({ story, right, before, fresh, onClose, onOpen, onRole }: EndProps) {
  const s = getState()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const total = story.questions.length
  const next = nextStory(s)
  const open = next && isOpen(s, next) ? next : null
  const missing = next && !open ? missingWords(s, next).length : 0
  const full = (dayLog(s, Date.now()).drills?.story ?? 0) > STORIES_PER_DAY
  const talk = story.kind === 'dialogue'
  return (
    <div class="session summary lause lause-result tarina">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Tarina luettu
        </h1>
        <Finish />
        <Bubble zh={right === total ? '太好了!' : '很好!'}>{right === total ? 'Ymmärsit koko tarinan, rivien välitkin!' : 'Luit kokonaisen tarinan kiinaksi. Toisella lukukerralla huomaat lisää.'}</Bubble>
        <div class="counts card">
          <div>
            <b>
              {right}/{total}
            </b>{' '}
            kysymystä oikein
          </div>
          <div>
            <b>{finishedCount(s)}</b> {finishedCount(s) === 1 ? 'luettu tarina' : 'luettua tarinaa'}
          </div>
        </div>
        <Gain before={before} />
        {!fresh ? (
          <p class="note">Tämä tarina on jo kirjattu tälle päivälle.</p>
        ) : (
          full && <p class="note">Päivän pisteet tarinoista ovat täynnä. Lukea saa silti aina.</p>
        )}
        {next && (
          <button type="button" class="shelf-next" onClick={() => (open ? onOpen(open) : onClose())}>
            <span class={`shelf-pic ${open ? '' : 'far'}`}>
              <Cover story={next} still />
            </span>
            <span>
              <em>{open ? 'Seuraava tarina' : 'Luvassa pian'}</em>
              <b>{next.fi}</b>
              <small>{open ? next.intro : `Aukeaa, kun aloitat vielä ${count(missing, 'sanan', 'sanaa')}.`}</small>
            </span>
            <Icon name={open ? 'chevron' : 'lock'} size={20} />
          </button>
        )}
        {saveFailed && (
          <p class="alert" role="alert">
            Edistymistä ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.
          </p>
        )}
      </div>
      <footer class="actions">
        {talk && (
          <button type="button" class="secondary" onClick={onRole}>
            Ota rooli
          </button>
        )}
        <button type="button" class="primary" onClick={onClose}>
          Valmis
        </button>
      </footer>
    </div>
  )
}

/* ---------- Ota rooli ---------- */

type Mode = 'read' | 'recall'
type RoleView = { kind: 'pick' } | { kind: 'play'; who: Who; mode: Mode; quiet: boolean } | { kind: 'done'; who: Who; marks: Array<Mark | null> }

function Role({ onDone, ...props }: PhaseProps & { onDone: () => void }) {
  const { story } = props
  const roles = rolesOf(story)
  const [who, setWho] = useState<Who>(roles.includes('aino') ? 'aino' : roles.find((r) => r !== 'tuan')!)
  const [mode, setMode] = useState<Mode>('read')
  const [view, setView] = useState<RoleView>({ kind: 'pick' })
  const take = useRef(0)
  useEffect(() => {
    void prepareListener()
    return () => {
      stopSpeaking()
      leaveMic()
    }
  }, [])

  const begin = (as: Who, quiet: boolean) => {
    unlockSpeech()
    take.current++
    setWho(as)
    setView({ kind: 'play', who: as, mode, quiet })
  }

  if (view.kind === 'play') return <Scene key={take.current} {...props} who={view.who} mode={view.mode} silent={view.quiet} onEnd={(marks) => setView({ kind: 'done', who: view.who, marks })} />
  if (view.kind === 'done') {
    const said = view.marks.filter((m) => m !== null)
    const ok = said.filter((m) => m !== 'off').length
    const other = roles.find((r) => r !== view.who)!
    return (
      <div class="session summary lause lause-result tarina">
        <div class="stage">
          <h1 class="sr" tabIndex={-1}>
            Esitys päättyi
          </h1>
          <div class="tale-bow">
            <Face who={roles[0]} size={104} mood="happy" />
            <Face who={roles[1]} size={104} mood="happy" />
          </div>
          <Bubble zh="太好了!">{said.length ? 'Kävit kokonaisen keskustelun kiinaksi, ääneen!' : 'Kävit keskustelun läpi mielessäsi. Kokeile joskus ääneenkin!'}</Bubble>
          {said.length > 0 && (
            <div class="counts card">
              <div>
                <b>
                  {ok}/{said.length}
                </b>{' '}
                {said.length === 1 ? 'repliikki ymmärrettiin' : 'repliikkiä ymmärrettiin'}
              </div>
            </div>
          )}
          {said.length > 0 && <p class="note">Sanat tarkistettiin, tooneja ei. Tooneja voit hioa Puhu-harjoituksessa.</p>}
        </div>
        <footer class="actions">
          <button type="button" class="secondary" onClick={() => begin(other, view.marks.every((m) => m === null))}>
            Vaihda roolia
          </button>
          <button type="button" class="primary" onClick={onDone}>
            Valmis
          </button>
        </footer>
      </div>
    )
  }
  return (
    <div class="session lause tarina">
      <Top onClose={onDone} label="Takaisin" />
      <Frame
        title="Kumpi haluat olla?"
        class="tale-role"
        footer={
          <>
            <button type="button" class="secondary" onClick={() => begin(who, true)}>
              Ilman puhetta
            </button>
            <button type="button" class="primary" disabled={!canRecord()} onClick={() => begin(who, false)}>
              Aloita
            </button>
          </>
        }
      >
        <p class="note tale-center">Sovellus esittää toista hahmoa. Sinä sanot toisen repliikit.</p>
        <div class="tale-roles" role="radiogroup" aria-label="Rooli">
          {roles.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={r === who} class={r === who ? 'on' : ''} onClick={() => setWho(r)}>
              <Face who={r} size={104} mood={r === who ? 'happy' : 'calm'} />
              <b>{nameOf(r)}</b>
              {r === who && (
                <span class="badge">
                  <Icon name="check" size={16} />
                </span>
              )}
            </button>
          ))}
        </div>
        <div class="segmented" role="group" aria-label="Omat repliikit">
          <button type="button" aria-pressed={mode === 'read'} onClick={() => setMode('read')}>
            Luen ruudulta
            <small>kiina näkyy</small>
          </button>
          <button type="button" aria-pressed={mode === 'recall'} onClick={() => setMode('recall')}>
            Muistan itse
            <small>näen vain suomen</small>
          </button>
        </div>
        <ul class="tale-facts note">
          <li>
            <MicIcon size={20} />
            {canRecord() ? 'Mikrofoni on auki vain, kun puhut. Äänesi ei lähde puhelimesta.' : 'Tällä laitteella ei voi äänittää, mutta voit esittää roolin mielessäsi.'}
          </li>
          <li>
            <Icon name="check" size={20} />
            Sanat tarkistetaan, tooneja ei.
          </li>
        </ul>
      </Frame>
    </div>
  )
}

const PROBLEMS: Record<MicProblem | 'failed', string> = {
  failed: 'Tarkistus ei onnistunut. Kokeile vielä kerran.',
  silent: 'En kuullut mitään. Napauta ja sano repliikki reippaasti.',
  quiet: 'Kuulin sinut vain vaimeasti. Tuo puhelin lähemmäs.',
  noisy: 'Täällä on liian meluisaa. Kokeile hiljaisemmassa paikassa.',
  interrupted: 'Äänitys keskeytyi. Jatketaan, kun olet valmis.',
  busy: 'Mikrofoni ei vastaa. Sulje muut sitä käyttävät sovellukset.',
  denied: 'Mikrofoniin ei ole lupaa. Voit jatkaa ilman puhetta.',
  missing: 'Mikrofonia ei löytynyt. Voit jatkaa ilman puhetta.',
  unsupported: 'Tällä laitteella ei voi äänittää. Voit jatkaa ilman puhetta.',
}

const PRAISE = ['Hyvin sanottu!', 'Selvä kuin pläkki!', 'Juuri noin!']

/** Näin pitkään hyväksytty repliikki näkyy, ennen kuin keskustelu jatkuu itsestään. */
const MOVE_ON = 1100
/** iPhone tarvitsee hetken äänityksestä toistoon. */
const SWITCH = 650

type Turn = 'idle' | 'opening' | 'listening' | 'speaking' | 'checking'

interface SceneProps extends PhaseProps {
  who: Who
  mode: Mode
  silent: boolean
  onEnd: (marks: Array<Mark | null>) => void
}

function Scene({ story, pinyin, onPinyin, slow, onClose, who, mode, silent, onEnd }: SceneProps) {
  const [at, setAt] = useState(0)
  const [quiet, setQuiet] = useState(silent)
  const [turn, setTurn] = useState<Turn>('idle')
  const [problem, setProblem] = useState<MicProblem | 'failed' | null>(null)
  const [heard, setHeard] = useState<{ mark: Mark | null; text: string | null } | null>(null)
  const [peek, setPeek] = useState(false)
  const marks = useRef<Array<Mark | null>>([])
  const stage = useRef<HTMLDivElement>(null)
  const mic = useRef<HTMLButtonElement>(null)
  const abort = useRef<AbortController | undefined>(undefined)
  const finish = useRef<AbortController | undefined>(undefined)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const alive = useRef(true)
  const lines = useLines(story, slow)
  const listener = useListener()
  const line = story.lines[at]
  const mine = line.who === who

  useEffect(
    () => () => {
      alive.current = false
      clearTimeout(timer.current)
      abort.current?.abort()
      forgetOwn()
    },
    [],
  )

  const advance = () => {
    clearTimeout(timer.current)
    lines.stop()
    setHeard(null)
    setProblem(null)
    setPeek(false)
    setTurn('idle')
    if (at + 1 >= story.lines.length) onEnd(marks.current)
    else setAt(at + 1)
  }

  // Toisen hahmon repliikki soi itsestään, ja sitten on oppijan vuoro.
  const say = () => lines.play(at, { onEnd: () => (timer.current = setTimeout(advance, 350)) })
  useEffect(() => {
    if (!mine) say()
  }, [at])
  useLayoutEffect(() => reveal(stage.current, at), [at, heard, peek])

  const level = (v: number) => mic.current?.style.setProperty('--level', v.toFixed(2))

  const listen = async () => {
    if (turn === 'speaking' || turn === 'listening') return finish.current?.abort()
    if (turn !== 'idle') return
    unlockSpeech()
    clearTimeout(timer.current)
    lines.stop()
    setProblem(null)
    setHeard(null)
    setTurn('opening')
    abort.current = new AbortController()
    finish.current = new AbortController()
    try {
      const take = await record({
        signal: abort.current.signal,
        finish: finish.current.signal,
        limit: 12,
        onReady: () => alive.current && setTurn('listening'),
        onLevel: (v, speaking) => {
          level(v)
          if (speaking && alive.current) setTurn((t) => (t === 'listening' ? 'speaking' : t))
        },
      })
      if (!alive.current) return
      level(0)
      setTurn('checking')
      const pinyins = spokenLine(story, line)
      const analysis = await check(take.audio, [pinyins])
      if (!alive.current) return
      const id = plainSentence(line.zh)
      // Rivi arvioidaan kuin pitkä sana, mutta vain äänteet luetaan: toonit sulautuvat puheessa.
      const word = tokensOf(story, line.zh).find((t) => t.word)!.word!
      const j = judge({ id, hanzi: id.replace(/[，。？！、]/g, ''), fi: line.fi, pinyin: pinyins, word, sentence: false }, analysis)
      const mark = j.word
      marks.current[at] = mark
      setHeard({ mark, text: j.heard })
      setTurn('idle')
      // Onnistunut repliikki vie keskustelua eteenpäin kuin oikeassa jutustelussa.
      timer.current = mark === 'ok' ? setTimeout(advance, MOVE_ON) : setTimeout(() => lines.play(at), SWITCH)
    } catch (err) {
      if (!alive.current) return
      level(0)
      setTurn('idle')
      if (!(err instanceof MicError)) console.warn('Puheen tarkistus epäonnistui', err)
      setProblem(finish.current?.signal.aborted ? null : err instanceof MicError ? err.problem : 'failed')
    }
  }

  const skip = () => {
    marks.current[at] ??= null
    advance()
  }
  const said = heard?.mark === 'ok'
  const hidden = mine && mode === 'recall' && !peek && !heard
  const busy = turn !== 'idle'
  const status = !mine
    ? `${nameOf(line.who!)} puhuu`
    : turn === 'opening'
      ? 'Hetki, avaan mikrofonin…'
      : turn === 'listening'
        ? 'Puhu nyt!'
        : turn === 'speaking'
          ? 'Kuulen sinut!'
          : turn === 'checking'
            ? 'Kuuntelen…'
            : problem
              ? PROBLEMS[problem]
              : heard
                ? heard.mark === 'ok'
                  ? PRAISE[at % PRAISE.length]
                  : heard.mark === 'near'
                    ? 'Melkein! Kuuntele malli.'
                    : heard.mark === null
                      ? 'Sanoja ei voitu nyt tarkistaa. Vertaa itse malliin.'
                      : heard.text
                        ? `Kuulin: ”${heard.text}”. Kuuntele malli.`
                        : 'En saanut selvää. Kuuntele malli.'
                : quiet
                  ? 'Sano repliikki mielessäsi.'
                  : 'Sinun vuorosi!'

  return (
    <div class="session lause tarina playing speak">
      <Top onClose={onClose} label="Lopeta esitys">
        <Progress value={at} total={story.lines.length} label="Keskustelu" />
        <PinyinButton on={pinyin} onClick={onPinyin} />
      </Top>
      <div class="stage tale-read tale-scene" ref={stage}>
        <h1 class="sr">{story.fi}</h1>
        <ol class="rows">
          {story.lines.slice(0, at + 1).map((l, i) => {
            const own = l.who === who
            const now = i === at
            return (
              <li key={i} class={`row ${own ? 'right' : 'left'} ${now ? 'now' : ''}`} data-line={i} aria-current={now ? 'true' : undefined}>
                <span class="row-face">
                  <Face who={l.who!} size={40} mood={now ? 'happy' : 'calm'} />
                </span>
                <div class="row-body">
                  <span class="row-name">{own ? `Sinä (${nameOf(l.who!)})` : nameOf(l.who!)}</span>
                  {own && now && <p class="row-goal">{l.fi}</p>}
                  {now && hidden ? (
                    <button type="button" class="link row-peek" onClick={() => setPeek(true)}>
                      Näytä kiinaksi
                    </button>
                  ) : (
                    <Words tokens={tokensOf(story, l.zh)} pinyin={pinyin} picked={null} />
                  )}
                  {own && !now && marks.current[i] && (
                    <span class={`row-mark ${marks.current[i]}`}>
                      <Icon name={marks.current[i] === 'off' ? 'close' : 'check'} size={13} />
                      <span class="sr">{marks.current[i] === 'off' ? 'ei ymmärretty' : 'ymmärretty'}</span>
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      </div>
      <footer class="actions tale-turn">
        <p role="status" class={`tale-status ${said ? 'ok' : ''}`}>
          {said && <Icon name="check" size={20} />}
          {status}
        </p>
        <div class="tale-turn-row">
          {!mine ? (
            <span class="tale-wait">
              {lines.at === null ? (
                <button type="button" class="secondary" onClick={say}>
                  Jatka kuuntelua
                </button>
              ) : (
                <span class="eq big" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )}
            </span>
          ) : quiet ? (
            <>
              <button type="button" class="secondary" onClick={() => (setPeek(true), unlockSpeech(), lines.play(at))}>
                Kuuntele malli
              </button>
              <button type="button" class="primary" onClick={skip}>
                Jatka
              </button>
            </>
          ) : heard && !said ? (
            <>
              <button type="button" class="secondary" onClick={skip}>
                Jatka
              </button>
              <button type="button" class="primary" onClick={() => void listen()}>
                <MicIcon size={22} /> Uudelleen
              </button>
            </>
          ) : (
            <>
              <button type="button" class="link" disabled={busy || said} onClick={() => (setPeek(true), unlockSpeech(), lines.play(at))}>
                Malli
              </button>
              <button
                type="button"
                class={`mic ${said ? 'done' : turn}`}
                ref={mic}
                onClick={() => void listen()}
                disabled={said}
                aria-disabled={turn === 'opening' || turn === 'checking'}
                aria-label={turn === 'listening' || turn === 'speaking' ? 'Lopeta äänitys' : 'Sano repliikki'}
              >
                <i class="mic-level" />
                {said ? (
                  <Icon name="check" size={38} />
                ) : turn === 'checking' || turn === 'opening' ? (
                  <span class="mic-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : turn === 'listening' || turn === 'speaking' ? (
                  <span class="mic-stop" />
                ) : (
                  <MicIcon size={38} />
                )}
              </button>
              <button type="button" class="link" disabled={busy || said} onClick={() => (setProblem(null), setQuiet(true))}>
                En voi puhua
              </button>
            </>
          )}
        </div>
        {listener.kind === 'loading' && mine && !quiet && <p class="sr">Kuuntelijaa ladataan</p>}
      </footer>
    </div>
  )
}
