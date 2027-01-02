import { useRef, useState } from 'preact/hooks'
import { WORDS } from '../content/vocab'
import { isSynthetic } from '../lib/recordings'
import { speak } from '../lib/speech'
import { getState, parseState, saveFailed, setState, update, useStore } from '../lib/store'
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
    'Ymmärtäminen ja tuottaminen ovat eri taitoja. Kun tunnistat sanan varmasti, alat tuottaa sen itse toonin kanssa.',
    'Nation 2007',
  ],
  [
    'Pikapari tekee tutusta sujuvaa',
    'Sanan tunnistaminen on vasta alku, sen pitää myös tulla mieleen nopeasti. Siksi Pikaparissa on vain sanoja, jotka olet jo aloittanut, ja aikaa on vähän. Pelin pisteet eivät muuta kertausten aikataulua.',
    'Nation 2007 (The four strands: sujuvuuden harjoittelu)',
  ],
  [
    'Lauseet: ensin ymmärrät, sitten rakennat',
    'Kielen oppii käyttämällä sitä: ymmärtämällä viestejä ja tuottamalla niitä itse. Siksi kierroksen oudoimmat lauseet luetaan, tutummat rakennetaan ja tutuimmat kootaan pelkän kuullun mukaan.',
    'Nation 2007 (merkitykseen keskittyvä syöte ja tuotos)',
  ],
  [
    'Puhut itse ja näet sävelkulun',
    'Oma tuottaminen on eri taito kuin ymmärtäminen. Kun opiskelijat vertasivat oman puheensa sävelkäyrää äidinkielisen puhujan käyrään yhdeksän viikon ajan, osa heidän tooneistaan parani. Tutkimus oli pieni (35 opiskelijaa), joten tulos on suuntaa antava.',
    'Chun, Jiang, Meyr & Yang 2015',
  ],
  [
    'Merkit käsin, veto kerrallaan',
    'Kiinan opiskelijat tunnistivat merkit ja muistivat niiden merkityksen paremmin, kun he kirjoittivat ne käsin. Merkin ääntämistä kirjoittaminen ei auttanut muistamaan, joten sitä harjoitellaan erikseen.',
    'Guan, Liu, Chan, Ye & Perfetti 2011',
  ],
  [
    'Kinkkiset sanat uudesta suunnasta',
    'Jos sana ei jää mieleen, sitä kannattaa miettiä syvemmin: mistä osista merkki koostuu, mistä se eroaa ja mikä siitä tulee mieleen. Kiinan opiskelijat muistivat merkkien ääntämisen ja merkityksen paremmin, kun he pohtivat merkkejä tarkemmin, kuin pelkästään toistamalla. Harjoitus ei muuta kertausten aikataulua.',
    'Shen 2004',
  ],
  [
    'Rakenteet myös sekaisin',
    'Kun samaa rakennetta harjoittelee putkeen, se tuntuu helpolta. Kun rakenteet tulevat sekaisin, se on työläämpää, mutta englannin opiskelijat muistivat ne niin viikon päästä paremmin. Siksi mukana on Sekoita. Uuteen rakenteeseen tutustut silti ensin yksitellen, jotta saat säännöstä kiinni. Hyöty vaihtelee sen mukaan, mitä opetellaan.',
    'Nakata & Suzuki 2019; Brunmair & Richter 2019',
  ],
  [
    'Numerokorva: luvut vauhdissa',
    'Luvun osaaminen paperilla ei vielä auta kassalla, jossa se pitää ymmärtää kerrasta. Siksi tuttuja lukuja kuunnellaan paljon, tahti nousee vasta, kun rauhallinen puhe sujuu, ja sekaisin menevät äänet tulevat useammin.',
    'Nation 2007 (The four strands: sujuvuuden harjoittelu)',
  ],
  ['Lyhyet selitykset suomeksi', 'Kielioppi ja ääntäminen selitetään lyhyesti, koska suora opetus tehoaa paremmin kuin pelkkä altistus.', 'Norris & Ortega 2000'],
]

const SYNTHETIC_WORDS = WORDS.filter((w) => isSynthetic(w.id)).length

export function Settings() {
  const s = useStore()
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
        <p>Sanat ja Toonikorva ovat kahden kiinaa äidinkielenään puhuvan äänitteitä. Lauseet, tarinat, Numerokorvan luvut ja {SYNTHETIC_WORDS} sanaa on tehty tekoäänellä.</p>
        <div class="field">
          <span>Puhenopeus</span>
          <div class="segmented" role="group" aria-label="Puhenopeus">
            {(
              [
                [0.65, 'Hidas'],
                [0.85, 'Normaali'],
              ] as const
            ).map(([r, l]) => (
              <button key={r} type="button" aria-pressed={s.settings.rate >= 0.8 === r >= 0.8} onClick={() => set({ rate: r })}>
                {l}
              </button>
            ))}
          </div>
        </div>
        <div class="row">
          <button type="button" class="secondary" onClick={() => speak('老师')}>
            Kuuntele sana
          </button>
          <button type="button" class="secondary" onClick={() => speak('我想喝咖啡。')}>
            Kuuntele lause
          </button>
        </div>
      </section>

      <section class="card">
        <h2>Varmuuskopio</h2>
        <p>Edistymisesi ja omat muistikuvasi ovat vain tässä laitteessa. Tallenna kopio silloin tällöin, esimerkiksi Tiedostot-sovellukseen.</p>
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
            Sovellus rakentaa sanaston, korvan ja perusrakenteet. Puhu-harjoitus auttaa ääntämisessä, mutta keskustelemaan oppii keskustelemalla. Ota siis rinnalle oikeita keskusteluja heti, kun ensimmäiset teemat
            sujuvat. Sanojen äänitteissä on vain kaksi puhujaa, joten kuuntele muutakin aitoa puhetta.
          </p>
        </div>
      </section>

      <section class="card">
        <h2>Äänien ja merkkien tekijät</h2>
        <p>
          <a href="https://github.com/hugolpz/audio-cmn">Audio-CMN</a>, 2015: Chen Wang, Yue Tan, Nicolas Vion ja Hugo Pierre Lopez. Lisenssi{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fi">CC BY-SA 4.0</a>. Äänitteistä on leikattu hiljaisuus ja tasattu voimakkuus.
        </p>
        <p>
          Merkkien vedot: <a href="https://github.com/skishore/makemeahanzi">Make Me a Hanzi</a> (Shaunak Kishore) ja{' '}
          <a href="https://github.com/chanind/hanzi-writer-data">hanzi-writer-data</a> (David Chanin), jotka perustuvat Arphic Technologyn kirjasimiin (© 1999 Arphic
          Technology Co., Ltd.). Lisenssi: Arphic Public License. Aineistosta on valittu sovelluksen merkit ja muutettu tallennusmuoto. Lisenssi on kokonaan Piirrä merkki
          -harjoituksen säännöissä.
        </p>
        <p>
          Puheen tarkistus: <a href="https://github.com/k2-fsa/sherpa-onnx">k2-fsa / sherpa-onnx</a>, kws-zipformer-wenetspeech-3.3M (Apache 2.0), muunnettu tätä
          sovellusta varten. Toonien arvio on opetettu Audio-CMN-äänitteillä.
        </p>
        <p>Tekoääni: Matcha-TTS (icefall), jonka opetusaineisto on DataBakerin kiinan puheaineisto. Se on tarkoitettu vain ei-kaupalliseen käyttöön.</p>
      </section>
    </div>
  )
}
