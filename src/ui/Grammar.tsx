import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { STRUCTURES, type Item, type Structure } from '../content/grammar'
import { UNITS } from '../content/vocab'
import {
  answerOf,
  canMix,
  checkTurn,
  freshStructure,
  gapView,
  glosses,
  isOpen,
  isSpoken,
  lineOf,
  mastery,
  masteredCount,
  MIX_MIN,
  MIX_ROUND,
  missingFor,
  mixRound,
  nextLocked,
  openStructures,
  pinyinOf,
  readingOf,
  recordItem,
  repairOf,
  structureRound,
  tilesOf,
  type Gloss,
  type Mastery,
  type Step,
} from '../lib/grammar'
import { plainSentence } from '../lib/pinyin'
import { DRILLS_PER_DAY } from '../lib/practice'
import { totalPoints } from '../lib/progress'
import { hasRecording } from '../lib/recordings'
import { isPunct, type Check } from '../lib/sentences'
import { speak, stopSpeaking, unlockSpeech, useVoices } from '../lib/speech'
import { dayLog, shuffle } from '../lib/srs'
import { getState, saveFailed, update, useStore } from '../lib/store'
import { Bubble, Icon, Listen, ListenWord, Meaning, Mixed, Panda, Pinyin } from './bits'
import { Gain } from './Rewards'
import { Finish, Frame, Verdict, verdictClass } from './Session'
import { Sheet } from './Sheet'
import './grammar.css'

/* ---------- Ääni ja pinyin ---------- */

/** Kuuluuko lause äänitteenä? Puhelimen ääntä ei käytetä rakenteissa lainkaan. */
const audible = (zh: string) => isSpoken(lineOf(zh)) && hasRecording(lineOf(zh).key)
const say = (zh: string) => void (audible(zh) && speak(plainSentence(zh), { recording: lineOf(zh).key }))

/** Kuuntelunappi oikealle lauseelle. Jos äänitettä ei ole, nappiakaan ei ole. */
const Hear = ({ zh, label = 'Kuuntele lause' }: { zh: string; label?: string }) => (audible(zh) ? <Listen text={plainSentence(zh)} label={label} onPlay={() => say(zh)} /> : null)

// Sama asetus kuin Lauseissa ja Tarinoissa.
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
      // Valinta on voimassa tämän käynnin.
    }
  }
  return [on, toggle]
}

const PinyinButton = ({ on, onClick }: { on: boolean; onClick: () => void }) => (
  <button type="button" class="lause-pinyin" aria-pressed={on} aria-label="Näytä pinyin" onClick={onClick}>
    pīn
  </button>
)

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/* ---------- Hallinnan merkki ---------- */

const MASTERY_TEXT: Record<Mastery, string> = { 0: 'Uusi', 1: 'Aloitettu', 2: 'Sujuu', 3: 'Hallussa' }

/** Bambu, joka kasvaa nivelen kerrallaan. Täysikasvuisella on lehdet. */
const Bamboo = ({ level, size = 36 }: { level: Mastery; size?: number }) => (
  <svg class="rak-bamboo" width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <rect key={i} class={i < level ? 'on' : ''} x="14" y={24.5 - i * 10.5} width="8" height="9" rx="2.5" />
    ))}
    {level === 3 && <path class="leaf" d="M22 8q5-7 12-5q-3 8-12 5zM14 15Q8 9 2 12q4 7 12 3z" />}
  </svg>
)

/* ---------- Kulku ---------- */

type View =
  | { kind: 'list' }
  | { kind: 'page'; structure: Structure }
  /** structure puuttuu, kun rakenteet ovat sekaisin */
  | { kind: 'play'; structure?: Structure; steps: Step[] }
  | { kind: 'result'; structure?: Structure; result: Result }

interface Result {
  right: number
  total: number
  missed: Step[]
  before: number
  /** Bambun koko ennen kierrosta */
  was: Mastery
}

