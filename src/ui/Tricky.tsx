import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Word } from '../content/vocab'
import { totalPoints } from '../lib/progress'
import { canHear, speak, stopSpeaking, unlockSpeech } from '../lib/speech'
import { getState, saveFailed, update, useStore, type State } from '../lib/store'
import { buildRescue, recordRescue, rescuePool, SETTLED_DAYS, suggestRescue, trickyWords, type RescueStep, type Why } from '../lib/tricky'
import { audioFor, Bubble, Hanzi, Icon, Listen, ListenWord, Meaning, Mixed, Panda, Pinyin, WordBody } from './bits'
import { Gain } from './Rewards'
import { Finish, Frame, SessionHeader, Verdict, verdictClass } from './Session'
import { CharParts, NoteEditor } from './WordPage'
import './words.css'

// Kinkkiset sanat: lyhyt harjoitus sanoille, jotka eivät tahdo jäädä mieleen. Säännöt: lib/tricky.ts.

/* ---------- Ehdotukset ---------- */

/** Etusivun ehdotus. Näkyy vain, kun päivän kertaukset on tehty ja harjoittelusta olisi hyötyä. */
export function TrickyCard({ s, now, onPlay }: { s: State; now: number; onPlay: () => void }) {
  const n = useMemo(() => suggestRescue(s, now, canHear), [s, now])
  if (!n) return null
  return (
    <button
      type="button"
      class="drill suggested kinkku"
      onClick={() => {
        unlockSpeech()
        onPlay()
      }}
    >
      <span class="drill-art" aria-hidden="true">
        <Knot />
      </span>
      <span>
        <em>Apua kinkkisiin</em>
        <b>Kinkkiset sanat</b>
        <small>{n} sanaa ei tahdo jäädä mieleen. Katsotaan niitä uudesta suunnasta.</small>
      </span>
      <Icon name="chevron" size={20} />
    </button>
  )
}

/** Solmu, joka aukeaa. */
const Knot = () => (
  <svg viewBox="0 0 32 32" width="32" height="32">
    <path d="M3 22c6 0 7-3 9-7s4-8 8-8 5 3 5 5.5-2 5.5-5.5 5.5-6-2.5-8-5.5M15 18c2 3 4 5 7 5h7" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" />
  </svg>
)

/** Sanat-välilehden Kinkkiset-kohdan alku: mistä on kyse ja nappi harjoitukseen. */
export function TrickyInfo({ s, words: tricky, onPlay }: { s: State; words: Word[]; onPlay: () => void }) {
  const ready = useMemo(() => rescuePool(s, Date.now(), canHear).length, [s])
  return (
    <div class="card kinkku-info">
      <div class="kinkku-hello">
        <Panda size={76} mood={tricky.length ? 'calm' : 'happy'} />
        <p>
          {tricky.length ? (
            <>
              <b>Jokaisella on sanoja, jotka eivät tahdo jäädä mieleen.</b> Se on ihan tavallista. Niihin auttaa uusi näkökulma.
            </>
          ) : (
            <>
              <b>Ei kinkkisiä sanoja juuri nyt.</b> Jos jokin sana alkaa unohtua yhä uudelleen, se ilmestyy tänne.
            </>
          )}
        </p>
      </div>
      {tricky.length > 0 &&
        (ready ? (
          <button
            type="button"
            class="primary jade"
            onClick={() => {
              unlockSpeech()
              onPlay()
            }}
          >
            Harjoittele {ready === 1 ? 'yhtä sanaa' : `${ready} sanaa`}
          </button>
        ) : (
          <p class="note">Nämä sanat ovat tänään kerrattavina. Kertaa ne ensin, niin harjoitus aukeaa.</p>
        ))}
      <details class="kinkku-rule">
        <summary>Miten sana päätyy tänne?</summary>
        <p class="note">
          Sana on kinkkinen, kun se on unohtunut kertauksissa ainakin kahdesti, tai kerran ja lisäksi takunnut harjoituksissa. Se poistuu täältä itsestään, kun muistat sen taas yli {SETTLED_DAYS} päivää.
        </p>
      </details>
    </div>
  )
}

