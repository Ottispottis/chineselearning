import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Game } from './App'
import { partsOf, UNSURE, type Part } from '../content/parts'
import { UNITS, WORD_BY_ID, type Word } from '../content/vocab'
import { familyOf, inDays, memoryOf, outOfTen, sentencesWith, span, storiesWith, type Memory } from '../lib/dictionary'
import { syllables } from '../lib/pinyin'
import { wordsReadiness } from '../lib/practice'
import type { Sentence } from '../lib/sentences'
import { heardTones, sayable, speakReadiness } from '../lib/speakcheck'
import { canHear, speak, stopSpeaking, unlockSpeech } from '../lib/speech'
import { dueToday, hasListen, homophones, isStarted, strength, type Skill } from '../lib/srs'
import { NOTE_MAX, saveFailed, setNote, update, useStore, type State } from '../lib/store'
import { loadStrokes, type Pack } from '../lib/strokes'
import { isTricky } from '../lib/tricky'
import { audioFor, Hanzi, Icon, Listen, ListenWord, Meaning, Mixed, Pinyin } from './bits'
import { Curves, modelLines } from './Curves'
import { useModal } from './Sheet'
import { WordRow } from './Words'
import { Demo, Glyph } from './Write'
import './words.css'

// Sanan oma sivu. Se avautuu koko näytölle, ja sieltä voi siirtyä sukulaissanoihin. Jokainen sivu on
// oma kohtansa selaimen historiassa, joten takaisin pääsee nuolella, Escillä ja pyyhkäisemällä reunasta.

// Jos sovellus ladattiin uudelleen sivun ollessa auki, vanha merkintä ei enää tarkoita mitään.
if (globalThis.history?.state?.sana) history.replaceState(null, '')

/** Onko sivu auki? Pyyhkäisy eteenpäin toisi suljetun sivun merkinnän takaisin ilman sivua, joten siltä palataan heti. */
let shown = false
globalThis.addEventListener?.('popstate', () => {
  if (!shown && history.state?.sana) history.back()
})

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface PageProps {
  word: Word
  /** Sana on jo nähty esimerkiksi hakutuloksissa, joten sitä ei enää kysytä. */
  revealed?: boolean
  onClose: () => void
  /** Yhden sanan harjoitus tai tarina. Jos puuttuu, niihin ei ole nappeja. */
  onPlay?: (game: Game, unit?: number, word?: string) => void
  onReview?: () => void
}

