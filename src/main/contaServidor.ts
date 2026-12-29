/**
 * Projeto do Supabase que guarda contas e ranking (passo a passo em
 * docs/ranking.md). A chave "publishable" é pública por definição: quem protege
 * os dados são as funções de supabase/ranking.sql. Nunca ponha aqui a chave
 * "secret" ou "service_role". Vazio, o app esconde tudo que é de conta.
 */
export const SERVIDOR_CONTA = {
  url: 'https://kzqflnsiwanlvijdhzyc.supabase.co',
  chave: 'sb_publishable_H9hWd6RIuKNIDkuI1G2RkA_OZ-WjgnM'
}
