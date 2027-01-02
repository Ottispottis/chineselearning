import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Game } from './App'
import { UNITS, WORD_BY_ID, WORDS, type Word } from '../content/vocab'
import { FILTERS, nearest, passes, search, type Filter } from '../lib/dictionary'
import { canHear, useVoices } from '../lib/speech'
import { dayKey, dueToday, strength, type Strength } from '../lib/srs'
import { useStore, type State } from '../lib/store'
import { trickyWords } from '../lib/tricky'
import { Icon, Meaning, Panda, Pinyin, TipCard } from './bits'
import { TrickyInfo } from './Tricky'
import { greet, WordPage } from './WordPage'
import './words.css'

// Sanat: oppijan oma sanakirja. Haku ja suodattimet ylhäällä, sanat teemoittain. Aloittamattomat
// näkyvät vaimeina lupauksena tulevasta. Tänään kerrattavan sanan merkitystä ei näytetä selatessa,
// mutta haulla ja sanan omalta sivulta sen löytää aina.

// Muistissa pysyvät (growing ja strong) ovat ne, joista panda kasvaa.
export const LABEL: Record<Strength, string> = { new: 'aloittamatta', learning: 'opettelussa', growing: 'muistissa', strong: 'lujassa' }
const BY_UNIT = UNITS.map((_, i) => WORDS.filter((w) => w.unit === i))

/** Merkkien selitys ja sanojen määrä kussakin vahvuudessa. */
export function WordLegend({ words, s }: { words: Word[]; s: State }) {
  const levels = useMemo(() => words.map((w) => strength(s, w.id)), [words, s])
  return (
    <ul class="legend card">
      {(['strong', 'growing', 'learning', 'new'] as const).map((k) => (
        <li key={k}>
          <i class={`dot ${k}`} />
          <span>
            <b>{levels.filter((x) => x === k).length}</b> {LABEL[k]}
          </span>
        </li>
      ))}
    </ul>
  )
}

interface RowProps {
  word: Word
  k: Strength
  /** Odottaa kertausta tänään: merkitys jää piiloon. */
  due?: boolean
  tricky?: boolean
  onOpen: (w: Word) => void
}

/** Sana listassa. Napautus avaa sanan sivun. */
export const WordRow = ({ word, k, due = false, tricky = false, onOpen }: RowProps) => (
  <li class={k === 'new' ? 'later' : ''}>
    <button type="button" aria-haspopup="dialog" onClick={() => onOpen(word)}>
      <span class={`w-zh n${word.hanzi.length}`} lang="zh-CN">
        {word.hanzi}
      </span>
      {due ? (
        <span class="w-mid w-due">Kerrataan tänään</span>
      ) : (
        <span class="w-mid">
          <Pinyin text={word.pinyin} />
          <Meaning text={word.fi} />
        </span>
      )}
      <span class="w-end">
        {tricky && <small>kinkkinen</small>}
        <i class={`dot ${k}`} role="img" aria-label={LABEL[k]} />
      </span>
    </button>
  </li>
)

interface Nav {
  onPlay?: (game: Game, unit?: number, word?: string) => void
  onReview?: () => void
}

const dueIds = (s: State) => new Set(dueToday(s, Date.now(), canHear).map((d) => d.word.id))

/** Sanalista, josta pääsee sanojen sivuille. */
export function WordList({ words, s, ...nav }: { words: Word[]; s: State } & Nav) {
  const [page, setPage] = useState<Word | null>(null)
  const due = useMemo(() => dueIds(s), [s])
  return (
    <>
      <ul class="words card">
        {words.map((w) => (
          <WordRow
            key={w.id}
            word={w}
            k={strength(s, w.id)}
            due={due.has(w.id)}
            onOpen={(x) => {
              greet(x, due.has(x.id))
              setPage(x)
            }}
          />
        ))}
      </ul>
      {page && <WordPage word={page} onClose={() => setPage(null)} {...nav} />}
    </>
  )
}

/* ---------- Välilehti ---------- */

const FILTER_NAMES: Record<Filter, string> = { all: 'Kaikki', learning: 'Opettelussa', firm: 'Muistissa', tricky: 'Kinkkiset', new: 'Aloittamatta' }
const FILTER_DOT: Partial<Record<Filter, Strength>> = { learning: 'learning', firm: 'growing', new: 'new' }

/** Haku, suodatin ja paikka säilyvät, kun sanasta lähdetään harjoitukseen ja palataan. */
let kept: { query: string; filter: Filter; scroll: number; word: Word | null } | null = null

interface Info {
  k: Strength
  tricky: boolean
  due: boolean
}

/** Näin monta hakutulosta kerralla: lyhyt haku voi osua satoihin. */
const RESULTS = 40