/** Rakenteet: lista, sivut ja harjoitukset. unit rajaa listan yhteen teemaan. */
export function Grammar({ unit, onExit }: { unit?: number; onExit: () => void }) {
  const [scope, setScope] = useState(unit)
  const [view, setView] = useState<View>({ kind: 'list' })
  const [pinyin, togglePinyin] = usePinyin()
  const round = useRef(0)
  const scroll = useRef(0)

  useEffect(() => window.scrollTo(0, 0), [])
  useEffect(() => stopSpeaking, [])

  const list = () => {
    stopSpeaking()
    setView({ kind: 'list' })
  }
  const open = (structure: Structure) => {
    stopSpeaking()
    setView({ kind: 'page', structure })
  }
  /** Kutsutaan suoraan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const play = (structure?: Structure) => {
    unlockSpeech()
    round.current++
    const s = getState()
    setView({ kind: 'play', structure, steps: structure ? structureRound(s, structure) : mixRound(s, Date.now()) })
  }

  switch (view.kind) {
    case 'page':
      return <Page key={view.structure.id} structure={view.structure} onBack={list} onPlay={() => play(view.structure)} />
    case 'play':
      return (
        <Round
          key={round.current}
          first={view.steps}
          structure={view.structure}
          pinyin={pinyin}
          onPinyin={togglePinyin}
          onExit={view.structure ? () => open(view.structure!) : list}
          onEnd={(result) => setView({ kind: 'result', structure: view.structure, result })}
        />
      )
    case 'result':
      return <Outcome structure={view.structure} result={view.result} onOpen={open} onAgain={() => play(view.structure)} onExit={list} />
    default:
      return <List unit={scope} scroll={scroll} onAll={() => setScope(undefined)} onOpen={open} onMix={() => play()} onExit={onExit} />
  }
}

const Top = ({ back = false, onClose, label, children }: { back?: boolean; onClose: () => void; label: string; children?: ComponentChildren }) => (
  <header>
    <button type="button" class={`close ${back ? 'rak-back' : ''}`} onClick={onClose} aria-label={label}>
      <Icon name={back ? 'chevron' : 'close'} size={22} />
    </button>
    {children}
  </header>
)

/* ---------- Lista ---------- */

interface ListProps {
  unit?: number
  scroll: { current: number }
  onAll: () => void
  onOpen: (x: Structure) => void
  onMix: () => void
  onExit: () => void
}

function List({ unit, scroll, onAll, onOpen, onMix, onExit }: ListProps) {
  const s = useStore()
  const stage = useRef<HTMLDivElement>(null)
  const [locked, setLocked] = useState<Structure | null>(null)
  const { done, fresh, next, mix, count } = useMemo(
    () => ({ done: masteredCount(s), fresh: freshStructure(s), next: nextLocked(s), mix: canMix(s), count: openStructures(s).length }),
    [s],
  )
  useLayoutEffect(() => {
    if (stage.current) stage.current.scrollTop = scroll.current
  }, [])
  const open = (x: Structure) => {
    if (!isOpen(s, x)) return setLocked(x)
    scroll.current = stage.current?.scrollTop ?? 0
    onOpen(x)
  }
  const shown = STRUCTURES.filter((x) => unit === undefined || x.unit === unit)
  const units = [...new Set(shown.map((x) => x.unit))]

  return (
    <div class="session lause rakenne">
      <Top onClose={onExit} label="Sulje Rakenteet">
        <h1 class="rak-h1">Rakenteet</h1>
        <span class="rak-count">
          {done}/{STRUCTURES.length} hallussa
        </span>
      </Top>
      <div class="stage rak-list" ref={stage}>
        {unit === undefined && (
          <>
            {fresh ? (
              <button type="button" class="rak-next" onClick={() => open(fresh)}>
                <span>
                  <em>{count > 1 ? 'Seuraava uusi rakenne' : 'Aloita tästä'}</em>
                  <b>{fresh.title}</b>
                  <small>
                    <Mixed text={fresh.what} />
                  </small>
                </span>
                <Icon name="chevron" size={20} />
              </button>
            ) : (
              next && (
                <div class="rak-wait">
                  <Panda mood="calm" size={64} />
                  <Bubble>
                    Seuraava rakenne, {next.title.toLowerCase()}, aukeaa {missingFor(s, next).length} uuden sanan päästä. Sanoja tulee lisää, kun harjoittelet.
                  </Bubble>
                </div>
              )
            )}
            <button type="button" class="rak-mix" disabled={!mix} onClick={onMix}>
              <MixArt />
              <span>
                <b>Sekoita</b>
                <small>{mix ? `${MIX_ROUND} tehtävää avoimista rakenteista vuorotellen. Heikoimmat tulevat useimmin.` : `Aukeaa, kun avoimia rakenteita on ${MIX_MIN}. Nyt niitä on ${count}.`}</small>
              </span>
              {!mix && <Icon name="lock" size={18} />}
            </button>
          </>
        )}
        {units.map((u) => (
          <section key={u} aria-labelledby={`rak-u${u}`}>
            <h2 id={`rak-u${u}`}>
              <span aria-hidden="true">{UNITS[u].emoji}</span> {UNITS[u].title}
            </h2>
            <ul class="card rak-rows">
              {shown
                .filter((x) => x.unit === u)
                .map((x) => {
                  const ready = isOpen(s, x)
                  const level = mastery(s, x)
                  const missing = ready ? 0 : missingFor(s, x).length
                  return (
                    <li key={x.id}>
                      <button type="button" class={ready ? '' : 'locked'} aria-haspopup={ready ? undefined : 'dialog'} onClick={() => open(x)}>
                        {ready ? (
                          <Bamboo level={level} />
                        ) : (
                          <span class="rak-lock">
                            <Icon name="lock" size={17} />
                          </span>
                        )}
                        <span class="rak-name">
                          <b>{x.title}</b>
                          <span lang="zh-CN">{x.sign.replace(/verbi|paikka|kuka/g, '…')}</span>
                        </span>
                        <small class={`rak-state m${ready ? level : 'x'}`}>{ready ? MASTERY_TEXT[level] : `vielä ${words(missing)}`}</small>
                      </button>
                    </li>
                  )
                })}
            </ul>
          </section>
        ))}
        {unit !== undefined && (
          <button type="button" class="secondary rak-all" onClick={onAll}>
            Kaikki rakenteet
          </button>
        )}
        <p class="note rak-legend">
          Bambu kasvaa nivelen kerrallaan: <b>aloitettu</b>, <b>sujuu</b> (viisi eri tehtävää oikein) ja <b>hallussa</b> (viisi tehtävää oikein kahtena eri päivänä). Kasvanut bambu ei kutistu.
        </p>
      </div>
      {locked && <Locked structure={locked} onClose={() => setLocked(null)} />}
    </div>
  )
}

const words = (n: number) => `${n} ${n === 1 ? 'sana' : 'sanaa'}`

/** Mitä rakenteen avaaminen vielä vaatii. */
function Locked({ structure, onClose }: { structure: Structure; onClose: () => void }) {
  const s = useStore()
  const missing = missingFor(s, structure)
  const SHOWN = 12
  return (
    <Sheet title={structure.title} onClose={onClose}>
      <p>
        <Mixed text={structure.what} />
      </p>
      <p>
        <b>Aukeaa, kun olet aloittanut vielä {missing.length === 1 ? 'tämän sanan' : 'nämä sanat'}.</b> Ne tulevat vuorollaan päivän harjoituksessa.
      </p>
      <ul class="taste">
        {missing.slice(0, SHOWN).map((w) => (
          <li key={w.id}>
            <span lang="zh-CN">{w.hanzi}</span> {w.fi.replace(/^\((.+)\)$/, '$1').replace(/ \([^)]*\)$/, '')}
          </li>
        ))}
      </ul>
      {missing.length > SHOWN && <p class="note">Ja niiden jälkeen vielä {words(missing.length - SHOWN)}.</p>}
    </Sheet>
  )
}

