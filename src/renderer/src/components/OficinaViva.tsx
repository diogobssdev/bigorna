import { useEffect, useMemo, useRef, useState } from 'react'
import { COLUNAS, type Card } from '../../../shared/api'
import { skinEfetiva } from '../../../shared/ranks'
import { ROTULO_IA, estadoDoCard, useAutomacoes, useCards, useEvolucao, useSessoesIa } from '../dados'
import type { ColunaNaLousa } from '../oficina/desenhos'
import type { DadosOficina, Modo, Oficina } from '../oficina/motor'
import { usePreferencias } from '../preferencias'
import { temaDoMomento } from '../temas'
import type { Tela } from './Sidebar'

interface OficinaVivaProps {
  tela: Tela
  /** Modo foco: a barra lateral some e a pilastra vai junto. */
  semBarra: boolean
  onAbrir: (tela: Tela) => void
}

/** Só o vazio da Home conta como clique na cena: texto, botão e painel ficam de fora. */
// Os textos do hero entram porque são só leitura: o objeto atrás deles também responde.
const VAZIO_DA_HOME =
  '.conteudo, .tela, .topbar, .hero, .hero-corpo, .hero-acoes, .hero-sobre, .hero-titulo, .hero-titulo *, .hero-texto, .home-colunas'

function noVazio(evento: Event): boolean {
  return evento.target instanceof Element && evento.target.matches(VAZIO_DA_HOME)
}

/**
 * A oficina 3D atrás do app: mostra o que a IA está fazendo e veste o tema.
 * É só um incremento. Fica fora da leitura de tela, não recebe foco e, se o
 * WebGL falhar, some e a interface volta ao visual de sempre.
 */
export function OficinaViva({ tela, semBarra, onAbrir }: OficinaVivaProps): React.JSX.Element {
  const casa = useRef<HTMLDivElement>(null)
  const [oficina, setOficina] = useState<Oficina | null>(null)
  const cards = useCards()
  const sessoes = useSessoesIa()
  const evolucao = useEvolucao()
  const { automacoes } = useAutomacoes()
  const { skinBigorna, temasAutomaticos, temaVisual } = usePreferencias()

  useEffect(() => {
    let vivo = true
    // Carrega à parte: quem desliga a oficina nunca baixa o Three.js para a memória.
    import('../oficina/motor')
      .then((modulo) => modulo.prepara())
      .then((pronta) => {
        if (vivo) setOficina(pronta)
      })
      .catch((erro: unknown) => console.warn('Oficina 3D indisponível; a Home segue sem ela.', erro))
    return () => {
      vivo = false
    }
  }, [])

  useEffect(() => {
    const lugar = casa.current
    if (!oficina || !lugar) return
    const raiz = document.documentElement
    lugar.append(oficina.canvas)
    raiz.dataset.oficina = ''
    oficina.tamanho()
    oficina.pausa('desligada', false)
    return () => {
      oficina.pausa('desligada', true)
      oficina.canvas.remove()
      delete raiz.dataset.oficina
    }
  }, [oficina])

  useEffect(() => {
    if (!oficina) return
    const redimensionar = (): void => oficina.tamanho()
    const mover = (e: PointerEvent): void => {
      oficina.mouse(e.clientX, e.clientY)
      oficina.arrasta(e.clientX, e.clientY)
    }
    // Só avisa que houve digitação no terminal; qual tecla foi não sai daqui.
    const digitar = (e: KeyboardEvent): void => {
      if (e.target instanceof Element && e.target.closest('.xterm')) oficina.digitou()
    }
    window.addEventListener('resize', redimensionar)
    window.addEventListener('pointermove', mover, { passive: true })
    window.addEventListener('keydown', digitar, true)
    return () => {
      window.removeEventListener('resize', redimensionar)
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('keydown', digitar, true)
    }
  }, [oficina])

  // Cliques nos objetos: uma surpresa da Home, sem rótulo nem dica.
  useEffect(() => {
    if (!oficina || tela !== 'home') return
    let inicio: { x: number; y: number } | null = null
    const descer = (e: PointerEvent): void => {
      inicio = e.button === 0 && noVazio(e) ? { x: e.clientX, y: e.clientY } : null
      if (inicio) oficina.pega(e.clientX, e.clientY)
    }
    const subir = (e: PointerEvent): void => {
      oficina.larga()
      // Passou de 5 px, foi arraste da lousa e não clique.
      if (inicio && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 5) oficina.clica(e.clientX, e.clientY)
      inicio = null
    }
    const cancelar = (): void => {
      oficina.larga()
      inicio = null
    }
    window.addEventListener('pointerdown', descer)
    window.addEventListener('pointerup', subir)
    window.addEventListener('pointercancel', cancelar)
    return () => {
      cancelar()
      window.removeEventListener('pointerdown', descer)
      window.removeEventListener('pointerup', subir)
      window.removeEventListener('pointercancel', cancelar)
    }
  }, [oficina, tela])

  useEffect(() => oficina?.aoAbrir(onAbrir), [oficina, onAbrir])

  useEffect(() => {
    oficina?.poeTela(tela, semBarra ? 0 : (document.querySelector<HTMLElement>('.sidebar')?.offsetWidth ?? 0))
  }, [oficina, tela, semBarra])

  const xp = evolucao?.xpTotal ?? 0
  const forjados = useMemo(() => cards?.filter((c) => c.coluna === 'Feito').length ?? null, [cards])
  const dados = useMemo<DadosOficina>(() => {
    const daColuna = (coluna: Card['coluna']): Card[] => {
      const lista = (cards ?? []).filter((c) => c.coluna === coluna)
      return coluna === 'Feito' ? lista.sort((a, b) => (b.concluidoEm ?? '').localeCompare(a.concluidoEm ?? '')) : lista
    }
    const colunas = COLUNAS.map((nome): ColunaNaLousa => {
      const lista = daColuna(nome)
      return {
        nome,
        total: lista.length,
        cards: lista.slice(0, 4).map((c) => ({ id: c.id, titulo: c.titulo, ia: estadoDoCard(sessoes, c.id) === 'trabalhando' }))
      }
    })
    // Quem espera resposta vem primeiro, como na barra lateral.
    const chama = sessoes.find((s) => s.estado === 'esperando') ?? sessoes.find((s) => s.estado === 'trabalhando') ?? sessoes[0]
    const modo: Modo = chama?.estado === 'esperando' ? 'esperar' : chama?.estado === 'trabalhando' ? 'martelar' : 'descansar'
    return {
      modo,
      colunas,
      monitor: chama ? [ROTULO_IA[chama.estado], chama.cardId ?? 'Terminal livre'] : ['Nenhuma IA aberta'],
      forjados: forjados ?? 0,
      xp,
      skin: skinEfetiva(skinBigorna, xp),
      bots: automacoes.some((a) => a.ligada),
      ambiente: temaDoMomento({ automaticos: temasAutomaticos, fixo: temaVisual })?.ambiente ?? 'nenhum'
    }
  }, [cards, sessoes, forjados, xp, skinBigorna, automacoes, temasAutomaticos, temaVisual])

  useEffect(() => oficina?.definir(dados), [oficina, dados])

  // Card forjado: o Brás comemora. A primeira leitura só anota quantos já havia.
  const jaForjados = useRef<number | null>(null)
  useEffect(() => {
    if (forjados === null) return
    if (jaForjados.current !== null && forjados > jaForjados.current) oficina?.comemora()
    jaForjados.current = forjados
  }, [oficina, forjados])

  return <div ref={casa} className="oficina-viva" aria-hidden="true" />
}
