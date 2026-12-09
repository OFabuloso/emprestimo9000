import * as store from '../store.js';
import { resumoEmprestimo } from '../calc.js';
import { money, esc, fmtPhone, normalize, plural } from '../format.js';
import { icon, avatar, badge, vazio, campo, lerForm, mostrarErros, abrirModal, fecharModal, toast, confirmar } from '../ui.js';
import { linkContato } from '../mensagens.js';
import { linhaEmprestimo } from './emprestimos.js';
import * as sessao from '../sessao.js';

// Dono com funcionários: clientes separados por carteira.
const comCarteiras = () => sessao.logado() && sessao.ehDono() && sessao.funcionarios().length > 0;

function filtroCarteira(query) {
  if (!comCarteiras() || !query.carteira) return { ativo: false };
  if (query.carteira === 'dono') return { ativo: true, valor: null, nome: 'Você' };
  const id = Number(query.carteira);
  return { ativo: true, valor: id, nome: sessao.nomeCarteira(id) };
}

function chipsCarteira(query) {
  if (!comCarteiras()) return '';
  const atual = query.carteira || '';
  const chip = (valor, texto) => `<a class="chip${atual === valor ? ' active' : ''}" href="#/clientes${valor ? `?carteira=${valor}` : ''}">${esc(texto)}</a>`;
  return `<div class="chips carteira-chips" role="navigation" aria-label="Carteiras">${chip('', 'Todas')}${chip('dono', 'Você')}${sessao.funcionarios().map((f) => chip(String(f.id), f.nome)).join('')}</div>`;
}

export function resumoCliente(d, clienteId, hoje) {
  let ativos = 0, saldo = 0, emprestado = 0, pago = 0, atrasado = false, total = 0;
  for (const emp of d.emprestimos) {
    if (emp.clienteId !== clienteId) continue;
    total++;
    const r = resumoEmprestimo(emp, d.pagamentos, hoje);
    emprestado += emp.valor;
    pago += r.pago;
    if (r.status !== 'quitado') { ativos++; saldo += r.saldo; }
    if (r.status === 'atrasado') atrasado = true;
  }
  return { ativos, saldo, emprestado, pago, atrasado, total };
}

/* ---------- Lista ---------- */

export function lista({ d: tudo, hoje, query = {} }) {
  const filtro = filtroCarteira(query);
  const d = filtro.ativo ? { ...tudo, clientes: tudo.clientes.filter((c) => (c.carteira ?? null) === filtro.valor) } : tudo;
  const mostrarCarteira = comCarteiras() && !filtro.ativo;
  const btnNovo = `<button type="button" class="btn btn-primary" data-acao="novo-cliente">${icon('plus')}<span>Novo cliente</span></button>`;
  if (!d.clientes.length) {
    return {
      titulo: 'Clientes',
      html: `<header class="page-head"><h1>Clientes</h1></header>${chipsCarteira(query)}${vazio({ ic: 'users', titulo: filtro.ativo ? `Nenhum cliente na carteira de ${filtro.nome}` : 'Nenhum cliente ainda', texto: sessao.ehFuncionario() ? 'Os clientes que você cadastrar ficam na sua carteira.' : 'Cadastre quem pega dinheiro emprestado com você.', acoes: btnNovo })}`,
    };
  }
  const linhas = [...d.clientes]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .map((c) => {
      const r = resumoCliente(d, c.id, hoje);
      const sub = r.ativos ? `${plural(r.ativos, 'empréstimo ativo', 'empréstimos ativos')} · deve ${money(r.saldo)}` : (r.total ? 'Sem empréstimos ativos' : 'Nenhum empréstimo');
      return `
        <li class="row" data-busca="${esc(normalize(c.nome + ' ' + c.tel + ' ' + c.cpf))}">
          <a class="row-main" href="#/clientes/${esc(c.id)}">
            ${avatar(c.nome)}
            <span class="row-text"><strong>${esc(c.nome)}</strong><small>${esc(fmtPhone(c.tel) || 'Sem telefone')} · ${sub}${mostrarCarteira ? ` · <span class="tag-carteira">${esc(sessao.nomeCarteira(c.carteira))}</span>` : ''}</small></span>
          </a>
          <span class="row-actions">${r.atrasado ? badge('atrasado') : ''}${icon('right', 'chev')}</span>
        </li>`;
    }).join('');
  return {
    titulo: 'Clientes',
    html: `
      <header class="page-head"><div><h1>Clientes</h1><p class="muted">${plural(d.clientes.length, 'cliente', 'clientes')}${filtro.ativo ? ` na carteira de ${esc(filtro.nome)}` : ''}</p></div>${btnNovo}</header>
      ${chipsCarteira(query)}
      <div class="toolbar"><label class="search">${icon('search')}<input type="search" placeholder="Buscar por nome, telefone ou CPF" data-filtro-lista="clientes" aria-label="Buscar clientes"></label></div>
      <section class="card"><ul class="list" id="lista-clientes">${linhas}</ul><p class="muted pad sem-resultado" hidden>Nenhum cliente encontrado.</p></section>`,
  };
}

