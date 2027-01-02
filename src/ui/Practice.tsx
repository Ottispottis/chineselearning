import { useMemo } from 'preact/hooks'
import type { Game } from './App'
import { STRUCTURES } from '../content/grammar'
import { freshStructure, grammarReadiness, masteredCount, openStructures, mastery } from '../lib/grammar'
import { matchReadiness, MATCH_SECONDS } from '../lib/match'
import { numbersReadiness } from '../lib/numbers'
import { PRACTICES, suggestPractice, wordsReadiness, type DrillReadiness, type Practice } from '../lib/practice'
import { buildReadiness } from '../lib/sentences'
import { speakReadiness } from '../lib/speakcheck'
import { canHear } from '../lib/speech'
import { STORIES } from '../content/stories'
import { finishedCount, freshStory, isFinished, missingWords, nextStory } from '../lib/stories'
import { dayLog } from '../lib/srs'
import type { State } from '../lib/store'
import { suggestRescue } from '../lib/tricky'
import { Contour, Icon } from './bits'
import { TrickyCard } from './Tricky'

// Harjoitukset kertausten lisäksi: etusivun ryhmä, päivän ehdotus ja teeman omat harjoitukset.

const ABOUT: Record<Practice, { name: string; short: string; long: string }> = {
  tones: { name: 'Toonikorva', short: 'Erota toonit', long: 'Kuuntele ja tunnista sävelkulku.' },
  match: { name: 'Pikapari', short: `${MATCH_SECONDS} sekuntia`, long: 'Yhdistä merkit ja merkitykset aikaa vastaan.' },
  speak: { name: 'Puhu', short: 'Sano ääneen', long: 'Sano sanat itse ääneen.' },
  build: { name: 'Lauseet', short: 'Rakenna lause', long: 'Ymmärrä ja rakenna lauseita tutuista sanoista.' },
  write: { name: 'Piirrä merkki', short: 'Sormella', long: 'Kirjoita merkit sormella, veto kerrallaan.' },
  story: { name: 'Tarinat', short: 'Lue ja kuuntele', long: 'Kuuntele ja lue tarina tutuilla sanoilla.' },
  grammar: { name: 'Rakenteet', short: 'Miten lause toimii', long: 'Katso, miten lause rakentuu, ja kokeile heti itse.' },
  number: { name: 'Numerokorva', short: 'Hinnat, kellot', long: 'Kuule hinta, kellonaika tai numero ja vastaa.' },
}

/** Ne, jotka voi rajata yhteen teemaan. */
const GAMES: Game[] = ['match', 'speak', 'build', 'write', 'story', 'grammar']

export type Ready = Record<Practice, DrillReadiness>

/** Mitä voi harjoitella juuri nyt. Käy sanat läpi, joten laske vain, kun tila, päivä tai äänet muuttuvat. */
export function practiceReady(s: State, now: number, unit?: number): Ready {
  const match = matchReadiness(s, now, 'read', canHear, unit)
  return {
    tones: { ready: true },
    match: match.ready ? match : { ready: false, reason: match.reason === 'due' ? 'due' : 'words', missing: match.missing },
    speak: speakReadiness(s, unit),
    build: buildReadiness(s, now, canHear, unit),
    write: wordsReadiness(s, unit),
    story: storyReady(s, unit),
    grammar: grammarReadiness(s, unit),
    number: numbersReadiness(s),
  }
}

/** Kirjahyllyyn pääsee aina. Teeman oma tarina aukeaa, kun sen sanat on aloitettu. */
function storyReady(s: State, unit?: number): DrillReadiness {
  const story = STORIES.find((x) => x.unit === unit)
  const missing = !story || isFinished(s, story) ? 0 : missingWords(s, story).length
  return missing ? { ready: false, reason: 'words', missing } : { ready: true }
}

/** Mitä hyllyssä odottaa: uusi tarina, luettujen määrä tai puuttuvat sanat. */
function storyStatus(s: State, unit?: number): string {
  const own = STORIES.find((x) => x.unit === unit)
  if (own) return isFinished(s, own) ? 'Luettu' : 'Uusi tarina'
  const next = nextStory(s)
  if (freshStory(s)) return 'Uusi tarina'
  const read = finishedCount(s)
  return read || !next ? `${read}/${STORIES.length} luettu` : `Aloita vielä ${missingWords(s, next).length}\u00a0sanaa`
}

/** Uusi rakenne odottaa, tai montako on jo hallussa. */
function grammarStatus(s: State, unit?: number): string {
  const open = openStructures(s, unit)
  const fresh = unit === undefined ? freshStructure(s) : open.some((x) => mastery(s, x) === 0)
  if (fresh) return 'Uusi rakenne'
  return unit === undefined ? `${masteredCount(s)}/${STRUCTURES.length} hallussa` : `${open.filter((x) => mastery(s, x) === 3).length}/${STRUCTURES.filter((x) => x.unit === unit).length} hallussa`
}

