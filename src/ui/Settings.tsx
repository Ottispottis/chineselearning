import { useRef, useState } from 'preact/hooks'
import { speak, useVoices } from '../lib/speech'
import { getState, parseState, setState, update, useStore } from '../lib/store'
import { dayKey } from '../lib/srs'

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
    'Ymmärtäminen ja tuottaminen ovat eri taitoja. Kun tunnistat sanan varmasti, sinun pitää alkaa tuottaa se itse toonin kanssa.',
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
      setMessage('Varmuuskopio palautettu.')
    } catch {
      setMessage('Tiedostoa ei voitu lukea. Nykyinen edistyminen säilyi ennallaan.')
    }
  }

  return (
    <div class="screen settings">
      <h1>Minä</h1>

      <section>
        <h2>Uusia sanoja päivässä</h2>
        <div class="segmented" role="group" aria-label="Uusia sanoja päivässä">
          {[4, 8, 12].map((n) => (
            <button key={n} type="button" aria-pressed={s.settings.newPerDay === n} onClick={() => set({ newPerDay: n })}>
              {n}
            </button>
          ))}
        </div>
        <p class="note">Jokainen uusi sana tuo kertauksia tuleville päiville. Aloita mieluummin vähällä.</p>
      </section>

      <section>
        <h2>Ääni</h2>
        {voices.length > 0 ? (
          <>
            {voices.length > 1 && (
              <label class="field">
                Puhuja
                <select value={s.settings.voice ?? voices[0].voiceURI} onChange={(e) => set({ voice: e.currentTarget.value })}>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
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
            <button type="button" class="secondary" onClick={() => speak('你好！我是你的朋友。')}>
              Testaa ääni
            </button>
          </>
        ) : (
          <p class="alert">Puhelimesta ei löytynyt kiinankielistä ääntä.</p>
        )}
        <details>
          <summary>Näin lisäät kiinankielisiä ääniä iPhoneen</summary>
          <p>
            Avaa Asetukset, Käyttöapu ja sieltä puhuttua sisältöä koskeva kohta (nimi vaihtelee iOS-version mukaan). Valitse Äänet ja kiina (Manner-Kiina), ja lataa
            yksi tai useampi ääni. Avaa sovellus sen jälkeen uudelleen. Kaikki ladatut äänet eivät välttämättä näy selaimelle.
          </p>
        </details>
      </section>

      <section>
        <h2>Varmuuskopio</h2>
        <p>Edistymisesi on vain tässä laitteessa. Tallenna kopio silloin tällöin, esimerkiksi Tiedostot-appiin.</p>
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
        {message && <p role="status">{message}</p>}
      </section>

      <section>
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
            sujuvat. Äänet ovat puhesyntetisaattorin, joten kuuntele myös aitoja ihmisiä.
          </p>
        </div>
      </section>
    </div>
  )
}
