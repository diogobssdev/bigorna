import { useEffect, useState } from 'react'
import type { ResumoEvolucao } from '../../../shared/api'
import { TopBar } from '../components/TopBar'
import { quando } from '../dados'

/** Níveis da oficina: um jeito de ver o caminho, não um título de cargo. */
const NIVEIS = [
  { nome: 'Aprendiz', desde: 0 },
  { nome: 'Ferreiro', desde: 100 },
  { nome: 'Artesão', desde: 400 },
  { nome: 'Mestre ferreiro', desde: 1000 }
]

function nivelDe(xp: number): { nome: string; proximo: { nome: string; desde: number } | null; progresso: number } {
  const indice = NIVEIS.findLastIndex((n) => xp >= n.desde)
  const atual = NIVEIS[Math.max(indice, 0)]
  const proximo = NIVEIS[indice + 1] ?? null
  const progresso = proximo ? (xp - atual.desde) / (proximo.desde - atual.desde) : 1
  return { nome: atual.nome, proximo, progresso }
}

interface HabitoProps {
  nome: string
  descricao: string
  valor: number
  total: number
}

function Habito({ nome, descricao, valor, total }: HabitoProps): React.JSX.Element {
  const fracao = total ? valor / total : 0
  return (
    <li className="habito">
      <div className="habito-texto">
        <strong>{nome}</strong>
        <span>{descricao}</span>
      </div>
      <div className="medidor" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fracao * 100)} aria-label={nome}>
        <span style={{ transform: `scaleX(${fracao})` }} />
      </div>
      <span className="habito-numero">{total ? `${valor}/${total}` : '–'}</span>
    </li>
  )
}

export function Evolucao(): React.JSX.Element {
  const [resumo, setResumo] = useState<ResumoEvolucao | null>(null)

  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.evolucao
        .resumo()
        .then((r) => vivo && setResumo(r))
        .catch(() => undefined)
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [])

  if (!resumo) return <section className="tela" />

  const nivel = nivelDe(resumo.xpTotal)
  const total = resumo.evidencias.length
  const conta = (campo: 'comCriterios' | 'comPlano' | 'comIa' | 'comProgresso'): number =>
    resumo.evidencias.filter((e) => e[campo]).length
  const maiorStack = Math.max(1, ...resumo.porStack.map((s) => s.xp))
  const maiorSemana = Math.max(1, ...resumo.semanas)

  return (
    <section className="tela">
      <TopBar titulo="Evolução" subtitulo="Cada card forjado vira evidência do seu caminho. Tudo calculado só com os dados desta máquina." />

      <div className="hero evolucao-hero">
        <div className="hero-brilho" aria-hidden="true" />
        <div className="evolucao-nivel">
          <p className="hero-sobre">Nível na oficina</p>
          <h2 className="hero-titulo">{nivel.nome}</h2>
          <p className="hero-texto">
            <span className="numero">{resumo.xpTotal} XP</span>
            {nivel.proximo ? ` · faltam ${nivel.proximo.desde - resumo.xpTotal} para ${nivel.proximo.nome}` : ' · topo da trilha'}
          </p>
          <div className="medidor medidor-grande" aria-hidden="true">
            <span style={{ transform: `scaleX(${nivel.progresso})` }} />
          </div>
        </div>
        <div className="semanas" aria-label="Cards forjados nas últimas 8 semanas">
          {resumo.semanas.map((n, i) => (
            <div key={i} className="semana" title={`${n} ${n === 1 ? 'card' : 'cards'}`}>
              <span style={{ transform: `scaleY(${n / maiorSemana})` }} data-vazia={n === 0 || undefined} />
            </div>
          ))}
          <small>8 semanas</small>
        </div>
      </div>

      <div className="home-colunas">
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>XP por stack</h3>
          </header>
          {resumo.porStack.length === 0 ? (
            <p className="painel-vazio">Forje um card com stack para começar a trilha. P vale 10 XP, M vale 25 e G vale 60.</p>
          ) : (
            <ul className="stacks">
              {resumo.porStack.map((s) => (
                <li key={s.stack}>
                  <span className="stack-nome">{s.stack}</span>
                  <div className="medidor">
                    <span style={{ transform: `scaleX(${s.xp / maiorStack})` }} />
                  </div>
                  <span className="habito-numero">{s.xp} XP</span>
                </li>
              ))}
            </ul>
          )}
        </article>

        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Dev com IA</h3>
          </header>
          <ul className="habitos">
            <Habito nome="Pedido" descricao="cards com critérios de aceite" valor={conta('comCriterios')} total={total} />
            <Habito nome="Planejamento" descricao="cards com plano em subtarefas" valor={conta('comPlano')} total={total} />
            <Habito nome="Trabalho com IA" descricao="cards com sessão do Claude Code" valor={conta('comIa')} total={total} />
            <Habito nome="Acompanhamento" descricao="cards com progresso registrado" valor={conta('comProgresso')} total={total} />
          </ul>
        </article>
      </div>

      <h3 className="secao-titulo">Evidências</h3>
      {resumo.evidencias.length === 0 ? (
        <p className="painel-vazio">Ainda não há card em Feito. Quando houver, cada um aparece aqui com o que ele prova.</p>
      ) : (
        <ul className="evidencias">
          {resumo.evidencias.map((e) => (
            <li key={e.cardId}>
              <span className="kcard-id">{e.cardId}</span>
              <span className="evidencia-titulo">{e.titulo}</span>
              <span className="evidencia-selos">
                {e.comCriterios && <span className="chip">critérios</span>}
                {e.comPlano && <span className="chip">plano</span>}
                {e.comIa && <span className="chip">IA</span>}
              </span>
              <span className="numero">+{e.xp}</span>
              <time dateTime={e.concluidoEm}>{quando(e.concluidoEm)}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
