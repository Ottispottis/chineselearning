import { PANDA_STAGES } from '../lib/progress'
import { getState } from '../lib/store'

export type Mood = 'calm' | 'happy' | 'oops' | 'sleepy'

const INK = '#22302b'
const CREAM = '#fffdf7'
const RED = '#d8492f'
const GOLD = '#f0b43c'
const GOLD_DARK = '#c98a1b'
const JADE = '#2f8a60'
const BLUE = '#3c7fa8'

/** Vaihe, joka oppijalle on jo näytetty: uusi asu paljastuu vasta juhlassa, ei kesken harjoituksen. */
export const shownStage = () => Math.min(getState().seen.panda, PANDA_STAGES.length - 1)

/** Kokovartalokuvassa panda myös kasvaa pituutta. */
const GROWTH = [0.66, 0.75, 0.83, 0.9, 0.96, 1]

/** Päähineen ääriviiva pään reunuksen jatkoksi, jotta se erottuu tummasta taustasta. */
const HAT_RIM: Record<number, string> = {
  0: 'M60 22V9M60 9q-3 -15 -21 -13q3 15 21 13zM60 9q3 -12 18 -10q-3 12 -18 10z',
  1: 'M16 84Q60 120 104 84L107 98Q60 142 13 98Z',
  2: 'M30 34Q30 0 60 0Q90 0 90 34Z',
  3: 'M37 26Q38 -6 60 -4Q82 -6 83 26ZM8 30a52 9 0 0 0 104 0a52 9 0 0 0 -104 0z',
  4: 'M91 -25h28q9 0 9 9v11q0 9 -9 9h-15l-9 10l1 -10h-5q-9 0 -9 -9v-11q0 -9 9 -9z',
  5: 'M51 -1a9.5 9.5 0 0 0 19 0a9.5 9.5 0 0 0 -19 0zM40 25L43 7Q60 -1 77 7L80 25Q60 15 40 25ZM49 44Q32 30 15 40Q3 48 2 68Q11 62 17 54ZM71 44Q88 30 105 40Q117 48 118 68Q109 62 103 54ZM47 99Q51 121 60 130Q69 121 73 99Z',
}