export function WordPage({ word, revealed = false, onClose, onPlay, onReview }: PageProps) {
  const [stack, setStack] = useState([word])
  const size = useRef(1)
  const dialog = useRef<HTMLDialogElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  /** Kuinka alas kutakin sivua oli vieritetty, kun siltä lähdettiin. */
  const places = useRef<number[]>([])
  const going = useRef(false)
  const done = useRef(false)
  const then = useRef<(() => void) | undefined>(undefined)
  /** Tänään kerrattavat, joiden vastaus on jo katsottu tällä käynnillä. */
  const [seen, setSeen] = useState<string[]>(revealed ? [word.id] : [])

  const finish = (animated: boolean) => {
    if (done.current) return
    done.current = true
    stopSpeaking()
    const end = () => {
      onClose()
      then.current?.()
    }
    if (!animated || calm() || then.current) return end()
    dialog.current?.classList.add('leaving')
    setTimeout(end, 180)
  }

  useEffect(() => {
    dialog.current!.showModal()
    shown = true
    history.pushState({ sana: 1 }, '')
    const onPop = () => {
      const depth = Number(history.state?.sana) || 0
      // Pyyhkäisy eteenpäin jo suljettuun sanaan: palataan siihen, joka on auki.
      if (depth > size.current) {
        going.current = true
        return history.go(size.current - depth)
      }
      const own = going.current
      going.current = false
      if (!depth) return finish(own)
      size.current = Math.min(size.current, depth)
      stopSpeaking()
      setStack((all) => all.slice(0, depth))
    }
    addEventListener('popstate', onPop)
    return () => {
      removeEventListener('popstate', onPop)
      shown = false
      if (!done.current) history.go(-size.current)
    }
  }, [])

  const back = (steps = 1) => {
    if (going.current || done.current) return
    going.current = true
    history.go(-steps)
  }
  /** Sulkee sivut ja jatkaa vasta sitten, jotta historiaan ei jää haamuja. */
  const leave = (next: () => void) => {
    then.current = next
    back(size.current)
  }
  const open = (w: Word) => {
    places.current[size.current - 1] = scroller.current?.scrollTop ?? 0
    places.current[size.current] = 0
    size.current++
    history.pushState({ sana: size.current }, '')
    setStack((all) => [...all, w])
  }

  const at = stack.length
  const top = stack[at - 1]
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = places.current[at - 1] ?? 0
    heading.current?.focus({ preventScroll: true })
  }, [at])

  return (
    <dialog
      ref={dialog}
      class="sanasivu"
      aria-labelledby="sana-otsikko"
      onCancel={(e) => {
        // Myös muistikuvan ikkunan peruutus kuplii tänne.
        if (e.target !== e.currentTarget) return
        e.preventDefault()
        back()
      }}
      onClose={(e) => {
        if (e.target !== e.currentTarget || done.current) return
        // Selain sulki ikkunan väkisin (Androidin takaisin-ele kahdesti): historia perässä.
        done.current = true
        history.go(-size.current)
        onClose()
      }}
    >
      <div class="sanasivu-body">
        <header>
          <button type="button" class="close" onClick={() => back()} aria-label={at > 1 ? `Takaisin sanaan ${stack[at - 2].hanzi}` : 'Takaisin'}>
            <svg class="icon" width={24} height={24} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
          <h1 id="sana-otsikko" ref={heading} tabIndex={-1}>
            <span class="sr">Sana </span>
            <span lang="zh-CN">{top.hanzi}</span>
          </h1>
          {at > 1 ? (
            <button type="button" class="close" onClick={() => back(size.current)} aria-label="Sulje kaikki sanat">
              <Icon name="close" size={22} />
            </button>
          ) : (
            <span />
          )}
        </header>
        <div class="sanasivu-scroll" ref={scroller}>
          <Page
            key={`${at} ${top.id}`}
            word={top}
            seen={seen}
            onSeen={(id) => setSeen((all) => [...all, id])}
            onOpen={open}
            onPlay={onPlay && ((...args) => leave(() => onPlay(...args)))}
            onReview={onReview && (() => leave(onReview))}
          />
        </div>
      </div>
    </dialog>
  )
}

/** Mitä sanasta soitetaan avattaessa. Kerrattavaa ei soiteta, koska ääni olisi jo puoli vastausta. */
export function greet(word: Word, due: boolean) {
  unlockSpeech()
  if (!due) speak(audioFor(word))
}

interface BodyProps {
  word: Word
  seen: string[]
  onSeen: (id: string) => void
  onOpen: (w: Word) => void
  onPlay?: PageProps['onPlay']
  onReview?: () => void
}

function Page({ word, seen, onSeen, onOpen, onPlay, onReview }: BodyProps) {
  const s = useStore()
  const due = useMemo(() => new Set(dueToday(s, Date.now(), canHear).map((d) => d.word.id)), [s])
  const open = (w: Word) => {
    greet(w, due.has(w.id))
    onOpen(w)
  }

  if (due.has(word.id) && !seen.includes(word.id))
    return (
      <div class="sana-quiz">
        <Hanzi text={word.hanzi} />
        <div class="card">
          <h2>Muistatko tämän?</h2>
          <p>Sana on tänään kerrattavana. Hae merkitys ja ääntämys ensin muistista, niin kertaus tehoaa.</p>
          <button
            type="button"
            class="secondary"
            onClick={() => {
              unlockSpeech()
              onSeen(word.id)
              speak(audioFor(word))
            }}
          >
            Näytä sana
          </button>
          {onReview && (
            <button
              type="button"
              class="primary"
              onClick={() => {
                unlockSpeech()
                onReview()
              }}
            >
              Aloita päivän kertaus
            </button>
          )}
        </div>
      </div>
    )

  const started = isStarted(s, word.id)
  const canSpeak = !!onPlay && started && sayable(word) && speakReadiness(s).ready
  const canWrite = !!onPlay && started && wordsReadiness(s).ready
  const start = (game: 'speak' | 'write') => () => {
    unlockSpeech()
    onPlay!(game, undefined, word.id)
  }

  return (
    <>
      <section class="sana-top" aria-label="Sana">
        <Hanzi text={word.hanzi} />
        <div class="reading">
          <Pinyin text={word.pinyin} contours />
          <ListenWord word={word} />
        </div>
        <p class="meaning">
          <Meaning text={word.fi} />
        </p>
        {word.hint && (
          <p class="hint">
            <Mixed text={word.hint} />
          </p>
        )}
        <Homophones word={word} due={due} />
        {(canSpeak || canWrite) && (
          <div class="sana-do">
            {canSpeak && (
              <button type="button" class="secondary" onClick={start('speak')}>
                Puhu tätä
              </button>
            )}
            {canWrite && (
              <button type="button" class="secondary" onClick={start('write')}>
                Piirrä tämä
              </button>
            )}
          </div>
        )}
      </section>

      {started ? <MemoryCard s={s} word={word} /> : <p class="sana-soon">{`Tämä sana tulee opeteltavaksi myöhemmin teemassa ${UNITS[word.unit].title}. Saat silti tutustua siihen jo nyt.`}</p>}
      <Note s={s} word={word} />
      <Chars s={s} word={word} due={due} onOpen={open} />
      {hasListen(word.id) && <Melody word={word} />}
      <Examples s={s} word={word} due={due} />
      <InStories s={s} word={word} onPlay={onPlay} />
    </>
  )
}