/* ---------- Detalhe ---------- */

export function detalhe({ d, hoje, params }) {
  const c = d.clientes.find((x) => x.id === params.id);
  if (!c) return { titulo: 'Cliente', html: vazio({ ic: 'users', titulo: 'Cliente não encontrado', acoes: '<a class="btn btn-secondary" href="#/clientes">Voltar para clientes</a>' }) };
  const r = resumoCliente(d, c.id, hoje);
  const emps = d.emprestimos.filter((e) => e.clienteId === c.id).sort((a, b) => b.data.localeCompare(a.data));
  const info = [
    c.tel && `<div><dt>Telefone</dt><dd>${esc(fmtPhone(c.tel))}</dd></div>`,
    c.cpf && `<div><dt>CPF</dt><dd>${esc(c.cpf)}</dd></div>`,
    c.end && `<div><dt>Endereço</dt><dd>${esc(c.end)}</dd></div>`,
    c.obs && `<div class="span-2"><dt>Observações</dt><dd>${esc(c.obs)}</dd></div>`,
    comCarteiras() && `<div><dt>Carteira</dt><dd>${esc(sessao.nomeCarteira(c.carteira))}</dd></div>`,
  ].filter(Boolean).join('');

  return {
    titulo: c.nome,
    html: `
      <a class="back" href="#/clientes">${icon('left')}<span>Clientes</span></a>
      <header class="page-head">
        <div class="head-with-avatar">${avatar(c.nome)}<div><h1>${esc(c.nome)}</h1><p class="muted">${r.atrasado ? badge('atrasado') : ''} Cliente desde ${esc(c.criadoEm ? c.criadoEm.split('-').reverse().join('/') : '—')}</p></div></div>
        <div class="head-actions">
          ${c.tel ? `<a class="btn btn-whats" href="${esc(linkContato(c))}" target="_blank" rel="noopener">${icon('whatsapp')}<span>WhatsApp</span></a>` : ''}
          <a class="btn btn-primary" href="#/emprestimos/novo?cliente=${esc(c.id)}">${icon('plus')}<span>Novo empréstimo</span></a>
        </div>
      </header>
      <section class="kpis kpis-3">
        <div class="kpi kpi-brand"><span class="kpi-label">Deve hoje</span><strong class="kpi-value">${money(r.saldo)}</strong><span class="kpi-sub">${plural(r.ativos, 'empréstimo ativo', 'empréstimos ativos')}</span></div>
        <div class="kpi kpi-ok"><span class="kpi-label">Já pagou</span><strong class="kpi-value">${money(r.pago)}</strong></div>
        <div class="kpi"><span class="kpi-label">Total emprestado</span><strong class="kpi-value">${money(r.emprestado)}</strong><span class="kpi-sub">${plural(r.total, 'empréstimo', 'empréstimos')}</span></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Dados</h2><button type="button" class="btn btn-sm btn-ghost" data-acao="editar-cliente" data-id="${esc(c.id)}">${icon('edit')}<span>Editar</span></button></div>
        ${info ? `<dl class="info">${info}</dl>` : '<p class="muted pad">Sem telefone, CPF ou endereço cadastrados.</p>'}
      </section>
      <section class="card">
        <div class="card-head"><h2>Empréstimos</h2><span class="count">${emps.length}</span></div>
        ${emps.length ? `<ul class="list">${emps.map((e) => linhaEmprestimo(d, e, hoje, { mostrarCliente: false })).join('')}</ul>` : '<p class="muted pad">Nenhum empréstimo para este cliente.</p>'}
      </section>
      <div class="danger-zone">
        <button type="button" class="btn btn-ghost btn-danger-text" data-acao="excluir-cliente" data-id="${esc(c.id)}" ${emps.length ? 'disabled title="Exclua os empréstimos do cliente antes"' : ''}>${icon('trash')}<span>Excluir cliente</span></button>
        ${emps.length ? '<small class="muted">Para excluir, apague antes os empréstimos deste cliente.</small>' : ''}
      </div>`,
  };
}

