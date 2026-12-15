import { useEffect, useMemo, useState } from 'react'
import type { DiaDeTrabalho } from '../../../shared/api'
import { Icon } from '../components/Icon'
import { TopBar } from '../components/TopBar'
import { mensagemDeErro, useCards } from '../dados'
import { cardsDoDia, dataLocal, plural, rascunhoDaily, rotuloDia, somarDias } from '../diario'
import { Ilustracao } from '../components/Ilustracao'

interface DiarioProps {
  onVerCard: (cardId: string) => void
}

/** O dia em cards e commits, e um rascunho da daily que só sai daqui se você copiar. */
export function Diario({ onVerCard }: DiarioProps): React.JSX.Element {
  const hoje = dataLocal()
  const cards = useCards()
  const [data, setData] = useState(hoje)
  const [dia, setDia] = useState<DiaDeTrabalho | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  // null = segue o gerado; texto = você editou e ele fica até trocar de dia.
  const [editado, setEditado] = useState<string | null>(null)
  const [copiado, setCopiado] = useState(false)

  useEffect(() => {
    let vivo = true
    const carregar = (): void => {
      window.bigorna.diario
        .dia(data)
        .then((lido) => {
          if (!vivo) return
          setDia(lido)
          setErro(null)
        })
        .catch((e: unknown) => vivo && setErro(mensagemDeErro(e)))
    }
    carregar()
    const parar = window.bigorna.kanban.aoMudar(carregar)
    return () => {
      vivo = false
      parar()
    }
  }, [data])

  const doDia = useMemo(() => (dia ? cardsDoDia(dia.eventos) : []), [dia])
  const gerado = useMemo(() => (dia && cards ? rascunhoDaily(dia, cards, hoje) : ''), [dia, cards, hoje])
  const rascunho = editado ?? gerado

  const irPara = (nova: string): void => {
    setData(nova)
    setDia(null)
    setEditado(null)
    setCopiado(false)
  }

  const copiar = (): void => {
    navigator.clipboard
      .writeText(rascunho)
      .then(() => {
        setCopiado(true)
        setErro(null)
      })
      .catch(() => setErro('Não consegui copiar. Selecione o texto e use Ctrl+C.'))
  }

  return (
    <section className="tela">
      <TopBar titulo="Diário de bordo" subtitulo="O dia em cards e commits. Nada sai da máquina sozinho." />

      <nav className="diario-dias" aria-label="Escolher o dia">
        <button type="button" className="botao" onClick={() => irPara(somarDias(data, -1))}>
          ‹ Dia anterior
        </button>
        <strong className="diario-dia">{rotuloDia(data, hoje)}</strong>
        <button type="button" className="botao" onClick={() => irPara(somarDias(data, 1))} disabled={data >= hoje}>
          Próximo dia ›
        </button>
        {data !== hoje && (
          <button type="button" className="botao" onClick={() => irPara(hoje)}>
            Voltar para hoje
          </button>
        )}
      </nav>

      {erro && (
        <p className="aviso" role="alert">
          {erro}
        </p>
      )}

      <div className="home-colunas">
        <article className="painel">
          <header className="painel-cabecalho">
            <h3>Cards do dia</h3>
            <span className="numero">{doDia.length}</span>
          </header>
          {!dia ? null : doDia.length === 0 ? (
            <div className="vazio-ilustrado">
              <Ilustracao nome="livro" />
              <p className="painel-vazio">Nenhum card mexido neste dia.</p>
            </div>
          ) : (
            <ul className="diario-cards">
              {doDia.map((card) => (
                <li key={card.id}>
                  <button type="button" className="diario-card" onClick={() => onVerCard(card.id)}>
                    <span className="kcard-id">{card.id}</span>
                    <span className="diario-card-titulo">{card.titulo}</span>
                    <span className="chip">{card.movidoPara ?? card.coluna}</span>
                  </button>
                  <p className="dica">
                    {[
                      card.subtarefasFeitas && plural(card.subtarefasFeitas, 'subtarefa concluída', 'subtarefas concluídas'),
                      card.comandos && plural(card.comandos, 'comando', 'comandos'),
                      card.arquivos && plural(card.arquivos, 'arquivo editado', 'arquivos editados'),
                      card.mensagens.length && plural(card.mensagens.length, 'comentário', 'comentários')
                    ]
                      .filter(Boolean)
                      .join(' · ') || (card.criado ? 'Criado neste dia' : 'Só mudanças no card')}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <header className="painel-cabecalho diario-commits-cabecalho">
            <h3>Seus commits</h3>
            <span className="numero">{dia?.commits.length ?? 0}</span>
          </header>
          {dia && dia.commits.length === 0 && <p className="painel-vazio">Nenhum commit seu neste dia nos projetos cadastrados.</p>}
          {dia && dia.commits.length > 0 && (
            <ul className="diario-commits">
              {dia.commits.map((c) => (
                <li key={`${c.projeto}-${c.hash}`}>
                  <code>{c.hash}</code>
                  <span>{c.assunto}</span>
                  <small>{c.projeto}</small>
                </li>
              ))}
            </ul>
          )}
          {dia && dia.semGit.length > 0 && (
            <p className="dica">
              Sem commits lidos de {dia.semGit.join(', ')}: a pasta não é um repositório git ou falta o user.email no git.
            </p>
          )}
        </article>

        <article className="painel diario-rascunho">
          <header className="painel-cabecalho">
            <h3>Rascunho da daily</h3>
            <div className="diario-acoes">
              {editado !== null && (
                <button type="button" className="botao" onClick={() => setEditado(null)}>
                  Gerar de novo
                </button>
              )}
              <button type="button" className="botao botao-brasa" onClick={copiar} disabled={!rascunho}>
                <Icon nome={copiado ? 'check' : 'contexto'} tamanho={14} />
                {copiado ? 'Copiado' : 'Copiar'}
              </button>
            </div>
          </header>
          <textarea
            className="diario-texto"
            value={rascunho}
            onChange={(e) => {
              setEditado(e.target.value)
              setCopiado(false)
            }}
            spellCheck
            aria-label="Rascunho da daily"
          />
          <p className="dica">Montado dos eventos dos cards e do git. Edite à vontade antes de colar onde quiser.</p>
        </article>
      </div>
    </section>
  )
}