/** Samalta kuulostavat sanat. Kerrattavan merkitystä ei kerrota. */
function Homophones({ word, due }: { word: Word; due: Set<string> }) {
  const same = homophones(word)
  if (!same.length) return null
  return (
    <p class="same">
      Kuulostaa samalta:{' '}
      {same.map((w, i) => (
        <span key={w.id}>
          {i > 0 && ', '}
          <span lang="zh-CN">{w.hanzi}</span>
          {!due.has(w.id) && ` = ${w.fi}`}
        </span>
      ))}
    </p>
  )
}

/* ---------- Muisti ---------- */

const SKILL: Record<Skill, string> = { listen: 'Kuultuna', read: 'Luettuna', produce: 'Suomesta kiinaksi' }

const times = (n: number) => `${n} ${n === 1 ? 'kerran' : 'kertaa'}`

function lastSeen(m: Memory): string {
  if (m.last === null) return ''
  const days = Math.round((Date.now() - m.last) / 86_400_000)
  return days < 1 ? 'viimeksi vuorokauden sisällä' : days === 1 ? 'viimeksi noin päivä sitten' : `viimeksi noin ${days} päivää sitten`
}

function MemoryCard({ s, word }: { s: State; word: Word }) {
  const [why, setWhy] = useState(false)
  const m = useMemo(() => memoryOf(s, word, Date.now(), canHear), [s, word])
  const level = { new: 0, learning: 1, growing: 2, strong: 3 }[m.strength]
  return (
    <section class="card sana-memory">
      <h2>Muistissasi</h2>
      <div class="memory-line">
        <span class="memory-meter" aria-hidden="true">
          {[1, 2, 3].map((n) => (
            <i key={n} class={n <= level ? 'on' : ''} />
          ))}
        </span>
        <p>
          {m.days === null ? (
            <b>Opettelu on vasta alussa.</b>
          ) : (
            <>
              Muistat tämän luultavasti <b>{span(m.days)}</b> kertauksen jälkeen.
            </>
          )}
        </p>
      </div>
      <dl>
        {m.next !== null && (
          <div>
            <dt>Seuraava kertaus</dt>
            <dd>{inDays(m.next)}</dd>
          </div>
        )}
        {m.skills.map(({ skill, days }) => (
          <div key={skill}>
            <dt>{SKILL[skill]}</dt>
            <dd>{days === null ? 'ei vielä kysytty' : span(days)}</dd>
          </div>
        ))}
        {m.reviews > 0 && (
          <div>
            <dt>Kysytty</dt>
            <dd>
              {times(m.reviews)}
              {m.lapses > 0 && `, unohtunut ${times(m.lapses)}`}
            </dd>
          </div>
        )}
      </dl>
      {isTricky(s, word) && <p class="sana-tricky">Tämä on sinulle kinkkinen sana. Se on ihan tavallista, ja löydät sen myös kinkkisten sanojen harjoituksesta.</p>}
      {m.days !== null && (
        <>
          <button type="button" class="link" aria-expanded={why} onClick={() => setWhy(!why)}>
            Mistä sen tietää?
          </button>
          {why && (
            <p class="note">
              Sovellus arvioi sen siitä, miten olet muistanut sanan ennen ({lastSeen(m)}). Luku kertoo, kuinka kauan muistaisit sanan vielä noin 9 kertaa kymmenestä. Juuri nyt arvio on noin{' '}
              {outOfTen(m.now ?? 0)}/10. Se on arvio eikä varma tieto.
            </p>
          )}
        </>
      )}
    </section>
  )
}

