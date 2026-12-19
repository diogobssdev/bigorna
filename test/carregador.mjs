// Os testes rodam o TypeScript direto no Node (type stripping), sem
// dependência nova. O código do app importa sem extensão (como o Vite
// aceita); aqui o import relativo sem extensão tenta o .ts.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(especificador, contexto, proximo) {
    try {
      return proximo(especificador, contexto)
    } catch (erro) {
      if (especificador.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(especificador)) {
        return proximo(`${especificador}.ts`, contexto)
      }
      throw erro
    }
  }
})