/* ---------- Harjoitus ---------- */

interface Outcome {
  word: Word
  ok: boolean
}

type View = { kind: 'start' } | { kind: 'round'; steps: RescueStep[] } | { kind: 'end'; outcomes: Outcome[]; before: number }

export function Tricky({ onExit }: { onExit: () => void }) {
  const [view, setView] = useState<View>({ kind: 'start' })
  const before = useRef(0)
  const round = useRef(0)
  useEffect(() => window.scrollTo(0, 0), [])
  useEffect(() => stopSpeaking, [])

  /** Kutsutaan napautuksesta: iOS antaa luvan ääneen vain silloin. */
  const begin = () => {
    unlockSpeech()
    const s = getState()
    const now = Date.now()
    round.current++
    before.current = totalPoints(s)
    setView({ kind: 'round', steps: buildRescue(s, rescuePool(s, now, canHear), now, canHear) })
  }

  if (view.kind === 'round') return <Round key={round.current} steps={view.steps} onExit={onExit} onEnd={(outcomes) => setView({ kind: 'end', outcomes, before: before.current })} />
  if (view.kind === 'end') return <End outcomes={view.outcomes} before={view.before} onExit={onExit} />
  return <Start onStart={begin} onExit={onExit} />
}

function Start({ onStart, onExit }: { onStart: () => void; onExit: () => void }) {
  const s = useStore()
  const pool = useMemo(() => rescuePool(s, Date.now(), canHear), [s])
  const waiting = useMemo(() => !pool.length && trickyWords(s).length > 0, [s])
  return (
    <div class="session rescue">
      <header>
        <button type="button" class="close" onClick={onExit} aria-label="Sulje Kinkkiset sanat">
          <Icon name="close" size={22} />
        </button>
      </header>
      <Frame
        title="Kinkkiset sanat"
        class="rescue-start"
        footer={
          <button type="button" class="primary" onClick={pool.length ? onStart : onExit}>
            {pool.length ? 'Aloita' : 'Takaisin'}
          </button>
        }
      >
        <div class="rescue-hello">
          <Panda size={124} mood="happy" />
          <Bubble>
            {pool.length
              ? 'Nämä sanat ovat livenneet mielestä muutaman kerran. Se kuuluu asiaan! Katsotaan niitä rauhassa uudesta suunnasta.'
              : waiting
                ? 'Kinkkiset sanasi ovat tänään kerrattavina. Kertaa ne ensin ja tule sitten takaisin.'
                : 'Juuri nyt ei ole kinkkisiä sanoja. Hienoa!'}
          </Bubble>
        </div>
        {pool.length > 0 && (
          <>
            <ul class="rescue-words" lang="zh-CN" aria-label="Harjoiteltavat sanat">
              {pool.map((w) => (
                <li key={w.id}>{w.hanzi}</li>
              ))}
            </ul>
            <p class="note">Ensin vertailet ja kuuntelet, sitten täydennät lauseen, ja lopuksi muistelet ilman apua. Kertausten aikataulu ei muutu.</p>
          </>
        )}
      </Frame>
    </div>
  )
}

