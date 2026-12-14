import { useCallback, useEffect, useState } from 'react'
import type { Card, CardDetalhe, Projeto, SessaoIa } from '../../shared/api'

/**
 * Dados vivos do main. Cada hook lê uma vez e relê quando o main avisa que
 * algo mudou, venha a mudança do app ou da IA pelo MCP.
 */

export function useCards(): Card[] | null {
  const [cards, setCards] = useState<Card[] | null>(null)
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.kanban
        .listar()
        .then((lista) => vivo && setCards(lista))
        .catch(() => vivo && setCards([]))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return cards
}

export function useCard(id: string | null): { detalhe: CardDetalhe | null; recarregar: () => void } {
  const [detalhe, setDetalhe] = useState<CardDetalhe | null>(null)
  const [versao, setVersao] = useState(0)
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])

  useEffect(() => {
    if (!id) {
      setDetalhe(null)
      return
    }
    let vivo = true
    const carregar = (): void => {
      window.bigorna.kanban
        .ler(id)
        .then((lido) => vivo && setDetalhe(lido))
        .catch(() => vivo && setDetalhe(null))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [id, versao])

  return { detalhe, recarregar }
}

export function useProjetos(): Projeto[] {
  const [projetos, setProjetos] = useState<Projeto[]>([])
  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.projetos
        .listar()
        .then((lista) => vivo && setProjetos(lista))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.projetos.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return projetos
}

export function useSessoesIa(): SessaoIa[] {
  const [sessoes, setSessoes] = useState<SessaoIa[]>([])
  useEffect(() => {
    let vivo = true
    window.bigorna.ia
      .listar()
      .then((lista) => vivo && setSessoes(lista))
      .catch(() => undefined)
    const parar = window.bigorna.ia.aoMudar((lista) => vivo && setSessoes(lista))
    return () => {
      vivo = false
      parar()
    }
  }, [])
  return sessoes
}

/** O status mais urgente entre as sessões de um card: esperando você vence trabalhando. */
export function estadoDoCard(sessoes: SessaoIa[], cardId: string): SessaoIa['estado'] | null {
  const doCard = sessoes.filter((s) => s.cardId === cardId)
  if (doCard.some((s) => s.estado === 'esperando')) return 'esperando'
  if (doCard.some((s) => s.estado === 'trabalhando')) return 'trabalhando'
  if (doCard.length) return 'terminou'
  return null
}

export const ROTULO_IA: Record<SessaoIa['estado'], string> = {
  trabalhando: 'IA trabalhando',
  esperando: 'Esperando você',
  terminou: 'IA terminou'
}

/** "há 5 min", "ontem", "12/12": datas curtas para a linha do tempo. */
export function quando(iso: string): string {
  const data = new Date(iso)
  const segundos = Math.round((Date.now() - data.getTime()) / 1000)
  if (segundos < 45) return 'agora'
  const minutos = Math.round(segundos / 60)
  if (minutos < 60) return `há ${minutos} min`
  const horas = Math.round(minutos / 60)
  if (horas < 24) return `há ${horas} h`
  if (horas < 48) return 'ontem'
  return data.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

/** Mensagem de erro do main sem o prefixo técnico do Electron. */
export function mensagemDeErro(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : String(erro)
  return texto.replace(/^Error invoking remote method '[^']+': (Error: )?/, '')
}
