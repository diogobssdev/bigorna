import type { EstadoEval, EvalResumo, Veredito } from '../../shared/evals'
import type { NomeIcone } from './components/Icon'

/** Como notas e estados dos evals aparecem para quem usa (puro, sem IPC). */

export const ESTADOS: Record<EstadoEval, { rotulo: string; icone: NomeIcone }> = {
  avaliando: { rotulo: 'Avaliando', icone: 'relogio' },
  aprovado: { rotulo: 'Aprovado', icone: 'check' },
  reprovado: { rotulo: 'Reprovado', icone: 'fechar' },
  aguarda_revisao: { rotulo: 'Aguarda você', icone: 'alerta' },
  erro: { rotulo: 'Sem nota', icone: 'alerta' }
}

export const VEREDITOS: Record<Veredito, string> = {
  passou: 'Passou',
  falhou: 'Falhou',
  pendente: 'Pendente',
  nao_se_aplica: 'Não se aplica'
}

const DIA_MS = 24 * 60 * 60 * 1000

/** Evals de `de` a `ate` dias atrás. */
export function entreDias(evals: readonly EvalResumo[], de: number, ate: number, agora = Date.now()): EvalResumo[] {
  return evals.filter((e) => {
    const idade = agora - new Date(e.criadoEm).getTime()
    return idade >= de * DIA_MS && idade < ate * DIA_MS
  })
}

export const porCento = (taxa: number | null): string => (taxa === null ? 'sem dados' : `${Math.round(taxa * 100)}%`)

export const dolares = (valor: number): string =>
  valor > 0 && valor < 0.01 ? 'menos de US$ 0,01' : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'USD' })
