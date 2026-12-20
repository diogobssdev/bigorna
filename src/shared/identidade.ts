/**
 * Identidade da Bigorna no Windows (puro, para testar). O uso fica em
 * main/identidade.ts.
 */

export const ID_APP = 'dev.bigorna.app'
/** O npm run dev ganha um ID próprio: nunca mais contamina o do app instalado. */
export const ID_APP_DEV = 'dev.bigorna.app.dev'

export function idDoApp(empacotado: boolean): string {
  return empacotado ? ID_APP : ID_APP_DEV
}

export function nomeDoApp(empacotado: boolean): string {
  return empacotado ? 'Bigorna' : 'Bigorna (dev)'
}

/**
 * Argumentos do reg.exe para gravar nome e ícone do ID em HKCU (só a conta de
 * quem usa, sem pedir administrador). Puro, para testar.
 */
export function comandosDeRegistro(id: string, nome: string, icone: string | null): string[][] {
  const chave = `HKCU\\Software\\Classes\\AppUserModelId\\${id}`
  const valores: [string, string][] = [['DisplayName', nome]]
  if (icone) valores.push(['IconUri', icone])
  return valores.map(([valor, dado]) => ['add', chave, '/v', valor, '/t', 'REG_SZ', '/d', dado, '/f'])
}
