import type { IdRank } from '../../../shared/ranks'

interface BigornaHeroProps {
  /** Skin do rank (cores em styles/skins.css). */
  skin?: IdRank
  /** Parada e menor: a mesma bigorna na comemoração de rank e nas Configurações. */
  estatica?: boolean
  className?: string
}

const corpo = { fill: 'var(--bigorna-corpo)', stroke: 'var(--bigorna-borda)' }

/** A bigorna do hero da Home: martelo batendo e o estalo de luz (parado com menos movimento). */
export function BigornaHero({ skin = 'ferro', estatica = false, className = 'hero-bigorna' }: BigornaHeroProps): React.JSX.Element {
  return (
    <div className={className} data-skin={skin} aria-hidden="true">
      <svg viewBox="0 0 300 230" width="300" height="230" fill="none">
        <ellipse cx="150" cy="132" rx="96" ry="52" style={{ fill: 'var(--bigorna-aura)', filter: 'blur(18px)' }} data-parte="aura" />
        <ellipse cx="150" cy="212" rx="110" ry="10" fill="rgb(0 0 0 / 45%)" />
        <path
          d="M60 120h170c0 22-30 34-58 38v26h24v18h-96v-18h24v-26c-34-4-64-16-64-38z"
          style={corpo}
          strokeWidth="2"
          data-parte="corpo"
        />
        <path d="M60 120c-26 0-44-8-52-22h52z" style={corpo} strokeWidth="2" data-parte="chifre" />
        <rect x="60" y="112" width="170" height="10" rx="3" style={{ fill: 'var(--bigorna-mesa)' }} data-parte="mesa" />
        {/* Reflexo do metal: some na skin de ferro. */}
        <path d="M78 128h56c-6 8-20 12-40 12-8 0-14-4-16-12z" style={{ fill: 'var(--bigorna-reflexo)' }} data-parte="reflexo" />
        <rect x="120" y="104" width="54" height="9" rx="3" fill="#ff9a1f" style={{ filter: 'drop-shadow(0 0 10px #ff8a00)' }} />
        <g className={estatica ? undefined : 'mv-estalo'} opacity={estatica ? 0 : undefined}>
          <circle cx="147" cy="100" r="16" fill="rgb(255 180 80 / 35%)" />
          <path d="M147 76v12M147 112v6M123 100h10M161 100h12M131 84l7 7M163 84l-7 7" stroke="#ffc36b" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g transform="rotate(14 182 106)">
          <g className={estatica ? undefined : 'mv-martelo'}>
            <rect x="177" y="40" width="10" height="66" rx="4" fill="#8a6440" />
            <rect x="152" y="22" width="60" height="26" rx="5" fill="#8f8a84" stroke="#c8c1b8" strokeWidth="2" />
          </g>
        </g>
      </svg>
    </div>
  )
}
