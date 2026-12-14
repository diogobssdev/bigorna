export type NomeIcone = 'home' | 'sprint' | 'terminal' | 'evolucao' | 'config' | 'busca'

const CAMINHOS: Record<NomeIcone, React.JSX.Element> = {
  home: <path d="M3 10.5 10 4l7 6.5V17a1 1 0 0 1-1 1h-3.5v-4.5h-5V18H4a1 1 0 0 1-1-1z" />,
  sprint: (
    <>
      <rect x="3" y="4" width="4" height="12" rx="1.2" />
      <rect x="8.5" y="4" width="4" height="8" rx="1.2" />
      <rect x="14" y="4" width="3" height="5" rx="1.2" />
    </>
  ),
  terminal: (
    <>
      <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
      <path d="m6 8 2.5 2L6 12M10.5 12.5h3.5" />
    </>
  ),
  evolucao: <path d="M3 15.5 8 10l3 3 6-7M13 6h4v4" />,
  config: (
    <>
      <circle cx="10" cy="10" r="2.5" />
      <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
    </>
  ),
  busca: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="m16.5 16.5-3.8-3.8" />
    </>
  )
}

interface IconProps {
  nome: NomeIcone
  tamanho?: number
}

/** Ícones de traço, 20x20, que herdam a cor do texto. */
export function Icon({ nome, tamanho = 18 }: IconProps): React.JSX.Element {
  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {CAMINHOS[nome]}
    </svg>
  )
}