function Round({ steps, onEnd, onExit }: { steps: RescueStep[]; onEnd: (o: Outcome[]) => void; onExit: () => void }) {
  const [queue, setQueue] = useState(steps)
  const [at, setAt] = useState(0)
  const outcomes = useRef<Outcome[]>([])
  const step = queue[at]

  const next = (all = queue) => {
    stopSpeaking()
    if (at + 1 < all.length) setAt(at + 1)
    else onEnd(outcomes.current)
  }
  /** Ensimmäinen muistelu kirjataan. Unohtunut kysytään vielä kerran lopuksi, mutta sitä ei kirjata. */
  const recalled = (x: Extract<RescueStep, { kind: 'recall' }>, ok: boolean) => {
    if (x.retry) return next()
    outcomes.current.push({ word: x.word, ok })
    update((s) => recordRescue(s, x.word, ok, Date.now()))
    if (ok) return next()
    const all: RescueStep[] = [...queue, { ...x, retry: true }]
    setQueue(all)
    next(all)
  }

  return (
    <div class="session rescue">
      <SessionHeader at={at} total={queue.length} onExit={onExit} />
      {step.kind === 'look' && <Look key={at} step={step} onNext={() => next()} />}
      {step.kind === 'hear' && <Hear key={at} step={step} onNext={() => next()} />}
      {step.kind === 'gap' && <Gap key={at} step={step} onNext={() => next()} />}
      {step.kind === 'recall' && <Recall key={at} step={step} onAnswer={(ok) => recalled(step, ok)} />}
    </div>
  )
}

/* ---------- Katso ja vertaa ---------- */

function because(why: Why): string {
  switch (why.kind) {
    case 'tone':
      return 'Samat kirjaimet, mutta eri tooni.'
    case 'look':
      return 'Merkit näyttävät lähes samalta. Etsi ero.'
    case 'char':
      return `Kummassakin on ${why.char}. Mikä muuttuu?`
    case 'sound':
      return 'Kuulostavat melkein samalta.'
    case 'part':
      return `Kummassakin on osa ${why.part}. Mikä muuttuu?`
    case 'theme':
      return 'Samasta teemasta. Miten ne eroavat?'
  }
}

/** Sana vertailun rinnalla. Eroavat merkit korostetaan alleviivauksella. */
function Side({ word, other, main = false }: { word: Word; other?: Word; main?: boolean }) {
  return (
    <button type="button" class={`side ${main ? 'main' : ''}`} onClick={() => speak(audioFor(word))} aria-label={`Kuuntele ${word.hanzi}, ${word.fi}`}>
      <span class={`side-zh n${Math.min(4, word.hanzi.length)}`} lang="zh-CN">
        {[...word.hanzi].map((c, i) => (other && word.hanzi.length > 1 && !other.hanzi.includes(c) ? <u key={i}>{c}</u> : c))}
      </span>
      <Pinyin text={word.pinyin} contours />
      <b>
        <Meaning text={word.fi} />
      </b>
    </button>
  )
}

function Look({ step: { word, rival }, onNext }: { step: Extract<RescueStep, { kind: 'look' }>; onNext: () => void }) {
  const s = useStore()
  const [editing, setEditing] = useState(false)
  const note = s.notes?.[word.id]
  useEffect(() => speak(audioFor(word)), [])
  // Vain merkit, jotka eivät ole kummassakin: juuri ne erottavat sanat.
  const own = [...new Set(word.hanzi)].filter((c) => !rival?.word.hanzi.includes(c))
  const chars = own.length ? own : [...new Set(word.hanzi)]
  return (
    <Frame
      title="Katso tarkasti"
      class="rescue-look"
      footer={
        <button type="button" class="primary" onClick={onNext}>
          Jatka
        </button>
      }
    >
      {rival ? (
        <>
          <div class="sides">
            <Side word={word} other={rival.word} main />
            <Side word={rival.word} other={word} />
          </div>
          <p class="because">
            <Mixed text={because(rival.why)} />
          </p>
        </>
      ) : (
        <div class="sides one">
          <Side word={word} main />
        </div>
      )}
      <div class="card look-parts">
        {chars.slice(0, 3).map((c) => (
          <div key={c}>
            <span class="look-char" lang="zh-CN">
              {c}
            </span>
            <CharParts char={c} />
          </div>
        ))}
      </div>
      <button type="button" class="note-add" onClick={() => setEditing(true)}>
        {note ?? 'Kirjoita oma muistikuva'}
        <small>{note ? 'Oma muistikuvasi. Muokkaa napauttamalla' : 'Mistä sinä muistat tämän sanan? Voit myös jatkaa ilman.'}</small>
      </button>
      {editing && <NoteEditor word={word} note={note} onClose={() => setEditing(false)} />}
    </Frame>
  )
}

