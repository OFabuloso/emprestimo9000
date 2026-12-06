// Dados fictícios para conhecer o app e para a demonstração. Datas calculadas a partir de hoje.
import { addDays, addMonths, uid } from './format.js';
import { montarEmprestimo, alocarPagamento, parcelasDe, encargos } from './calc.js';
import { vazio } from './store.js';

const CLIENTES = [
  { nome: 'Ana Souza', tel: '11987654321', end: 'Rua das Flores, 120', obs: 'Prefere contato à tarde' },
  { nome: 'Bruno Lima', tel: '21998765432' },
  { nome: 'Carla Mendes', tel: '31991234567', obs: 'Indicada pela Ana' },
  { nome: 'Diego Rocha', tel: '41996543210', obs: 'Paga em dinheiro na loja' },
  { nome: 'Eduardo Pires', tel: '51993456789' },
  { nome: 'Fernanda Alves', tel: '61992345678', end: 'Av. Central, 455, apto 32' },
  { nome: 'Gustavo Nunes', tel: '71998123456' },
  { nome: 'Helena Costa', tel: '81997654321', obs: 'Cliente desde o ano passado' },
  { nome: 'Ícaro Teixeira', tel: '85991112233' },
];

const pct = { atrasoTipo: 'pct', atrasoValor: 0.1 };

// c: cliente; pagos: quantos vencimentos já foram pagos;
// atraso: {vencimento: dias} pago com atraso e multa; extra: {vencimento: centavos} além dos juros (só juros)
function planos(hoje) {
  return [
    { c: 0, pagos: 2, atraso: { 0: 3 }, campos: { tipo: 'parcelado', valor: 100000, taxa: 10, n: 4, periodo: 'mensal', modelo: 'parcela', data: addMonths(hoje, -2), ...pct } },
    { c: 0, pagos: 3, campos: { tipo: 'parcelado', valor: 60000, taxa: 10, n: 3, periodo: 'quinzenal', modelo: 'parcela', data: addMonths(hoje, -4), ...pct } },
    { c: 1, pagos: 0, campos: { tipo: 'parcelado', valor: 50000, taxa: 20, n: 1, periodo: 'mensal', modelo: 'total', data: addDays(addMonths(hoje, -1), -5), ...pct } },
    { c: 2, pagos: 1, campos: { tipo: 'parcelado', valor: 300000, taxa: 5, n: 6, periodo: 'mensal', modelo: 'sac', data: addMonths(hoje, -1), ...pct } },
    { c: 3, pagos: 9, campos: { tipo: 'parcelado', valor: 20000, taxa: 1, n: 20, periodo: 'diario', modelo: 'parcela', data: addDays(hoje, -12), pularDomingo: true, atrasoTipo: 'fixo', atrasoValor: 100 } },
    { c: 4, pagos: 2, campos: { tipo: 'sojuros', valor: 200000, taxa: 15, periodo: 'mensal', data: addMonths(hoje, -3), ...pct } },
    { c: 5, pagos: 4, atraso: { 1: 2 }, campos: { tipo: 'parcelado', valor: 80000, taxa: 5, n: 8, periodo: 'semanal', modelo: 'parcela', data: addDays(hoje, -35), ...pct } },
    { c: 6, pagos: 2, campos: { tipo: 'parcelado', valor: 150000, taxa: 30, n: 2, periodo: 'mensal', modelo: 'total', data: addMonths(hoje, -4), ...pct } },
    { c: 7, pagos: 2, campos: { tipo: 'parcelado', valor: 500000, taxa: 3, n: 12, periodo: 'mensal', modelo: 'price', data: addMonths(hoje, -3), ...pct } },
    { c: 8, pagos: 1, extra: { 0: 30000 }, campos: { tipo: 'sojuros', valor: 100000, taxa: 20, periodo: 'quinzenal', data: addDays(hoje, -40), ...pct } },
  ].sort((a, b) => a.campos.data.localeCompare(b.campos.data));
}

export function gerarExemplo(hoje) {
  const d = vazio();
  d.config.nomeNegocio = 'Meu negócio';
  d.config.pix = '00.000.000/0001-00';
  d.config.atrasoTipo = 'pct';
  d.config.atrasoValor = 0.1;
  d.config.saldoInicial = 1500000;
  d.exemplo = true;
  d.lancamentos = [
    { id: uid(), data: addDays(hoje, -45), tipo: 'entrada', valor: 300000, descricao: 'Aporte de capital' },
    { id: uid(), data: addDays(hoje, -9), tipo: 'saida', valor: 12000, descricao: 'Combustível das cobranças' },
    { id: uid(), data: addDays(hoje, -2), tipo: 'saida', valor: 4500, descricao: 'Recarga do celular' },
  ];

  d.clientes = CLIENTES.map((c) => ({ id: uid(), criadoEm: addMonths(hoje, -5), cpf: '', end: '', obs: '', ...c }));

  let n = 1;
  for (const p of planos(hoje)) {
    const { emprestimo, erros } = montarEmprestimo({ clienteId: d.clientes.at(p.c).id, ...p.campos });
    if (erros) throw new Error('Exemplo inválido: ' + JSON.stringify(erros));
    const emp = { id: uid(), n: n++, criadoEm: emprestimo.data, ...emprestimo };
    d.emprestimos.push(emp);
    for (let k = 0; k < p.pagos; k++) {
      const parc = parcelasDe(emp, d.pagamentos, hoje).at(k);
      const dias = p.atraso?.[k] || 0;
      const data = addDays(parc.venc, dias);
      const valor = parc.valor + (p.extra?.[k] || 0);
      const multa = dias ? encargos(parc.valor, parc.venc, data, emp).total : 0;
      const a = alocarPagamento(emp, d.pagamentos, valor, data, data);
      d.pagamentos.push({
        id: uid(), emprestimoId: emp.id, data, valor, multa, forma: k % 3 === 1 ? 'Dinheiro' : 'Pix', obs: '',
        alocacao: a.alocacao, amortizacao: a.amortizacao,
      });
    }
  }
  return d;
}
