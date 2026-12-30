import { DatabaseSync } from 'node:sqlite'

/**
 * Banco local da Bigorna. Usa o SQLite que já vem no Node do Electron
 * (node:sqlite), então não há módulo nativo extra para compilar.
 * Cada migração roda uma vez, controlada pelo user_version do SQLite.
 */

const MIGRACOES: string[] = [
  `
  CREATE TABLE projetos (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    pasta TEXT NOT NULL UNIQUE,
    criado_em TEXT NOT NULL
  );

  CREATE TABLE cards (
    id TEXT PRIMARY KEY,
    titulo TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    criterios TEXT NOT NULL DEFAULT '',
    coluna TEXT NOT NULL,
    stack TEXT NOT NULL DEFAULT '[]',
    tamanho TEXT NOT NULL DEFAULT 'M',
    projeto_id TEXT REFERENCES projetos(id) ON DELETE SET NULL,
    ordem INTEGER NOT NULL DEFAULT 0,
    criado_em TEXT NOT NULL,
    atualizado_em TEXT NOT NULL,
    concluido_em TEXT
  );

  CREATE TABLE subtarefas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    titulo TEXT NOT NULL,
    feita INTEGER NOT NULL DEFAULT 0,
    ordem INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE eventos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    autor TEXT NOT NULL,
    texto TEXT NOT NULL,
    criado_em TEXT NOT NULL
  );

  CREATE INDEX eventos_por_card ON eventos(card_id, id);
  CREATE INDEX subtarefas_por_card ON subtarefas(card_id, ordem);

  CREATE TABLE contadores (
    nome TEXT PRIMARY KEY,
    valor INTEGER NOT NULL
  );
  `,
  // Passagem: o resumo que deixa outra sessão (ou outra conta) continuar o card.
  `
  ALTER TABLE cards ADD COLUMN passagem TEXT NOT NULL DEFAULT '';
  `,
  // Por projeto: com que permissão o Claude Code abre e se cada card ganha um worktree.
  `
  ALTER TABLE projetos ADD COLUMN modo_permissao TEXT NOT NULL DEFAULT 'default';
  ALTER TABLE projetos ADD COLUMN worktree INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE cards ADD COLUMN worktree TEXT;
  `,
  // Perfis de conta do Claude Code (cada um com seu CLAUDE_CONFIG_DIR) e quem fez cada evento.
  `
  CREATE TABLE perfis (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL UNIQUE,
    pasta TEXT NOT NULL UNIQUE,
    criado_em TEXT NOT NULL
  );
  ALTER TABLE cards ADD COLUMN perfil_id TEXT REFERENCES perfis(id) ON DELETE SET NULL;
  ALTER TABLE eventos ADD COLUMN perfil TEXT;
  `,
  // Automações: regras quando/se/então e o registro de cada disparo.
  `
  CREATE TABLE automacoes (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    ligada INTEGER NOT NULL DEFAULT 1,
    coluna TEXT NOT NULL,
    projeto_id TEXT REFERENCES projetos(id) ON DELETE CASCADE,
    quem TEXT NOT NULL DEFAULT 'qualquer',
    acao TEXT NOT NULL,
    alvo TEXT NOT NULL,
    confirmar INTEGER NOT NULL DEFAULT 1,
    limite_dia INTEGER NOT NULL DEFAULT 5,
    criado_em TEXT NOT NULL
  );
  CREATE TABLE disparos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    automacao_id TEXT NOT NULL REFERENCES automacoes(id) ON DELETE CASCADE,
    card_id TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    estado TEXT NOT NULL,
    detalhe TEXT NOT NULL DEFAULT '',
    criado_em TEXT NOT NULL,
    resolvido_em TEXT
  );
  CREATE INDEX disparos_por_automacao ON disparos(automacao_id, criado_em);
  `,
  // Conversas do Claude Code abertas pela Bigorna, para retomar com --resume.
  `
  CREATE TABLE conversas (
    id TEXT PRIMARY KEY,
    titulo TEXT NOT NULL DEFAULT '',
    card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
    perfil_id TEXT REFERENCES perfis(id) ON DELETE SET NULL,
    pasta TEXT NOT NULL,
    iniciada_em TEXT NOT NULL,
    atualizada_em TEXT NOT NULL,
    custo_usd REAL
  );
  CREATE INDEX conversas_por_data ON conversas(atualizada_em);
  `,
  // Sprints: o ciclo que o burndown mede. Datas são dias locais (AAAA-MM-DD), fim incluso.
  `
  CREATE TABLE sprints (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    inicio TEXT NOT NULL,
    fim TEXT NOT NULL,
    criado_em TEXT NOT NULL
  );
  CREATE INDEX eventos_por_tipo ON eventos(tipo, criado_em);
  `,
  // Bots: gatilho de horário e de abrir projeto, ações de tarefas e comando.
  // coluna e card_id deixam de ser obrigatórios, o que o SQLite só faz
  // recriando a tabela. A ordem evita que o DROP apague em cascata: a tabela
  // nova de disparos aponta para automacoes_nova, e o RENAME corrige a FK.
  `
  CREATE TABLE automacoes_nova (
    id TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    icone TEXT NOT NULL DEFAULT 'raio',
    ligada INTEGER NOT NULL DEFAULT 1,
    gatilho TEXT NOT NULL DEFAULT 'movido',
    coluna TEXT,
    hora TEXT,
    dias_uteis INTEGER NOT NULL DEFAULT 0,
    projeto_id TEXT REFERENCES projetos(id) ON DELETE CASCADE,
    quem TEXT NOT NULL DEFAULT 'qualquer',
    acao TEXT NOT NULL,
    alvo TEXT NOT NULL DEFAULT '',
    confirmar INTEGER NOT NULL DEFAULT 1,
    limite_dia INTEGER NOT NULL DEFAULT 5,
    criado_em TEXT NOT NULL,
    armado_em TEXT
  );
  INSERT INTO automacoes_nova (id, nome, icone, ligada, gatilho, coluna, projeto_id, quem, acao, alvo, confirmar, limite_dia, criado_em)
    SELECT id, nome, CASE acao WHEN 'agente' THEN 'robo' ELSE 'mensagem' END, ligada, 'movido', coluna, projeto_id, quem, acao, alvo,
      confirmar, limite_dia, criado_em
    FROM automacoes;

  CREATE TABLE disparos_nova (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    automacao_id TEXT NOT NULL REFERENCES automacoes_nova(id) ON DELETE CASCADE,
    card_id TEXT REFERENCES cards(id) ON DELETE CASCADE,
    projeto_id TEXT REFERENCES projetos(id) ON DELETE SET NULL,
    estado TEXT NOT NULL,
    detalhe TEXT NOT NULL DEFAULT '',
    mensagem TEXT NOT NULL DEFAULT '',
    criado_em TEXT NOT NULL,
    resolvido_em TEXT
  );
  INSERT INTO disparos_nova (id, automacao_id, card_id, estado, detalhe, criado_em, resolvido_em)
    SELECT id, automacao_id, card_id, estado, detalhe, criado_em, resolvido_em FROM disparos;

  DROP TABLE disparos;
  DROP TABLE automacoes;
  ALTER TABLE automacoes_nova RENAME TO automacoes;
  ALTER TABLE disparos_nova RENAME TO disparos;
  CREATE INDEX disparos_por_automacao ON disparos(automacao_id, criado_em);
  `,
  // Checkpoints: commits guardados em refs/bigorna/checkpoints/ (o git fica em checkpointsGit.ts).
  `
  CREATE TABLE checkpoints (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    pasta TEXT NOT NULL,
    card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
    ref TEXT NOT NULL,
    commit_git TEXT NOT NULL,
    arvore TEXT NOT NULL,
    head TEXT,
    origem TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    criado_em TEXT NOT NULL
  );
  CREATE INDEX checkpoints_por_projeto ON checkpoints(projeto_id, id);
  ALTER TABLE projetos ADD COLUMN checkpoints_max INTEGER NOT NULL DEFAULT 50;
  `,
  // Revisão: o checkpoint do início da última tarefa do card e o commit aprovado.
  `
  ALTER TABLE cards ADD COLUMN checkpoint_id INTEGER;
  ALTER TABLE cards ADD COLUMN commit_aprovado TEXT;
  `,
  // Biblioteca de prompts: projeto_id nulo = global.
  `
  CREATE TABLE prompts (
    id TEXT PRIMARY KEY,
    projeto_id TEXT REFERENCES projetos(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    descricao TEXT NOT NULL DEFAULT '',
    atalho TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    texto TEXT NOT NULL,
    inicial INTEGER NOT NULL DEFAULT 0,
    criado_em TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
  );
  CREATE INDEX prompts_por_projeto ON prompts(projeto_id);
  `,
  // Sprint por projeto (nulo = geral, onde ficam os que já existiam) e a
  // última leitura dos limites de cada conta do Claude.
  `
  ALTER TABLE sprints ADD COLUMN projeto_id TEXT REFERENCES projetos(id) ON DELETE CASCADE;
  CREATE TABLE uso_contas (
    perfil TEXT PRIMARY KEY,
    limites TEXT NOT NULL,
    em TEXT NOT NULL
  );
  `,
  // Evals: a nota de cada resposta da IA, dada por um juiz separado, e as
  // lições que saíram delas. O modo automático vira o padrão: quem tinha o
  // antigo padrão ('default') passa a ele; quem escolheu outro continua.
  `
  UPDATE projetos SET modo_permissao = 'auto' WHERE modo_permissao = 'default';
  CREATE TABLE evals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projeto_id TEXT REFERENCES projetos(id) ON DELETE SET NULL,
    card_id TEXT,
    perfil_id TEXT,
    estado TEXT NOT NULL,
    turno TEXT NOT NULL,
    criterios TEXT NOT NULL DEFAULT '[]',
    resumo TEXT NOT NULL DEFAULT '',
    erro TEXT,
    licao_id INTEGER,
    licao_nota TEXT,
    custo_usd REAL NOT NULL DEFAULT 0,
    duracao_ms INTEGER NOT NULL DEFAULT 0,
    versoes TEXT NOT NULL DEFAULT '{}',
    humano TEXT,
    criado_em TEXT NOT NULL
  );
  CREATE INDEX evals_por_data ON evals(criado_em);
  CREATE TABLE licoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    projeto_id TEXT NOT NULL REFERENCES projetos(id) ON DELETE CASCADE,
    criterio TEXT NOT NULL,
    texto TEXT NOT NULL,
    estado TEXT NOT NULL,
    reincidencias INTEGER NOT NULL DEFAULT 0,
    criado_em TEXT NOT NULL
  );
  `
]

