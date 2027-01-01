import { useRef, useState } from 'preact/hooks'
import { isRobotic, preferredVoice, speak, useVoices, voicesPending } from '../lib/speech'
import { getState, parseState, saveFailed, setState, update, useStore } from '../lib/store'
import { dayKey } from '../lib/srs'
import { Icon } from './bits'

const METHODS: Array<[title: string, text: string, source: string]> = [
  [
    'Muista ensin, katso sitten',
    'Muistista hakeminen vahvistaa muistijälkeä enemmän kuin saman asian lukeminen uudelleen. Siksi vastaus on aina ensin piilossa.',
    'Roediger & Karpicke 2006; Dunlosky ym. 2013',
  ],
  [
    'Kertaus juuri ennen unohtamista',
    'Hajautettu kertaus voittaa pänttäämisen. Sovellus arvioi jokaiselle sanalle erikseen, milloin muistat sen enää noin 90 prosentin varmuudella, ja kysyy sen silloin (FSRS-algoritmi).',
    'Cepeda ym. 2006',
  ],
  [
    'Toonikorva useilla äänillä',
    'Toonien kuulemista voi harjoitella. Tutkimuksessa aikuiset paransivat tunnistustaan noin 21 prosenttiyksikköä, ja taito säilyi puoli vuotta. Harjoittelussa vaihtelivat sanat ja puhujat.',
    'Wang, Spence, Jongman & Sereno 1999',
  ],
  [
    'Lauseita, jotka ymmärrät',
    'Tekstiä ymmärtää ilman apua, kun lähes kaikki sen sanat ovat tuttuja. Siksi jokaisessa esimerkkilauseessa on vain jo esiteltyjä sanoja ja opeteltava sana.',
    'Hu & Nation 2000',
  ],
  [
    'Kuulet, luet ja tuotat',
    'Ymmärtäminen ja tuottaminen ovat eri taitoja. Kun tunnistat sanan varmasti, alat tuottaa sen itse toonin kanssa.',
    'Nation 2007',
  ],
  ['Lyhyet selitykset suomeksi', 'Kielioppi ja ääntäminen selitetään lyhyesti, koska suora opetus tehoaa paremmin kuin pelkkä altistus.', 'Norris & Ortega 2000'],
]