/** Asusteet, jotka tunnistaa jo pelkästä päästä. */
function HeadGear({ stage }: { stage: number }) {
  const line = { stroke: INK, 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const
  switch (stage) {
    case 0: // bambunverso
      return (
        <g>
          <path d="M60 23Q61 15 60 8" fill="none" stroke={JADE} stroke-width="5" stroke-linecap="round" />
          <path d="M60 9q-3 -15 -21 -13q3 15 21 13z" fill={JADE} />
          <path d="M60 9q3 -12 18 -10q-3 12 -18 10z" fill="#6bbd8c" />
        </g>
      )
    case 1: // kaulahuivi
      return (
        <g {...line}>
          <path d="M74 108L80 137L95 132L89 104Z" fill="#b93a22" />
          <path d="M16 84Q60 120 104 84L107 98Q60 142 13 98Z" fill={RED} />
          <path d="M34 98L31 110M50 104L49 117M70 104L71 117M86 98L89 110" stroke={GOLD} stroke-width="3.5" fill="none" />
        </g>
      )
    case 2: // koululakki
      return (
        <g {...line}>
          <path d="M30 32Q30 0 60 0Q90 0 90 32Q60 20 30 32Z" fill={GOLD} />
          <path d="M60 1V23M44 4Q40 14 40 27M76 4Q80 14 80 27" fill="none" stroke={GOLD_DARK} stroke-width="2" />
          <path d="M26 35Q60 15 94 35Q96 43 88 42Q60 28 32 42Q24 43 26 35Z" fill={RED} />
          <circle cx="60" cy="0" r="4.5" fill={RED} />
        </g>
      )
    case 3: // matkahattu
      return (
        <g {...line}>
          <ellipse cx="60" cy="30" rx="52" ry="9" fill="#dfae62" />
          <path d="M37 28Q38 -6 60 -4Q82 -6 83 28Q60 35 37 28Z" fill="#efc988" />
          <path d="M37 21Q60 28 83 21L83 28Q60 35 37 28Z" fill={JADE} stroke-width="2.5" />
          <path d="M55 -3Q60 4 65 -3" fill="none" stroke="#b98237" stroke-width="2.5" />
        </g>
      )
    case 4: // puhekupla
      return (
        <g {...line}>
          <path d={HAT_RIM[4]} fill={JADE} />
          <g fill={CREAM} stroke="none">
            <circle cx="94" cy="-10" r="3.4" />
            <circle cx="105" cy="-10" r="3.4" />
            <circle cx="116" cy="-10" r="3.4" />
          </g>
        </g>
      )
    default: // mestarin nuttura, hiusneula ja pitkät kulmakarvat
      return (
        <g {...line}>
          <circle cx="60.5" cy="-1" r="9.5" fill={INK} />
          <path d="M36 1L86 -5" stroke={GOLD} stroke-width="4" />
          <circle cx="88" cy="-5" r="4" fill={RED} stroke-width="2.5" />
          <path d="M40 25L43 7Q60 -1 77 7L80 25Q60 15 40 25Z" fill={GOLD} />
          <circle cx="60" cy="13" r="3.2" fill={RED} stroke="none" />
        </g>
      )
  }
}

function Head({ mood, stage }: { mood: Mood; stage: number }) {
  const baby = stage === 0
  const ears = baby
    ? [
        [27, 33, 14],
        [93, 33, 14],
      ]
    : [
        [26, 28, 16],
        [94, 28, 16],
      ]
  const eyeY = baby ? 66 : 61
  return (
    <>
      <g class="p-rim">
        {ears.map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} />
        ))}
        <ellipse cx="60" cy="64" rx="48" ry="44" />
        <path d={HAT_RIM[stage]} stroke-linejoin="round" />
      </g>
      <g fill={INK}>
        {ears.map(([x, y, r]) => (
          <circle key={x} class="p-ear" cx={x} cy={y} r={r} />
        ))}
      </g>
      <ellipse cx="60" cy="64" rx="48" ry="44" fill={CREAM} stroke={INK} stroke-width="4" />
      <ellipse cx="39" cy={eyeY} rx={baby ? 14 : 13} ry={baby ? 15 : 16} fill={INK} transform={`rotate(24 39 ${eyeY})`} />
      <ellipse cx="81" cy={eyeY} rx={baby ? 14 : 13} ry={baby ? 15 : 16} fill={INK} transform={`rotate(-24 81 ${eyeY})`} />
      <g transform={baby ? 'translate(0 5)' : undefined}>
        {(mood === 'happy' || mood === 'sleepy') && (
          <g stroke={CREAM} stroke-width="4" fill="none" stroke-linecap="round">
            <path d={mood === 'happy' ? 'M33 62 q7 -9 13 0' : 'M33 60 q7 7 13 0'} />
            <path d={mood === 'happy' ? 'M74 62 q7 -9 13 0' : 'M74 60 q7 7 13 0'} />
          </g>
        )}
        {(mood === 'calm' || mood === 'oops') && (
          <g class="p-eyes" fill={CREAM}>
            <circle cx="41" cy="59" r={baby ? 7 : 5.5} />
            <circle cx="79" cy="59" r={baby ? 7 : 5.5} />
          </g>
        )}
        {baby && (mood === 'calm' || mood === 'oops') && (
          <g fill={INK}>
            <circle cx="42.5" cy="60" r="3.5" />
            <circle cx="77.5" cy="60" r="3.5" />
          </g>
        )}
      </g>
      <circle cx={baby ? 24 : 26} cy={baby ? 84 : 80} r={baby ? 7.5 : 6} fill="#f2a08c" opacity=".7" />
      <circle cx={baby ? 96 : 94} cy={baby ? 84 : 80} r={baby ? 7.5 : 6} fill="#f2a08c" opacity=".7" />
      <g transform={baby ? 'translate(12 18) scale(.8)' : undefined}>
        <ellipse cx="60" cy="76" rx="6" ry="4.5" fill={INK} />
        {mood === 'oops' ? (
          <ellipse cx="60" cy="91" rx="5" ry="6" fill={INK} />
        ) : (
          <path
            d={mood === 'happy' ? 'M47 85 q13 17 26 0 z' : 'M50 86 q10 9 20 0'}
            fill={mood === 'happy' ? RED : 'none'}
            stroke={INK}
            stroke-width="3.5"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        )}
      </g>
      {stage === PANDA_STAGES.length - 1 && (
        <g fill={CREAM} stroke={INK} stroke-width="2.5" stroke-linejoin="round">
          <path d="M49 44Q32 30 15 40Q3 48 2 68Q11 62 17 54Q29 43 49 44Z" />
          <path d="M71 44Q88 30 105 40Q117 48 118 68Q109 62 103 54Q91 43 71 44Z" />
          <path d="M47 99Q51 121 60 130Q69 121 73 99Q60 106 47 99Z" />
        </g>
      )}
      <HeadGear stage={stage} />
    </>
  )
}