/* ---------- Oma muistikuva ---------- */

function Note({ s, word }: { s: State; word: Word }) {
  const [editing, setEditing] = useState(false)
  const note = s.notes?.[word.id]
  return (
    <section class="sana-note">
      {note ? (
        <div class="card own-note">
          <h2>Oma muistikuvasi</h2>
          <p>{note}</p>
          <button type="button" class="link" onClick={() => setEditing(true)}>
            Muokkaa
          </button>
        </div>
      ) : (
        <button type="button" class="note-add" onClick={() => setEditing(true)}>
          Kirjoita oma muistikuva
          <small>Mistä sinä muistat tämän sanan?</small>
        </button>
      )}
      {editing && <NoteEditor word={word} note={note} onClose={() => setEditing(false)} />}
    </section>
  )
}

/** Muistikuvan kirjoitus. Ikkuna on näytön yläosassa, jotta näppäimistö ei peitä sitä. */
export function NoteEditor({ word, note = '', onClose }: { word: Word; note?: string; onClose: () => void }) {
  const [text, setText] = useState(note)
  const [failed, setFailed] = useState(false)
  const { close, props } = useModal(onClose)
  const used = [...text].length
  const save = () => {
    update((s) => setNote(s, word.id, text))
    if (saveFailed) setFailed(true)
    else close()
  }
  return (
    <dialog class="note-dialog" aria-labelledby="note-title" {...props}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <h2 id="note-title">
          Oma muistikuva: <span lang="zh-CN">{word.hanzi}</span>
        </h2>
        <p class="note">Mitä hassumpi mielikuva, sitä paremmin se voi jäädä mieleen. Vain sinä näet tämän.</p>
        <textarea
          data-first
          rows={3}
          value={text}
          maxLength={NOTE_MAX}
          aria-label="Muistikuva"
          aria-describedby="note-count"
          placeholder="Esimerkiksi: kuulostaa sanalta…"
          onInput={(e) => setText(e.currentTarget.value)}
        />
        <small id="note-count">
          {used}/{NOTE_MAX} merkkiä
        </small>
        {failed && (
          <p class="alert" role="alert">
            Muistikuvaa ei voitu tallentaa. Tarkista puhelimen vapaa tila ja ettei Safari ole yksityisessä tilassa.
          </p>
        )}
        <div class="row">
          <button type="button" class="secondary" onClick={close}>
            Peruuta
          </button>
          <button type="submit" class="primary jade">
            Tallenna
          </button>
        </div>
      </form>
    </dialog>
  )
}

/* ---------- Merkit ---------- */

let strokes: Pack | undefined

/** Vetotiedot, kun ne ovat perillä. Ilman niitä näytetään tavallinen merkki. */
function usePack(): Pack | undefined {
  const [pack, setPack] = useState(strokes)
  useEffect(() => {
    let here = true
    if (!strokes)
      loadStrokes().then(
        (p) => {
          strokes = p
          if (here) setPack(p)
        },
        (err) => console.warn('Vetotietoja ei saatu ladattua', err),
      )
    return () => void (here = false)
  }, [])
  return pack
}

const FAMILY = 4

interface CharsProps {
  s: State
  word: Word
  due: Set<string>
  onOpen: (w: Word) => void
}

function Chars(props: CharsProps) {
  const pack = usePack()
  const chars = [...new Set(props.word.hanzi)]
  return (
    <section class="sana-chars">
      <h2>{chars.length > 1 ? 'Merkit' : 'Merkki'}</h2>
      {chars.map((c) => (
        <Char key={c} char={c} pack={pack} {...props} />
      ))}
    </section>
  )
}