export function Settings() {
  const s = useStore()
  const voices = useVoices()
  const file = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  const set = (patch: Partial<typeof s.settings>) => update((x) => ({ ...x, settings: { ...x.settings, ...patch } }))

  const exportData = async () => {
    const name = `kiinaa-${dayKey(Date.now())}.json`
    const f = new File([JSON.stringify(getState())], name, { type: 'application/json' })
    if (navigator.canShare?.({ files: [f] })) {
      try {
        await navigator.share({ files: [f] })
        return
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
      }
    }
    const a = document.createElement('a')
    a.href = URL.createObjectURL(f)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  }

  const importData = async (f: File | undefined) => {
    if (!f) return
    try {
      const next = parseState(await f.text())
      const n = Object.keys(next.cards).length
      if (!confirm(`Varmuuskopiossa on ${n} korttia. Korvataanko nykyinen edistyminen?`)) return
      setState(next)
      setMessage(
        saveFailed
          ? 'Varmuuskopio luettiin, mutta sitä ei voitu tallentaa. Edistyminen katoaa, kun suljet sovelluksen. Tarkista puhelimen vapaa tila ja yritä uudelleen.'
          : 'Varmuuskopio palautettu.',
      )
    } catch {
      setMessage('Tiedostoa ei voitu lukea. Nykyinen edistyminen säilyi ennallaan.')
    }
  }

  return (
    <div class="screen settings">
      <h1>Minä</h1>

      <section class="card">
        <h2>Uusia sanoja päivässä</h2>
        <div class="segmented" role="group" aria-label="Uusia sanoja päivässä">
          {[4, 8, 12].map((n) => (
            <button key={n} type="button" aria-pressed={s.settings.newPerDay === n} onClick={() => set({ newPerDay: n })}>
              {n}
              {n === 4 && <small>suositus</small>}
            </button>
          ))}
        </div>
        <p class="note">Karkea arvio: 4 sanalla harjoitteluun kuluu päivässä vajaat 10 minuuttia, 8 sanalla noin vartti. Jokainen uusi sana tuo kertauksia myös tuleville päiville.</p>
      </section>

      <section class="card">
        <h2>Ääni</h2>
        <p>Sanat ja Toonikorva kuuluvat oikeiden ihmisten ääninä. Lauseet ja muutaman sanan lukee puhelimen oma ääni.</p>
        {voices.length > 0 ? (
          <>
            {voices.length > 1 && (
              <label class="field">
                <span>Lauseiden ääni</span>
                <select value={preferredVoice(voices)?.voiceURI ?? ''} onChange={(e) => set({ voice: e.currentTarget.value || null })}>
                  {voices.every(isRobotic) && <option value="">Puhelimen oletusääni</option>}
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div class="field">
              <span>Puhenopeus</span>
              <div class="segmented" role="group" aria-label="Puhenopeus">
              {(
                [
                  [0.65, 'Hidas'],
                  [0.85, 'Rauhallinen'],
                  [1, 'Normaali'],
                ] as const
              ).map(([r, l]) => (
                <button key={r} type="button" aria-pressed={s.settings.rate === r} onClick={() => set({ rate: r })}>
                  {l}
                </button>
              ))}
              </div>
            </div>
            <button type="button" class="secondary" onClick={() => speak('你好！我是你的朋友。')}>
              Testaa puhelimen ääni
            </button>
            {voices.every(isRobotic) && (
              <p class="note">Puhelin tarjoaa selaimelle vain robottimaisia kiinan ääniä. Toonit voivat kuulostaa epäluonnollisilta.</p>
            )}
          </>
        ) : voicesPending() ? (
          <p class="note">Etsitään kiinankielisiä ääniä…</p>
        ) : (
          <p class="alert">
            <b>Kiinankielistä ääntä ei löytynyt.</b> Lataa ääni puhelimen asetuksista alla olevan ohjeen mukaan.
          </p>
        )}
        <details>
          <summary>
            Jos lauseiden ääni puuttuu iPhonesta
            <Icon name="chevron" size={18} />
          </summary>
          <p>
            Avaa Asetukset, Käyttöapu ja sieltä puhuttua sisältöä koskeva kohta (nimi vaihtelee iOS-version mukaan). Valitse Äänet ja kiina (Manner-Kiina), ja lataa
            yksi tai useampi ääni. Avaa sovellus sen jälkeen uudelleen. iPhone antaa selaimelle yleensä vain perusäänen, joten paremman äänen valinta ei välttämättä kuulu täällä.
          </p>
        </details>
      </section>

      <section class="card">
        <h2>Varmuuskopio</h2>
        <p>Edistymisesi on vain tässä laitteessa. Tallenna kopio silloin tällöin, esimerkiksi Tiedostot-sovellukseen.</p>
        <div class="row">
          <button type="button" class="secondary" onClick={exportData}>
            Tallenna kopio
          </button>
          <button type="button" class="secondary" onClick={() => file.current?.click()}>
            Palauta kopio
          </button>
        </div>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            importData(e.currentTarget.files?.[0])
            e.currentTarget.value = ''
          }}
        />
        {message && <p class="note" role="status">{message}</p>}
      </section>

      <section class="card">
        <h2>Mihin opetus perustuu</h2>
        {METHODS.map(([t, d, src]) => (
          <div key={t} class="method">
            <h3>{t}</h3>
            <p>{d}</p>
            <small>{src}</small>
          </div>
        ))}
        <div class="method">
          <h3>Mitä tämä ei korvaa</h3>
          <p>
            Sovellus rakentaa sanaston, korvan ja perusrakenteet. Puhumaan oppii puhumalla, joten ota rinnalle oikeita keskusteluja heti, kun ensimmäiset teemat
            sujuvat. Sanojen äänitteissä on vain kaksi puhujaa, joten kuuntele muutakin aitoa puhetta.
          </p>
        </div>
      </section>

      <section class="card">
        <h2>Äänitteiden tekijät</h2>
        <p>
          <a href="https://github.com/hugolpz/audio-cmn">Audio-CMN</a>, 2015: Chen Wang, Yue Tan, Nicolas Vion ja Hugo Pierre Lopez. Lisenssi{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fi">CC BY-SA 4.0</a>. Äänitteistä on leikattu hiljaisuus ja tasattu voimakkuus.
        </p>
      </section>
    </div>
  )
}
