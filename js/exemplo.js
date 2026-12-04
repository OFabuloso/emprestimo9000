// Dados fictícios para conhecer o app. Datas calculadas a partir de hoje.
import { addDays, addMonths, uid } from './format.js';
import { montarEmprestimo, alocarPagamento } from './calc.js';
import { vazio } from './store.js';

export function gerarExemplo(hoje) {
  const d = vazio();
  d.config.nomeNegocio = 'Meu negócio';
  d.config.pix = '00.000.000/0001-00';
  d.exemplo = true;

  const clientes = [
    { nome: 'Ana Souza', tel: '11987654321', cpf: '', end: 'Rua das Flores, 120', obs: 'Prefere contato à tarde' },
    { nome: 'Bruno Lima', tel: '21998765432', cpf: '', end: '', obs: '' },
    { nome: 'Carla Mendes', tel: '31991234567', cpf: '', end: '', obs: 'Indicada pela Ana' },
    { nome: 'Diego Rocha', tel: '41996543210', cpf: '', end: '', obs: '' },
  ].map((c) => ({ id: uid(), criadoEm: addDays(hoje, -90), ...c }));
  d.clientes = clientes;

  const planos = [
    // cliente, valor (centavos), taxa, n, período, modelo, data do empréstimo, parcelas já pagas
    [0, 100000, 10, 4, 'mensal', 'simples', addMonths(hoje, -2), 2],
    [1, 50000, 20, 1, 'mensal', 'simples', addDays(addMonths(hoje, -1), -5), 0],
    [2, 300000, 5, 6, 'mensal', 'price', addMonths(hoje, -1), 1],
    [3, 20000, 1, 20, 'diario', 'simples', addDays(hoje, -12), 9],
  ];

  let n = 1;
  for (const [ci, valor, taxa, parcelas, periodo, modelo, data, pagas] of planos) {
    const venc1 = periodo === 'mensal' ? addMonths(data, 1) : addDays(data, 1);
    const { emprestimo } = montarEmprestimo({
      clienteId: clientes.at(ci).id, valor, taxa, n: parcelas, periodo, modelo, data, venc1,
      pularDomingo: periodo === 'diario', multaPct: 2, moraDiaPct: 0.1, obs: '',
    });
    const emp = { id: uid(), n: n++, criadoEm: data, ...emprestimo };
    d.emprestimos.push(emp);
    for (const parc of emp.parcelas.slice(0, pagas)) {
      const { alocacao } = alocarPagamento(emp, d.pagamentos, parc.valor, parc.venc);
      d.pagamentos.push({ id: uid(), emprestimoId: emp.id, data: parc.venc, valor: parc.valor, multa: 0, forma: 'Pix', obs: '', alocacao });
    }
  }
  return d;
}