function Char({ char, pack, s, word, due, onOpen }: CharsProps & { char: string; pack?: Pack }) {
  const [plays, setPlays] = useState(0)
  const [all, setAll] = useState(false)
  const lines = pack?.get(char)
  const family = useMemo(() => familyOf(s, word, char), [s, word, char])
  return (
    <div class="card char">
      <div class="char-top">
        <div class="write">
          <button type="button" class="write-cell" disabled={!lines} onClick={() => setPlays((n) => n + 1)} aria-label={`Näytä, miten ${char} piirretään`}>
            {lines ? plays ? <Demo key={plays} strokes={lines} /> : <Glyph strokes={lines} /> : <span lang="zh-CN">{char}</span>}
          </button>
          <small>{lines ? `${lines.length} ${lines.length === 1 ? 'veto' : 'vetoa'}, napauta` : ' '}</small>
        </div>
        <CharParts char={char} />
      </div>
      {family.length > 0 && (
        <div class="family">
          <h3>
            Muita sanoja, joissa on <span lang="zh-CN">{char}</span>
          </h3>
          <ul class="words">
            {(all ? family : family.slice(0, FAMILY)).map((w) => (
              <WordRow key={w.id} word={w} k={strength(s, w.id)} due={due.has(w.id)} onOpen={onOpen} />
            ))}
          </ul>
          {!all && family.length > FAMILY && (
            <button type="button" class="link" onClick={() => setAll(true)}>
              Näytä kaikki {family.length}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Mistä merkki koostuu. Ääntämisvihje ja merkitys erotetaan sanoilla, ei vain värillä. */
export function CharParts({ char }: { char: string }) {
  const info = partsOf(char)
  if (!info) return <p class="note char-none">{UNSURE.includes(char) ? 'Tämän merkin synnystä ei ole varmaa, helppoa selitystä. Opettele se kokonaisena.' : 'Tämän merkin osia ei ole vielä selitetty.'}</p>
  return (
    <div class="char-parts">
      {info.parts.length > 0 && (
        <ul>
          {info.parts.map((p, i) => (
            <PartItem key={i} part={p} />
          ))}
        </ul>
      )}
      {info.note && (
        <p>
          <Mixed text={info.note} />
        </p>
      )}
      {info.memo && (
        <p>
          <b>Muistikuva:</b> <Mixed text={info.memo} />
        </p>
      )}
    </div>
  )
}

const PartItem = ({ part: { glyph, fi, pinyin, faint } }: { part: Part }) => (
  <li>
    <span class="part-zh" lang="zh-CN">
      {glyph}
    </span>
    <span>
      {fi && <b>{fi}</b>}
      {pinyin && (
        <span class="part-sound">
          <small>{faint ? 'vanha ääntämisvihje' : 'ääntämisvihje'}</small> <Pinyin text={pinyin} />
        </span>
      )}
    </span>
  </li>
)

/* ---------- Sävel ---------- */

let curves: Record<string, number[][]> | undefined

function Melody({ word }: { word: Word }) {
  const [ready, setReady] = useState(!!curves)
  useEffect(() => {
    let here = true
    // Käyrät ovat neljännes koodista, joten ne haetaan vasta täällä, kuten Puhu-harjoituksessa.
    if (!curves)
      import('../content/curves').then(
        (m) => {
          curves = m.CURVES
          if (here) setReady(true)
        },
        (err) => console.warn('Mallikäyriä ei saatu ladattua', err),
      )
    return () => void (here = false)
  }, [])
  const stored = ready ? curves?.[word.hanzi] : undefined
  const syl = syllables(word.pinyin)
  return (
    <section class="card sana-melody speak">
      <div class="sana-title">
        <h2>Sävelkulku</h2>
        <Listen text={word.hanzi} label="Kuuntele ja seuraa käyrää" />
      </div>
      <Curves model={modelLines(stored, heardTones(word.hanzi, word.pinyin))} own={null} label={`Sävelkulku tavuittain: ${word.pinyin}`} />
      <div class="melody-syl" style={{ gridTemplateColumns: `repeat(${syl.length}, 1fr)` }} aria-hidden="true">
        {syl.map((x, i) => (
          <Pinyin key={i} text={x} />
        ))}
      </div>
      <p class="note">{stored || !ready ? 'Näin ääni nousee ja laskee sovelluksen äänitteessä.' : 'Näin toonit tyypillisesti kulkevat.'}</p>
    </section>
  )
}

/* ---------- Lauseet ---------- */

const SHOWN_SENTENCES = 3

function Examples({ s, word, due }: { s: State; word: Word; due: Set<string> }) {
  const [all, setAll] = useState(false)
  const { known, later } = useMemo(() => sentencesWith(s, word), [s, word])
  // Aloittamattomalla sanalla kaikki ovat vielä edessä, mutta oma esimerkki kannattaa silti näyttää.
  const first = known.length ? known.slice(0, SHOWN_SENTENCES) : later.slice(0, 1)
  const rest = [...known, ...later].filter((x) => !first.includes(x))
  const total = known.length + later.length
  if (!total) return null
  return (
    <section class="sana-lines">
      <h2>{total === 1 ? 'Lauseessa' : 'Lauseissa'}</h2>
      <ul class="card">
        {first.map((x) => (
          <Line key={x.id} s={s} x={x} word={word} due={due} />
        ))}
        {all && rest.map((x) => <Line key={x.id} s={s} x={x} word={word} due={due} />)}
      </ul>
      {!all && rest.length > 0 && (
        <button type="button" class="link" onClick={() => setAll(true)}>
          Näytä {rest.length === 1 ? 'vielä yksi lause' : `vielä ${rest.length} lausetta`}
        </button>
      )}
    </section>
  )
}

/** Yksi lause. Jos lause on toisen, tänään kerrattavan sanan esimerkki, suomennos on napin takana. */
function Line({ s, x, word, due }: { s: State; x: Sentence; word: Word; due: Set<string> }) {
  const [shown, setShown] = useState(x.word === word || !due.has(x.word.id))
  const fresh = [...new Set(x.tokens)].filter((t) => t !== word.id && !isStarted(s, t))
  return (
    <li>
      <Listen text={x.id} label={`Kuuntele lause ${x.id}`} />
      <div>
        <p class="ex-zh" lang="zh-CN">
          {x.parts.map((t, i) => (t === word.id ? <mark key={i}>{t}</mark> : t))}
        </p>
        <p class="ex-py" lang="zh-Latn">
          {x.pinyin}
        </p>
        {shown ? (
          <p>{x.fi}</p>
        ) : (
          <button type="button" class="link" onClick={() => setShown(true)}>
            Näytä suomennos
          </button>
        )}
        {fresh.length > 0 && (
          <p class="line-new">
            Sinulle uutta:{' '}
            {fresh.map((t, i) => (
              <span key={t}>
                {i > 0 && ', '}
                <span lang="zh-CN">{t}</span> {WORD_BY_ID.get(t)?.fi.replace(/ ?\(.*\)$/, '').split(/[,;]/)[0]}
              </span>
            ))}
          </p>
        )}
      </div>
    </li>
  )
}

/* ---------- Tarinat ---------- */

function InStories({ s, word, onPlay }: { s: State; word: Word; onPlay?: PageProps['onPlay'] }) {
  const { open, locked } = useMemo(() => storiesWith(s, word), [s, word])
  if (!open.length && !locked) return null
  const more: ComponentChildren = locked > 0 && (
    <p class="note">
      {open.length ? 'Lisäksi sana on' : 'Sana on'} {locked === 1 ? 'yhdessä tarinassa, joka aukeaa' : `${locked} tarinassa, jotka aukeavat`} myöhemmin.
    </p>
  )
  return (
    <section class="sana-stories">
      <h2>Tarinoissa</h2>
      {open.length > 0 && (
        <ul class="card">
          {open.map(({ story, read }) => {
            const text = (
              <>
                <span aria-hidden="true">{UNITS[story.unit].emoji}</span>
                <span>
                  <b>{story.fi}</b>
                  <small>{read ? 'Luettu' : 'Lukematta'}</small>
                </span>
              </>
            )
            return (
              <li key={story.id}>
                {onPlay ? (
                  <button
                    type="button"
                    onClick={() => {
                      unlockSpeech()
                      onPlay('story', story.unit)
                    }}
                  >
                    {text}
                    <Icon name="chevron" size={18} />
                  </button>
                ) : (
                  <div>{text}</div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {more}
    </section>
  )
}