/** Mitä puuttuu, tai miten tänään on sujunut. */
function status(s: State, now: number, p: Practice, r: DrillReadiness, unit?: number): string {
  // Numerokorva tarvitsee juuri luvut, joten pelkkä määrä johtaisi harhaan.
  if (!r.ready && p === 'number') return 'Tarvitset luvut\u00a01–10'
  if (!r.ready) return r.reason === 'due' ? 'Kertaa ensin päivän sanat' : `Aloita vielä ${r.missing}\u00a0${r.missing === 1 ? 'sana' : 'sanaa'}`
  if (p === 'story') return storyStatus(s, unit)
  if (p === 'grammar') return grammarStatus(s, unit)
  const log = dayLog(s, now)
  const n = p === 'tones' ? log.tones : p === 'match' ? log.pairs : (log.drills?.[p] ?? 0)
  if (n) return `Tänään ${n}`
  const best = Math.max(s.best.read, s.best.listen)
  return p === 'match' && best ? `Ennätys ${best}` : ABOUT[p].short
}

/** Kuva kertoo, mitä tehdään: kuunnellaan, yhdistetään, puhutaan, rakennetaan tai piirretään. */
function Art({ p, locked = false }: { p: Practice; locked?: boolean }) {
  return (
    <span class={`drill-art ${p}`} aria-hidden="true">
      {p === 'tones' && <Contour tone={2} size={30} />}
      {p === 'match' && (
        <>
          <i lang="zh-CN">好</i>
          <i class="fi">ok</i>
        </>
      )}
      {p === 'speak' && (
        <svg viewBox="0 0 32 32" width="32" height="32">
          <rect x="11.5" y="4" width="9" height="15" rx="4.5" fill="currentColor" />
          <path d="M7 15.5a9 9 0 0 0 18 0M16 24.5V28M11.5 28h9" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
        </svg>
      )}
      {p === 'build' && (
        <svg viewBox="0 0 32 32" width="32" height="32">
          <rect x="3" y="17" width="11" height="11" rx="3" fill="currentColor" />
          <rect x="17.5" y="17" width="11" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="3.4 2.6" />
          <rect x="17" y="3" width="11" height="11" rx="3" fill="currentColor" transform="rotate(12 22.5 8.5)" />
        </svg>
      )}
      {p === 'write' && (
        <svg viewBox="0 0 32 32" width="32" height="32">
          <path d="M26.5 3.5l2.5 2.3-10.5 13-3.6-3.3z" fill="currentColor" />
          <path d="M13.5 17l3.4 3.1c-1 4-4.7 5.9-9.9 5.4 2.2-1.5 2-5.7 6.5-8.5z" fill="currentColor" />
          <path d="M4 29.3h21" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" />
        </svg>
      )}
      {p === 'story' && (
        <svg viewBox="0 0 32 32" width="32" height="32">
          <path d="M16 8Q10 4 3 6v19q7-2 13 2z" fill="currentColor" />
          <path d="M16 8q6-4 13-2v19q-7-2-13 2z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" />
        </svg>
      )}
      {p === 'grammar' && (
        <svg viewBox="0 0 32 32" width="32" height="32">
          <rect x="2.5" y="18" width="12" height="10" rx="2.6" fill="currentColor" />
          <rect x="17.5" y="18" width="12" height="10" rx="2.6" fill="currentColor" />
          <rect x="10" y="5" width="12" height="10" rx="2.6" fill="none" stroke="currentColor" stroke-width="2.4" />
        </svg>
      )}
      {p === 'number' && (
        <svg viewBox="0 0 32 32" width="32" height="32">
          <path d="M3.5 5.5a2 2 0 0 1 2-2h10.2L29 16.8 16.8 29 3.5 15.7z" fill="currentColor" />
          <circle cx="9" cy="9" r="2.3" fill="var(--surface)" />
          <path d="M13.2 14.2l3.1-.6-1 6.8M18.9 12.7l4.6 4.6-5.2 2" fill="none" stroke="var(--surface)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      )}
      {locked && (
        <span class="lock">
          <Icon name="lock" size={13} />
        </span>
      )}
    </span>
  )
}

interface ListProps {
  s: State
  now: number
  ready: Ready
  onPlay: (p: Practice) => void
  unit?: number
}

function Cells({ s, now, ready, onPlay, items, unit }: ListProps & { items: readonly Practice[] }) {
  return (
    <div class="drill-grid">
      {items.map((p) => (
        <button key={p} type="button" class="drill" disabled={!ready[p].ready} onClick={() => onPlay(p)}>
          <Art p={p} locked={!ready[p].ready} />
          <span>
            <b>{p === 'write' ? 'Piirrä' : p === 'number' ? 'Numerot' : p === 'story' && unit !== undefined ? 'Tarina' : ABOUT[p].name}</b>
            <small>{status(s, now, p, ready[p], unit)}</small>
          </span>
        </button>
      ))}
    </div>
  )
}

const ORDER: Practice[] = ['speak', 'build', 'write', 'match', 'tones', 'story', 'grammar', 'number']

/** Etusivun ruudukko kahdessa osassa: kahdeksan samanlaista korttia peräkkäin olisi silmälle yksi muuri. */
const GROUPS: Array<[title: string, items: Practice[]]> = [
  ['Kuuntele ja puhu', ['speak', 'tones', 'story', 'number']],
  ['Lue ja rakenna', ['build', 'grammar', 'write', 'match']],
]

const why = (days: number | null) => (days === null ? 'Et ole vielä kokeillut tätä.' : days === 1 ? 'Tätä et ole tehnyt vielä tänään.' : `Viime kerrasta on ${days} päivää.`)

interface GroupProps extends Omit<ListProps, 'onPlay' | 'unit'> {
  firstTime: boolean
  /** Päivän kertauksia tai uusia sanoja on vielä jäljellä */
  pending: boolean
  onPlay: (p: Practice | 'rescue') => void
}

/**
 * Etusivun ryhmä. Korostettuna on enintään yksi asia kerrallaan: ensin päivän sanat omassa kortissaan,
 * sitten kinkkiset sanat, jos niitä on, ja lopuksi päivän ehdotus. Kaikki muut löytyvät ruudukosta.
 */
export function PracticeGroup({ s, now, ready, firstTime, pending, onPlay }: GroupProps) {
  const tricky = useMemo(() => !pending && suggestRescue(s, now, canHear) > 0, [s, now, pending])
  const pick = firstTime ? { practice: 'tones' as const, days: null } : suggestPractice(s, now, (p) => ready[p].ready && (p !== 'story' || !!freshStory(s)))
  const shown = firstTime || (!pending && !tricky) ? pick : null
  const open = (items: Practice[]) => items.filter((p) => p !== shown?.practice).sort((a, b) => Number(ready[b].ready) - Number(ready[a].ready))
  return (
    <section class="drills" aria-labelledby="drills-title">
      <h2 id="drills-title">{firstTime ? 'Kokeile korvaasi' : 'Harjoittele lisää'}</h2>
      {tricky && <TrickyCard s={s} now={now} onPlay={() => onPlay('rescue')} />}
      {shown && (
        <button type="button" class={`drill suggested ${firstTime ? 'quiet' : ''}`} onClick={() => onPlay(shown.practice)}>
          <Art p={shown.practice} />
          <span>
            {!firstTime && <em>Päivän ehdotus</em>}
            <b>{ABOUT[shown.practice].name}</b>
            <small>{firstTime ? 'Kuuntele ja tunnista sävelkulku. Sanoja ei tarvitse vielä osata.' : shown.days === null ? `${why(null)} ${ABOUT[shown.practice].long}` : why(shown.days)}</small>
          </span>
          <Icon name="chevron" size={20} />
        </button>
      )}
      {firstTime ? (
        <p class="note">Puhuminen, lauseet, tarinat ja muut harjoitukset aukeavat yksi kerrallaan, kun aloitat ensimmäisiä sanojasi.</p>
      ) : pending ? (
        <p class="note">Aloita päivän sanoista. Nämä sopivat niiden jälkeen tai milloin vain.</p>
      ) : (
        !pick && <p class="note">Olet tehnyt tänään kaikkia {PRACTICES.every((p) => ready[p].ready) ? '' : 'avoimia '}harjoituksia. Hieno päivä! Jatkaa saa, mutta levätäkin kannattaa.</p>
      )}
      {!firstTime &&
        GROUPS.map(([title, items]) => (
          <section key={title} class="drill-group" aria-label={title}>
            <h3>{title}</h3>
            <Cells s={s} now={now} ready={ready} onPlay={onPlay} items={open(items)} />
          </section>
        ))}
    </section>
  )
}

/** Teeman omat harjoitukset kartan ikkunassa. */
export const UnitPractice = (props: ListProps) => {
  // Jokaisella teemalla ei ole omaa tarinaa tai rakennetta.
  const own = (p: Practice) => (p === 'story' ? STORIES : p === 'grammar' ? STRUCTURES : [props]).some((x) => x.unit === props.unit)
  return <Cells {...props} items={ORDER.filter((p) => (GAMES as string[]).includes(p) && own(p))} />
}
