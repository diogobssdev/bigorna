import { useCallback, useEffect, useState } from 'react'
import type { EstadoConta, LinhaRanking } from '../../../shared/api'
import { mensagemDeErro } from '../dados'
import { nivelDe } from '../evolucao'
import { DialogoConfirmar } from './DialogoConfirmar'
import { EntrarComGitHub } from './EntrarComGitHub'
import { FormRanking } from './FormRanking'
import { Icon } from './Icon'

interface PainelRankingProps {
  conta: EstadoConta
  xp: number
}

const numero = (n: number): string => n.toLocaleString('pt-BR')

/** Ranking global: entrar, escolher o nome, ver a lista e cuidar da conta. */
export function PainelRanking({ conta, xp }: PainelRankingProps): React.JSX.Element {
  const [linhas, setLinhas] = useState<LinhaRanking[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [editando, setEditando] = useState(false)
  const [apagando, setApagando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const dentro = conta.fase === 'dentro'

  const carregar = useCallback((): void => {
    setCarregando(true)
    setErro(null)
    window.bigorna.conta
      .ranking()
      .then(setLinhas)
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
      .finally(() => setCarregando(false))
  }, [])
  // Nome e visibilidade mudam a lista: relê junto.
  useEffect(() => {
    if (dentro) carregar()
    else setLinhas(null)
  }, [dentro, conta.nome, conta.visivel, carregar])

  const fechar = useCallback(() => setApagando(false), [])
  const tentar = (acao: Promise<void>): void => {
    setOcupado(true)
    setErro(null)
    acao
      .catch((e: unknown) => setErro(mensagemDeErro(e)))
      .finally(() => {
        setOcupado(false)
        setApagando(false)
      })
  }

  if (!dentro) {
    return (
      <article className="painel ranking-convite">
        <h2 className="hero-titulo">Leve seu XP para o ranking</h2>
        <p>
          Entre com o GitHub e seus <strong>{numero(xp)} XP</strong> já contam. Nada muda aqui: nível, cards, projetos e sprints continuam como
          estão, com ou sem conta.
        </p>
        <EntrarComGitHub conta={conta} />
      </article>
    )
  }

  return (
    <>
      {(!conta.visivel || editando) && conta.nome !== null && (
        <article className="painel ranking-convite">
          <h2 className="hero-titulo">{conta.visivel ? 'Mudar o nome' : 'Você ainda não está no ranking'}</h2>
          <FormRanking
            key={conta.nome}
            nome={conta.nome}
            confirmar={conta.visivel ? 'Salvar nome' : 'Entrar no ranking'}
            onSalvo={() => setEditando(false)}
            outra={
              conta.visivel
                ? { rotulo: 'Cancelar', aoClicar: () => setEditando(false) }
                : { rotulo: 'Sair da conta', aoClicar: () => tentar(window.bigorna.conta.sair()) }
            }
          />
        </article>
      )}
      <article className="painel">
        <header className="painel-cabecalho">
          <h3>Ranking global</h3>
          <button type="button" className="botao" onClick={carregar} disabled={carregando}>
            <Icon nome="recarregar" tamanho={14} /> Atualizar
          </button>
        </header>
        {erro && (
          <p className="aviso" role="alert">
            {erro}
          </p>
        )}
        {linhas === null ? (
          !erro && <p className="painel-vazio">Carregando o ranking…</p>
        ) : linhas.length === 0 ? (
          <p className="painel-vazio">Ninguém no ranking ainda. O primeiro lugar está vago.</p>
        ) : (
          <table className="ranking">
            <thead>
              <tr>
                <th scope="col">Posição</th>
                <th scope="col">Nome</th>
                <th scope="col">Nível</th>
                <th scope="col">Cards forjados</th>
                <th scope="col">XP</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l, i) => (
                <tr key={i} data-voce={l.voce || undefined}>
                  <td className="numero">{l.posicao}º</td>
                  <td className="ranking-nome">
                    {l.nome}
                    {l.voce && <span className="chip">você</span>}
                  </td>
                  <td>{nivelDe(l.xp).nome}</td>
                  <td className="numero">{numero(l.cards)}</td>
                  <td className="numero">{numero(l.xp)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="dica">O XP é calculado na máquina de cada pessoa. No ranking vale o maior que você já teve.</p>
      </article>
      <div className="ranking-conta">
        {conta.visivel && conta.nome !== null && (
          <>
            <button type="button" className="botao" onClick={() => setEditando(true)} disabled={ocupado}>
              Mudar nome
            </button>
            <button
              type="button"
              className="botao"
              onClick={() => tentar(window.bigorna.conta.salvarPerfil(conta.nome ?? '', false))}
              disabled={ocupado}
            >
              Sair do ranking
            </button>
            <button type="button" className="botao" onClick={() => tentar(window.bigorna.conta.sair())} disabled={ocupado}>
              Sair da conta
            </button>
          </>
        )}
        <button type="button" className="botao botao-perigo" onClick={() => setApagando(true)} disabled={ocupado}>
          Apagar conta
        </button>
      </div>
      <DialogoConfirmar
        aberto={apagando}
        titulo="Apagar sua conta da Bigorna?"
        confirmar="Apagar conta"
        perigo
        ocupado={ocupado}
        onConfirmar={() => tentar(window.bigorna.conta.apagar())}
        onCancelar={fechar}
      >
        <p>Seu login e sua linha no ranking somem do servidor, e isso não tem volta.</p>
        <p>Cards, projetos, sprints e XP nesta máquina continuam como estão.</p>
      </DialogoConfirmar>
    </>
  )
}
