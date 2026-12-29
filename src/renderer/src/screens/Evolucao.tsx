import { useEffect, useState } from 'react'
import type { CriterioMatriz, EixoDaMatriz, EstadoCriterio, ResumoEvolucao } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { PainelRanking } from '../components/PainelRanking'
import { mensagemDeErro, quando, useConta } from '../dados'
import { Ilustracao } from '../components/Ilustracao'
import { nivelDe } from '../evolucao'
import { GraficoRadar } from '../components/GraficoRadar'
import { GraficoXp } from '../components/GraficoXp'
import { LegendaGrafico } from '../components/LegendaGrafico'
import { TrilhaNiveis } from '../components/TrilhaNiveis'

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

const ESTADO: Record<EstadoCriterio, string> = {
  atingido: 'atingido',
  caminho: 'no caminho',
  'sem-dados': 'poucos dados'
}

const medida = (c: CriterioMatriz): string =>
  c.unidade === '%' ? `${c.valor}% · meta ${c.meta}%` : `${c.valor} de ${c.meta} ${c.unidade}`

interface EixoProps {
  eixo: EixoDaMatriz
  onVerCard: (cardId: string) => void
}

function Eixo({ eixo, onVerCard }: EixoProps): React.JSX.Element {
  const atingidos = eixo.criterios.filter((c) => c.estado === 'atingido').length
  return (
    <article className="painel matriz-eixo">
      <header className="painel-cabecalho">
        <h3>{eixo.nome}</h3>
        <span className="numero">
          {atingidos} de {eixo.criterios.length}
        </span>
      </header>
      <p className="matriz-descricao">{eixo.descricao}</p>
      <ul className="matriz-criterios">
        {eixo.criterios.map((c) => {
          const fracao = c.estado === 'sem-dados' ? 0 : Math.min(1, c.valor / c.meta)
          return (
            <li key={c.id} data-estado={c.estado}>
              <div className="matriz-criterio-topo">
                <strong>{c.texto}</strong>
                <span className="chip matriz-estado">{ESTADO[c.estado]}</span>
              </div>
              <div className="medidor" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(fracao * 100)} aria-label={c.texto}>
                <span style={{ transform: `scaleX(${fracao})` }} />
              </div>
              <small>
                <span className="numero">{medida(c)}</span> · {c.como}
              </small>
              {c.evidencias.length > 0 && (
                <div className="matriz-cards" aria-label="Cards que contam a favor">
                  {c.evidencias.map((id) => (
                    <button key={id} type="button" className="chip chip-botao" onClick={() => onVerCard(id)}>
                      {id}
                    </button>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </article>
  )
}

interface EvolucaoProps {
  onVerCard: (cardId: string) => void
}

export function Evolucao({ onVerCard }: EvolucaoProps): React.JSX.Element {
  const [resumo, setResumo] = useState<ResumoEvolucao | null>(null)
  const [exportado, setExportado] = useState<{ ok: boolean; texto: string } | null>(null)

  const contaRanking = useConta()
  // Sem servidor nesta versão, a aba nem aparece.
  const comRanking = contaRanking !== null && contaRanking.fase !== 'indisponivel'
  const [vista, setVista] = useState<'minha' | 'ranking'>('minha')

  const exportar = (): void => {
    setExportado(null)
    window.bigorna.evolucao
      .exportar()
      .then((caminho) => caminho && setExportado({ ok: true, texto: `Salvo em ${caminho}` }))
      .catch((e: unknown) => setExportado({ ok: false, texto: mensagemDeErro(e) }))
  }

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

  const abas = comRanking && (
    <div className="sprint-vistas" role="tablist" aria-label="Vista da evolução">
      <button type="button" role="tab" aria-selected={vista === 'minha'} onClick={() => setVista('minha')}>
        Minha evolução
      </button>
      <button type="button" role="tab" aria-selected={vista === 'ranking'} onClick={() => setVista('ranking')}>
        Ranking
      </button>
    </div>
  )

  if (comRanking && vista === 'ranking') {
    return (
      <section className="tela">
        <TopBar titulo="Evolução" subtitulo="Quem mais forjou na Bigorna, no mundo todo.">
          {abas}
        </TopBar>
        <PainelRanking conta={contaRanking} xp={resumo.xpTotal} />
      </section>
    )
  }

  return (
    <section className="tela">
      <TopBar titulo="Evolução" subtitulo="Cada card forjado vira evidência do seu caminho. Tudo calculado só com os dados desta máquina.">
        {abas}
      </TopBar>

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
            <div className="vazio-ilustrado">
              <Ilustracao nome="escada" />
              <p className="painel-vazio">Forje um card com stack para começar a trilha. P vale 10 XP, M vale 25 e G vale 60.</p>
            </div>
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

      <h3 className="secao-titulo">Sua evolução</h3>
      <div className="evolucao-graficos">
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Competências</h3>
            <span className="dica">quanto das metas de pleno você cobre</span>
          </header>
          <GraficoRadar eixos={resumo.radar} />
          <LegendaGrafico
            series={[
              { chave: 'agora', rotulo: 'Você hoje', tom: 'brasa' },
              { chave: 'antes', rotulo: 'Há 30 dias', tom: 'info' },
              { chave: 'meta', rotulo: 'Meta de pleno', tom: 'apagado', tracejado: true }
            ]}
          />
        </article>
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>XP no tempo</h3>
            <span className="dica">cada degrau é um card forjado</span>
          </header>
          {resumo.linhaXp.length === 0 ? (
            <div className="vazio-ilustrado">
              <Ilustracao nome="escada" />
              <p className="painel-vazio">A linha começa no primeiro card forjado.</p>
            </div>
          ) : (
            <GraficoXp linha={resumo.linhaXp} />
          )}
        </article>
        <article className="painel evolucao-trilha">
          <header className="painel-cabecalho">
            <h3>Trilha da oficina</h3>
            <span className="dica">marcos que você conquistou e os próximos</span>
          </header>
          <TrilhaNiveis xp={resumo.xpTotal} marcos={resumo.marcos} />
        </article>
      </div>

      <div className="matriz-cabecalho">
        <div>
          <h3 className="secao-titulo">Matriz júnior → pleno</h3>
          <p className="matriz-descricao">
            Critérios observáveis, medidos nos seus cards forjados. As metas são um ponto de partida para a conversa com quem te
            acompanha, não uma régua de cargo.
          </p>
        </div>
        <button type="button" className="botao" onClick={exportar}>
          <Icon nome="diario" tamanho={14} /> Exportar evidências
        </button>
      </div>
      {exportado && (
        <p className={exportado.ok ? 'dica' : 'aviso'} role="status">
          {exportado.texto}
        </p>
      )}
      <div className="matriz">
        {resumo.matriz.map((eixo) => (
          <Eixo key={eixo.id} eixo={eixo} onVerCard={onVerCard} />
        ))}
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
