// Nome do app num lugar só. As cores ficam em css/app.css (variáveis --brand e --accent).

// Modo demonstração: abre já com dados de exemplo, guardados à parte dos dados reais.
// Liga com ?demo no endereço, ou com window.EMPRESTIMO9000_DEMO = true antes de carregar o app.
const demo = globalThis.EMPRESTIMO9000_DEMO === true
  || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo'));

export const APP = {
  nome: 'Emprestimo9000',
  demo,
  storageKey: demo ? 'emprestimo9000:demo:v1' : 'emprestimo9000:dados:v1',
  temaKey: 'emprestimo9000:tema', // o index.html repete esta chave no script que aplica o tema antes de carregar
  // endereço público do app, usado em "Indicar para um amigo"
  site: 'https://ofabuloso.github.io/emprestimo9000/',
  // contato de quem vende/mantém o app: aparece em Suporte e recebe as Sugestões
  suporte: {
    whatsapp: '', // só números, com DDD. Ex.: '11987654321'
    email: '',
    horario: 'Segunda a sexta, das 9h às 18h',
  },
};
