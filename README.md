# Kiinaa pandan kanssa

Suomenkielinen sovellus mandariinikiinan alkeisiin: sanasto, hajautettu kertaus, kuuntelu, toonikorva ja lyhyet kielioppivinkit. Se toimii iPhonen Koti-valikosta kuin tavallinen sovellus, myös ilman verkkoa. Tiliä ei tarvita, eikä edistyminen lähde laitteesta.

## Julkaiseminen GitHub Pagesiin

1. Tee reposta julkinen: **Settings → General → Danger Zone → Change visibility**. Ilmaistilillä Pages toimii vain julkisessa repossa. Silloin kuka tahansa näkee koodin, mutta ei kenenkään edistymistä.
2. Avaa **Settings → Pages** ja valitse kohtaan **Source** vaihtoehto **GitHub Actions**.
3. Yhdistä muutokset `main`-haaraan. Testit, koonti ja julkaisu käynnistyvät itsestään (**Actions**-välilehti). Jos ajo ehti epäonnistua ennen kohtia 1 ja 2, käynnistä se uudelleen painikkeella **Run workflow**.

Sovelluksen osoite on `https://<käyttäjä>.github.io/<repo>/`. Uusi versio tulee käyttöön, kun sovelluksen avaa seuraavan kerran verkossa. Hitaalla yhteydellä se voi vaatia toisen avauksen.

## Lisääminen iPhoneen

Tee tämä **ennen ensimmäistä harjoitusta**:

1. Avaa osoite Safarissa.
2. Paina Jaa-painiketta ja valitse **Lisää Koti-valikkoon**.
3. Avaa sovellus kuvakkeesta kerran verkossa. Sen jälkeen se toimii myös ilman verkkoa.

Safari voi poistaa sivuston tiedot, jos sivulla ei käy viikkoon. Koti-valikkoon lisättyä sovellusta tämä ei koske. Sillä on myös oma tallennustilansa, joten Safarissa kertynyt edistyminen ei siirry mukana itsestään.

Sanat ja Toonikorva ovat äidinkielisten puhujien äänitteitä. Lauseet, tarinat, Numerokorvan luvut ja muutama kymmenen sanaa on tehty puhesynteesillä, koska niistä ei ole äänitettä. Puhelimen omaa kiinan ääntä käytetään vain, jos äänipakettia ei ole vielä ladattu. iPhone antaa selaimelle yleensä vain perusäänen, vaikka asetuksista valitsisi paremman.

## Varmuuskopiot

Edistyminen on vain puhelimessa. Jos poistat sovelluksen Koti-valikosta, myös edistyminen poistuu. Tallenna kopio silloin tällöin **Minä**-välilehdellä (**Tallenna kopio**), esimerkiksi Tiedostot-sovellukseen. Kopion saa takaisin kohdasta **Palauta kopio**, myös toisessa laitteessa. Palautus korvaa laitteen nykyisen edistymisen.

## Kehittäminen

Tarvitset Node.js 22:n.

```sh
npm ci
npm run dev                       # kehityspalvelin
npm test                          # testit
npm run build && npm run preview  # julkaisuversio ja offline-tuki
```

- `src/content/`: sanasto, esimerkkilauseet ja tooniaineisto
- `src/content/grammar.ts`: Rakenteet. Oikeat lauseet ovat sanaston esimerkkejä, tarinoiden rivejä tai taulukon `EXTRA` omia lauseita. Kun `EXTRA` muuttuu, aja äänikomennot uudelleen; lause, jolla ei ole äänitettä, näkyy ilman kuuntelunappia.
- `src/lib/`: kertausaikataulu, pinyin, puhe ja tallennus
- `src/ui/`: näkymät
- `src/sw.js` ja `vite.config.ts`: offline-tuki

- `src/assets/aanet-0…5.bin` ja `src/content/recordings.ts`: äänitteet, luotu komennoilla `tools/build-audio.py` ja `tools/build-sentences.py`
- `src/assets/numerot.bin` ja `src/content/numberaudio.ts`: Numerokorvan äänet, luotu komennolla `tools/build-numbers.py` ja tarkistettu komennolla `tools/check-numbers.mjs`. Aja ne, kun muutat tiedostoa `src/content/numbers.ts`.

## Äänitteiden lisenssi

Ihmisten äänitteet tiedostoissa `src/assets/aanet-*.bin` perustuvat kokoelmaan [Audio-CMN](https://github.com/hugolpz/audio-cmn) (2015), tekijät Chen Wang, Yue Tan, Nicolas Vion ja Hugo Pierre Lopez, lisenssi [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fi). Muutokset: valittu osa äänitteistä, leikattu hiljaisuus, tasattu voimakkuus ja pakattu uudelleen. Nämä muokatut äänitteet ovat saatavilla samalla lisenssillä.

Samoissa tiedostoissa on puhesynteesillä tehtyjä lauseita ja sanoja (`SYNTHETIC` tiedostossa `src/content/recordings.ts`). Ne on tehty mallilla matcha-icefall-zh-baker, jonka opetusaineisto (DataBaker) on **vain ei-kaupalliseen käyttöön**.

## Vetotietojen lisenssi

`src/assets/strokes.bin` on johdettu npm-paketista [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) 2.0.1, joka perustuu projektiin [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) ja Arphicin kirjasimiin AR PL KaitiM GB ja AR PL UKai (© 1999 Arphic Technology Co., Ltd.). Lisenssi: Arphic Public License, `src/assets/strokes-ARPHICPL.txt`. Muutokset: valittu sanaston merkit, käännetty y-akseli, pyöristetty koordinaatit ja pakattu omaan muotoon. Muokattu aineisto on saatavilla samalla lisenssillä. Kun sanasto muuttuu, aja `node tools/build-strokes.mjs`.

## Puheen tarkistus

Puhuminen tarkistetaan kokonaan puhelimessa: ääntä ei lähetetä eikä tallenneta. `src/assets/speech/tavut.bin` on muunnettu mallista kws-zipformer-wenetspeech-3.3M-2024-01-01 ([k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx), Apache 2.0). Toonien luokitin on opetettu Audio-CMN-äänitteillä (Chen Wang, Yue Tan, Nicolas Vion ja Hugo Pierre Lopez, CC BY-SA 4.0). Kun äänet tai sanasto muuttuvat, aja `node --import ./tools/speech/resolve-ts.mjs tools/speech/build-curves.mjs`.

## Esimerkkilauseet

**Esimerkkilauseiden sääntö:** lauseessa saa olla vain opeteltava sana ja sanoja, jotka on opetettu jo ennen sitä. Sanat erotetaan `ex`-kentässä välilyönneillä. Sanojen järjestys sanastossa on siis opetusjärjestys. Testit tarkistavat säännön ja vertaavat pinyinin riippumattomaan sanakirjaan.

**Merkkien osat** ovat tiedostossa `src/content/parts.ts`. Mukaan otetaan vain vakiintuneita selityksiä, ja muistikuva merkitään aina muistikuvaksi. Kun sanastoon tulee uusia merkkejä, `tests/words.test.ts` luettelee selittämättömät ohitettuna testinä. Ne eivät estä julkaisua.

Edistyminen tallennetaan kiinankielisen sanan mukaan. Jos muutat sanan merkkejä, sen kertaus alkaa alusta.
