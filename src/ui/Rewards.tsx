import { useMemo, useState } from 'preact/hooks'
import { UNITS } from '../content/vocab'
import { DRILLS_PER_DAY, NUMBERS_PER_DAY, POINTS_PER_DRILL, STORIES_PER_DAY } from '../lib/practice'
import { celebrations, levelOf, markCelebrated, PAIRS_PER_DAY, pandaStage, PANDA_STAGES, POINTS, rememberedWords, TONES_PER_DAY, totalPoints, type Celebration } from '../lib/progress'
import { getState, update, useStore, type State } from '../lib/store'
import { Bar, Icon, Leaves, Panda } from './bits'
import { Sheet, useModal } from './Sheet'

const points = (n: number) => `${n} ${n === 1 ? 'piste' : 'pistettä'}`

/** Taso on leima kuten 好, mutta bambunvihreä. */
export const LevelBadge = ({ level }: { level: number }) => (
  <span class="level-badge" aria-hidden="true">
    {level}
  </span>
)

/** Kierroksen pisteet ja taso yhteenvedossa. before = pisteet ennen kierrosta (totalPoints). */
export function Gain({ before }: { before: number }) {
  const now = totalPoints(getState())
  const gained = now - before
  const { level, into, size } = levelOf(now)
  const old = levelOf(before)
  if (gained <= 0) return null
  return (
    <div class="gain card">
      <LevelBadge level={level} />
      <div>
        <p>
          <b>+{points(gained)}</b>
          <small>Taso {level}</small>
        </p>
        <div class="bar" role="img" aria-label={`Taso ${level}: ${into}/${size} pistettä`}>
          <i style={{ width: `${(into / size) * 100}%`, '--from': old.level === level ? `${(old.into / size) * 100}%` : '0%' }} />
        </div>
        <small>{points(size - into)} seuraavaan tasoon</small>
      </div>
    </div>
  )
}

/** Etusivun kortti: panda ja taso. */
export function Growth({ s }: { s: State }) {
  const [open, setOpen] = useState<'panda' | 'points' | null>(null)
  const { stage, words, level } = useMemo(
    () => ({ stage: Math.min(pandaStage(s), PANDA_STAGES.length - 1), words: rememberedWords(s), level: levelOf(totalPoints(s)) }),
    [s],
  )
  const next = PANDA_STAGES[stage + 1]
  const missing = next ? Math.max(1, next.words - words) : 0
  return (
    <section class="growth card" aria-label="Panda ja taso">
      <button type="button" class="growth-panda" onClick={() => setOpen('panda')} aria-haspopup="dialog">
        <span class="growth-pic">
          {/* Pienet pandat hieman suurempina, jotta ilme ja asu näkyvät. */}
          <Panda full size={[98, 88][stage] ?? 78} stage={stage} mood="happy" />
        </span>
        <span class="growth-text">
          <b>{PANDA_STAGES[stage].name}</b>
          {next && <Bar value={words / next.words} label={`${words}/${next.words} sanaa pysyy muistissa`} />}
          <small>
            {next
              ? `Panda kasvaa, kun vielä ${missing} ${missing === 1 ? 'sana' : 'sanaa'} jää muistiin.`
              : `Panda on täysikasvuinen. Muistissa pysyy ${words} ${words === 1 ? 'sana' : 'sanaa'}.`}
          </small>
        </span>
        <Icon name="chevron" size={18} />
      </button>
      <div class="growth-level">
        <LevelBadge level={level.level} />
        <div>
          <p>
            <b>Taso {level.level}</b>
            <small>
              {level.into}/{level.size} pistettä
            </small>
          </p>
          <Bar value={level.into / level.size} label={`${points(level.size - level.into)} seuraavaan tasoon`} />
        </div>
      </div>
      <button type="button" class="link growth-how" onClick={() => setOpen('points')} aria-haspopup="dialog">
        Miten pisteitä saa?
      </button>
      {open === 'panda' && <PandaSheet stage={stage} words={words} onClose={() => setOpen(null)} />}
      {open === 'points' && <PointsSheet onClose={() => setOpen(null)} />}
    </section>
  )
}

/** Mistä pisteet tulevat. Luvut ovat samat, joilla ne lasketaan. */
const SOURCES: Array<{ name: string; points: Array<[what: string, n: number]>; cap?: string }> = [
  {
    name: 'Päivän sanat',
    points: [
      ['oikea vastaus', POINTS.correct],
      ['väärä vastaus', POINTS.wrong],
    ],
  },
  { name: 'Tarinat', points: [['luettu tarina', POINTS_PER_DRILL.story]], cap: `${STORIES_PER_DAY} tarinasta` },
  { name: 'Puhu, Lauseet, Piirrä, Rakenteet ja Kinkkiset sanat', points: [['tehtävä', POINTS_PER_DRILL.build]], cap: `${DRILLS_PER_DAY} tehtävästä kussakin` },
  { name: 'Toonikorva', points: [['tooni', POINTS.tone]], cap: `${TONES_PER_DAY} toonista` },
  { name: 'Numerokorva', points: [['numero', POINTS_PER_DRILL.number]], cap: `${NUMBERS_PER_DAY} numerosta` },
  { name: 'Pikapari', points: [['pari', POINTS.pair]], cap: `${PAIRS_PER_DAY} parista` },
]

function PointsSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Miten pisteitä saa?" onClose={onClose}>
      <p>Pisteet kertovat tehdystä työstä ja nostavat tasoa. Väärästäkin vastauksesta saa niitä, koska yrittäminen opettaa.</p>
      <ul class="sources">
        {SOURCES.map((x) => (
          <li key={x.name}>
            <div>
              <b>{x.name}</b>
              <small>{x.cap ? `Päivässä enintään ${x.cap}` : 'Ei ylärajaa'}</small>
            </div>
            <p>
              {x.points.map(([what, n]) => (
                <span key={what}>
                  <b>+{n}</b> {what}
                </span>
              ))}
            </p>
          </li>
        ))}
      </ul>
      <p class="note">Ylärajan jälkeen voi harjoitella niin paljon kuin haluaa, mutta pisteet eivät enää kasva sinä päivänä. Mitään jo saatua et voi menettää.</p>
    </Sheet>
  )
}

function PandaSheet({ stage, words, onClose }: { stage: number; words: number; onClose: () => void }) {
  return (
    <Sheet title="Pandan kasvu" onClose={onClose}>
      <p>
        Panda kasvaa sanoista, jotka pysyvät muistissa. Nyt niitä on <b>{words}</b>.
      </p>
      <ol class="stages">
        {PANDA_STAGES.map((p, i) => (
          <li key={p.name} class={i > stage ? 'ahead' : i === stage ? 'now' : ''} aria-current={i === stage ? 'step' : undefined}>
            <Panda full size={84} stage={i} mood={i === stage ? 'happy' : 'calm'} />
            {/* Pehmeä tavuviiva: pitkä nimi katkeaa yhdyssanan rajalta. */}
            <b>{p.name.replace(/(\S)panda$/, '$1\u00adpanda')}</b>
            <small>{i === stage ? 'Sinun pandasi' : i < stage ? 'Saavutettu' : `${p.words} sanaa`}</small>
          </li>
        ))}
      </ol>
      <p class="note">
        Sana pysyy muistissa, kun muistat sen vielä monen päivän tauon jälkeen. Kerran kasvanut panda ei kutistu, vaikka sanoja välillä unohtuisi.
      </p>
      <p class="note">
        Pisteet nostavat tasoa, mutta pandaa ne eivät kasvata. Mitään jo saavutettua et voi menettää.
      </p>
    </Sheet>
  )
}

/** Välilehtien päällä: näyttää kertyneet saavutukset kerran, yhdessä ikkunassa. */
export function Celebrations() {
  const s = useStore()
  const items = useMemo(() => celebrations(s), [s])
  return items.length ? <Party items={items} onClose={() => update(markCelebrated)} /> : null
}

function Party({ items, onClose }: { items: Celebration[]; onClose: () => void }) {
  const { close, props } = useModal(onClose)
  const panda = items.find((c) => c.kind === 'panda')
  const level = items.find((c) => c.kind === 'level')
  const units = items.flatMap((c) => (c.kind === 'unit' && UNITS[c.unit] ? [UNITS[c.unit]] : []))
  const stage = panda && Math.min(panda.stage, PANDA_STAGES.length - 1)
  const title = panda ? 'Panda kasvoi!' : units.length ? (units.length > 1 ? 'Uusia teemoja aukesi!' : 'Uusi teema aukesi!') : `Pääsit tasolle ${level?.level}!`
  // Otsikko kertoo tärkeimmän, lista loput.
  return (
    <dialog class="party" aria-labelledby="party-title" {...props}>
      <div class="party-body">
        <Leaves />
        <div class="party-panda">
          <i class="rays" />
          <Panda full size={164} stage={stage} mood="happy" />
        </div>
        <strong class="party-zh" lang="zh-CN">
          太棒了!
        </strong>
        <h2 id="party-title" tabIndex={-1} data-first>
          {title}
        </h2>
        <ul>
          {stage !== undefined && (
            <li>
              <span class="party-icon">
                <Panda size={34} stage={stage} mood="happy" />
              </span>
              <span>
                <b>{PANDA_STAGES[stage].name}</b>
                <small>{PANDA_STAGES[stage].words} sanaa pysyy muistissa</small>
              </span>
            </li>
          )}
          {units.length > 0 && (
            <li>
              <span class="party-icon emoji" aria-hidden="true">
                {units[units.length - 1].emoji}
              </span>
              <span>
                <b>{units[units.length - 1].title}</b>
                <small>{units.length > 1 ? `ja ${units.length - 1} muuta teemaa on nyt auki` : 'Uusi teema kartalla'}</small>
              </span>
            </li>
          )}
          {level && (
            <li>
              <span class="party-icon">
                <LevelBadge level={level.level} />
              </span>
              <span>
                <b>Taso {level.level}</b>
                <small>Pisteitä yhteensä {totalPoints(getState())}</small>
              </span>
            </li>
          )}
        </ul>
        <button type="button" class="primary" onClick={close}>
          Hienoa!
        </button>
      </div>
    </dialog>
  )
}
