import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularValores, gerarVencimentos, montarEmprestimo, encargos, situacaoParcelas,
  resumoEmprestimo, alocarPagamento, painel, preencher, linkWhatsApp, dividir,
  periodosSoJuros, taxaTexto, primeiroVencimentoPadrao, valorParaQuitar,
} from '../js/calc.js';
import { gerarExemplo } from '../js/exemplo.js';
import { normalizar } from '../js/store.js';

const soma = (a) => a.reduce((t, x) => t + x, 0);

/* ---------- Valores ---------- */

test('juros por parcela: R$ 1.000 a 10% em 4x = R$ 1.400', () => {
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 10, n: 4, modelo: 'parcela' }), [35000, 35000, 35000, 35000]);
});

test('"simples" da versão 0.1 continua valendo como "por parcela"', () => {
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 10, n: 4, modelo: 'simples' }), [35000, 35000, 35000, 35000]);
});

test('juros no total: R$ 1.000 a 20% em 4x = R$ 1.200', () => {
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 20, n: 4, modelo: 'total' }), [30000, 30000, 30000, 30000]);
});

test('divide centavos sem perder nada', () => {
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 0, n: 3, modelo: 'parcela' }), [33334, 33333, 33333]);
  assert.equal(soma(dividir(1001, 7)), 1001);
});

test('Tabela Price: R$ 1.000 a 5% em 6x ≈ R$ 197,02', () => {
  const v = calcularValores({ valor: 100000, taxa: 5, n: 6, modelo: 'price' });
  assert.ok(v.length === 6 && v.every((x) => x === 19702));
  assert.deepEqual(calcularValores({ valor: 60000, taxa: 0, n: 3, modelo: 'price' }), [20000, 20000, 20000]);
});

test('decrescente: amortização igual + juros sobre o saldo', () => {
  // R$ 1.000 a 10% em 4x: 250 + 100, 250 + 75, 250 + 50, 250 + 25
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 10, n: 4, modelo: 'sac' }), [35000, 32500, 30000, 27500]);
});

test('valor da parcela informado substitui o cálculo (menos no decrescente)', () => {
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 10, n: 4, modelo: 'price', valorParcela: 32000 }), [32000, 32000, 32000, 32000]);
  assert.deepEqual(calcularValores({ valor: 100000, taxa: 10, n: 4, modelo: 'sac', valorParcela: 32000 }), [35000, 32500, 30000, 27500]);
});

/* ---------- Vencimentos ---------- */

test('vencimentos mensais respeitam fim de mês', () => {
  assert.deepEqual(gerarVencimentos('2026-01-31', 3, 'mensal'), ['2026-01-31', '2026-02-28', '2026-03-31']);
});

test('vencimentos diários podem pular domingo', () => {
  // 2026-12-05 é sábado
  assert.deepEqual(gerarVencimentos('2026-12-05', 3, 'diario', { pularDomingo: true }), ['2026-12-05', '2026-12-07', '2026-12-08']);
  assert.deepEqual(gerarVencimentos('2026-12-05', 3, 'diario'), ['2026-12-05', '2026-12-06', '2026-12-07']);
});

test('vencimentos semanais, quinzenais e anuais', () => {
  assert.deepEqual(gerarVencimentos('2026-12-01', 3, 'semanal'), ['2026-12-01', '2026-12-08', '2026-12-15']);
  assert.deepEqual(gerarVencimentos('2026-12-01', 2, 'quinzenal'), ['2026-12-01', '2026-12-16']);
  assert.deepEqual(gerarVencimentos('2028-02-29', 2, 'anual'), ['2028-02-29', '2029-02-28']);
  assert.equal(primeiroVencimentoPadrao('2026-12-04', 'anual'), '2027-12-04');
});

/* ---------- Montagem ---------- */

test('montarEmprestimo valida os campos', () => {
  const { erros } = montarEmprestimo({ valor: 0, taxa: -1, n: 0, periodo: 'x', modelo: 'y', data: '2026-12-03', venc1: '2026-12-01' });
  assert.ok(erros.clienteId && erros.valor && erros.taxa && erros.n && erros.periodo && erros.modelo && erros.venc1);
});

test('1º vencimento em branco vence um intervalo depois', () => {
  const { emprestimo } = montarEmprestimo({ clienteId: 'c', tipo: 'parcelado', valor: 100000, taxa: 10, n: 2, periodo: 'mensal', modelo: 'parcela', data: '2026-12-04', venc1: '' });
  assert.equal(emprestimo.venc1, '2027-01-04');
  assert.deepEqual(emprestimo.parcelas.map((p) => p.venc), ['2027-01-04', '2027-02-04']);
});

