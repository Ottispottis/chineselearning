import type { Game } from './App'
import { useEffect, useMemo, useState } from 'preact/hooks'
import { UNITS, WORDS } from '../content/vocab'
import { dayKey, dayLog, dueToday, isActiveDay, isStarted, nextDayStart, nextNewWords, streak, BACKLOG_LIMIT } from '../lib/srs'
import { canHear, unlockSpeech, useVoices, voicesPending } from '../lib/speech'
import { matchReadiness, MATCH_SECONDS, type MatchReadiness } from '../lib/match'
import { getState, loadProblem, useStore } from '../lib/store'
import { Bubble, Contour, Icon, Panda, Seal } from './bits'
import { shownStage } from './Panda'
import { Journey } from './Journey'
import { Growth } from './Rewards'

const DAY_NAMES = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la']

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent)

// Katsotaan heti latauksen jälkeen, ennen kuin uusia kortteja ehtii syntyä.
const rescued = Object.keys(getState().cards).length > 0

export function Home({ onStart, onPlay, onTones, onSettings }: { onStart: () => void; onPlay: (game: Game, unit?: number) => void; onTones: () => void; onSettings: () => void }) {
  const s = useStore()
  const voices = useVoices()
  const [, refresh] = useState(0)
  // Auki jäänyt sovellus näyttäisi muuten eilisen luvut, kun siihen palataan.
  useEffect(() => {
    const onShow = () => document.visibilityState === 'visible' && refresh((n) => n + 1)
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [])
  const now = Date.now()
  const today = dayKey(now)
  // Kaikki sanat käydään läpi vain, kun edistyminen, päivä tai äänet muuttuvat.
  const { due, fresh, started, game } = useMemo(() => {
    const due = dueToday(s, now, canHear)
    return {
      due,
      fresh: nextNewWords(s, now, due.length, s.settings.newPerDay),
      started: WORDS.filter((w) => isStarted(s, w.id)).length,
      game: matchReadiness(s, now, 'read', canHear),
    }
  }, [s, today, voices.length])
  const log = dayLog(s, now)
  const days = streak(s, now)
  const nothing = due.length + fresh.length === 0
  const firstTime = started === 0

  const week = Array.from({ length: 7 }, (_, i) => {
    // Opiskelupäivän keskeltä, koska päivä vaihtuu vasta aamuyöllä.
    const t = new Date(nextDayStart(now) - 12 * 3_600_000)
    t.setDate(t.getDate() - 6 + i)
    const d = s.days[dayKey(t.getTime())]
    return { name: DAY_NAMES[t.getDay()], done: isActiveDay(d), today: i === 6 }
  })

  const install = isIos && !isStandalone() && (
    <p class="alert">
      <b>Lisää sovellus Koti-valikkoon.</b> Paina Safarissa Jaa <Icon name="share" size={17} /> ja valitse Lisää Koti-valikkoon. Muuten Safari voi poistaa
      edistymisesi, jos et avaa sivua viikkoon.
      {firstTime ? ' Tee tämä ennen ensimmäistä harjoitusta, koska edistyminen ei siirry mukana.' : ' Ota ensin varmuuskopio Minä-välilehdellä, koska edistyminen ei siirry mukana.'}
    </p>
  )

  return (
    <div class="screen home">
      <header class={`hero s${shownStage()}`}>
        <Panda mood={nothing ? 'sleepy' : log.reviews ? 'happy' : 'calm'} size={104} />
        {firstTime ? (
          <Bubble zh="你好!">Aloitetaan alusta. Jos sana on tuttu vaikka Duolingosta, pääset suoraan testiin.</Bubble>
        ) : nothing ? (
          <Bubble zh="休息吧!">Päivän työ on tehty. Muisti vahvistuu levossa, joten nähdään huomenna.</Bubble>
        ) : (
          <Bubble zh={log.reviews ? '加油!' : '你好!'}>
            {log.reviews ? 'Hyvin menee! Tälle päivälle on vielä vähän jäljellä.' : 'Yritä muistaa ennen kuin katsot vastauksen. Juuri se opettaa.'}
          </Bubble>
        )}
      </header>

      {loadProblem !== null && (
        <p class="alert calm">
          {rescued ? (
            <>
              <b>Osa tallennetuista tiedoista oli vioittunut.</b> Muu edistymisesi saatiin talteen, ja alkuperäisistä tiedoista jää kopio tähän laitteeseen.
            </>
          ) : (
            <>
              <b>Tallennettua edistymistä ei voitu lukea.</b> Siitä jää kopio tähän laitteeseen. Jos sinulla on varmuuskopio, palauta se Minä-välilehdellä.
            </>
          )}
        </p>
      )}
      {firstTime && install}

      <section class="today card" aria-label="Tänään">
        <div class="counts">
          <div>
            <b>{due.length}</b> {due.length === 1 ? 'kerrattava' : 'kerrattavaa'}
          </div>
          <div>
            <b>{fresh.length}</b> {fresh.length === 1 ? 'uusi sana' : 'uutta sanaa'}
          </div>
        </div>
        <button
          type="button"
          class="primary"
          disabled={nothing}
          onClick={() => {
            unlockSpeech()
            onStart()
          }}
        >
          {nothing ? 'Valmis tältä päivältä' : log.reviews ? 'Jatka' : 'Aloita'}
        </button>
        {due.length > BACKLOG_LIMIT && <p class="note">Kerrataan ensin vanhat. Uusia sanoja tulee, kun rästit vähenevät.</p>}
        {fresh.length > 0 && (
          <p class="from">
            Uudet sanat: <span aria-hidden="true">{UNITS[fresh[0].unit].emoji}</span> {UNITS[fresh[0].unit].title}
          </p>
        )}
      </section>

      <section class="extras" aria-label="Lisäharjoitukset">
        <PlayMatch game={game} best={Math.max(s.best.read, s.best.listen)} onPlay={() => onPlay('match')} />
        <button type="button" class="extra" onClick={onTones}>
          <span class="extra-art tones" aria-hidden="true">
            <Contour tone={2} size={30} />
            <Contour tone={4} size={30} />
          </span>
          <b>Toonikorva</b>
          <small>{log.tones ? `Tänään ${log.tones} ${log.tones === 1 ? 'kuuntelu' : 'kuuntelua'}` : 'Erota toonit, 2 minuuttia'}</small>
        </button>
      </section>

      <Growth s={s} />

      <section class="week card" aria-label="Viimeiset seitsemän päivää">
        <p>
          {days ? (
            <>
              <b>{days}</b> {days === 1 ? 'päivä' : 'päivää'} putkeen
            </>
          ) : (
            'Aloita putki tänään'
          )}
        </p>
        <ol>
          {week.map((d, i) => (
            <li key={i} class={`${d.done ? 'done' : ''} ${d.today ? 'now' : ''}`}>
              <span class="day">{d.done && <Seal />}</span>
              {d.name}
              <span class="sr">{d.done ? ', harjoiteltu' : ', ei harjoiteltu'}</span>
            </li>
          ))}
        </ol>
      </section>

      {!canHear('我') && !voicesPending() && (
        <button type="button" class="alert" onClick={onSettings}>
          <b>Ääniä ei saatu ladattua.</b> Kuunteluharjoitukset ovat tauolla. Avaa sovellus uudelleen, kun netti toimii.
        </button>
      )}
      {!firstTime && install}

      <Journey s={s} onMatch={(unit) => onPlay('match', unit)} />
    </div>
  )
}

function PlayMatch({ game, best, onPlay }: { game: MatchReadiness; best: number; onPlay: () => void }) {
  const { ready } = game
  return (
    <button type="button" class="extra" disabled={!ready} onClick={onPlay}>
      <span class="extra-art" aria-hidden="true">
        <i class="tile" lang="zh-CN">
          {ready ? '好' : <Icon name="lock" size={20} />}
        </i>
        <i class="tile fi">{ready ? 'hyvä' : '?'}</i>
      </span>
      <b>Pikapari</b>
      <small>
        {game.ready
          ? best
            ? `Ennätys ${best} ${best === 1 ? 'pari' : 'paria'}`
            : `Yhdistä sanat, ${MATCH_SECONDS} sekuntia`
          : game.reason === 'due'
            ? 'Aukeaa, kun olet kerrannut päivän sanat'
            : `Aukeaa, kun aloitat vielä ${game.missing} ${game.missing === 1 ? 'sanan' : 'sanaa'}`}
      </small>
    </button>
  )
}
