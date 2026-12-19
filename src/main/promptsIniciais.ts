import type { NovoPrompt } from '../shared/prompts'

/**
 * Pacote que vem com a Bigorna, pensado para quem está começando: pedidos
 * que ensinam enquanto resolvem. Entra uma vez; a pessoa edita ou apaga à vontade.
 */
export const PROMPTS_INICIAIS: Omit<NovoPrompt, 'projetoId'>[] = [
  {
    nome: 'Revisar este código',
    descricao: 'Revisão como a de um colega mais experiente, do mais grave ao menos grave.',
    atalho: 'Ctrl+Shift+R',
    tags: ['revisão', 'qualidade'],
    texto: [
      'Revise {{arquivo}} como um dev sênior revisaria o código de um júnior.',
      'Liste os problemas do mais grave ao menos grave: bugs, casos de borda esquecidos, segurança, nomes confusos e código repetido.',
      'Para cada um, diga a linha, por que é um problema e como você resolveria. Não mude nada ainda: só explique.'
    ].join('\n')
  },
  {
    nome: 'Escrever os testes',
    descricao: 'Testes do caminho feliz, dos casos de borda e dos erros, no padrão que o projeto já usa.',
    atalho: 'Ctrl+Shift+T',
    tags: ['testes'],
    texto: [
      'Escreva testes para {{arquivo}} usando o framework de testes que este projeto já usa (procure exemplos antes de começar).',
      'Cubra o caminho feliz, os casos de borda (vazio, nulo, limites) e os erros esperados.',
      'Rode os testes e me mostre o resultado. Se algum falhar por bug no código, me avise antes de mudar o código.'
    ].join('\n')
  },
  {
    nome: 'Explicar este erro',
    descricao: 'Causa provável, como confirmar e como corrigir, explicado sem pressa.',
    atalho: 'Ctrl+Shift+E',
    tags: ['erro', 'aprender'],
    texto: [
      'Recebi este erro:',
      '',
      '{{erro}}',
      '',
      'Explique em português simples o que ele quer dizer, qual a causa mais provável neste projeto e como confirmar antes de mexer.',
      'Depois proponha a correção e espere meu ok para aplicar.'
    ].join('\n')
  },
  {
    nome: 'Explicar este código',
    descricao: 'Para entender um arquivo novo: o que faz, por onde passa e onde mexer com cuidado.',
    atalho: 'Ctrl+Shift+X',
    tags: ['aprender'],
    texto: [
      'Explique {{arquivo}} como se eu tivesse acabado de entrar no time.',
      'Comece pelo que ele faz em uma frase, depois o fluxo principal passo a passo, quem chama e quem é chamado.',
      'Termine com os pontos onde é fácil quebrar algo sem perceber.'
    ].join('\n')
  },
  {
    nome: 'Planejar antes de codar',
    descricao: 'Um plano curto com arquivos e passos, sem tocar em nada até eu aprovar.',
    atalho: 'Ctrl+Shift+P',
    tags: ['planejar'],
    texto: [
      'Quero fazer isto: {{tarefa}}',
      '',
      'Antes de escrever qualquer código, leia o que for preciso e me mostre um plano curto: arquivos que vai criar ou mudar, os passos e os riscos.',
      'Se houver mais de um jeito razoável, compare em duas linhas e recomende um. Espere meu ok.'
    ].join('\n')
  },
  {
    nome: 'Refatorar sem mudar o comportamento',
    descricao: 'Deixar mais legível em passos pequenos, com os testes passando a cada passo.',
    atalho: '',
    tags: ['qualidade', 'refatorar'],
    texto: [
      'Refatore {{arquivo}} para ficar mais fácil de ler, sem mudar o comportamento.',
      'Primeiro confira se há testes cobrindo esse código; se não houver, escreva antes.',
      'Vá em passos pequenos e rode os testes depois de cada um. Me diga o que mudou e por quê.'
    ].join('\n')
  },
  {
    nome: 'Mensagem de commit',
    descricao: 'Mensagem no padrão do projeto para o que está pendente.',
    atalho: '',
    tags: ['git'],
    texto: [
      'Olhe o que está pendente no git (git status e git diff) e escreva uma mensagem de commit no padrão que o histórico deste projeto já usa.',
      'Uma linha de título curta e, se precisar, um parágrafo dizendo o porquê. Não faça o commit: só me mostre a mensagem.'
    ].join('\n')
  },
  {
    nome: 'Achar a causa de um bug',
    descricao: 'Investigação guiada: reproduzir, isolar, explicar e só então corrigir.',
    atalho: '',
    tags: ['erro', 'depurar'],
    texto: [
      'Tem um bug: {{sintoma}}',
      '',
      'Me ajude a achar a causa sem chutar: primeiro um jeito de reproduzir, depois as hipóteses em ordem de probabilidade e como testar cada uma.',
      'Só proponha a correção quando a causa estiver confirmada, e explique o que eu poderia ter olhado para achar sozinho.'
    ].join('\n')
  }
]
