import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularValores, gerarVencimentos, montarEmprestimo, encargos, situacaoParcelas,
  resumoEmprestimo, alocarPagamento, painel, preencher, linkWhatsApp, dividir,
} from '../js/calc.js';
import { gerarExemplo } from '../js/exemplo.js';

const soma = (a) => a.reduce((t, x) => t + x, 0);

test('juros simples: R$ 1.000 a 10% em 4 parcelas = R$ 1.400', () => {
  const v = calcularValores({ valor: 100000, taxa: 10, n: 4, modelo: 'simples' });
  assert.deepEqual(v, [35000, 35000, 35000, 35000]);
});

test('juros simples divide centavos sem perder nada', () => {
  const v = calcularValores({ valor: 100000, taxa: 0, n: 3, modelo: 'simples' });
  assert.deepEqual(v, [33334, 33333, 33333]);
  assert.equal(soma(dividir(1001, 7)), 1001);
});

test('Tabela Price: R$ 1.000 a 5% em 6 parcelas ≈ R$ 197,02', () => {
  const v = calcularValores({ valor: 100000, taxa: 5, n: 6, modelo: 'price' });
  assert.equal(v.length, 6);
  assert.ok(v.every((x) => x === 19702));
});

test('Tabela Price com taxa zero vira divisão simples', () => {
  assert.deepEqual(calcularValores({ valor: 60000, taxa: 0, n: 3, modelo: 'price' }), [20000, 20000, 20000]);
});

test('vencimentos mensais respeitam fim de mês', () => {
  assert.deepEqual(gerarVencimentos('2026-01-31', 3, 'mensal'), ['2026-01-31', '2026-02-28', '2026-03-31']);
});

test('vencimentos diários podem pular domingo', () => {
  // 2026-12-05 é sábado
  assert.deepEqual(gerarVencimentos('2026-12-05', 3, 'diario', { pularDomingo: true }), ['2026-12-05', '2026-12-07', '2026-12-08']);
  assert.deepEqual(gerarVencimentos('2026-12-05', 3, 'diario'), ['2026-12-05', '2026-12-06', '2026-12-07']);
});

test('vencimentos semanais e quinzenais', () => {
  assert.deepEqual(gerarVencimentos('2026-12-01', 3, 'semanal'), ['2026-12-01', '2026-12-08', '2026-12-15']);
  assert.deepEqual(gerarVencimentos('2026-12-01', 2, 'quinzenal'), ['2026-12-01', '2026-12-16']);
});

test('montarEmprestimo valida os campos', () => {
  const { erros } = montarEmprestimo({ valor: 0, taxa: -1, n: 0, periodo: 'x', modelo: 'y', data: '2026-12-03', venc1: '2026-12-01' });
  assert.ok(erros.clienteId && erros.valor && erros.taxa && erros.n && erros.periodo && erros.modelo && erros.venc1);
});

const base = () => montarEmprestimo({
  clienteId: 'c1', valor: 100000, taxa: 10, n: 4, periodo: 'mensal', modelo: 'simples',
  data: '2026-09-01', venc1: '2026-10-01', multaPct: 2, moraDiaPct: 0.1,
}).emprestimo;

test('encargos: multa uma vez + mora por dia', () => {
  const e = encargos(35000, '2026-11-01', '2026-11-11', { multaPct: 2, moraDiaPct: 0.1 });
  assert.deepEqual(e, { dias: 10, multa: 700, mora: 350, total: 1050 });
  assert.equal(encargos(35000, '2026-11-11', '2026-11-11', { multaPct: 2 }).total, 0);
});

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
  assert.equal(s[1].encargos.multa, 500);
  assert.equal(s[1].encargos.mora, 750);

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
  const { alocacao, sobra } = alocarPagamento(emp, pagamentos, 50000, '2026-10-15');
  assert.deepEqual(alocacao, [{ n: 1, valor: 25000 }, { n: 2, valor: 25000 }]);
  assert.equal(sobra, 0);
  assert.equal(alocarPagamento(emp, pagamentos, 999999, '2026-10-15').sobra, 999999 - 130000);
});

test('empréstimo quitado', () => {
  const emp = { id: 'e1', ...base() };
  const pagamentos = [{ emprestimoId: 'e1', valor: 140000, alocacao: emp.parcelas.map((p) => ({ n: p.n, valor: p.valor })) }];
  assert.equal(resumoEmprestimo(emp, pagamentos, '2027-06-01').status, 'quitado');
});

test('painel soma só empréstimos ativos e lista quem cobrar', () => {
  const d = gerarExemplo('2026-12-03');
  const p = painel(d, '2026-12-03');
  assert.equal(p.ativos, 4);
  assert.ok(p.aReceber > 0);
  assert.ok(p.cobrar.length > 0);
  assert.ok(p.cobrar.every((i) => i.parcela.venc <= '2026-12-03'));
  for (let k = 1; k < p.cobrar.length; k++) assert.ok(p.cobrar[k - 1].parcela.venc <= p.cobrar[k].parcela.venc);
});

test('mensagens e link do WhatsApp', () => {
  assert.equal(preencher('Oi {nome}, {x} {desconhecido}', { nome: 'Ana', x: 1 }), 'Oi Ana, 1 {desconhecido}');
  assert.equal(linkWhatsApp('(11) 98765-4321', 'oi tudo bem?'), 'https://wa.me/5511987654321?text=oi%20tudo%20bem%3F');
  assert.equal(linkWhatsApp('', 'oi'), 'https://wa.me/?text=oi');
});
