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
  extra?: 'glasses' | 'chef' | 'visor' | 'sunhat' | 'bow' | 'steth' | 'badge' | 'cap'
}

const LOOKS: Record<Exclude<Who, 'tuan' | 'mum'>, Look> = {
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
  neighbor: { hair: '#6d6a72', style: 'bun', top: '#c8693a' },
  police: { hair: '#3a3029', style: 'short', top: '#2f4a78', extra: 'cap' },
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
      {extra === 'cap' && (
        <g>
          <path d="M22 26Q20 2 60 0Q100 2 98 26Q60 14 22 26Z" fill="#3a5c94" />
          <path d="M28 26Q60 12 92 26L93 38Q60 26 27 38Z" fill="#22365a" />
          <path d="M27 38Q60 26 93 38Q88 48 60 42Q32 48 27 38Z" fill={INK} />
          <circle cx="60" cy="18" r="6" fill={GOLD} stroke-width="3" />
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

/** Äiti on panda hänkin: kukka korvan juuressa ja helmet kaulassa. */
function Mum({ size, mood }: { size: number; mood: Mood }) {
  return (
    <svg class="person" width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
      <Panda size={120} stage={SCARF} mood={mood} />
      <g {...line} stroke-width="3">
        <path d="M16 84Q60 120 104 84L107 98Q60 142 13 98Z" fill="#8a4f9e" />
        {[[30, 101], [45, 108], [60, 110], [75, 108], [90, 101]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="5" fill={CREAM} stroke-width="2.5" />
        ))}
        <g fill="#f08aa6" stroke-width="2.5">
          {[0, 72, 144, 216, 288].map((a) => (
            <circle key={a} cx="90" cy="18" r="7.5" transform={`rotate(${a} 90 28)`} />
          ))}
        </g>
        <circle cx="90" cy="28" r="5.5" fill={GOLD} stroke-width="2.5" />
      </g>
    </svg>
  )
}

export function Face({ who, size, mood = 'calm' }: { who: Who; size: number; mood?: Mood }) {
  if (who === 'tuan') return <Panda size={size} stage={SCARF} mood={mood} />
  if (who === 'mum') return <Mum size={size} mood={mood} />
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
  {
    sky: '#f0dcc4',
    ground: '#a9805a',
    back: (
      <g stroke={INK} stroke-width="4">
        <rect x="36" y="22" width="52" height="118" rx="3" fill="#3f7f88" />
        <rect x="112" y="22" width="52" height="118" rx="3" fill={RED} />
        <circle cx="79" cy="86" r="3.5" fill={GOLD} stroke-width="3" />
        <circle cx="121" cy="86" r="3.5" fill={GOLD} stroke-width="3" />
        <path d="M138 30L152 44L138 58L124 44Z" fill={GOLD} stroke="none" />
        <g stroke="none">
          <Zh t="福" x={138} y={44} s={16} fill={RED} />
        </g>
      </g>
    ),
    who: [
      ['neighbor', 28, 84, 72, 'happy'],
      ['tuan', 100, 86, 72],
    ],
  },
  {
    sky: '#d5e7ea',
    ground: '#c9a77a',
    back: (
      <g stroke={INK} stroke-width="4" stroke-linejoin="round">
        <rect x="84" y="10" width="78" height="160" rx="8" fill="#eef4f5" />
        <rect x="92" y="18" width="62" height="144" rx="4" fill="#bcdbe4" stroke-width="3" />
        <path d="M92 64H154M92 112H154" stroke="#7fa9b6" stroke-width="4" />
        <path d="M84 10L60 24V182L84 170Z" fill="#dfe9eb" />
        <g stroke="none">
          <E c="🥛" x={108} y={46} s={28} />
          <E c="🥛" x={136} y={46} s={28} />
          <E c="🍞" x={122} y={92} s={34} />
          <E c="🍎" x={110} y={134} s={26} />
          <E c="🍎" x={137} y={134} s={26} />
        </g>
      </g>
    ),
    who: [['tuan', 24, 96, 76, 'happy']],
    front: <E c="🐈" x={136} y={168} s={44} />,
  },
  {
    sky: '#f6d2b2',
    ground: '#8c5a44',
    back: (
      <g>
        <g transform="rotate(4 128 58)">
          <rect x="92" y="18" width="72" height="80" rx="6" fill={CREAM} stroke={INK} stroke-width="4" />
          <path d="M92 40V24a6 6 0 0 1 6 -6H158a6 6 0 0 1 6 6V40Z" fill={RED} stroke={INK} stroke-width="4" stroke-linejoin="round" />
          <Zh t="10" x={128} y={70} s={40} fill={INK} />
        </g>
        <g stroke={INK} stroke-width="4">
          <circle cx="58" cy="50" r="25" fill={CREAM} />
          <path d="M58 50V32M58 50L66 39" stroke-width="5" stroke-linecap="round" />
        </g>
      </g>
    ),
    who: [['tuan', 56, 76, 86]],
    front: (
      <g>
        <path d="M14 160H186V204H14Z" fill="#b5533c" />
        <path d="M14 160H186" stroke="#8a3a28" stroke-width="6" />
        <ellipse cx="146" cy="158" rx="28" ry="8" fill={CREAM} stroke="#9db3bf" stroke-width="3" />
        <E c="🥟" x={136} y={150} s={26} />
        <E c="🥟" x={156} y={150} s={26} />
        <E c="🍵" x={52} y={154} s={34} />
      </g>
    ),
  },
  {
    sky: '#dccfe8',
    ground: '#8f77a8',
    back: (
      <g>
        <rect x="32" y="16" width="136" height="112" rx="5" fill="#b98237" stroke="#7d5522" stroke-width="4" />
        <rect x="43" y="27" width="114" height="90" rx="2" fill="#cfe8da" />
        {/* Kaikilla on sama kaulahuivi, jotta kukaan ei erotu. */}
        {[
          [56, 31, 36],
          [108, 31, 36],
          [56, 74, 36],
          [108, 74, 36],
        ].map(([x, y, k]) => (
          <g key={`${x}.${y}`} transform={`translate(${x} ${y})`}>
            <Panda size={k} stage={SCARF} mood="calm" />
          </g>
        ))}
        <path d="M43 117V27H157V117Z" fill="none" stroke="#7d5522" stroke-width="3" />
      </g>
    ),
    who: [
      ['pupil', 30, 126, 62, 'oops'],
      ['pupil', 108, 126, 62],
    ],
    front: <E c="🕶️" x={100} y={142} s={30} r={-8} />,
  },
  {
    sky: '#b7c6de',
    ground: '#6d82a8',
    back: (
      <g>
        <path d="M44 62Q34 62 36 48Q38 34 54 36Q60 16 86 20Q104 6 124 20Q150 14 152 36Q168 42 160 58Q156 72 140 70Q124 84 104 74Q84 86 68 74Q50 76 44 62Z" fill={CREAM} />
        <circle cx="76" cy="88" r="6" fill={CREAM} />
        <circle cx="70" cy="101" r="3.5" fill={CREAM} />
        <g transform="translate(58 24)">
          <Mum size={46} mood="happy" />
        </g>
        <E c="🥟" x={128} y={46} s={32} />
      </g>
    ),
    who: [
      ['tuan', 28, 100, 74],
      ['aino', 104, 98, 70],
    ],
    front: <path d="M48 153q-6 9 0 13q6 -4 0 -13z" fill="#7fc4ec" stroke={BLUE} stroke-width="2" />,
  },
  {
    sky: '#f3e6b8',
    ground: '#b99a5e',
    back: (
      <g>
        <path d="M100 0V20" stroke={INK} stroke-width="4" />
        <path d="M80 40Q82 20 100 20Q118 20 120 40Z" fill={RED} stroke={INK} stroke-width="4" stroke-linejoin="round" />
        <path d="M84 42L64 86H136L116 42Z" fill="#fff8d8" opacity=".8" />
      </g>
    ),
    who: [['tuan', 58, 66, 84, 'sleepy']],
    front: (
      <g>
        <g stroke={INK} stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
          <path d="M28 172Q32 150 54 150Q60 132 84 138Q100 124 118 138Q142 130 148 150Q168 152 172 172Z" fill="#7fa9c6" />
          <path d="M54 150Q70 156 78 172M84 138Q96 150 92 172" fill="none" />
          <path d="M104 172Q104 150 126 146Q146 150 148 172Z" fill="#e8a0a8" />
          <path d="M40 172Q44 158 60 160Q72 162 72 172Z" fill={GOLD} />
          <rect x="18" y="170" width="164" height="14" rx="4" fill="#9a6b3e" />
          <path d="M36 184V204M164 184V204" stroke-width="9" />
        </g>
        <E c="🧦" x={150} y={142} s={28} r={16} />
        <E c="🧹" x={44} y={118} s={44} r={-12} />
      </g>
    ),
  },
  {
    sky: '#b8362a',
    ground: '#8c2219',
    back: (
      <g>
        <E c="🏮" x={48} y={40} s={42} />
        <E c="🏮" x={152} y={40} s={42} />
        <rect x="76" y="16" width="48" height="48" fill={GOLD} stroke="#c98a1b" stroke-width="3" transform="rotate(45 100 40)" />
        <Zh t="福" x={100} y={40} s={32} fill="#a8281c" />
        <g fill={GOLD}>
          {[[34, 84], [166, 84], [72, 84], [128, 82], [30, 120], [170, 118]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="2.6" />
          ))}
        </g>
      </g>
    ),
    who: [
      ['tuan', 30, 82, 70, 'happy'],
      ['aino', 104, 82, 68, 'happy'],
    ],
    front: (
      <g>
        <path d="M10 166H190V204H10Z" fill="#f0c98a" />
        <ellipse cx="100" cy="164" rx="46" ry="12" fill={CREAM} stroke="#c9a86a" stroke-width="3" />
        <E c="🎂" x={100} y={146} s={44} />
        <E c="🧧" x={46} y={170} s={30} r={-12} />
        <E c="🍊" x={154} y={170} s={28} />
      </g>
    ),
  },
  {
    sky: '#cfe0ea',
    ground: '#7e98a8',
    back: (
      <g>
        <path d="M34 22L78 14L122 24L166 14V94L122 104L78 94L34 102Z" fill="#e9f2d6" stroke={INK} stroke-width="4" stroke-linejoin="round" />
        <path d="M78 14V94M122 24V104" stroke="#b9c79d" stroke-width="3" />
        <path d="M34 62Q60 46 78 60T122 62T166 46" fill="none" stroke="#8fc3de" stroke-width="7" />
        <path d="M48 84Q66 76 92 82T140 40" fill="none" stroke={RED} stroke-width="4" stroke-dasharray="1 9" stroke-linecap="round" />
        <E c="📍" x={48} y={74} s={24} />
        <Zh t="?" x={146} y={36} s={34} fill={RED} />
      </g>
    ),
    who: [
      ['police', 28, 84, 72],
      ['tuan', 100, 88, 72, 'oops'],
    ],
  },
  {
    sky: '#cfe6c4',
    ground: '#7fa96c',
    back: (
      <g transform="rotate(-4 100 62)">
        <rect x="48" y="10" width="104" height="104" rx="4" fill={CREAM} stroke="#9db3bf" stroke-width="3" />
        <Zh t="考试" x={100} y={30} s={22} fill={INK} />
        <path d="M62 84H138M62 97H118" stroke="#c5d4dc" stroke-width="4" stroke-linecap="round" />
        <Zh t="1." x={64} y={62} s={17} fill={INK} />
        <path d="M78 73H116" stroke={INK} stroke-width="2.5" />
        <circle cx="130" cy="60" r="14" fill="none" stroke={RED} stroke-width="4" />
        <path d="M124 54L136 66M136 54L124 66" stroke={RED} stroke-width="4" stroke-linecap="round" />
      </g>
    ),
    who: [
      ['pupil', 30, 92, 70],
      ['tuan', 102, 90, 72],
    ],
    front: <E c="✏️" x={100} y={170} s={36} />,
  },
  {
    sky: '#c4e6f2',
    ground: '#7cbc6c',
    back: (
      <g>
        <E c="☀️" x={90} y={32} s={32} />
        <path d="M46 150V84M154 150V80" stroke="#8a5a34" stroke-width="11" stroke-linecap="round" />
        <g fill="#f3a9bf">
          <circle cx="46" cy="52" r="26" />
          <circle cx="30" cy="72" r="18" />
          <circle cx="64" cy="74" r="18" />
        </g>
        <g fill="#4b9a68">
          <circle cx="154" cy="46" r="26" />
          <circle cx="138" cy="68" r="19" />
          <circle cx="170" cy="68" r="19" />
        </g>
        <E c="🐦" x={120} y={56} s={24} />
      </g>
    ),
    who: [
      ['aino', 26, 82, 62, 'happy'],
      ['pupil', 112, 82, 62, 'happy'],
      ['tuan', 62, 98, 76, 'happy'],
    ],
    front: (
      <>
        <E c="🌷" x={44} y={166} s={32} />
        <E c="🌼" x={72} y={184} s={24} />
        <E c="🌼" x={128} y={184} s={24} />
        <E c="🌷" x={156} y={166} s={32} />
      </>
    ),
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
