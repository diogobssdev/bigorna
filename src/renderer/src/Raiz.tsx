import { App } from './App'
import { useConta } from './dados'
import { BoasVindas } from './screens/BoasVindas'

/** Decide entre as boas-vindas (só na primeira abertura) e o app. */
export function Raiz(): React.JSX.Element | null {
  const conta = useConta()
  if (!conta) return null
  return conta.boasVindas ? <BoasVindas conta={conta} /> : <App />
}