/* ---------- Kuuntele ja erota ---------- */

function Hear({ step: { pair, target }, onNext }: { step: Extract<RescueStep, { kind: 'hear' }>; onNext: () => void }) {
  const [picked, setPicked] = useState<Word | null>(null)
  useEffect(() => speak(target.hanzi), [])
  const ok = picked && picked === target
  return (
    <Frame
      title="Kumman kuulit?"
      class="asking"
      footerClass={verdictClass(ok)}
      footer={<Verdict state={ok} text={ok ? 'Oikein!' : 'Tällä kertaa se oli toinen.'} note={picked && <Mixed text={`${target.hanzi} = ${target.fi}`} />} onNext={onNext} />}
    >
      <div class="question">
        <ListenWord word={target} big />
      </div>
      <div class="options">
        {pair.map((w) => {
          const right = !!picked && w === target
          const wrong = !!picked && !right && w === picked
          return (
            <button
              key={w.id}
              type="button"
              disabled={!!picked}
              class={`hear-option ${picked ? (right ? 'right' : wrong ? 'wrong' : 'dim') : ''}`}
              onClick={() => {
                setPicked(w)
                speak(target.hanzi)
              }}
            >
              <span lang="zh-CN">{w.hanzi}</span>
              {/* Pinyin vasta vastauksen jälkeen: ennen sitä ero kuunnellaan eikä lueta. */}
              <small>{picked ? <Pinyin text={w.pinyin} /> : <Meaning text={w.fi} />}</small>
              {right && (
                <span class="badge">
                  <Icon name="check" size={16} />
                  <span class="sr">oikea vastaus</span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Frame>
  )
}

/* ---------- Aukkolause ---------- */

function Gap({ step: { word, sentence, options }, onNext }: { step: Extract<RescueStep, { kind: 'gap' }>; onNext: () => void }) {
  const [picked, setPicked] = useState<Word | null>(null)
  const ok = picked && picked === word
  return (
    <Frame
      title="Mikä sana puuttuu?"
      class="asking"
      footerClass={verdictClass(ok)}
      footer={<Verdict state={ok} text={ok ? 'Oikein!' : `Tähän kuuluu ${word.hanzi}`} note={picked && !ok && <Mixed text={`${picked.hanzi} = ${picked.fi}`} />} onNext={onNext} />}
    >
      <div class="question gap-line">
        <p class="gap-zh" lang="zh-CN">
          {sentence.parts.map((t, i) =>
            t === word.id ? (
              picked ? (
                <mark key={i}>{t}</mark>
              ) : (
                <span key={i} class="hole">
                  <span class="sr" lang="fi">
                    aukko
                  </span>
                </span>
              )
            ) : (
              t
            ),
          )}
        </p>
        <p class="gap-fi">{sentence.fi}</p>
        <div class="question-reading">
          {picked && (
            <>
              <span class="ex-py" lang="zh-Latn">
                {sentence.pinyin}
              </span>
              <Listen text={sentence.id} label="Kuuntele lause" />
            </>
          )}
        </div>
      </div>
      <div class="options">
        {options.map((w) => {
          const right = !!picked && w === word
          const wrong = !!picked && !right && w === picked
          return (
            <button
              key={w.id}
              type="button"
              disabled={!!picked}
              class={`gap-option ${picked ? (right ? 'right' : wrong ? 'wrong' : 'dim') : ''}`}
              lang="zh-CN"
              onClick={() => {
                setPicked(w)
                speak(sentence.id)
              }}
            >
              {w.hanzi}
              {right && (
                <span class="badge">
                  <Icon name="check" size={16} />
                  <span class="sr" lang="fi">
                    oikea vastaus
                  </span>
                </span>
              )}
            </button>
          )
        })}
      </div>
    </Frame>
  )
}

/* ---------- Muistelu ---------- */

const ASK = { listen: 'Kuuntele. Mitä se tarkoittaa?', read: 'Lue ääneen. Mitä se tarkoittaa?', produce: 'Sano tämä kiinaksi' }

function Recall({ step: { word, skill }, onAnswer }: { step: Extract<RescueStep, { kind: 'recall' }>; onAnswer: (ok: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const note = getState().notes?.[word.id]
  useEffect(() => {
    if (skill === 'listen') speak(audioFor(word))
  }, [])
  return (
    <Frame
      title={open ? 'Muistitko?' : ASK[skill]}
      footer={
        open ? (
          <div key="grades" class="grades two">
            <button type="button" class="bad" onClick={() => onAnswer(false)}>
              En vielä
            </button>
            <button type="button" class="good" onClick={() => onAnswer(true)}>
              Muistin
            </button>
          </div>
        ) : (
          <button
            key="show"
            type="button"
            class="primary"
            onClick={() => {
              setOpen(true)
              speak(audioFor(word))
            }}
          >
            Näytä vastaus
          </button>
        )
      }
    >
      <div class="card flash">
        {open || skill === 'read' ? (
          <Hanzi text={word.hanzi} />
        ) : skill === 'listen' ? (
          <ListenWord word={word} big />
        ) : (
          <p class="prompt">
            <Meaning text={word.fi} />
          </p>
        )}
        {open ? (
          <>
            <WordBody word={word} heard={skill === 'listen'} />
            {note && (
              <p class="own-line">
                <small>Oma muistikuvasi</small>
                {note}
              </p>
            )}
          </>
        ) : (
          <p class="veil">Hae vastaus muististasi ennen kuin katsot.</p>
        )}
      </div>
    </Frame>
  )
}

/* ---------- Päätös ---------- */

function End({ outcomes, before, onExit }: { outcomes: Outcome[]; before: number; onExit: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus({ preventScroll: true }), [])
  const good = outcomes.filter((x) => x.ok).length
  return (
    <div class="session summary rescue">
      <div class="stage">
        <h1 class="sr" ref={heading} tabIndex={-1}>
          Harjoitus päättyi
        </h1>
        <Finish />
        <Bubble zh={good === outcomes.length ? '太好了!' : '加油!'}>
          {good === outcomes.length
            ? 'Muistit kaikki! Seuraava kertaus näyttää, jäivätkö ne mieleen.'
            : `Muistit ${good}/${outcomes.length}. Loputkin alkavat tarttua, kun palaat niihin myöhemmin.`}
        </Bubble>
        <ul class="rescue-result">
          {outcomes.map(({ word, ok }) => (
            <li key={word.id}>
              <button type="button" onClick={() => speak(audioFor(word))} aria-label={`Kuuntele ${word.hanzi}, ${word.fi}. ${ok ? 'Muistit' : 'Ei vielä'}`}>
                <span lang="zh-CN">{word.hanzi}</span>
                <small>{ok ? 'muistit' : 'ei vielä'}</small>
              </button>
            </li>
          ))}
        </ul>
        <Gain before={before} />
        <p class="note">Kertausten aikataulu pysyi ennallaan, joten sanat tulevat vastaan tavalliseen tapaan.</p>
        {saveFailed && (
          <p class="alert" role="alert">
            Tulosta ei voitu tallentaa. Tarkista, ettei Safari ole yksityisessä tilassa.
          </p>
        )}
      </div>
      <footer class="actions">
        <button type="button" class="primary" onClick={onExit}>
          Valmis
        </button>
      </footer>
    </div>
  )
}
