/** A bigorna do hero da Home: martelo batendo e o estalo de luz (parado com menos movimento). */
export function BigornaHero(): React.JSX.Element {
  return (
    <div className="hero-bigorna" aria-hidden="true">
      <svg viewBox="0 0 300 230" width="300" height="230" fill="none">
        <ellipse cx="150" cy="212" rx="110" ry="10" fill="rgb(0 0 0 / 45%)" />
        <path
          d="M60 120h170c0 22-30 34-58 38v26h24v18h-96v-18h24v-26c-34-4-64-16-64-38z"
          fill="#2b241d"
          stroke="#5a4a3b"
          strokeWidth="2"
        />
        <path d="M60 120c-26 0-44-8-52-22h52z" fill="#2b241d" stroke="#5a4a3b" strokeWidth="2" />
        <rect x="60" y="112" width="170" height="10" rx="3" fill="#463a2f" />
        <rect x="120" y="104" width="54" height="9" rx="3" fill="#ff9a1f" style={{ filter: 'drop-shadow(0 0 10px #ff8a00)' }} />
        <g className="mv-estalo">
          <circle cx="147" cy="100" r="16" fill="rgb(255 180 80 / 35%)" />
          <path d="M147 76v12M147 112v6M123 100h10M161 100h12M131 84l7 7M163 84l-7 7" stroke="#ffc36b" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g transform="rotate(14 182 106)">
          <g className="mv-martelo">
            <rect x="177" y="40" width="10" height="66" rx="4" fill="#8a6440" />
            <rect x="152" y="22" width="60" height="26" rx="5" fill="#8f8a84" stroke="#c8c1b8" strokeWidth="2" />
          </g>
        </g>
      </svg>
    </div>
  )
}
