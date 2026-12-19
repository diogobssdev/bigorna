import { ID_PADRAO, temaAtivo, validarTema, type TemaVisual } from '../../shared/temas'

/**
 * Os temas da pasta temas/, um JSON por tema. Tema com erro fica de fora (e
 * avisa no console), para um arquivo quebrado nunca derrubar a interface.
 * O teste de temas recusa o PR antes disso: formato e contraste.
 */
const arquivos = import.meta.glob<{ default: unknown }>('./temas/*.json', { eager: true })

export const TEMAS_VISUAIS: readonly TemaVisual[] = Object.entries(arquivos)
  .flatMap(([caminho, modulo]) => {
    const lido = validarTema(modulo.default)
    if ('tema' in lido) return [lido.tema]
    console.warn(`Tema ${caminho} ignorado:`, lido.erros)
    return []
  })
  // O padrão primeiro; os outros em ordem alfabética do nome.
  .sort((a, b) => (a.id === ID_PADRAO ? -1 : b.id === ID_PADRAO ? 1 : a.nome.localeCompare(b.nome, 'pt-BR')))

export function temaDoMomento(escolha: { automaticos: boolean; fixo: string }, agora = new Date()): TemaVisual | null {
  const tema = temaAtivo(TEMAS_VISUAIS, escolha, agora)
  return tema && tema.id !== ID_PADRAO ? tema : null
}

let coresAplicadas: string[] = []

/**
 * Põe as cores do tema por cima do escuro (no claro só a ambientação muda:
 * os temas foram medidos contra o fundo escuro). A ambientação da Home lê
 * data-ambiente no <html>.
 */
export function aplicarTemaVisual(tema: TemaVisual | null, escuro: boolean): void {
  const raiz = document.documentElement
  for (const chave of coresAplicadas) raiz.style.removeProperty(chave)
  coresAplicadas = []
  if (tema && escuro) {
    for (const [chave, valor] of Object.entries(tema.cores)) raiz.style.setProperty(chave, valor)
    coresAplicadas = Object.keys(tema.cores)
  }
  raiz.dataset.temaVisual = tema?.id ?? ID_PADRAO
  raiz.dataset.ambiente = tema?.ambiente ?? 'nenhum'
}
