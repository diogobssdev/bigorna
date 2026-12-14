interface LogoProps {
  size?: number
}

/** Bigorna minimalista com uma faísca saltando dela. */
export function Logo({ size = 28 }: LogoProps): React.JSX.Element {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Bigorna">
      <path
        d="M4 12h18c0 3.3-2.7 6-6 6h-1v3h3v3H8v-3h3v-3c-3.9 0-7-3.1-7-6z"
        fill="var(--cor-texto-secundario)"
      />
      <path d="M22 12h4l-4 3z" fill="var(--cor-texto-secundario)" />
      <path d="M24 3l1 3 3 1-3 1-1 3-1-3-3-1 3-1z" fill="var(--cor-brasa)" />
    </svg>
  )
}
