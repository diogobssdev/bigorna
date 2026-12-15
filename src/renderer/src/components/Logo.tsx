import logo from '../assets/logo.png'

interface LogoProps {
  size?: number
}

/** A marca da Bigorna: a bigorna clara com a faísca acesa, no quadrado grafite. */
export function Logo({ size = 28 }: LogoProps): React.JSX.Element {
  return <img className="logo" src={logo} width={size} height={size} alt="Bigorna" draggable={false} />
}
