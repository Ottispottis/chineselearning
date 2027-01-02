import type { ComponentChildren } from 'preact'
import { CAST, type Story, type Who } from '../content/stories'
import { Panda, type Mood } from './Panda'

// Tarinoiden kuvat: henkilöt samalla viivalla kuin panda, ja kansi jokaiselle tarinalle.
// Kannet ovat koristeita, joten ruudunlukija ohittaa ne.

const INK = '#22302b'
const RED = '#d8492f'
const GOLD = '#f0b43c'
const JADE = '#2f8a60'
const BLUE = '#3c7fa8'
const CREAM = '#fffdf7'

interface Look {
  hair: string
  style: 'braids' | 'bun' | 'short' | 'long' | 'bob' | 'bald'
  top: string
  skin?: string
  extra?: 'glasses' | 'chef' | 'visor' | 'sunhat' | 'bow' | 'steth' | 'badge'
}

const LOOKS: Record<Exclude<Who, 'tuan'>, Look> = {
  aino: { hair: '#f0c35a', style: 'braids', top: BLUE },
  teacher: { hair: '#2c2a33', style: 'bun', top: '#8a4f9e', extra: 'glasses' },
  seller: { hair: '#3a3029', style: 'short', top: RED, extra: 'visor' },
  waiter: { hair: '#2c2a33', style: 'short', top: '#3a4540', extra: 'bow' },
  clerk: { hair: '#4a3328', style: 'long', top: '#e0799a', extra: 'badge' },
  boss: { hair: '#3a3029', style: 'bald', top: CREAM, extra: 'chef' },
  tourist: { hair: '#8a5a3a', style: 'short', top: GOLD, extra: 'sunhat' },
  desk: { hair: '#2c2a33', style: 'bob', top: '#a33a2c', extra: 'bow' },
  doctor: { hair: '#57504c', style: 'bob', top: CREAM, extra: 'steth' },
  pupil: { hair: '#b8743c', style: 'short', top: JADE },
}