let db: DatabaseSync | null = null

export function abrirBanco(arquivo: string): { db: DatabaseSync; novo: boolean } {
  const conexao = new DatabaseSync(arquivo)
  conexao.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

  const { user_version: versao } = conexao.prepare('PRAGMA user_version').get() as {
    user_version: number
  }
  for (let i = versao; i < MIGRACOES.length; i++) {
    conexao.exec('BEGIN')
    try {
      conexao.exec(MIGRACOES[i])
      conexao.exec(`PRAGMA user_version = ${i + 1}`)
      conexao.exec('COMMIT')
    } catch (erro) {
      conexao.exec('ROLLBACK')
      throw erro
    }
  }

  db = conexao
  return { db: conexao, novo: versao === 0 }
}

export function banco(): DatabaseSync {
  if (!db) throw new Error('Banco ainda não foi aberto')
  return db
}

export function fecharBanco(): void {
  db?.close()
  db = null
}

/** Roda várias escritas como uma só: ou tudo entra, ou nada. */
export function transacao<T>(trabalho: () => T): T {
  const conexao = banco()
  conexao.exec('BEGIN')
  try {
    const resultado = trabalho()
    conexao.exec('COMMIT')
    return resultado
  } catch (erro) {
    conexao.exec('ROLLBACK')
    throw erro
  }
}
