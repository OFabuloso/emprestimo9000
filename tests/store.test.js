import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../js/store.js';

const cliente = (id, nome, extra = {}) => ({ id, nome, tel: '', cpf: '', end: '', obs: '', ...extra });

test('aplicarRemoto completo troca tudo pelo que veio do servidor', () => {
  store.usarChave('teste:completo');
  store.substituir({ ...store.vazio(), clientes: [cliente('x', 'Antigo')] });
  store.aplicarRemoto([
    { tipo: 'config', id: 'config', dados: { id: 'config', nomeNegocio: 'Crédito Ana', pix: 'ana@pix' } },
    { tipo: 'cliente', id: 'c1', dados: cliente('c1', 'Maria', { carteira: 7 }) },
    { tipo: 'emprestimo', id: 'e1', dados: { id: 'e1', clienteId: 'c1', data: '2026-12-01', valor: 1000, parcelas: [], n: 3 } },
  ], { completo: true });
  const d = store.get();
  assert.deepEqual(d.clientes.map((c) => c.id), ['c1']);
  assert.equal(d.clientes[0].carteira, 7);
  assert.equal(d.config.nomeNegocio, 'Crédito Ana');
  assert.equal(d.config.atrasoTipo, 'pct', 'campos que faltam no servidor voltam ao padrão');
  assert.equal(d.emprestimos[0].tipo, 'parcelado', 'normalizado');
});

test('aplicarRemoto incremental atualiza, inclui e exclui', () => {
  store.usarChave('teste:incremental');
  store.substituir({ ...store.vazio(), clientes: [cliente('a', 'A'), cliente('b', 'B')] });
  store.aplicarRemoto([
    { tipo: 'cliente', id: 'a', dados: cliente('a', 'A editado') },
    { tipo: 'cliente', id: 'b', dados: null },
    { tipo: 'cliente', id: 'c', dados: cliente('c', 'C') },
  ]);
  assert.deepEqual(store.get().clientes.map((c) => c.nome), ['A editado', 'C']);
});

test('aplicarRemoto não sobrescreve alteração local ainda não enviada', () => {
  store.usarChave('teste:manter');
  store.substituir({ ...store.vazio(), clientes: [cliente('a', 'Mudei aqui'), cliente('n', 'Novo sem enviar')] });
  store.aplicarRemoto([{ tipo: 'cliente', id: 'a', dados: cliente('a', 'Versão do servidor') }], { completo: true, manter: new Set(['cliente:a', 'cliente:n']) });
  assert.deepEqual(store.get().clientes.map((c) => c.nome).sort(), ['Mudei aqui', 'Novo sem enviar']);
});

test('aplicarRemoto avisa os ouvintes como mudança remota', () => {
  store.usarChave('teste:ouvinte');
  store.carregar();
  const vistos = [];
  const tirar = store.onChange((e) => vistos.push(e.remoto));
  store.aplicarRemoto([{ tipo: 'cliente', id: 'z', dados: cliente('z', 'Z') }]);
  store.salvarCliente({ nome: 'Local' });
  tirar();
  assert.deepEqual(vistos, [true, false]);
});

test('salvarCliente guarda a carteira só quando vem no formulário', () => {
  store.usarChave('teste:carteira');
  store.substituir({ ...store.vazio(), clientes: [cliente('a', 'A', { carteira: 5 })] });
  store.salvarCliente({ id: 'a', nome: 'A' });
  assert.equal(store.get().clientes[0].carteira, 5, 'sem o campo, mantém');
  store.salvarCliente({ id: 'a', nome: 'A', carteira: '' });
  assert.equal(store.get().clientes[0].carteira, null, 'vazio = dono');
  store.salvarCliente({ id: 'a', nome: 'A', carteira: '9' });
  assert.equal(store.get().clientes[0].carteira, 9);
});