export function Words({ onPlay, onReview }: Required<Nav>) {
  const s = useStore()
  const voices = useVoices()
  const start = useRef(kept)
  const [query, setQuery] = useState(start.current?.query ?? '')
  const [filter, setFilter] = useState<Filter>(start.current?.filter ?? 'all')
  const [page, setPage] = useState<{ word: Word; revealed: boolean } | null>(start.current?.word ? { word: start.current.word, revealed: true } : null)
  const [limit, setLimit] = useState(RESULTS)
  const input = useRef<HTMLInputElement>(null)
  const today = dayKey(Date.now())

  const { info, counts, tricky } = useMemo(() => {
    const due = dueIds(s)
    const tricky = trickyWords(s)
    const hard = new Set(tricky)
    const info = new Map<Word, Info>(WORDS.map((w) => [w, { k: strength(s, w.id), tricky: hard.has(w), due: due.has(w.id) }]))
    const all = [...info.values()]
    const counts = Object.fromEntries(FILTERS.map((f) => [f, all.filter((x) => passes(f, x.k, x.tricky)).length])) as Record<Filter, number>
    return { info, counts, tricky }
  }, [s, today, voices.length])

  const fits = (w: Word, f = filter) => passes(f, info.get(w)!.k, info.get(w)!.tricky)
  const open = (w: Word, searched = false) => {
    input.current?.blur()
    greet(w, !searched && info.get(w)!.due)
    setPage({ word: w, revealed: searched })
  }
  const searching = query.trim() !== ''
  const found = useMemo(() => search(query), [query])
  const hits = found.words.filter((w) => fits(w))

  // Teemat tulevat näkyviin muutama kerrallaan, joten välilehti aukeaa heti, vaikka sanoja on satoja.
  const [shown, setShown] = useState(start.current ? UNITS.length : 2)
  useEffect(() => {
    if (shown >= UNITS.length) return
    const t = setTimeout(() => setShown(shown + 2), 16)
    return () => clearTimeout(t)
  }, [shown])
  useLayoutEffect(() => {
    if (start.current) window.scrollTo(0, start.current.scroll)
    kept = null
  }, [])

  const list = useMemo(
    () =>
      UNITS.flatMap((_, i) => {
        const words = BY_UNIT[i].filter((w) => fits(w))
        return words.length ? [<Theme key={`${filter} ${i}`} unit={i} words={words} info={info} plain={filter !== 'all' && filter !== 'new'} onOpen={open} />] : []
      }),
    [info, filter],
  )
  const choose = (f: Filter) => {
    setFilter(f)
    setShown(2)
    setLimit(RESULTS)
  }
  const ask = (text: string) => {
    setQuery(text)
    setLimit(RESULTS)
    if (!text.trim()) setShown(2)
  }
  const play: Nav['onPlay'] = (game, unit, word) => {
    kept = { query, filter, scroll: window.scrollY, word: (word ? WORD_BY_ID.get(word) : page?.word) ?? null }
    onPlay(game, unit, word)
  }

  return (
    <div class="screen sanat">
      <h1>Sanat</h1>
      <div class="search-bar">
        <form class="search" role="search" onSubmit={(e) => (e.preventDefault(), input.current?.blur())}>
          <svg class="icon" width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M10.5 4a6.5 6.5 0 1 1 0 13a6.5 6.5 0 0 1 0 -13M15.5 15.5L20 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
          </svg>
          <input
            ref={input}
            type="text"
            inputMode="search"
            enterkeyhint="search"
            value={query}
            placeholder="Hae: 你好, nihao tai hei"
            aria-label="Hae sanaa merkillä, pinyinillä tai suomeksi"
            autocomplete="off"
            autocapitalize="none"
            autocorrect="off"
            spellcheck={false}
            onInput={(e) => ask(e.currentTarget.value)}
          />
          {query && (
            <button
              type="button"
              class="close"
              aria-label="Tyhjennä haku"
              onClick={() => {
                ask('')
                input.current?.focus()
              }}
            >
              <Icon name="close" size={18} />
            </button>
          )}
        </form>
      </div>
      <div class="filters" role="group" aria-label="Näytä sanat">
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => choose(f)}>
            {FILTER_DOT[f] && <i class={`dot ${FILTER_DOT[f]}`} />}
            {FILTER_NAMES[f]} <b>{counts[f]}</b>
          </button>
        ))}
      </div>

      {searching ? (
        <section class="results">
          <p class="note" role="status">
            {hits.length ? `${hits.length} ${hits.length === 1 ? 'sana' : 'sanaa'}${found.loose ? '. Näillä tooneilla ei löytynyt, joten tässä ovat samat kirjaimet.' : ''}` : 'Ei osumia.'}
          </p>
          {hits.length > 0 ? (
            <ul class="words card">
              {hits.slice(0, limit).map((w) => (
                <WordRow key={w.id} word={w} {...info.get(w)!} due={false} onOpen={(x) => open(x, true)} />
              ))}
            </ul>
          ) : found.words.length ? (
            <Empty title={`Sana löytyy, mutta ei kohdasta ${FILTER_NAMES[filter]}.`}>
              <button type="button" class="secondary" onClick={() => choose('all')}>
                Hae kaikista sanoista
              </button>
            </Empty>
          ) : (
            <NotFound query={query} info={info} onOpen={(w) => open(w, true)} />
          )}
          {hits.length > limit && (
            <button type="button" class="link" onClick={() => setLimit(limit + RESULTS)}>
              Näytä lisää
            </button>
          )}
        </section>
      ) : (
        <>
          {filter === 'tricky' && <TrickyInfo s={s} words={tricky} onPlay={() => onPlay('rescue')} />}
          {list.length ? list.slice(0, shown) : filter === 'tricky' ? null : <NothingYet filter={filter} />}
        </>
      )}
      {page && <WordPage {...page} onClose={() => setPage(null)} onPlay={play} onReview={onReview} />}
    </div>
  )
}

