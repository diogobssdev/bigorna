import { useEffect, useRef, useState } from 'react'
import type { EstadoPrevia } from '../../../shared/api'
import { mensagemDeErro } from '../dados'
import { Icon } from './Icon'

const CHAVE_URL = 'bigorna.previa.url'
const URL_PADRAO = 'http://localhost:5173'

interface PainelPreviaProps {
  /** A tela do terminal está à vista. Fora dela, a prévia some. */
  ativo: boolean
  onFechar: () => void
}

/** Há painel por cima (painel do card, paleta, diff, aviso)? A prévia nativa ficaria na frente dele. */
const temSobreposicao = (): boolean => document.querySelector('[data-sobrepoe]') !== null

/**
 * A página roda numa WebContentsView do main, desenhada sobre este espaço.
 * Aqui só medimos o retângulo e mandamos a URL; o main valida as duas coisas.
 */
export function PainelPrevia({ ativo, onFechar }: PainelPreviaProps): React.JSX.Element {
  const area = useRef<HTMLDivElement>(null)
  const [endereco, setEndereco] = useState(() => localStorage.getItem(CHAVE_URL) ?? URL_PADRAO)
  const [estado, setEstado] = useState<EstadoPrevia | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [coberta, setCoberta] = useState(temSobreposicao)

  const abrir = (url: string): void => {
    setErro(null)
    window.bigorna.previa
      .abrir(url)
      .then(() => localStorage.setItem(CHAVE_URL, url))
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
  }

  useEffect(() => {
    const parar = window.bigorna.previa.aoMudar((novo) => {
      setEstado(novo)
      if (novo.url && !novo.carregando && !novo.erro) setEndereco(novo.url)
    })
    abrir(endereco)
    return () => {
      parar()
      void window.bigorna.previa.fechar()
    }
    // Abre uma vez ao montar; depois só pelo formulário.
  }, [])

  useEffect(() => {
    const observador = new MutationObserver(() => setCoberta(temSobreposicao()))
    observador.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sobrepoe'] })
    return () => observador.disconnect()
  }, [])

  // Mede o espaço e diz ao main onde desenhar; esconde quando não deve aparecer.
  useEffect(() => {
    const el = area.current
    if (!el) return
    const visivel = ativo && !coberta && !estado?.erro
    const medir = (): void => {
      const r = el.getBoundingClientRect()
      window.bigorna.previa.posicionar(visivel && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, largura: r.width, altura: r.height } : null)
    }
    medir()
    const tamanho = new ResizeObserver(medir)
    tamanho.observe(el)
    window.addEventListener('resize', medir)
    // A entrada da tela anima com transform, que move o retângulo sem mudar o tamanho.
    document.addEventListener('animationend', medir)
    return () => {
      tamanho.disconnect()
      window.removeEventListener('resize', medir)
      document.removeEventListener('animationend', medir)
      window.bigorna.previa.posicionar(null)
    }
  }, [ativo, coberta, estado?.erro])

  const aviso = erro ?? estado?.erro ?? null

  return (
    <section className="previa" aria-label="Prévia do servidor local ou de um arquivo">
      <form
        className="previa-barra"
        onSubmit={(e) => {
          e.preventDefault()
          abrir(endereco.trim())
        }}
        // Soltar um arquivo na barra abre ele na prévia.
        onDragOver={(e) => {
          if (!Array.from(e.dataTransfer.types).includes('Files')) return
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }}
        onDrop={(e) => {
          const [arquivo] = Array.from(e.dataTransfer.files)
          const caminho = arquivo ? window.bigorna.terminal.caminhoDoArquivo(arquivo) : ''
          if (!caminho) return
          e.preventDefault()
          setEndereco(caminho)
          abrir(caminho)
        }}
      >
        <Icon nome="globo" tamanho={14} />
        <input
          className="previa-endereco"
          value={endereco}
          onChange={(e) => setEndereco(e.target.value)}
          aria-label="Endereço ou caminho de arquivo da prévia"
          spellCheck={false}
          placeholder={`${URL_PADRAO} ou C:\\pasta\\pagina.html`}
          title="Endereço local ou caminho de um arquivo (HTML, imagem, SVG, texto). Também dá para soltar o arquivo aqui."
        />
        <button
          type="button"
          className="icone-botao"
          onClick={() => {
            setErro(null)
            window.bigorna.previa.recarregar().catch((e: unknown) => setErro(mensagemDeErro(e)))
          }}
          aria-label="Recarregar a prévia"
          title="Recarregar"
        >
          <Icon nome="recarregar" tamanho={14} />
        </button>
        <button type="button" className="icone-botao" onClick={onFechar} aria-label="Fechar a prévia" title="Fechar a prévia">
          <Icon nome="fechar" tamanho={14} />
        </button>
      </form>
      <div ref={area} className="previa-area" data-carregando={estado?.carregando || undefined}>
        {aviso ? (
          <p className="previa-aviso">{aviso}</p>
        ) : coberta ? (
          <p className="previa-aviso">A prévia volta quando o painel fechar.</p>
        ) : null}
      </div>
      <p className="previa-nota">Endereços locais ou arquivos deste computador. Nada que a página pedir de fora da máquina é carregado.</p>
    </section>
  )
}