test('valor da parcela abaixo do emprestado é recusado', () => {
  const { erros } = montarEmprestimo({ clienteId: 'c', valor: 100000, taxa: 10, n: 4, periodo: 'mensal', modelo: 'parcela', data: '2026-12-04', valorParcela: 20000 });
  assert.ok(erros.valorParcela);
});

test('só juros não gera parcelas fixas e exige taxa', () => {
  const ok = montarEmprestimo({ clienteId: 'c', tipo: 'sojuros', valor: 100000, taxa: 20, periodo: 'mensal', data: '2026-12-04' });
  assert.equal(ok.emprestimo.parcelas.length, 0);
  assert.equal(ok.emprestimo.venc1, '2027-01-04');
  assert.equal(ok.emprestimo.modelo, null);
  assert.ok(montarEmprestimo({ clienteId: 'c', tipo: 'sojuros', valor: 100000, taxa: 0, periodo: 'mensal', data: '2026-12-04' }).erros.taxa);
});

test('texto da taxa', () => {
  assert.equal(taxaTexto({ taxa: 20, modelo: 'total', periodo: 'mensal' }), '20% no total');
  assert.equal(taxaTexto({ taxa: 2.5, modelo: 'parcela', periodo: 'quinzenal' }), '2,5% por quinzena');
  assert.equal(taxaTexto({ tipo: 'sojuros', taxa: 15, periodo: 'mensal' }), '15% ao mês');
});

/* ---------- Atraso ---------- */

test('multa diária em porcentagem é composta', () => {
  // 1% ao dia por 10 dias sobre R$ 100,00: 100 × (1,01^10 − 1) = 10,46
  const e = encargos(10000, '2026-11-01', '2026-11-11', { atraso: { tipo: 'pct', valor: 1 } });
  assert.deepEqual(e, { dias: 10, multa: 0, mora: 1046, total: 1046 });
});

test('multa diária em valor fixo', () => {
  const e = encargos(10000, '2026-11-01', '2026-11-04', { atraso: { tipo: 'fixo', valor: 500 } });
  assert.equal(e.total, 1500);
  assert.equal(encargos(10000, '2026-11-04', '2026-11-04', { atraso: { tipo: 'fixo', valor: 500 } }).total, 0);
});

test('empréstimos antigos mantêm multa única + mora simples', () => {
  const e = encargos(35000, '2026-11-01', '2026-11-11', { multaPct: 2, moraDiaPct: 0.1 });
  assert.deepEqual(e, { dias: 10, multa: 700, mora: 350, total: 1050 });
});

/* ---------- Situação e pagamentos (parcelado) ---------- */

const base = () => montarEmprestimo({
  clienteId: 'c1', tipo: 'parcelado', valor: 100000, taxa: 10, n: 4, periodo: 'mensal', modelo: 'parcela',
  data: '2026-09-01', venc1: '2026-10-01', atrasoTipo: 'fixo', atrasoValor: 100,
}).emprestimo;

test('situação das parcelas com pagamento parcial e atraso', () => {
  const emp = { id: 'e1', ...base() };
  const pagamentos = [
    { emprestimoId: 'e1', data: '2026-10-01', valor: 35000, multa: 0, alocacao: [{ n: 1, valor: 35000 }] },
    { emprestimoId: 'e1', data: '2026-11-01', valor: 10000, multa: 0, alocacao: [{ n: 2, valor: 10000 }] },
  ];
  const s = situacaoParcelas(emp, pagamentos, '2026-12-01');
  assert.deepEqual(s.map((p) => p.status), ['paga', 'atrasada', 'hoje', 'aberta']);
  assert.equal(s[1].saldo, 25000);
  assert.equal(s[1].encargos.dias, 30);
  assert.equal(s[1].encargos.total, 3000);
  const r = resumoEmprestimo(emp, pagamentos, '2026-12-01');
  assert.equal(r.total, 140000);
  assert.equal(r.pago, 45000);
  assert.equal(r.saldo, 95000);
  assert.equal(r.juros, 40000);
  assert.equal(r.status, 'atrasado');
  assert.equal(r.proxima.n, 2);
});

