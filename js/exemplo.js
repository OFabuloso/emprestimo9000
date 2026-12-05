// Dados fictícios para conhecer o app. Datas calculadas a partir de hoje.
import { addDays, addMonths, uid } from './format.js';
import { montarEmprestimo, alocarPagamento, parcelasDe } from './calc.js';
import { vazio } from './store.js';

export function gerarExemplo(hoje) {
  const d = vazio();
  d.config.nomeNegocio = 'Meu negócio';
  d.config.pix = '00.000.000/0001-00';
  d.config.atrasoTipo = 'pct';
  d.config.atrasoValor = 0.1;
  d.exemplo = true;

  const clientes = [
    { nome: 'Ana Souza', tel: '11987654321', end: 'Rua das Flores, 120', obs: 'Prefere contato à tarde' },
    { nome: 'Bruno Lima', tel: '21998765432' },
    { nome: 'Carla Mendes', tel: '31991234567', obs: 'Indicada pela Ana' },
    { nome: 'Diego Rocha', tel: '41996543210' },
    { nome: 'Eduardo Pires', tel: '51993456789' },
  ].map((c) => ({ id: uid(), criadoEm: addDays(hoje, -90), cpf: '', end: '', obs: '', ...c }));
  d.clientes = clientes;

  const pct = { atrasoTipo: 'pct', atrasoValor: 0.1 };
  const planos = [
    // cliente, campos do formulário, quantos vencimentos já foram pagos
    [0, { tipo: 'parcelado', valor: 100000, taxa: 10, n: 4, periodo: 'mensal', modelo: 'parcela', data: addMonths(hoje, -2), ...pct }, 2],
    [1, { tipo: 'parcelado', valor: 50000, taxa: 20, n: 1, periodo: 'mensal', modelo: 'total', data: addDays(addMonths(hoje, -1), -5), ...pct }, 0],
    [2, { tipo: 'parcelado', valor: 300000, taxa: 5, n: 6, periodo: 'mensal', modelo: 'sac', data: addMonths(hoje, -1), ...pct }, 1],
    [3, { tipo: 'parcelado', valor: 20000, taxa: 1, n: 20, periodo: 'diario', modelo: 'parcela', data: addDays(hoje, -12), pularDomingo: true, atrasoTipo: 'fixo', atrasoValor: 100 }, 9],
    [4, { tipo: 'sojuros', valor: 200000, taxa: 15, periodo: 'mensal', data: addMonths(hoje, -3), ...pct }, 2],
  ];

  let n = 1;
  for (const [ci, campos, pagos] of planos) {
    const { emprestimo, erros } = montarEmprestimo({ clienteId: clientes.at(ci).id, ...campos });
    if (erros) throw new Error('Exemplo inválido: ' + JSON.stringify(erros));
    const emp = { id: uid(), n: n++, criadoEm: emprestimo.data, ...emprestimo };
    d.emprestimos.push(emp);
    for (let k = 0; k < pagos; k++) {
      const parc = parcelasDe(emp, d.pagamentos, hoje).at(k);
      const a = alocarPagamento(emp, d.pagamentos, parc.valor, parc.venc);
      d.pagamentos.push({
        id: uid(), emprestimoId: emp.id, data: parc.venc, valor: parc.valor, multa: 0, forma: 'Pix', obs: '',
        alocacao: a.alocacao, amortizacao: a.amortizacao,
      });
    }
  }
  return d;
}
