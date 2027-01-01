import { UNITS, WORDS } from '../content/vocab'
import { dayKey, dayLog, dueToday, isStarted, nextNewWords, strength, streak, BACKLOG_LIMIT } from '../lib/srs'
import { unlockSpeech, useVoices } from '../lib/speech'
import { useStore } from '../lib/store'
import { Bar, Bubble, Panda } from './bits'

const DAY_NAMES = ['su', 'ma', 'ti', 'ke', 'to', 'pe', 'la']

const isStandalone = () =>
  matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent)

export function Home({ onStart, onTones, onSettings }: { onStart: () => void; onTones: () => void; onSettings: () => void }) {
  const s = useStore()
  const voices = useVoices()
  const now = Date.now()
  const due = dueToday(s, now, voices.length > 0)
  const fresh = nextNewWords(s, now, due.length, s.settings.newPerDay)
  const log = dayLog(s, now)
  const days = streak(s, now)
  const started = WORDS.filter((w) => isStarted(s, w.id)).length
  const nothing = due.length + fresh.length === 0
  const firstTime = started === 0

  const week = Array.from({ length: 7 }, (_, i) => {
    const t = new Date(now)
    t.setDate(t.getDate() - 6 + i)
    const d = s.days[dayKey(t.getTime())]
    const key = new Date(`${dayKey(t.getTime())}T12:00`)
    return { name: DAY_NAMES[key.getDay()], done: !!d && d.reviews + d.tones > 0, today: i === 6 }
  })

  return (
    <div class="screen home">
      <header class="hero">
        <Panda mood={nothing ? 'sleepy' : log.reviews ? 'happy' : 'calm'} size={104} />
        {firstTime ? (
          <Bubble zh="你好!">Aloitetaan alusta. Jos sana on tuttu Duolingosta, voit ohittaa sen testillä.</Bubble>
        ) : nothing ? (
          <Bubble zh="休息吧!">Päivän työ on tehty. Muisti vahvistuu levossa, joten nähdään huomenna.</Bubble>
        ) : (
          <Bubble zh={log.reviews ? '加油!' : '你好!'}>
            {log.reviews ? 'Hyvä! Vielä vähän jäljellä tälle päivälle.' : 'Yritä muistaa ennen kuin katsot vastauksen. Juuri se opettaa.'}
          </Bubble>
        )}
      </header>

      <section class="today">
        <div class="counts">
          <div>
            <b>{due.length}</b> kerrattavaa
          </div>
          <div>
            <b>{fresh.length}</b> uutta sanaa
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
          {nothing ? 'Valmista tältä päivältä' : log.reviews ? 'Jatka' : 'Aloita'}
        </button>
        {due.length > BACKLOG_LIMIT && <p class="note">Kerrataan ensin vanhat. Uusia sanoja tulee, kun rästit vähenevät.</p>}
        <button type="button" class="secondary" onClick={onTones}>
          {log.tones ? `Toonikorva: ${log.tones} harjoiteltu tänään` : 'Treenaa toonikorvaa 2 minuuttia'}
        </button>
      </section>

      <section class="week" aria-label={`${days} päivän putki`}>
        <p>
          <b>{days}</b> {days === 1 ? 'päivä' : 'päivää'} putkeen
        </p>
        <ol>
          {week.map((d, i) => (
            <li key={i} class={`${d.done ? 'done' : ''} ${d.today ? 'now' : ''}`}>
              <i />
              {d.name}
            </li>
          ))}
        </ol>
      </section>

      {voices.length === 0 && (
        <button type="button" class="alert" onClick={onSettings}>
          <b>Kiinankielistä ääntä ei löytynyt.</b> Kuunteluharjoitukset ovat tauolla. Katso ohje asetuksista.
        </button>
      )}
      {isIos && !isStandalone() && (
        <p class="alert">
          <b>Lisää sovellus Koti-valikkoon.</b> Paina Safarissa Jaa ja valitse Lisää Koti-valikkoon. Muuten Safari voi poistaa edistymisesi, jos et avaa sivua
          viikkoon. Tee tämä ennen ensimmäistä harjoitusta, koska edistyminen ei siirry mukana.
        </p>
      )}

      <section>
        <h2>Matka</h2>
        <ol class="units">
          {UNITS.map((u, i) => {
            const words = WORDS.filter((w) => w.unit === i)
            const begun = words.filter((w) => isStarted(s, w.id)).length
            const firm = words.filter((w) => ['growing', 'strong'].includes(strength(s, w.id))).length
            return (
              <li key={u.title} class={begun ? 'begun' : ''}>
                <span class="emoji" aria-hidden="true">
                  {u.emoji}
                </span>
                <div>
                  <b>{u.title}</b>
                  <Bar value={begun / words.length} label={`${begun}/${words.length} aloitettu`} />
                  <small>{begun ? `${begun}/${words.length} aloitettu, ${firm} pysyy muistissa` : `${words.length} sanaa`}</small>
                </div>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
