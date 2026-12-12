// O que mudou em cada versão. A primeira da lista é a atual.
export const NOVIDADES = [
  {
    versao: '0.8', data: '2026-12-12', titulo: 'Novo nome: MutuoApp',
    itens: [
      'O app agora se chama MutuoApp, com ícone novo.',
      'Nada muda nos seus dados: clientes, empréstimos e pagamentos continuam iguais.',
    ],
  },
  {
    versao: '0.7', data: '2026-12-08', titulo: 'Conta, aparelhos e funcionários',
    itens: [
      'Login com e-mail e senha, com os dados salvos na sua conta e sincronizados entre aparelhos.',
      'Cada login funciona em até 3 aparelhos. No 4º, você escolhe qual desconectar.',
      'Cadastro só por indicação: cada dono tem o próprio link.',
      'Funcionários e cobradores: até 5, cada um com login e carteira de clientes própria.',
      'Funciona sem internet: o que você lançar é enviado quando a conexão voltar.',
    ],
  },
  {
    versao: '0.6', data: '2026-12-06', titulo: 'Ajustes e backup',
    itens: [
      'PIN para abrir o app: ninguém vê seus dados se pegar o celular.',
      'Exportar para Excel: planilha com clientes, empréstimos, parcelas, pagamentos e caixa.',
      'Sua logo no menu, no topo e na tela do PIN.',
      'Termos de Uso e Política de Privacidade.',
      'Ajustes reorganizados em lista: conta, seu negócio, app e backup.',
    ],
  },
  {
    versao: '0.5', data: '2026-12-06', titulo: 'Menu completo',
    itens: [
      'Pagamentos: tudo o que você recebeu, mês a mês, com recibo pelo WhatsApp.',
      'Entradas e saídas: o caixa com empréstimos, recebimentos, gastos avulsos e saldo.',
      'Relatórios: emprestado, recebido, juros e multas por mês, e a situação de cada cliente.',
      'Simulador: compare os jeitos de cobrar juros e mande a simulação pelo WhatsApp.',
      'Mensagens: todas as cobranças do dia num lugar só, e os modelos de mensagem.',
      'Dúvidas, Sugestões e Suporte. No celular, o menu completo fica em "Mais".',
    ],
  },
  {
    versao: '0.4', data: '2026-12-05', titulo: 'App no celular e visual novo',
    itens: [
      'Instale no celular pelo navegador: abre pelo ícone, em tela cheia e sem internet.',
      'Visual novo, com tema claro e escuro.',
      'Backup pelo Compartilhar no celular e aviso quando sair versão nova.',
    ],
  },
  {
    versao: '0.3', data: '2026-12-05', titulo: 'Demonstração',
    itens: ['Versão de demonstração que já abre com clientes e empréstimos de exemplo.'],
  },
  {
    versao: '0.2', data: '2026-12-04', titulo: 'Novo formulário de empréstimo',
    itens: [
      'Empréstimo só de juros.',
      'Juros no total, por parcela, Tabela Price ou decrescente.',
      'Multa por dia de atraso em porcentagem ou em valor fixo.',
    ],
  },
  {
    versao: '0.1', data: '2026-12-03', titulo: 'Primeira versão',
    itens: ['Clientes, empréstimos, pagamentos, painel e cobrança pelo WhatsApp.'],
  },
];

export const VERSAO_ATUAL = NOVIDADES[0].versao;
const KEY = 'emprestimo9000:novidades-vistas';

export function temNovidade() {
  try { return localStorage.getItem(KEY) !== VERSAO_ATUAL; } catch { return false; }
}

export function marcarNovidadesVistas() {
  try { localStorage.setItem(KEY, VERSAO_ATUAL); } catch { /* sem armazenamento */ }
}