test('alocarPagamento quita da parcela mais antiga para a mais nova', () => {
  const emp = { id: 'e1', ...base() };
  const pagamentos = [{ emprestimoId: 'e1', valor: 10000, alocacao: [{ n: 1, valor: 10000 }] }];
  const { alocacao, sobra, amortizacao } = alocarPagamento(emp, pagamentos, 50000, '2026-10-15');
  assert.deepEqual(alocacao, [{ n: 1, valor: 25000 }, { n: 2, valor: 25000 }]);
  assert.equal(sobra, 0);
  assert.equal(amortizacao, 0);
  assert.equal(alocarPagamento(emp, pagamentos, 999999, '2026-10-15').sobra, 999999 - 130000);
});

test('empréstimo quitado', () => {
  const emp = { id: 'e1', ...base() };
  const pagamentos = [{ emprestimoId: 'e1', valor: 140000, alocacao: emp.parcelas.map((p) => ({ n: p.n, valor: p.valor })) }];
  assert.equal(resumoEmprestimo(emp, pagamentos, '2027-06-01').status, 'quitado');
});

/* ---------- Só juros ---------- */

const soJuros = () => ({
  id: 'j1',
  ...montarEmprestimo({ clienteId: 'c1', tipo: 'sojuros', valor: 100000, taxa: 20, periodo: 'mensal', data: '2026-09-04', venc1: '2026-10-04' }).emprestimo,
});

test('só juros gera um período por vencimento até hoje, mais o próximo', () => {
  const emp = soJuros();
  const ps = periodosSoJuros(emp, [], '2026-12-04');
  assert.deepEqual(ps.map((p) => [p.venc, p.valor]), [['2026-10-04', 20000], ['2026-11-04', 20000], ['2026-12-04', 20000], ['2027-01-04', 20000]]);
  const r = resumoEmprestimo(emp, [], '2026-12-04');
  assert.equal(r.status, 'atrasado');
  assert.equal(r.principal, 100000);
  assert.equal(r.saldo, 100000 + 80000);
});

test('só juros: pagamento acima dos juros abate o emprestado e reduz os juros seguintes', () => {
  const emp = soJuros();
  // em 04/10 paga os juros (200) e devolve 500 do emprestado
  const a = alocarPagamento(emp, [], 70000, '2026-10-04');
  assert.deepEqual(a.alocacao, [{ n: 1, valor: 20000 }]);
  assert.equal(a.amortizacao, 50000);
  const pagamentos = [{ emprestimoId: 'j1', data: '2026-10-04', valor: 70000, multa: 0, ...a }];
  const ps = periodosSoJuros(emp, pagamentos, '2026-11-10');
  assert.deepEqual(ps.map((p) => p.valor), [20000, 10000, 10000]);
  const r = resumoEmprestimo(emp, pagamentos, '2026-11-10');
  assert.equal(r.principal, 50000);
  assert.equal(r.pago, 70000);
});

test('só juros: quitar tudo encerra os períodos', () => {
  const emp = soJuros();
  const a = alocarPagamento(emp, [], 120000, '2026-09-20'); // juros do 1º período + emprestado
  assert.equal(a.sobra, 0);
  assert.equal(a.amortizacao, 100000);
  const pagamentos = [{ emprestimoId: 'j1', data: '2026-09-20', valor: 120000, multa: 0, ...a }];
  const r = resumoEmprestimo(emp, pagamentos, '2027-03-01');
  assert.equal(r.parcelas.length, 1);
  assert.equal(r.status, 'quitado');
  assert.equal(r.saldo, 0);
});

test('só juros: valor para quitar depende da data', () => {
  const emp = soJuros();
  // no dia do vencimento: juros do período + emprestado
  assert.equal(valorParaQuitar(emp, [], '2026-10-04'), 120000);
  // no meio do período seguinte: o período que já começou também é cobrado
  assert.equal(valorParaQuitar(emp, [], '2026-10-20'), 140000);
  // parcelado: o saldo
  const p = { id: 'e1', ...base() };
  assert.equal(valorParaQuitar(p, [], '2026-10-20'), 140000);
});

/* ---------- Painel, migração e mensagens ---------- */

test('painel soma só empréstimos ativos e lista quem cobrar', () => {
  const d = gerarExemplo('2026-12-03');
  const p = painel(d, '2026-12-03');
  assert.equal(d.emprestimos.length, 10);
  assert.equal(p.ativos, 8);
  assert.ok(d.pagamentos.every((x) => x.data <= '2026-12-03'));
  assert.ok(d.pagamentos.some((x) => x.multa > 0));
  assert.ok(d.pagamentos.some((x) => x.amortizacao > 0));
  assert.ok(p.aReceber > 0);
  assert.ok(p.cobrar.length > 0);
  assert.ok(p.cobrar.every((i) => i.parcela.venc <= '2026-12-03'));
  for (let k = 1; k < p.cobrar.length; k++) assert.ok(p.cobrar[k - 1].parcela.venc <= p.cobrar[k].parcela.venc);
});

