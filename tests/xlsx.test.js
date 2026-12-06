import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, coluna, serialData, gerarXlsx, planilhaDoApp, abasDoApp } from '../js/xlsx.js';
import { gerarExemplo } from '../js/exemplo.js';

const texto = (bytes) => new TextDecoder().decode(bytes);

test('crc32 confere com o valor conhecido', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});

test('nomes de coluna do Excel', () => {
  assert.deepEqual([0, 25, 26, 27, 51, 52, 701, 702].map(coluna), ['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA']);
});

test('datas viram o número de série do Excel', () => {
  assert.equal(serialData('1900-03-01'), 61);
  assert.equal(serialData('2026-01-01'), 46023);
});

test('gera um zip com as abas e escapa o texto', () => {
  const bytes = gerarXlsx([{ nome: 'Teste', colunas: [{ titulo: 'Nome' }, { titulo: 'Valor', tipo: 'dinheiro' }], linhas: [['A & <B>', 12345]] }]);
  assert.equal(bytes[0], 0x50); // "PK"
  assert.equal(bytes[1], 0x4b);
  const s = texto(bytes);
  assert.match(s, /xl\/worksheets\/sheet1\.xml/);
  assert.match(s, /A &amp; &lt;B&gt;/);
  assert.match(s, /<v>123\.45<\/v>/);
});

test('planilha do app tem as cinco abas com uma linha por registro', () => {
  const hoje = '2026-12-06';
  const d = gerarExemplo(hoje);
  const abas = abasDoApp(d, hoje);
  assert.deepEqual(abas.map((a) => a.nome), ['Clientes', 'Empréstimos', 'Parcelas', 'Pagamentos', 'Caixa']);
  assert.equal(abas[0].linhas.length, d.clientes.length);
  assert.equal(abas[1].linhas.length, d.emprestimos.length);
  assert.equal(abas[3].linhas.length, d.pagamentos.length);
  for (const a of abas) for (const l of a.linhas) assert.equal(l.length, a.colunas.length);
  assert.ok(planilhaDoApp(d, hoje).length > 5000);
});

test('planilha vazia ainda é válida', () => {
  const vazio = { config: { saldoInicial: 0 }, clientes: [], emprestimos: [], pagamentos: [], lancamentos: [] };
  const s = texto(planilhaDoApp(vazio, '2026-12-06'));
  assert.match(s, /<sheetData><row r="1">/);
  assert.doesNotMatch(s, /autoFilter/);
});