const line = { stroke: INK, 'stroke-width': 4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' } as const

/** Hahmon pää ja hartiat ruutuun 120 × 120. */
function Person({ look, mood }: { look: Look; mood: Mood }) {
  const { hair, style, top, skin = '#f8d5b4', extra } = look
  return (
    <g {...line}>
      {style === 'long' && <path d="M22 58Q20 14 60 14Q100 14 98 58L102 102Q60 112 18 102Z" fill={hair} />}
      {style === 'bob' && <path d="M21 60Q18 14 60 14Q102 14 99 60L99 82Q60 92 21 82Z" fill={hair} />}
      {style === 'bun' && <circle cx="60" cy="13" r="13" fill={hair} />}
      {style === 'braids' && (
        <g fill={hair}>
          <path d="M26 62Q10 70 15 90Q12 102 20 111Q30 104 28 90Q34 78 32 68Z" />
          <path d="M94 62Q110 70 105 90Q108 102 100 111Q90 104 92 90Q86 78 88 68Z" />
        </g>
      )}
      <path d="M14 122Q18 98 44 97L60 103L76 97Q102 98 106 122Z" fill={top} />
      {style === 'braids' && (
        <g fill={RED} stroke-width="3">
          <circle cx="20" cy="106" r="4.5" />
          <circle cx="100" cy="106" r="4.5" />
        </g>
      )}
      <circle cx="26" cy="62" r="7" fill={skin} />
      <circle cx="94" cy="62" r="7" fill={skin} />
      <ellipse cx="60" cy="60" rx="35" ry="37" fill={skin} />
      {style === 'braids' && <path d="M24 56Q22 20 60 20Q98 20 96 56Q84 52 78 38Q62 52 24 56Z" fill={hair} />}
      {style === 'bun' && <path d="M25 52Q24 21 60 21Q96 21 95 52Q84 40 60 38Q36 40 25 52Z" fill={hair} />}
      {(style === 'long' || style === 'bob') && <path d="M24 60Q22 19 60 19Q98 19 96 60Q90 46 84 42Q60 46 46 38Q30 46 24 60Z" fill={hair} />}
      {style === 'short' && <path d="M24 54Q20 18 58 18Q98 14 96 54Q90 40 82 37Q72 42 48 36Q32 38 24 54Z" fill={hair} />}
      <g stroke="none">
        <circle cx="39" cy="74" r="6" fill="#f2937c" opacity=".55" />
        <circle cx="81" cy="74" r="6" fill="#f2937c" opacity=".55" />
      </g>
      {mood === 'happy' || mood === 'sleepy' ? (
        <path d="M40 63q6 -8 12 0M68 63q6 -8 12 0" fill="none" />
      ) : (
        <g fill={INK} stroke="none">
          <circle cx="46" cy="62" r="4.6" />
          <circle cx="74" cy="62" r="4.6" />
        </g>
      )}
      {mood === 'oops' ? (
        <ellipse cx="60" cy="83" rx="5" ry="5.5" fill={RED} stroke-width="3" />
      ) : mood === 'happy' ? (
        <path d="M49 79q11 14 22 0z" fill={RED} stroke-width="3" />
      ) : (
        <path d="M51 81q9 7 18 0" fill="none" stroke-width="3.5" />
      )}
      {extra === 'glasses' && (
        <g fill="none" stroke-width="3">
          <circle cx="46" cy="62" r="11" />
          <circle cx="74" cy="62" r="11" />
          <path d="M57 61h6" />
        </g>
      )}
      {extra === 'visor' && (
        <g>
          <path d="M26 38Q28 12 60 12Q92 12 94 38Z" fill={CREAM} />
          <path d="M20 40Q60 26 100 40Q100 48 92 46Q60 36 28 46Q20 48 20 40Z" fill={RED} />
        </g>
      )}
      {extra === 'chef' && (
        <g>
          <path d="M34 34V16Q20 14 24 2Q30 -8 44 -3Q60 -14 76 -3Q90 -8 96 2Q100 14 86 16V34Q60 28 34 34Z" fill={CREAM} />
          <path d="M42 76Q50 70 60 75Q70 70 78 76Q70 82 60 78Q50 82 42 76Z" fill={INK} stroke="none" />
        </g>
      )}
      {extra === 'sunhat' && (
        <g>
          <ellipse cx="60" cy="33" rx="50" ry="9" fill="#efc988" />
          <path d="M34 31Q36 2 60 2Q84 2 86 31Q60 38 34 31Z" fill="#f4d9a4" />
          <path d="M35 23Q60 30 85 23L86 31Q60 38 34 31Z" fill={RED} stroke-width="3" />
        </g>
      )}
      {extra === 'bow' && <path d="M60 107L46 99V115ZM60 107L74 99V115Z" fill={GOLD} stroke-width="3" />}
      {extra === 'badge' && <rect x="76" y="104" width="18" height="10" rx="2.5" fill={CREAM} stroke-width="3" />}
      {extra === 'steth' && (
        <g fill="none">
          <path d="M44 98Q44 116 60 116Q76 116 76 98" stroke={BLUE} />
          <circle cx="60" cy="116" r="4" fill={GOLD} stroke-width="3" />
        </g>
      )}
    </g>
  )
}

/** Tuantuan tunnistaa kaulahuivista. Oppijan oma panda voi näyttää muulta. */
const SCARF = 1

export function Face({ who, size, mood = 'calm' }: { who: Who; size: number; mood?: Mood }) {
  if (who === 'tuan') return <Panda size={size} stage={SCARF} mood={mood} />
  return (
    <svg class="person" width={size} height={size} viewBox="0 0 120 124" aria-hidden="true">
      <Person look={LOOKS[who]} mood={mood} />
    </svg>
  )
}

export const nameOf = (who: Who) => CAST[who].name

/* ---------- Kannet ---------- */

interface Scene {
  sky: string
  ground: string
  /** Takana, henkilöiden takana */
  back?: ComponentChildren
  front?: ComponentChildren
  who: Array<[who: Who, x: number, y: number, size: number, mood?: Mood]>
}

const E = ({ c, x, y, s = 40, r = 0 }: { c: string; x: number; y: number; s?: number; r?: number }) => (
  <text x={x} y={y} font-size={s} text-anchor="middle" dominant-baseline="central" transform={r ? `rotate(${r} ${x} ${y})` : undefined}>
    {c}
  </text>
)

const Zh = ({ t, x, y, s, fill = CREAM }: { t: string; x: number; y: number; s: number; fill?: string }) => (
  <text x={x} y={y} font-size={s} fill={fill} text-anchor="middle" dominant-baseline="central" font-weight="600" lang="zh-CN">
    {t}
  </text>
)

/** Höyryävä baozi */
const Bun = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} {...line} stroke-width="3">
    <path d="M-20 12Q-24 -10 0 -16Q24 -10 20 12Q0 20 -20 12Z" fill={CREAM} />
    <path d="M0 -16Q-3 -6 -9 -2M0 -16V-4M0 -16Q3 -6 9 -2" fill="none" stroke-width="2.2" />
  </g>
)