/* ---------- Formulário (modal) ---------- */

let depoisDeSalvar = null;

export function abrirFormCliente(c = null, callback = null) {
  depoisDeSalvar = callback;
  abrirModal({
    titulo: c ? 'Editar cliente' : 'Novo cliente',
    corpo: `
      <form data-form="cliente" id="form-cliente" novalidate>
        <input type="hidden" name="id" value="${esc(c?.id || '')}">
        ${campo({ name: 'nome', label: 'Nome completo', value: c?.nome, attrs: 'required autocomplete="off" autofocus' })}
        <div class="grid-2">
          ${campo({ name: 'tel', label: 'Telefone (WhatsApp)', value: c?.tel, type: 'tel', attrs: 'inputmode="tel" placeholder="(11) 98765-4321"' })}
          ${campo({ name: 'cpf', label: 'CPF', value: c?.cpf, attrs: 'inputmode="numeric"' })}
        </div>
        ${campo({ name: 'end', label: 'Endereço', value: c?.end })}
        ${campo({ name: 'obs', label: 'Observações', value: c?.obs, type: 'textarea' })}
        ${comCarteiras() ? campo({
          name: 'carteira',
          label: 'Carteira (quem cuida deste cliente)',
          value: c?.carteira ?? '',
          opcoes: [['', 'Você'], ...sessao.funcionarios().filter((f) => f.ativo || f.id === c?.carteira).map((f) => [String(f.id), f.nome])],
          ajuda: 'O funcionário vê e cobra só os clientes da carteira dele. Os empréstimos do cliente vão junto.',
        }) : ''}
      </form>`,
    rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
             <button type="submit" form="form-cliente" class="btn btn-primary">${icon('check')}<span>Salvar</span></button>`,
  });
}

export const forms = {
  cliente(form, ctx) {
    const v = lerForm(form);
    const erros = {};
    if (!v.nome.trim()) erros.nome = 'Informe o nome.';
    const tel = v.tel.replace(/\D/g, '');
    if (tel && tel.length < 10) erros.tel = 'Use DDD + número.';
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    const cb = depoisDeSalvar;
    depoisDeSalvar = null;
    const id = store.salvarCliente(v);
    fecharModal();
    toast(v.id ? 'Cliente atualizado.' : 'Cliente cadastrado.');
    if (cb) cb(id);
    else if (!v.id) ctx.ir(`#/clientes/${id}`);
  },
};

export const acoes = {
  'novo-cliente'() {
    abrirFormCliente();
  },
  'editar-cliente'({ id }) {
    abrirFormCliente(store.get().clientes.find((c) => c.id === id));
  },
  async 'excluir-cliente'({ id }, el, ctx) {
    const c = store.get().clientes.find((x) => x.id === id);
    if (!c) return;
    const ok = await confirmar({ titulo: 'Excluir cliente', texto: `Excluir ${c.nome}? Essa ação não pode ser desfeita.`, ok: 'Excluir', perigo: true });
    if (!ok) return;
    if (store.excluirCliente(id)) {
      toast('Cliente excluído.');
      ctx.ir('#/clientes');
    } else {
      toast('Esse cliente tem empréstimos. Exclua os empréstimos antes.', { tipo: 'erro' });
    }
  },
};