test('dados da versão 0.1 são migrados', () => {
  const d = normalizar({
    config: { multaPct: 2, moraDiaPct: 0.2 },
    clientes: [],
    emprestimos: [{ id: 'x', data: '2026-01-01', valor: 1, taxa: 1, modelo: 'simples', periodo: 'mensal', parcelas: [{ n: 1, venc: '2026-02-01', valor: 2 }] }],
    pagamentos: [],
  });
  assert.equal(d.config.atrasoTipo, 'pct');
  assert.equal(d.config.atrasoValor, 0.2);
  assert.equal(d.emprestimos[0].tipo, 'parcelado');
  assert.equal(d.emprestimos[0].modelo, 'parcela');
  assert.equal(d.emprestimos[0].venc1, '2026-02-01');
});

test('mensagens e link do WhatsApp', () => {
  assert.equal(preencher('Oi {nome}, {x} {desconhecido}', { nome: 'Ana', x: 1 }), 'Oi Ana, 1 {desconhecido}');
  assert.equal(linkWhatsApp('(11) 98765-4321', 'oi tudo bem?'), 'https://wa.me/5511987654321?text=oi%20tudo%20bem%3F');
  assert.equal(linkWhatsApp('', 'oi'), 'https://wa.me/?text=oi');
});

/* ---------- Caixa e relatórios ---------- */

import { movimentosCaixa, resumoCaixa, jurosDoPagamento, relatorioAno, relatorioClientes, anosComDados } from '../js/calc.js';

const dadosCaixa = () => {
  const emp = { id: 'e1', n: 1, clienteId: 'c1', ...base() }; // R$ 1.000 em 01/09, 4x R$ 350
  return {
    config: { saldoInicial: 500000 },
    clientes: [{ id: 'c1', nome: 'Ana' }],
    emprestimos: [emp],
    pagamentos: [
      { id: 'p1', emprestimoId: 'e1', data: '2026-10-01', valor: 35000, multa: 0, alocacao: [{ n: 1, valor: 35000 }] },
      { id: 'p2', emprestimoId: 'e1', data: '2026-11-05', valor: 35000, multa: 400, alocacao: [{ n: 2, valor: 35000 }] },
    ],
    lancamentos: [{ id: 'l1', data: '2026-11-10', tipo: 'saida', valor: 2000, descricao: 'Gasolina' }],
  };
};

test('caixa: empréstimo sai, pagamento entra, lançamento avulso conta', () => {
  const d = dadosCaixa();
  const m = movimentosCaixa(d);
  assert.equal(m.length, 4);
  assert.equal(m[0].descricao, 'Gasolina');
  const nov = resumoCaixa(d, '2026-11');
  assert.equal(nov.entradas, 35400);
  assert.equal(nov.saidas, 2000);
  assert.equal(nov.saldoAntes, 500000 - 100000 + 35000);
  assert.equal(nov.saldoDepois, 500000 - 100000 + 35000 + 35400 - 2000);
  assert.equal(nov.saldoAtual, nov.saldoDepois);
});

test('juros dentro de um pagamento', () => {
  const d = dadosCaixa();
  // 400 de juros em 1.400: cada parcela de 350 tem 100 de juros
  assert.equal(jurosDoPagamento(d.emprestimos[0], d.pagamentos[0]), 10000);
  const sj = soJuros();
  assert.equal(jurosDoPagamento(sj, { alocacao: [{ n: 1, valor: 20000 }], amortizacao: 50000 }), 20000);
});

test('relatório do ano e por cliente', () => {
  const d = dadosCaixa();
  const r = relatorioAno(d, 2026);
  assert.equal(r.meses[8].emprestado, 100000);
  assert.equal(r.meses[10].recebido, 35400);
  assert.equal(r.meses[10].multas, 400);
  assert.equal(r.total.juros, 20000);
  assert.equal(r.total.novos, 1);
  const c = relatorioClientes(d, '2026-11-20');
  assert.equal(c[0].recebido, 70400);
  assert.equal(c[0].aberto, 70000);
  assert.deepEqual(anosComDados(d, '2027-01-02'), [2027, 2026]);
});