const MixArt = () => (
  <span class="rak-mix-art" aria-hidden="true">
    <svg viewBox="0 0 32 32" width="32" height="32">
      <path d="M4 10h5c6 0 8 12 14 12h4M4 22h5c2.4 0 4.100-1.900 5.600-4.300M17.600 14.200C19 11.800 20.700 10 23 10h4" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
      <path d="M24 5.500l5 4.500-5 4.500M24 17.500l5 4.500-5 4.500" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    </svg>
  </span>
)

/* ---------- Sivu ---------- */

interface Picked {
  /** Lause ja sanan kohta siinä */
  at: string
  gloss: Gloss
}

function Page({ structure: x, onBack, onPlay }: { structure: Structure; onBack: () => void; onPlay: () => void }) {
  const s = useStore()
  useVoices()
  const [picked, setPicked] = useState<Picked | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const level = mastery(s, x)
  const pick = (zh: string) => (i: number) => {
    const at = `${zh}#${i}`
    if (picked?.at === at) return setPicked(null)
    const gloss = glosses(zh)[i]
    setPicked({ at, gloss })
    unlockSpeech()
    if (hasRecording(gloss.text)) speak(gloss.text)
  }
  const on = (zh: string) => (picked?.at.startsWith(`${zh}#`) ? Number(picked.at.split('#')[1]) : null)

  return (
    <div class="session lause rakenne">
      <Top back onClose={onBack} label="Takaisin rakenteisiin">
        <span class="rak-where">
          <span aria-hidden="true">{UNITS[x.unit].emoji}</span> {UNITS[x.unit].title}
        </span>
        <span class={`rak-state m${level}`}>
          <Bamboo level={level} size={28} /> {MASTERY_TEXT[level]}
        </span>
      </Top>
      <div class="stage rak-page">
        <h1 class="rak-title" ref={heading} tabIndex={-1}>
          {x.title}
        </h1>
        <p class="rak-what">
          <Mixed text={x.what} />
        </p>

        <Pattern structure={x} picked={on(x.model)} onPick={pick(x.model)} />

        <section class="card rak-examples">
          <h2>Näin sitä käytetään</h2>
          <p class="note">Napauta sanaa, niin näet sen merkityksen.</p>
          <ul>
            {x.examples.map((zh) => (
              <li key={zh}>
                <Hear zh={zh} />
                <div>
                  <WordLine zh={zh} picked={on(zh)} onPick={pick(zh)} />
                  <p>{lineOf(zh).fi}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section class="card rak-slip">
          <h2>Tavallinen kompastus</h2>
          <div class="rak-bad">
            <span class="rak-mark">
              <Icon name="close" size={18} />
            </span>
            <div>
              <h3>Näin ei sanota</h3>
              <p class="zh" lang="zh-CN">
                {plainSentence(x.slip.bad)}
              </p>
            </div>
          </div>
          <div class="rak-good">
            <span class="rak-mark">
              <Icon name="check" size={18} />
            </span>
            <div>
              <h3>Vaan näin</h3>
              <p class="zh" lang="zh-CN">
                {plainSentence(x.slip.right)}
              </p>
              <p class="ex-py" lang="zh-Latn">
                {readingOf(x.slip.right)}
              </p>
              <p>{lineOf(x.slip.right).fi}</p>
            </div>
            <Hear zh={x.slip.right} />
          </div>
          <p>
            <Mixed text={x.slip.why} />
          </p>
        </section>

        <section class="rak-note">
          <h2>Hyvä tietää</h2>
          <p>
            <Mixed text={x.note} />
          </p>
        </section>

        {x.fun && (
          <div class="rak-fun">
            <Panda mood="happy" size={72} />
            <div class="bubble">
              <p>
                <Mixed text={x.fun} />
              </p>
            </div>
          </div>
        )}
      </div>
      <footer class="actions">
        <button type="button" class="primary" onClick={onPlay}>
          {level ? 'Harjoittele uudelleen' : 'Harjoittele'}
        </button>
      </footer>
      <div role="status" class="rak-card-room">
        {picked && <WordCard key={picked.at} gloss={picked.gloss} onClose={() => setPicked(null)} />}
      </div>
    </div>
  )
}

/** Lauseen sanat pinyinin kanssa, kukin napautettavana. Välimerkki pysyy edellisen sanan perässä. */
function WordLine({ zh, picked, onPick, place }: { zh: string; picked: number | null; onPick: (i: number) => void; place?: (i: number) => (el: HTMLElement | null) => void }) {
  const groups: Array<{ i: number; g: Gloss; after: string }> = []
  glosses(zh).forEach((g, i) => (g.punct ? (groups[groups.length - 1].after += g.text) : groups.push({ i, g, after: '' })))
  return (
    <p class="rak-line" lang="zh-CN">
      {groups.map(({ i, g, after }) => (
        <span key={i} class="rak-wd">
          <button type="button" ref={place?.(i)} class={picked === i ? 'on' : ''} aria-pressed={picked === i} aria-label={g.text} onClick={() => onPick(i)}>
            <Pinyin text={g.pinyin} />
            <span class="zh">{g.text}</span>
          </button>
          {after && <span class="punct">{after}</span>}
        </span>
      ))}
    </p>
  )
}

/** Sanan merkitys alareunassa. Peittää napin hetkeksi, joten sivu ei liiku. */
function WordCard({ gloss, onClose }: { gloss: Gloss; onClose: () => void }) {
  return (
    <section class="rak-card" aria-label="Sana">
      <strong lang="zh-CN">{gloss.text}</strong>
      <div>
        <Pinyin text={gloss.word?.pinyin ?? gloss.pinyin} contours />
        <p>
          <Meaning text={gloss.fi} />
        </p>
      </div>
      <div class="rak-card-tools">
        {gloss.word ? <ListenWord word={gloss.word} /> : hasRecording(gloss.text) && <Listen text={gloss.text} />}
        <button type="button" class="link" onClick={onClose}>
          Sulje
        </button>
      </div>
    </section>
  )
}

/** Kaava: oikea lause hajoaa palikoiksi, jotka siirtyvät omille paikoilleen. Nimi palikan päällä kertoo sen tehtävän. */
function Pattern({ structure: x, picked, onPick }: { structure: Structure; picked: number | null; onPick: (i: number) => void }) {
  const from = useRef(new Map<number, HTMLElement>())
  const to = useRef(new Map<number, HTMLElement>())
  const [runs, setRuns] = useState(0)
  // Monesko lauseen osa on kunkin palikan ensimmäinen sana?
  const starts = useMemo(() => {
    const parts = x.model.split(' ')
    let at = 0
    return x.blocks.map((b) => {
      while (isPunct(parts[at])) at++
      const start = at
      at += b.zh.split(' ').length
      return start
    })
  }, [x])

  useLayoutEffect(() => {
    if (calm()) return
    const moves = x.blocks.flatMap((_, i) => {
      const [a, el] = [from.current.get(starts[i])?.getBoundingClientRect(), to.current.get(i)]
      if (!a || !el?.animate) return []
      const b = el.getBoundingClientRect()
      const away = `translate(${a.x - b.x}px, ${a.bottom - 40 - b.y}px) rotate(${i % 2 ? 5 : -5}deg)`
      return [
        el.animate([{ transform: away, opacity: 0 }, { transform: away, opacity: 1, offset: 0.15 }, { transform: 'none', opacity: 1 }], {
          duration: 480,
          delay: 250 + i * 190,
          fill: 'backwards',
          easing: 'cubic-bezier(0.3, 1.2, 0.5, 1)',
        }),
      ]
    })
    return () => moves.forEach((m) => m.cancel())
  }, [runs])

  const keep = (map: { current: Map<number, HTMLElement> }, i: number) => (el: HTMLElement | null) => void (el ? map.current.set(i, el) : map.current.delete(i))

  return (
    <section class="card rak-pattern" aria-label="Kaava">
      <div class="rak-model">
        <Hear zh={x.model} />
        <div>
          <WordLine zh={x.model} picked={picked} onPick={onPick} place={(i) => keep(from, i)} />
          <p>{lineOf(x.model).fi}</p>
        </div>
      </div>
      <ol class="rak-blocks">
        {x.blocks.map((b, i) => (
          <li key={i} class={b.role}>
            <small>{b.label}</small>
            <span class="rak-slot">
              <span class="rak-block" lang="zh-CN" ref={keep(to, i)}>
                {b.zh.replace(/ /g, '')}
              </span>
            </span>
            <span class="rak-fi">{b.fi}</span>
          </li>
        ))}
      </ol>
      <button type="button" class="link rak-again" onClick={() => setRuns(runs + 1)}>
        Kokoa uudelleen
      </button>
    </section>
  )
}

/* ---------- Kierros ---------- */

interface RoundProps {
  first: Step[]
  structure?: Structure
  pinyin: boolean
  onPinyin: () => void
  onExit: () => void
  onEnd: (r: Result) => void
}

/** Ensimmäisellä kerralla väärin mennyt tehtävä palaa lopuksi kerran. */
type Turn = Step & { retry?: boolean }

function Round({ first, structure, pinyin, onPinyin, onExit, onEnd }: RoundProps) {
  const [turns, setTurns] = useState<Turn[]>(first)
  const [at, setAt] = useState(0)
  const [{ before, was }] = useState(() => ({ before: totalPoints(getState()), was: structure ? mastery(getState(), structure) : (0 as Mastery) }))
  const missed = useRef<Step[]>([])
  const done = useRef(false)
  const turn = turns[at]

  /** Kirjaa tehtävän kerran, heti vastatessa: keskeytetystäkin kierroksesta jää kaikki tehty talteen. */
  const answered = (ok: boolean) => {
    if (done.current) return
    done.current = true
    // Ääni lähtee suoraan napautuksesta.
    say(answerOf(turn.item))
    if (turn.retry) return
    update((s) => recordItem(s, turn.structure, turn.index, ok, Date.now()))
    if (ok) return
    missed.current.push(turn)
    setTurns((all) => [...all, { ...turn, retry: true }])
  }

  const next = () => {
    stopSpeaking()
    done.current = false
    if (at + 1 < turns.length) return setAt(at + 1)
    onEnd({ right: first.length - missed.current.length, total: first.length, missed: missed.current, before, was })
  }

  const shared = { turn, pinyin, mixed: !structure, onAnswer: answered, onNext: next }
  const { item } = turn
  return (
    <div class="session lause rakenne playing">
      <Top onClose={onExit} label="Lopeta harjoitus">
        <div class="bar" role="progressbar" aria-label="Edistyminen" aria-valuemin={0} aria-valuemax={turns.length} aria-valuenow={at}>
          <i style={{ width: `${(at / turns.length) * 100}%` }} />
        </div>
        <PinyinButton on={pinyin} onClick={onPinyin} />
      </Top>
      {item.kind === 'pick' && <Pick key={at} {...shared} item={item} />}
      {item.kind === 'mean' && <Mean key={at} {...shared} item={item} />}
      {item.kind === 'gap' && <Gap key={at} {...shared} item={item} />}
      {item.kind === 'fix' && <Fix key={at} {...shared} item={item} />}
      {item.kind === 'turn' && <Build key={at} {...shared} item={item} />}
    </div>
  )
}

interface TaskProps<K extends Item['kind']> {
  item: Item & { kind: K }
  turn: Turn
  pinyin: boolean
  mixed: boolean
  onAnswer: (ok: boolean) => void
  onNext: () => void
}

interface ShellProps {
  title: string
  turn: Turn
  mixed: boolean
  /** null = ei vielä vastattu */
  state: boolean | null
  /** Miksi vastaus oli väärä */
  why: string
  onSkip: () => void
  onNext: () => void
  /** Napit ennen vastausta En tiedä -napin jälkeen */
  actions?: ComponentChildren
  children: ComponentChildren
  skipped: boolean
  note?: ComponentChildren
}

/** Tehtävän kehys: otsikko, sisältö ja palaute, jossa on sääntö ja oikea lause äänineen. */
function Shell({ title, turn, mixed, state, why, onSkip, onNext, actions, children, skipped, note }: ShellProps) {
  const zh = answerOf(turn.item)
  const top = useRef<HTMLSpanElement>(null)
  // Palaute vie matalalta näytöltä tilaa: tuodaan oikea kohta näkyviin.
  useEffect(() => {
    if (state === null) return
    top.current?.closest('.stage')?.querySelector('.right, .good')?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
  }, [state])
  return (
    <Frame
      title={turn.retry ? `Vielä kerran: ${title[0].toLowerCase()}${title.slice(1)}` : title}
      class="rak-task"
      footerClass={state === null ? '' : verdictClass(state)}
      footer={
        state === null ? (
          <>
            <button type="button" class="secondary" onClick={onSkip}>
              En tiedä
            </button>
            {actions}
          </>
        ) : (
          <Verdict
            state={state}
            text={state ? (turn.retry ? 'Nyt se meni oikein!' : 'Oikein!') : skipped ? 'Ei hätää, näin se menee.' : 'Ei ihan.'}
            note={state ? note : <Mixed text={why} />}
            onNext={onNext}
          >
            <div class="lause-solution">
              <Hear zh={zh} label="Kuuntele oikea lause" />
              <div>
                <p class="ex-zh" lang="zh-CN">
                  {plainSentence(zh)}
                </p>
                <p class="ex-py" lang="zh-Latn">
                  {readingOf(zh)}
                </p>
                <p>{lineOf(zh).fi}</p>
              </div>
            </div>
          </Verdict>
        )
      }
    >
      <span ref={top} hidden />
      {mixed && (
        <p class="rak-topic">
          {/* Sekaisin harjoitellessa rakenne paljastuu vasta vastauksen jälkeen: sen tunnistaminen on osa tehtävää. */}
          {state === null ? 'Mikä rakenne tähän sopii?' : turn.structure.title}
        </p>
      )}
      {children}
    </Frame>
  )
}

/** Panda kertoo tilanteen tai suomennoksen. */
const Prompt = ({ text, label, state }: { text: string; label?: string; state: boolean | null }) => (
  <div class="lause-prompt">
    <Panda mood={state === null ? 'calm' : state ? 'happy' : 'oops'} size={64} />
    <div class="bubble">
      {label && <small>{label}</small>}
      <span class={text.length > 34 ? 'long' : ''}>
        <Mixed text={text} />
      </span>
    </div>
  </div>
)

const Badge = ({ right }: { right: boolean }) => (
  <span class="badge">
    <Icon name={right ? 'check' : 'close'} size={16} />
    <span class="sr">{right ? 'oikea vastaus' : 'vastauksesi'}</span>
  </span>
)

const reason = (item: Item, x: Structure) => item.why ?? x.rule

function Pick({ item, turn, pinyin, onAnswer, ...rest }: TaskProps<'pick'>) {
  const [options] = useState(() => shuffle([item.right, ...item.wrong.map(([zh]) => zh)]))
  const [picked, setPicked] = useState<string | null>(null)
  const state = picked === null ? null : picked === item.right
  const answer = (zh: string) => {
    setPicked(zh)
    onAnswer(zh === item.right)
  }
  const wrong = item.wrong.find(([zh]) => zh === picked)
  return (
    <Shell {...rest} title="Mikä sopii tilanteeseen?" turn={turn} state={state} skipped={picked === ''} why={wrong?.[1] ?? reason(item, turn.structure)} onSkip={() => answer('')}>
      <Prompt text={item.ask} state={state} />
      <div class="options lause-options">
        {options.map((zh) => {
          const right = picked !== null && zh === item.right
          const mine = picked === zh && !right
          return (
            <button key={zh} type="button" disabled={picked !== null} class={picked === null ? '' : right ? 'right' : mine ? 'wrong' : 'dim'} onClick={() => answer(zh)}>
              <span class="rak-opt" lang="zh-CN">
                {plainSentence(zh)}
              </span>
              {pinyin && (
                <span class="rak-py" lang="zh-Latn">
                  {readingOf(zh)}
                </span>
              )}
              {(right || mine) && <Badge right={right} />}
            </button>
          )
        })}
      </div>
    </Shell>
  )
}

function Mean({ item, turn, pinyin, onAnswer, ...rest }: TaskProps<'mean'>) {
  const [options] = useState(() => shuffle([item.right, item.wrong]))
  const [picked, setPicked] = useState<string | null>(null)
  const state = picked === null ? null : picked === item.right
  useEffect(() => say(item.zh), [])
  const answer = (fi: string) => {
    setPicked(fi)
    onAnswer(fi === item.right)
  }
  return (
    <Shell {...rest} title="Kumpi merkitys on oikea?" turn={turn} state={state} skipped={picked === ''} why={reason(item, turn.structure)} onSkip={() => answer('')}>
      <div class="card lause-card rak-says">
        <Hear zh={item.zh} />
        <Pieces zh={item.zh} pinyin={pinyin || picked !== null} />
      </div>
      <div class="options lause-options">
        {options.map((fi) => {
          const right = picked !== null && fi === item.right
          const mine = picked === fi && !right
          return (
            <button key={fi} type="button" disabled={picked !== null} class={picked === null ? '' : right ? 'right' : mine ? 'wrong' : 'dim'} onClick={() => answer(fi)}>
              {fi}
              {(right || mine) && <Badge right={right} />}
            </button>
          )
        })}
      </div>
    </Shell>
  )
}

/** Lause pinyineineen ilman nappeja. */
const Pieces = ({ zh, pinyin }: { zh: string; pinyin: boolean }) => (
  <p class={`lause-ruby ${pinyin ? '' : 'nopin'}`}>
    {glosses(zh).map((g, i) =>
      g.punct ? (
        <span key={i} class="punct" lang="zh-CN">
          {g.text}
        </span>
      ) : (
        <span key={i} class="w">
          <span class="py" aria-hidden={!pinyin}>
            <Pinyin text={g.pinyin} />
          </span>
          <span class="zh" lang="zh-CN">
            {g.text}
          </span>
        </span>
      ),
    )}
  </p>
)

const Piece = ({ text, pinyin, class: cls = '' }: { text: string; pinyin: boolean; class?: string }) => (
  <span class={`piece ${pinyin ? '' : 'nopin'} ${cls}`}>
    {pinyin && <Pinyin text={pinyinOf(text)!} />}
    <span class="zh" lang="zh-CN">
      {text}
    </span>
  </span>
)

/** Sanat ja niitä seuraavat välimerkit yhdessä, jottei välimerkki jää yksin rivin alkuun. */
function clumps(parts: string[]): Array<{ i: number; after: number[] }> {
  const out: Array<{ i: number; after: number[] }> = []
  parts.forEach((t, i) => (isPunct(t) && out.length ? out[out.length - 1].after.push(i) : out.push({ i, after: [] })))
  return out
}

function Gap({ item, turn, pinyin, onAnswer, ...rest }: TaskProps<'gap'>) {
  const { parts, slots, right } = useMemo(() => gapView(item), [item])
  const [picked, setPicked] = useState<number | null>(null)
  const state = picked === null ? null : picked === right
  const answer = (slot: number) => {
    setPicked(slot)
    onAnswer(slot === right)
  }
  const place = (slot: number) => {
    if (!slots.includes(slot)) return null
    const [before, after] = [parts[slot - 1], parts[slot]].map((t) => (t && !isPunct(t) ? t : ''))
    const where = !before ? `ennen sanaa ${after}` : !after ? `sanan ${before} jälkeen` : `sanojen ${before} ja ${after} väliin`
    if (picked === null)
      return (
        <button key={`s${slot}`} type="button" class="rak-gap" aria-label={`${item.word} ${where}`} onClick={() => answer(slot)}>
          <i />
        </button>
      )
    if (slot === right) return <Piece key={`s${slot}`} text={item.word} pinyin={pinyin} class={state ? 'good drop' : 'good'} />
    if (slot === picked) return <Piece key={`s${slot}`} text={item.word} pinyin={pinyin} class="bad drop" />
    return null
  }
  return (
    <Shell {...rest} title="Mihin sana kuuluu?" turn={turn} state={state} skipped={picked === -1} why={reason(item, turn.structure)} onSkip={() => answer(-1)}>
      <Prompt text={lineOf(item.right).fi} state={state} />
      <div class="rak-loose">
        <span class="sr">Irrotettu sana: </span>
        <Piece text={item.word} pinyin={pinyin} class={picked === null ? 'key' : 'key gone'} />
        <span class="note">{picked === null ? 'Napauta kohtaa, johon tämä tulee.' : ''}</span>
      </div>
      <div class="rak-sentence" role="group" aria-label="Lause">
        {clumps(parts).map(({ i, after }) => (
          <span key={i} class="rak-group">
            {place(i)}
            <Piece text={parts[i]} pinyin={pinyin} class="flat" />
            {after.map((n) => (
              <>
                {place(n)}
                <span class="punct" lang="zh-CN">
                  {parts[n]}
                </span>
              </>
            ))}
          </span>
        ))}
      </div>
    </Shell>
  )
}

function Fix({ item, turn, pinyin, onAnswer, ...rest }: TaskProps<'fix'>) {
  const parts = item.bad.split(' ')
  const swap = repairOf(item)
  const [picked, setPicked] = useState<number | null>(null)
  const state = picked === null ? null : picked === item.at
  const answer = (i: number) => {
    setPicked(i)
    onAnswer(i === item.at)
  }
  return (
    <Shell
      {...rest}
      title={swap ? 'Yksi sana on väärä. Mikä?' : 'Yksi sana on liikaa. Mikä?'}
      turn={turn}
      state={state}
      skipped={picked === -1}
      why={reason(item, turn.structure)}
      note={<Mixed text={reason(item, turn.structure)} />}
      onSkip={() => answer(-1)}
    >
      <Prompt text={lineOf(item.right).fi} label="Lauseen pitäisi tarkoittaa:" state={state} />
      <div class="rak-sentence fixing" role="group" aria-label="Lause">
        {clumps(parts).map(({ i, after }) => {
          const t = parts[i]
          const wrong = picked !== null && i === item.at
          return (
            <span key={i} class="rak-group">
              <button type="button" disabled={picked !== null} aria-label={wrong ? `${t}, väärä sana` : i === picked ? `${t}, vastauksesi` : t} onClick={() => answer(i)}>
                <Piece text={t} pinyin={pinyin} class={picked === null ? '' : wrong ? 'out' : i === picked ? 'bad' : 'flat'} />
              </button>
              {wrong && swap && <Piece text={swap} pinyin={pinyin} class="good drop" />}
              {after.map((n) => (
                <span key={n} class="punct" lang="zh-CN">
                  {parts[n]}
                </span>
              ))}
            </span>
          )
        })}
      </div>
    </Shell>
  )
}

function Build({ item, turn, pinyin, onAnswer, ...rest }: TaskProps<'turn'>) {
  const [tiles] = useState(() => tilesOf(item))
  const [placed, setPlaced] = useState<number[]>([])
  const [result, setResult] = useState<Check | null>(null)
  const bank = useRef<HTMLDivElement>(null)
  const state = result && result.ok
  const given = placed.map((i) => tiles[i])
  const finish = (answer: string[]) => {
    const r = checkTurn(item, answer)
    setResult(r)
    onAnswer(r.ok)
  }
  const own = item.right.split(' ').filter((t) => !isPunct(t)).join(' ')
  const other = !!result?.ok && given.join(' ') !== own
  const remove = (i: number, keyboard: boolean) => {
    setPlaced(placed.filter((x) => x !== i))
    // Poistettu nappi katoaa, joten näppäimistön kohdistus siirtyy laatan vanhalle paikalle.
    if (keyboard) requestAnimationFrame(() => bank.current?.querySelector<HTMLElement>(`[data-tile="${i}"]`)?.focus({ preventScroll: true }))
  }
  return (
    <Shell
      {...rest}
      title="Muuta lause"
      turn={turn}
      state={state}
      skipped={!given.length}
      // Tyhjästä vastauksesta ei voi päätellä virhettä, joten silloin kerrotaan rakenteen oma sääntö.
      why={item.why ?? (given.length ? result?.rule : null) ?? turn.structure.rule}
      note={other ? 'Näinkin voi sanoa. Tavallisin järjestys on tämä:' : undefined}
      onSkip={() => {
        setPlaced([])
        finish([])
      }}
      actions={
        <button type="button" class="primary" disabled={!placed.length} onClick={() => finish(given)}>
          Tarkista
        </button>
      }
    >
      <Prompt text={item.ask} state={state} />
      <p class="rak-from" lang="zh-CN">
        {plainSentence(item.from)}
      </p>
      <div class="lause-answer">
        <div class="lause-row ghost" aria-hidden="true">
          {tiles.map((t, i) => (
            <Piece key={i} text={t} pinyin={pinyin} />
          ))}
        </div>
        <div class="lause-row" role="group" aria-label={`Vastauksesi${placed.length ? '' : ', vielä tyhjä'}`}>
          {placed.map((i, n) => {
            const m = result?.marks[n]
            return (
              <button
                key={i}
                type="button"
                class={m ?? ''}
                disabled={!!result}
                aria-label={m ? `${tiles[i]}, ${m === 'right' ? 'oikein' : m === 'moved' ? 'väärässä kohdassa' : 'ei kuulu lauseeseen'}` : `${tiles[i]}, poista`}
                onClick={(e) => remove(i, e.detail === 0)}
              >
                <Piece text={tiles[i]} pinyin={pinyin} />
              </button>
            )
          })}
        </div>
      </div>
      {!result && (
        <div class="lause-row lause-bank" role="group" aria-label="Sanat" ref={bank}>
          {tiles.map((t, i) => {
            const used = placed.includes(i)
            return (
              <button
                key={i}
                type="button"
                data-tile={i}
                class={used ? 'used' : ''}
                aria-disabled={used}
                aria-label={used ? `${t}, käytetty` : t}
                onClick={() => !used && setPlaced([...placed, i])}
              >
                <Piece text={t} pinyin={pinyin} />
              </button>
            )
          })}
        </div>
      )}
    </Shell>
  )
}

/* ---------- Tulos ---------- */

interface OutcomeProps {
  structure?: Structure
  result: Result
  onOpen: (x: Structure) => void
  onAgain: () => void
  onExit: () => void
}

function Outcome({ structure, result, onOpen, onAgain, onExit }: OutcomeProps) {
  const { right, total, missed, before, was } = result
  const s = getState()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const level = structure && mastery(s, structure)
  const full = (dayLog(s, Date.now()).drills?.grammar ?? 0) >= DRILLS_PER_DAY
  const weak = [...new Set(missed.map((m) => m.structure))]
  return (
    <div class="session summary lause rakenne lause-result">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Kierros päättyi
        </h1>
        {right ? <Finish /> : <Panda mood="calm" size={120} />}
        <Bubble zh={right === total ? '太好了!' : right >= total / 2 ? '很好!' : '加油!'}>
          {right === total
            ? 'Kaikki ensi yrittämällä!'
            : right >= total / 2
              ? 'Hienoa! Juuri korjatut virheet opettavat eniten.'
              : structure
                ? 'Tämä on hankala paikka. Lue sivu vielä kerran ja yritä sitten uudelleen.'
                : 'Sekaisin on vaikeampaa, ja siksi siitä on hyötyä. Alta näet, mitkä sivut kannattaa lukea.'}
        </Bubble>
        <div class="counts card">
          <div>
            <b>
              {right}/{total}
            </b>{' '}
            ensi yrittämällä
          </div>
          {level === undefined ? (
            <div>
              <b>{masteredCount(s)}</b> hallussa
            </div>
          ) : (
            <div class="rak-grown">
              <Bamboo level={level} size={40} />
              {MASTERY_TEXT[level]}
            </div>
          )}
        </div>
        {level !== undefined && (
          <p class="note">
            {level > was
              ? level === 3
                ? 'Bambu on täysikasvuinen: muistit rakenteen kahtena eri päivänä.'
                : level === 2
                  ? 'Bambu kasvoi. Palaa tähän toisena päivänä, niin näet, jäikö se mieleen.'
                  : 'Bambu lähti kasvuun.'
              : level === 2
                ? 'Viimeinen nivel kasvaa, kun osaat tehtävät vielä toisena päivänä.'
                : level === 1
                  ? 'Seuraava nivel kasvaa, kun viisi eri tehtävää on mennyt oikein.'
                  : ''}
          </p>
        )}
        <Gain before={before} />
        {full && <p class="note">Päivän pisteet rakenteista ovat täynnä. Lisää saa huomenna, mutta harjoitella voi aina.</p>}
        {weak.length > 0 && (
          <section class="lause-missed rak-weak">
            <h2>{structure ? 'Kertaa sääntö' : 'Nämä sivut kannattaa lukea'}</h2>
            <ul class="card rak-rows">
              {weak.map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => onOpen(x)}>
                    <Bamboo level={mastery(s, x)} />
                    <span class="rak-name">
                      <b>{x.title}</b>
                      <small>
                        <Mixed text={x.rule} />
                      </small>
                    </span>
                    <Icon name="chevron" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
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