interface ThemeProps {
  unit: number
  words: Word[]
  info: Map<Word, Info>
  /** Suodatettu lista: pelkät sanat ilman vinkkejä. */
  plain: boolean
  onOpen: (w: Word) => void
}

/** Teeman sanat. Kokonaan edessä oleva teema on vain kurkistus, jonka voi avata. */
function Theme({ unit, words, info, plain, onOpen }: ThemeProps) {
  const u = UNITS[unit]
  const ahead = BY_UNIT[unit].every((w) => info.get(w)!.k === 'new')
  const [open, setOpen] = useState(!ahead)
  // Kun teeman ensimmäinen sana alkaa, lista avautuu.
  useEffect(() => {
    if (!ahead) setOpen(true)
  }, [ahead])
  return (
    <section class={ahead ? 'theme ahead-theme' : 'theme'}>
      <h2>
        <span aria-hidden="true">{u.emoji}</span> {u.title}
      </h2>
      {!open ? (
        <button type="button" class="theme-peek" aria-expanded={false} onClick={() => setOpen(true)}>
          <span lang="zh-CN" aria-hidden="true">
            {words
              .slice(0, 7)
              .map((w) => w.hanzi)
              .join(' ')}
          </span>
          <small>{words.length} sanaa tulossa. Kurkista</small>
          <Icon name="chevron" size={18} />
        </button>
      ) : (
        <>
          {!plain && (
            <details class="tip-toggle">
              <summary>
                {u.tipTitle}
                <Icon name="chevron" size={18} />
              </summary>
              <TipCard unit={unit} title={false} />
            </details>
          )}
          <ul class="words card">
            {words.map((w) => (
              <WordRow key={w.id} word={w} {...info.get(w)!} {...(plain && { tricky: false })} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
    </section>
  )
}

/* ---------- Tyhjät näkymät ---------- */

const Empty = ({ title, children }: { title: string; children?: ComponentChildren }) => (
  <div class="card empty">
    <Panda size={84} mood="calm" />
    <p>
      <b>{title}</b>
    </p>
    {children}
  </div>
)

function NotFound({ query, info, onOpen }: { query: string; info: Map<Word, Info>; onOpen: (w: Word) => void }) {
  const close = useMemo(() => nearest(query), [query])
  return (
    <>
      <Empty title="Tätä sanaa en löytänyt.">
        <p>
          Hae merkillä, pinyinillä tai suomen sanan perusmuodolla: <i>syödä</i>, ei <i>syön</i>. Sovelluksessa on {WORDS.length} sanaa, joten kaikkea täältä ei löydy.
        </p>
      </Empty>
      {close.length > 0 && (
        <>
          <h2>Tarkoititko jotakin näistä?</h2>
          <ul class="words card">
            {close.map((w) => (
              <WordRow key={w.id} word={w} {...info.get(w)!} due={false} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
    </>
  )
}

const NOTHING: Record<Exclude<Filter, 'tricky' | 'all'>, [string, string]> = {
  learning: ['Mitään ei ole juuri nyt opettelussa.', 'Tänne tulevat uudet sanat, kunnes ne alkavat pysyä mielessä. Uusia saat etusivun harjoituksesta.'],
  firm: ['Täällä on vielä hiljaista.', 'Sana siirtyy tänne, kun muistat sen monen päivän tauon jälkeen.'],
  new: ['Olet aloittanut kaikki sanat!', 'Kertaukset pitävät ne mielessä.'],
}

function NothingYet({ filter }: { filter: Filter }) {
  const [title, text] = NOTHING[filter as keyof typeof NOTHING] ?? ['Ei sanoja.', '']
  return (
    <Empty title={title}>
      <p>{text}</p>
    </Empty>
  )
}