const Flakes = ({ list }: { list: Array<[number, number, number]> }) => (
  <g fill="#fff">
    {list.map(([x, y, r]) => (
      <circle key={`${x}.${y}`} cx={x} cy={y} r={r} />
    ))}
  </g>
)

// Ruutu 200 × 200. Kirjan kannessa näkyy keskeltä 150 leveä kaistale, joten tärkeät asiat ovat välillä 28–172.
const SCENES: Scene[] = [
  {
    sky: '#bfe3c8',
    ground: '#6fb583',
    back: (
      <>
        <path d="M52 150V30M150 150V16M166 150V46" stroke="#3f9466" stroke-width="9" stroke-linecap="round" />
        <path d="M52 62q16 -20 30 -14q-8 20 -30 14zM150 44q-18 -18 -32 -10q10 18 32 10zM150 76q18 -14 30 -8q-8 16 -30 8z" fill="#3f9466" />
      </>
    ),
    who: [
      ['aino', 30, 70, 78],
      ['tuan', 96, 84, 78, 'happy'],
    ],
    front: <path d="M84 200Q92 146 138 148Q184 146 196 200Z" fill="#4b9a68" />,
  },
  {
    sky: '#f7d9a8',
    ground: '#d99a5b',
    back: (
      <g>
        <rect x="42" y="20" width="116" height="66" rx="6" fill="#2f6b50" stroke="#8a5a34" stroke-width="6" />
        <Zh t="老师" x={100} y={54} s={34} />
      </g>
    ),
    who: [
      ['aino', 26, 104, 60],
      ['teacher', 70, 84, 66, 'happy'],
      ['tuan', 116, 104, 60, 'happy'],
    ],
  },
  {
    sky: '#f4b9a0',
    ground: '#b5533c',
    back: (
      <g>
        <path d="M24 46H176L166 22H34Z" fill={RED} />
        <path d="M24 46a12.7 12.7 0 0 0 25.3 0a12.7 12.7 0 0 0 25.3 0a12.7 12.7 0 0 0 25.3 0a12.7 12.7 0 0 0 25.3 0a12.7 12.7 0 0 0 25.3 0a12.7 12.7 0 0 0 25.3 0" fill={CREAM} />
      </g>
    ),
    who: [
      ['seller', 34, 66, 70, 'happy'],
      ['tuan', 98, 70, 70, 'happy'],
    ],
    front: (
      <g>
        <rect x="20" y="146" width="160" height="60" rx="6" fill="#8a5a34" />
        <Bun x={58} y={142} />
        <Bun x={100} y={142} />
        <Bun x={142} y={142} />
        <Bun x={79} y={122} k={0.9} />
        <Bun x={121} y={122} k={0.9} />
      </g>
    ),
  },
  {
    sky: '#ffd0b5',
    ground: '#e2683f',
    back: (
      <>
        <E c="🌶️" x={58} y={44} s={46} r={-14} />
        <E c="🌶️" x={142} y={44} s={46} r={22} />
      </>
    ),
    who: [
      ['aino', 32, 76, 66, 'happy'],
      ['tuan', 100, 76, 70, 'oops'],
    ],
    front: (
      <>
        <E c="🥟" x={72} y={168} s={42} />
        <E c="🥛" x={128} y={164} s={42} />
      </>
    ),
  },
  {
    sky: '#f3dcb0',
    ground: '#a33a2c',
    back: (
      <g>
        <rect x="58" y="16" width="84" height="104" rx="5" fill={CREAM} stroke="#8a5a34" stroke-width="4" transform="rotate(-4 100 68)" />
        <g transform="rotate(-4 100 68)">
          <path d="M70 58H130M70 72H130M70 86H112" stroke="#b9aa8d" stroke-width="5" stroke-linecap="round" />
          <Zh t="¥120" x={100} y={38} s={24} fill={RED} />
        </g>
      </g>
    ),
    who: [['tuan', 54, 84, 92, 'oops']],
    front: <E c="🍎" x={152} y={158} s={46} />,
  },
  {
    sky: '#b9d9ea',
    ground: '#6f97ad',
    back: (
      <>
        <E c="🏨" x={54} y={52} s={56} />
        <E c="🏮" x={146} y={46} s={44} />
        <E c="🚉" x={100} y={38} s={40} />
      </>
    ),
    who: [
      ['tuan', 28, 88, 70],
      ['aino', 102, 86, 70],
    ],
    front: (
      <>
        <E c="📱" x={46} y={172} s={30} r={-12} />
        <E c="📱" x={154} y={172} s={30} r={12} />
      </>
    ),
  },
  {
    sky: '#cfc4ea',
    ground: '#7d6bb0',
    back: (
      <g>
        <circle cx="100" cy="66" r="48" fill={CREAM} stroke={INK} stroke-width="5" />
        <path d="M100 66V34M100 66L122 78" stroke={INK} stroke-width="6" stroke-linecap="round" />
        <g fill={INK}>
          <circle cx="100" cy="26" r="3" />
          <circle cx="140" cy="66" r="3" />
          <circle cx="100" cy="106" r="3" />
          <circle cx="60" cy="66" r="3" />
        </g>
      </g>
    ),
    who: [['tuan', 64, 94, 74, 'happy']],
    front: (
      <>
        <E c="🥟" x={42} y={130} s={34} />
        <E c="🍵" x={44} y={170} s={32} />
        <E c="🍎" x={158} y={130} s={32} />
        <E c="🍜" x={156} y={170} s={34} />
      </>
    ),
  },
  {
    sky: '#f6cfd6',
    ground: '#c98392',
    back: (
      <g>
        <rect x="66" y="18" width="68" height="62" rx="5" fill="#bfe0f0" stroke={CREAM} stroke-width="7" />
        <path d="M100 18V80M66 49H134" stroke={CREAM} stroke-width="5" />
      </g>
    ),
    who: [
      ['tuan', 26, 92, 68, 'happy'],
      ['aino', 108, 90, 66],
    ],
    front: <E c="🐈" x={102} y={166} s={50} />,
  },
  {
    sky: '#cfe3ef',
    ground: '#8fb4c9',
    back: (
      <g transform="rotate(5 110 64)">
        <rect x="66" y="14" width="84" height="100" rx="4" fill={CREAM} stroke="#9db3bf" stroke-width="3" />
        <path d="M74 32H142M74 92H142" stroke="#c5d4dc" stroke-width="3" />
        <rect x="76" y="44" width="32" height="36" fill="none" stroke={RED} stroke-width="2.5" />
        <rect x="110" y="44" width="32" height="36" fill="none" stroke={RED} stroke-width="2.5" stroke-dasharray="5 4" />
        <Zh t="团" x={92} y={62} s={28} fill={INK} />
        <Zh t="?" x={126} y={62} s={26} fill={RED} />
      </g>
    ),
    who: [['tuan', 40, 96, 84]],
    front: <E c="✏️" x={144} y={156} s={48} />,
  },
  {
    sky: '#c7e0d6',
    ground: '#5f9f8b',
    back: (
      <>
        {[38, 66, 94, 122, 150].map((x, i) => (
          <E key={x} c="🥟" x={x + 6} y={i % 2 ? 42 : 30} s={32} />
        ))}
        {[52, 80, 108, 136].map((x, i) => (
          <E key={x} c="🥟" x={x + 6} y={i % 2 ? 70 : 60} s={32} />
        ))}
      </>
    ),
    who: [['tuan', 52, 86, 96, 'oops']],
    front: <E c="📞" x={154} y={156} s={42} />,
  },
  {
    sky: '#bcd8f2',
    ground: '#77a86a',
    back: (
      <>
        <E c="🇫🇮" x={146} y={38} s={44} />
        <path d="M34 78Q84 20 120 44" fill="none" stroke={CREAM} stroke-width="5" stroke-dasharray="1 11" stroke-linecap="round" />
      </>
    ),
    who: [['tuan', 56, 72, 88, 'happy']],
    front: (
      <g>
        <path d="M44 158H156L146 204H54Z" fill="#b98237" stroke="#7d5522" stroke-width="4" />
        {[58, 82, 106, 130].map((x) => (
          <E key={x} c="🍎" x={x + 6} y={152} s={30} />
        ))}
        <E c="🍎" x={82} y={132} s={28} />
        <E c="🍎" x={116} y={132} s={28} />
      </g>
    ),
  },
  {
    sky: '#ecd3ee',
    ground: '#a874b0',
    back: (
      <g>
        <path d="M30 26H170" stroke="#7b5a80" stroke-width="5" stroke-linecap="round" />
        <E c="👕" x={52} y={56} s={46} />
        <E c="🧥" x={148} y={56} s={46} />
      </g>
    ),
    who: [['tuan', 58, 80, 84, 'happy']],
    front: <E c="🛍️" x={150} y={160} s={44} />,
  },
  {
    sky: '#f2ddc0',
    ground: '#9d7a52',
    back: (
      <>
        <E c="⏰" x={54} y={48} s={48} r={-10} />
        <Zh t="Z" x={126} y={60} s={28} fill={BLUE} />
        <Zh t="Z" x={146} y={38} s={36} fill={BLUE} />
      </>
    ),
    who: [['tuan', 54, 76, 92, 'sleepy']],
    front: (
      <g>
        <rect x="16" y="158" width="168" height="48" fill="#7b5a38" />
        <E c="🍳" x={150} y={150} s={42} />
        <E c="🍽️" x={46} y={156} s={36} />
      </g>
    ),
  },
  {
    sky: '#bfe0e6',
    ground: '#4f8f9c',
    who: [
      ['aino', 28, 62, 72, 'oops'],
      ['tuan', 100, 58, 74, 'happy'],
    ],
    front: (
      <g>
        <ellipse cx="100" cy="166" rx="60" ry="20" fill={CREAM} stroke="#9db3bf" stroke-width="4" />
        <g fill="none" stroke="#8ea3ae" stroke-width="5" stroke-linecap="round">
          <path d="M68 166H128M82 154V178M96 156V176M110 158V174" />
          <path d="M128 166l14 -11v22z" fill="#8ea3ae" stroke-linejoin="round" />
        </g>
        <circle cx="62" cy="166" r="9" fill="#8ea3ae" />
        <circle cx="60" cy="164" r="2.5" fill={CREAM} />
      </g>
    ),
  },
  {
    sky: '#d8e6b8',
    ground: '#8eae5c',
    back: (
      <g>
        <path d="M150 84V34H62V92" fill="none" stroke={CREAM} stroke-width="13" stroke-linejoin="round" />
        <path d="M150 84V34H62V86" fill="none" stroke={RED} stroke-width="5" stroke-dasharray="9 7" stroke-linejoin="round" />
        <path d="M50 78L62 94L74 78" fill="none" stroke={RED} stroke-width="6" stroke-linecap="round" stroke-linejoin="round" />
        <E c="🚇" x={106} y={62} s={32} />
      </g>
    ),
    who: [
      ['tuan', 28, 98, 72, 'happy'],
      ['tourist', 104, 96, 70],
    ],
  },
  {
    sky: '#ffdf9e',
    ground: '#cf8a3c',
    back: (
      <g>
        <rect x="46" y="22" width="62" height="88" rx="4" fill="#9fb0b5" stroke={INK} stroke-width="4" />
        <path d="M77 22V110" stroke={INK} stroke-width="4" />
        <rect x="40" y="52" width="74" height="26" fill={CREAM} stroke={RED} stroke-width="4" transform="rotate(-7 77 65)" />
        <g transform="rotate(-7 77 65)">
          <Zh t="坏了" x={77} y={65} s={20} fill={RED} />
        </g>
        <E c="☀️" x={148} y={44} s={48} />
      </g>
    ),
    who: [['tuan', 78, 86, 86, 'oops']],
    front: <E c="🧳" x={54} y={156} s={50} />,
  },
  {
    sky: '#d3d7dc',
    ground: '#8b949e',
    back: (
      <g>
        <rect x="46" y="12" width="108" height="176" rx="18" fill={INK} />
        <rect x="54" y="30" width="92" height="138" rx="4" fill="#eceff1" />
        <path d="M54 128Q100 108 146 128V164a4 4 0 0 1 -4 4H58a4 4 0 0 1 -4 -4Z" fill="#a9b2b9" />
      </g>
    ),
    who: [['tuan', 62, 58, 76]],
    front: <E c="🍎" x={148} y={158} s={46} />,
  },
  {
    sky: '#cdeae4',
    ground: '#69b0a4',
    back: (
      <>
        <E c="💊" x={100} y={36} s={36} r={12} />
        <E c="🌡️" x={146} y={42} s={42} />
      </>
    ),
    who: [
      ['doctor', 28, 64, 74],
      ['tuan', 100, 76, 74, 'oops'],
    ],
    front: <E c="🥟" x={100} y={172} s={38} />,
  },
  {
    sky: '#9db7d3',
    ground: '#f2f6fa',
    back: (
      <g>
        <path d="M30 138V88L66 62L102 88V138Z" fill="#8a4b32" />
        <path d="M22 92L66 58L110 92" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="58" y="104" width="18" height="34" fill={GOLD} />
        <path d="M84 62Q78 48 88 40T84 20" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" opacity=".8" />
        <Flakes list={[[40, 30, 4], [66, 22, 3], [124, 30, 4], [150, 52, 5], [132, 78, 3], [166, 26, 3], [112, 54, 3], [34, 58, 3]]} />
      </g>
    ),
    who: [],
    // Lumessa näkyvät vain korvat ja silmät.
    front: (
      <g>
        <path d="M92 150Q96 116 130 116Q164 116 168 150Z" fill="#fff" />
        <g fill={INK}>
          <circle cx="108" cy="119" r="8" />
          <circle cx="152" cy="119" r="8" />
          <ellipse cx="119" cy="140" rx="7" ry="8.5" transform="rotate(24 119 140)" />
          <ellipse cx="141" cy="140" rx="7" ry="8.5" transform="rotate(-24 141 140)" />
        </g>
        <g fill="#fff">
          <circle cx="120" cy="139" r="2.8" />
          <circle cx="140" cy="139" r="2.8" />
        </g>
        <path d="M0 152Q60 138 100 152T200 148V200H0Z" fill="#fff" />
        <path d="M30 176q18 -7 36 0M110 184q20 -7 42 0" fill="none" stroke="#c9d6e2" stroke-width="4" stroke-linecap="round" />
      </g>
    ),
  },
  {
    sky: '#f6e3b4',
    ground: '#c79a52',
    back: (
      <g>
        <rect x="34" y="16" width="132" height="80" rx="6" fill="#2f6b50" stroke="#8a5a34" stroke-width="6" />
        <Zh t="你们好！" x={100} y={44} s={27} />
        <path d="M54 72H146" stroke={CREAM} stroke-width="3" stroke-linecap="round" opacity=".5" />
      </g>
    ),
    who: [
      ['tuan', 62, 66, 78, 'happy'],
      ['pupil', 28, 138, 56],
      ['pupil', 116, 138, 56],
    ],
  },
]

/** Tarinan kansikuva. book = kirjan muotoinen rajaus. */
export function Cover({ story, book = false, still = false }: { story: Story; book?: boolean; still?: boolean }) {
  const scene = SCENES[story.unit % SCENES.length]
  return (
    <svg class={`cover ${still ? '' : 'alive'}`} viewBox={book ? '25 0 150 200' : '0 0 200 200'} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="200" height="200" fill={scene.sky} />
      <path d="M0 148Q50 134 100 146T200 140V200H0Z" fill={scene.ground} />
      {scene.back}
      {scene.who.map(([who, x, y, size, mood], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <g class="actor" style={{ '--i': i }}>
            <Face who={who} size={size} mood={mood} />
          </g>
        </g>
      ))}
      {scene.front}
    </svg>
  )
}
