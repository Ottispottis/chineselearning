import { useEffect, useState } from 'preact/hooks'
import { UNITS, WORDS } from '../content/vocab'
import { dayKey, dayLog, dueToday, isStarted, nextDayStart, nextNewWords, strength, streak, BACKLOG_LIMIT } from '../lib/srs'
import { canHear, unlockSpeech, useVoices, voicesPending } from '../lib/speech'
import { getState, loadProblem, useStore } from '../lib/store'
import { Bar, Bubble, Icon, Panda, Seal } from './bits'

const DAY_NAMES = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la']

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent)

// Katsotaan heti latauksen jälkeen, ennen kuin uusia kortteja ehtii syntyä.
const rescued = Object.keys(getState().cards).length > 0

export function Home({ onStart, onMatch, onTones, onSettings }: { onStart: () => void; onMatch: (unit?: number) => void; onTones: () => void; onSettings: () => void }) {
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
  const due = dueToday(s, now, canHear)
  const fresh = nextNewWords(s, now, due.length, s.settings.newPerDay)
  const log = dayLog(s, now)
  const days = streak(s, now)
  const started = WORDS.filter((w) => isStarted(s, w.id)).length
  const nothing = due.length + fresh.length === 0
  const firstTime = started === 0

  const week = Array.from({ length: 7 }, (_, i) => {
    // Opiskelupäivän keskeltä, koska päivä vaihtuu vasta aamuyöllä.
    const t = new Date(nextDayStart(now) - 12 * 3_600_000)
    t.setDate(t.getDate() - 6 + i)
    const d = s.days[dayKey(t.getTime())]
    return { name: DAY_NAMES[t.getDay()], done: !!d && d.reviews + d.tones > 0, today: i === 6 }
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
      <header class="hero">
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
        <button type="button" class="secondary" onClick={() => onMatch()}>
          Pikapari
        </button>
        <button type="button" class="secondary" onClick={onTones}>
          {log.tones ? `Toonikorva: tänään ${log.tones} kuuntelua` : 'Harjoita toonikorvaa 2 minuuttia'}
        </button>
      </section>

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

      {voices.length === 0 && !voicesPending() && (
        <button type="button" class="alert" onClick={onSettings}>
          <b>Kiinankielistä ääntä ei löytynyt.</b> Lauseet ja muutama sana jäävät siksi ilman ääntä. Katso ohje Minä-välilehdeltä.
        </button>
      )}
      {!firstTime && install}

      <section>
        <h2>Matka</h2>
        <ol class="units">
          {UNITS.map((u, i) => {
            const words = WORDS.filter((w) => w.unit === i)
            const begun = words.filter((w) => isStarted(s, w.id)).length
            const firm = words.filter((w) => ['growing', 'strong'].includes(strength(s, w.id))).length
            return (
              <li key={u.title} class={`${begun ? 'begun' : ''} ${begun === words.length ? 'full' : ''}`}>
                <span class="emoji" aria-hidden="true">
                  {u.emoji}
                </span>
                <div>
                  <b>{u.title}</b>
                  <Bar value={begun / words.length} solid={firm / words.length} label={`${begun}/${words.length} sanaa aloitettu`} />
                  <small>{begun ? `${begun}/${words.length} aloitettu${firm ? `, ${firm} pysyy muistissa` : ''}` : `${words.length} sanaa`}</small>
                </div>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
