export type NomeIcone =
  | 'home'
  | 'sprint'
  | 'terminal'
  | 'evolucao'
  | 'config'
  | 'busca'
  | 'mais'
  | 'fechar'
  | 'lixeira'
  | 'play'
  | 'pasta'
  | 'check'
  | 'copiar'
  | 'escudo'
  | 'contexto'
  | 'diario'
  | 'raio'
  | 'recarregar'
  | 'globo'
  | 'historico'
  | 'alerta'
  | 'arquivo'
  | 'mensagem'
  | 'seta'
  | 'robo'
  | 'relogio'
  | 'baixar'
  | 'marco'
  | 'desfazer'
  | 'diff'
  | 'prompt'

const CAMINHOS: Record<NomeIcone, React.JSX.Element> = {
  marco: (
    <>
      <path d="M5.5 17.5V3" />
      <path d="M5.5 3.5h9l-2 3 2 3h-9" />
    </>
  ),
  desfazer: (
    <>
      <path d="M7 5 3.5 8.5 7 12" />
      <path d="M3.5 8.5H12a4.5 4.5 0 0 1 0 9H9" />
    </>
  ),
  diff: (
    <>
      <path d="M6 3v6M3 6h6M11.5 14.5h5.5" />
      <rect x="2.5" y="11.5" width="15" height="6" rx="1.5" />
    </>
  ),
  prompt: (
    <>
      <path d="M4 4.5h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />
      <path d="m6.5 8.5 2 1.5-2 1.5M10.5 12h3" />
    </>
  ),
  diario: (
    <>
      <path d="M4.5 3.5h9a1.5 1.5 0 0 1 1.5 1.5v11a.5.5 0 0 1-.5.5H6a1.5 1.5 0 0 1-1.5-1.5z" />
      <path d="M4.5 15A1.5 1.5 0 0 1 6 13.5h9M8 6.5h4.5M8 9h3" />
    </>
  ),
  raio: <path d="M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z" />,
  historico: (
    <>
      <path d="M4.5 10a5.5 5.5 0 1 0 1.6-3.9" />
      <path d="M4.5 3.5v3.5H8M10 7v3l2 1.5" />
    </>
  ),
  recarregar: (
    <>
      <path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9" />
      <path d="M15.5 3.5v3.5H12" />
    </>
  ),
  globo: (
    <>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M3.5 10h13M10 3.5c-2 2-2.8 4.2-2.8 6.5s.8 4.5 2.8 6.5c2-2 2.8-4.2 2.8-6.5S12 5.5 10 3.5z" />
    </>
  ),
  contexto: (
    <>
      <path d="M5 2.5h6.5L15 6v11a.5.5 0 0 1-.5.5h-9.5A.5.5 0 0 1 4.5 17V3a.5.5 0 0 1 .5-.5z" />
      <path d="M11 2.5V6.5h4M7.5 10h5M7.5 13h3.5" />
    </>
  ),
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
  ),
  mais: <path d="M10 4.5v11M4.5 10h11" />,
  fechar: <path d="m5.5 5.5 9 9M14.5 5.5l-9 9" />,
  lixeira: <path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10a1 1 0 0 0 1 .9h5.4a1 1 0 0 0 1-.9l.8-10" />,
  play: <path d="M6.5 4.5v11l9-5.5z" />,
  pasta: <path d="M2.5 6a1.5 1.5 0 0 1 1.5-1.5h3.5l2 2H16a1.5 1.5 0 0 1 1.5 1.5v6.5A1.5 1.5 0 0 1 16 16H4a1.5 1.5 0 0 1-1.5-1.5z" />,
  check: <path d="m4.5 10.5 3.5 3.5 7.5-8" />,
  copiar: (
    <>
      <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
      <path d="M13 7V5.5a2 2 0 0 0-2-2H5.5a2 2 0 0 0-2 2V11a2 2 0 0 0 2 2H7" />
    </>
  ),
  escudo: <path d="M10 2.5 16 5v4.5c0 3.8-2.6 6.6-6 8-3.4-1.4-6-4.2-6-8V5z" />,
  alerta: (
    <>
      <path d="M10 3.2 17.3 16H2.7z" />
      <path d="M10 8.2v3.6M10 14h.01" />
    </>
  ),
  arquivo: (
    <>
      <path d="M11.5 2.8H6A1.5 1.5 0 0 0 4.5 4.3v11.4A1.5 1.5 0 0 0 6 17.2h8a1.5 1.5 0 0 0 1.5-1.5V6.8z" />
      <path d="M11.5 2.8v4h4M8 11h4M8 14h2.5" />
    </>
  ),
  mensagem: <path d="M4 4.5h12a1 1 0 0 1 1 1v7.5a1 1 0 0 1-1 1H9l-3.5 3v-3H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z" />,
  baixar: <path d="M10 3v9.5M6 8.5l4 4 4-4M4 16.5h12" />,
  seta: <path d="M4 10h11.5M11 5.5l4.5 4.5-4.5 4.5" />,
  robo: (
    <>
      <rect x="4" y="6.5" width="12" height="9" rx="2.5" />
      <path d="M10 3.5v3M7.5 11h.01M12.5 11h.01M2.5 10.5v2M17.5 10.5v2" />
    </>
  ),
  relogio: (
    <>
      <circle cx="10" cy="10" r="7" />
      <path d="M10 6v4l2.5 1.5" />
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