/** Vartalo ja vaatteet pään alle. Jalat ovat korkeudella 174. */
function Body({ stage }: { stage: number }) {
  const line = { stroke: INK, 'stroke-width': 3.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const
  return (
    <>
      <g class="p-rim" stroke-linejoin="round">
        <ellipse cx="60" cy="132" rx="35" ry="34" />
        <ellipse cx="42" cy="163" rx="17" ry="11" />
        <ellipse cx="78" cy="163" rx="17" ry="11" />
        <ellipse cx="27" cy="126" rx="11" ry="20" transform="rotate(24 27 126)" />
        <ellipse cx="93" cy="126" rx="11" ry="20" transform="rotate(-24 93 126)" />
        {stage === 2 && <rect x="11" y="102" width="98" height="50" rx="14" />}
        {stage === 3 && <path d="M12 96H108V150H12ZM112 84L118 172" />}
        {stage === 1 && <path d="M104 84L108 160" />}
      </g>
      {stage === 3 && (
        <g {...line}>
          <rect x="11" y="98" width="98" height="54" rx="16" fill={JADE} />
          <path d="M11 122H109" fill="none" stroke="#1b573b" />
        </g>
      )}
      {stage === 2 && <rect x="11" y="102" width="98" height="50" rx="14" fill={BLUE} {...line} />}
      <ellipse cx="60" cy="132" rx="35" ry="34" fill={CREAM} stroke={INK} stroke-width="4" />
      <path d="M26 122Q32 100 60 100Q88 100 94 122Q60 110 26 122Z" fill={INK} />
      {stage === 2 && (
        <g fill="none" stroke={BLUE} stroke-width="7" stroke-linecap="round">
          <path d="M40 104Q34 124 40 148M80 104Q86 124 80 148" />
        </g>
      )}
      {stage === 3 && (
        <g>
          <path d="M40 104Q34 124 40 148M80 104Q86 124 80 148" fill="none" stroke={JADE} stroke-width="8" stroke-linecap="round" />
          <path d="M38 130H82" stroke="#1b573b" stroke-width="5" />
          <rect x="54" y="125" width="12" height="10" rx="3" fill={GOLD} />
        </g>
      )}
      {stage === 4 && (
        <g {...line}>
          <path d="M28 117Q60 98 92 117Q98 140 88 157Q60 168 32 157Q22 140 28 117Z" fill={JADE} />
          <path d="M60 110V162" fill="none" stroke="#1b573b" stroke-width="3" />
          <path d="M52 126H68M52 140H68M52 153H68" stroke={GOLD} stroke-width="3.5" />
        </g>
      )}
      <g fill={INK}>
        <ellipse cx="42" cy="163" rx="17" ry="11" />
        <ellipse cx="78" cy="163" rx="17" ry="11" />
      </g>
      <g fill="#6c7a73">
        <ellipse cx="41" cy="165" rx="6.5" ry="4.5" />
        <ellipse cx="79" cy="165" rx="6.5" ry="4.5" />
      </g>
      {stage === 5 && (
        <g {...line}>
          <path d="M28 114Q60 96 92 114Q100 142 101 164Q60 176 19 164Q20 142 28 114Z" fill="#b93a22" />
          <path d="M40 108L62 138L80 108" fill={CREAM} />
          <path d="M39 107L63 141L60 169" fill="none" stroke={GOLD} stroke-width="6" />
          <path d="M81 107L62 139" fill="none" stroke={GOLD} stroke-width="6" />
          <path d="M23 144Q60 156 97 144" fill="none" stroke={INK} stroke-width="8" />
        </g>
      )}
      {stage === 1 && (
        <g stroke-linecap="round">
          <path d="M103 88L108 158" stroke={JADE} stroke-width="7" />
          <path d="M101 110l8 -1M104 134l8 -1" stroke="#1b573b" stroke-width="2.5" />
          <path d="M103 92q4 -18 22 -16q-4 17 -22 16z" fill="#6bbd8c" />
        </g>
      )}
      {stage === 3 && <path d="M111 82L117 172" stroke="#a9713a" stroke-width="6" stroke-linecap="round" />}
      <g fill={stage === 5 ? '#b93a22' : stage === 4 ? JADE : INK} stroke={INK} stroke-width="3">
        <ellipse cx="27" cy="126" rx="10" ry="19" transform="rotate(24 27 126)" />
        <ellipse cx="93" cy="126" rx="10" ry="19" transform={stage === 1 || stage === 3 ? 'rotate(-50 93 126)' : 'rotate(-24 93 126)'} />
      </g>
      {stage === 2 && (
        <g {...line} transform="rotate(8 98 140)">
          <rect x="84" y="126" width="26" height="31" rx="4" fill={RED} />
          <path d="M90 127V156" stroke="#97291a" stroke-width="2.5" />
          <path d="M96 136H104" stroke={CREAM} stroke-width="3" />
        </g>
      )}
      {stage >= 4 && (
        <g fill={INK}>
          <circle cx="20" cy="142" r="8" />
          <circle cx="100" cy="142" r="8" />
        </g>
      )}
      {stage === 5 && (
        <g {...line}>
          <circle cx="62" cy="141" r="10.5" fill={GOLD} />
          <path d="M62 134l2.2 4.6l5 .6l-3.7 3.4l1 5l-4.5 -2.5l-4.5 2.5l1 -5l-3.7 -3.4l5 -.6z" fill={CREAM} stroke="none" />
        </g>
      )}
    </>
  )
}

interface PandaProps {
  mood?: Mood
  /** Leveys pikseleinä. */
  size?: number
  /** Kasvuvaihe (PANDA_STAGES). Oletuksena oppijan oma. */
  stage?: number
  /** Koko vartalo pelkän pään sijaan. */
  full?: boolean
  class?: string
}

/** Ääriviiva piirretään ensin kaikkien osien alle, jotta korvat erottuvat myös tummalla taustalla. */
export function Panda({ mood = 'calm', size = 96, stage = shownStage(), full = false, class: cls = '' }: PandaProps) {
  if (!full)
    return (
      <svg class={`panda ${mood} ${cls}`} width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
        <g transform={stage === 0 ? 'translate(4.8 8.6) scale(.92)' : undefined}>
          <Head mood={mood} stage={stage} />
        </g>
      </svg>
    )
  const k = GROWTH[stage] ?? 1
  return (
    <svg class={`panda ${mood} ${cls}`} width={size} height={Math.round((size * 204) / 140)} viewBox="-10 -28 140 204" aria-hidden="true">
      <g transform={`translate(60 174) scale(${k}) translate(-60 -174)`}>
        <Body stage={stage} />
        <Head mood={mood} stage={stage} />
      </g>
    </svg>
  )
}
