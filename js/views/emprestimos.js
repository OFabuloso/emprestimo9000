import * as store from '../store.js';
import {
  PERIODOS, MODELOS, montarEmprestimo, resumoEmprestimo, primeiroVencimentoPadrao, alocarPagamento,
} from '../calc.js';
import {
  money, esc, fmtDate, fmtDateShort, parseMoney, parseDecimal, moneyInput, decimalInput, normalize, plural, relDays, isISODate,
} from '../format.js';
import {
  icon, avatar, badge, progresso, vazio, campo, lerForm, mostrarErros, abrirModal, fecharModal, toast, confirmar,
} from '../ui.js';
import { linkCobranca, linkRecibo } from '../mensagens.js';
import { abrirFormCliente } from './clientes.js';

const nomePeriodo = (p) => PERIODOS[p]?.unidade || p;
const taxaTexto = (e) => `${decimalInput(e.taxa)}% ao ${nomePeriodo(e.periodo)}`;

/* ---------- Linha reaproveitada em várias telas ---------- */

export function linhaEmprestimo(d, emp, hoje, { mostrarCliente = true } = {}) {
  const r = resumoEmprestimo(emp, d.pagamentos, hoje);
  const cliente = d.clientes.find((c) => c.id === emp.clienteId);
  const titulo = mostrarCliente ? esc(cliente?.nome || 'Cliente removido') : `${money(emp.valor)} em ${fmtDate(emp.data)}`;
  const sub = mostrarCliente
    ? `#${emp.n} · ${money(emp.valor)} · ${taxaTexto(emp)}`
    : `#${emp.n} · ${taxaTexto(emp)} · ${MODELOS[emp.modelo]?.nome || ''}`;
  const proxima = r.proxima ? `Próx.: ${fmtDateShort(r.proxima.venc)}` : '';
  return `
    <li class="row" data-busca="${esc(normalize((cliente?.nome || '') + ' ' + emp.n))}" data-status="${r.status}">
      <a class="row-main" href="#/emprestimos/${esc(emp.id)}">
        ${mostrarCliente ? avatar(cliente?.nome) : `<span class="avatar avatar-num">#${emp.n}</span>`}
        <span class="row-text"><strong>${titulo}</strong><small>${sub}</small>
          <span class="row-progress">${progresso(r.pagas, emp.parcelas.length)}<small>${r.pagas}/${emp.parcelas.length} pagas${proxima ? ' · ' + proxima : ''}</small></span>
        </span>
      </a>
      <span class="row-amount"><strong>${money(r.saldo)}</strong><small>${r.status === 'quitado' ? 'quitado' : 'em aberto'}</small></span>
      <span class="row-actions">${badge(r.status)}</span>
    </li>`;
}

/* ---------- Lista ---------- */

const FILTROS = [
  ['ativos', 'Ativos'],
  ['atrasado', 'Em atraso'],
  ['quitado', 'Quitados'],
  ['todos', 'Todos'],
];
let filtroAtual = 'ativos';

function passaFiltro(status) {
  if (filtroAtual === 'todos') return true;
  if (filtroAtual === 'ativos') return status !== 'quitado';
  return status === filtroAtual;
}

export function lista({ d, hoje }) {
  const btnNovo = `<a class="btn btn-primary" href="#/emprestimos/novo">${icon('plus')}<span>Novo empréstimo</span></a>`;
  if (!d.emprestimos.length) {
    return {
      titulo: 'Empréstimos',
      html: `<header class="page-head"><h1>Empréstimos</h1></header>${vazio({ ic: 'money', titulo: 'Nenhum empréstimo ainda', texto: 'Lance o primeiro e o app calcula as parcelas.', acoes: btnNovo })}`,
    };
  }
  const todos = [...d.emprestimos].sort((a, b) => b.data.localeCompare(a.data) || b.n - a.n);
  const comStatus = todos.map((e) => ({ e, s: resumoEmprestimo(e, d.pagamentos, hoje).status }));
  const conta = (f) => comStatus.filter(({ s }) => (f === 'todos' ? true : f === 'ativos' ? s !== 'quitado' : s === f)).length;
  const visiveis = comStatus.filter(({ s }) => passaFiltro(s));
  return {
    titulo: 'Empréstimos',
    html: `
      <header class="page-head"><div><h1>Empréstimos</h1><p class="muted">${plural(d.emprestimos.length, 'empréstimo', 'empréstimos')}</p></div>${btnNovo}</header>
      <div class="toolbar">
        <div class="chips" role="tablist" aria-label="Filtrar">
          ${FILTROS.map(([k, t]) => `<button type="button" role="tab" class="chip${k === filtroAtual ? ' active' : ''}" aria-selected="${k === filtroAtual}" data-acao="filtro-emprestimos" data-filtro="${k}">${t} <span>${conta(k)}</span></button>`).join('')}
        </div>
        <label class="search">${icon('search')}<input type="search" placeholder="Buscar por cliente ou número" data-filtro-lista="emprestimos" aria-label="Buscar empréstimos"></label>
      </div>
      <section class="card">
        ${visiveis.length ? `<ul class="list">${visiveis.map(({ e }) => linhaEmprestimo(d, e, hoje)).join('')}</ul>` : '<p class="muted pad">Nenhum empréstimo neste filtro.</p>'}
        <p class="muted pad sem-resultado" hidden>Nada encontrado.</p>
      </section>`,
  };
}

/* ---------- Formulário: novo / editar ---------- */

export function formulario({ d, hoje, params, query }) {
  const editando = params.id ? d.emprestimos.find((e) => e.id === params.id) : null;
  if (params.id && !editando) return naoEncontrado();
  if (editando && d.pagamentos.some((p) => p.emprestimoId === editando.id)) {
    return {
      titulo: 'Editar empréstimo',
      html: `<a class="back" href="#/emprestimos/${esc(editando.id)}">${icon('left')}<span>Voltar</span></a>
        ${vazio({ ic: 'alert', titulo: 'Este empréstimo já tem pagamentos', texto: 'Para não bagunçar o histórico, só dá para editar empréstimos sem pagamentos. Exclua os pagamentos antes, se precisar mudar valores ou datas.' })}`,
    };
  }
  if (!d.clientes.length) {
    return {
      titulo: 'Novo empréstimo',
      html: `<header class="page-head"><h1>Novo empréstimo</h1></header>${vazio({ ic: 'users', titulo: 'Cadastre um cliente primeiro', texto: 'Todo empréstimo pertence a um cliente.', acoes: `<button type="button" class="btn btn-primary" data-acao="novo-cliente-no-form">${icon('plus')}<span>Cadastrar cliente</span></button>` })}`,
    };
  }

  const e = editando || {
    clienteId: query.cliente || '',
    valor: NaN,
    taxa: NaN,
    n: 1,
    periodo: 'mensal',
    modelo: 'simples',
    data: hoje,
    pularDomingo: true,
    multaPct: d.config.multaPct,
    moraDiaPct: d.config.moraDiaPct,
    obs: '',
  };
  const venc1 = editando ? editando.parcelas[0].venc : primeiroVencimentoPadrao(e.data, e.periodo);
  const clientes = [...d.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const opcoesCliente = [['', 'Escolha o cliente'], ...clientes.map((c) => [c.id, c.nome])];

  return {
    titulo: editando ? `Editar empréstimo #${editando.n}` : 'Novo empréstimo',
    estatico: true,
    html: `
      <a class="back" href="${editando ? `#/emprestimos/${esc(editando.id)}` : '#/emprestimos'}">${icon('left')}<span>${editando ? 'Voltar' : 'Empréstimos'}</span></a>
      <header class="page-head"><h1>${editando ? `Editar empréstimo #${editando.n}` : 'Novo empréstimo'}</h1></header>
      <div class="form-layout">
        <form class="card form-card" data-form="emprestimo" id="form-emprestimo" novalidate>
          <input type="hidden" name="id" value="${esc(editando?.id || '')}">
          <div class="field-with-action">
            ${campo({ name: 'clienteId', label: 'Cliente', value: e.clienteId, opcoes: opcoesCliente, attrs: 'required' })}
            <button type="button" class="btn btn-ghost btn-sm" data-acao="novo-cliente-no-form">${icon('plus')}<span>Novo cliente</span></button>
          </div>
          <div class="grid-2">
            ${campo({ name: 'valor', label: 'Valor emprestado', value: moneyInput(e.valor), prefixo: 'R$', attrs: 'inputmode="decimal" placeholder="1.000,00" required autocomplete="off"' })}
            ${campo({ name: 'data', label: 'Data do empréstimo', value: e.data, type: 'date', attrs: 'required' })}
          </div>
          <div class="grid-2">
            ${campo({ name: 'periodo', label: 'Parcelas', value: e.periodo, opcoes: Object.entries(PERIODOS).map(([k, v]) => [k, v.nome]) })}
            ${campo({ name: 'n', label: 'Quantidade de parcelas', value: editando ? editando.parcelas.length : e.n, type: 'number', attrs: 'min="1" max="360" step="1" inputmode="numeric" required' })}
          </div>
          <div class="grid-2">
            ${campo({ name: 'taxa', label: 'Juros por período', value: decimalInput(e.taxa), sufixo: '%', attrs: 'inputmode="decimal" placeholder="10" required autocomplete="off"', ajuda: 'Ex.: 10 = 10% ao mês nas parcelas mensais.' })}
            ${campo({ name: 'modelo', label: 'Cálculo dos juros', value: e.modelo, opcoes: Object.entries(MODELOS).map(([k, v]) => [k, v.nome]) })}
          </div>
          <div class="grid-2">
            ${campo({ name: 'venc1', label: '1º vencimento', value: venc1, type: 'date', attrs: `required data-manual="${editando ? '1' : ''}"` })}
            <div class="field field-check" data-campo="pularDomingo"><label class="check"><input type="checkbox" name="pularDomingo" ${e.pularDomingo ? 'checked' : ''}><span>Pular domingos nas parcelas diárias</span></label></div>
          </div>
          <details class="mais">
            <summary>Multa por atraso e observações</summary>
            <div class="grid-2">
              ${campo({ name: 'multaPct', label: 'Multa por atraso', value: decimalInput(e.multaPct), sufixo: '%', attrs: 'inputmode="decimal"', ajuda: 'Cobrada uma vez sobre a parcela atrasada.' })}
              ${campo({ name: 'moraDiaPct', label: 'Juros de atraso por dia', value: decimalInput(e.moraDiaPct), sufixo: '% ao dia', attrs: 'inputmode="decimal"' })}
            </div>
            ${campo({ name: 'obs', label: 'Observações', value: e.obs, type: 'textarea' })}
          </details>
          <div class="form-actions">
            <a class="btn btn-secondary" href="${editando ? `#/emprestimos/${esc(editando.id)}` : '#/emprestimos'}">Cancelar</a>
            <button type="submit" class="btn btn-primary">${icon('check')}<span>${editando ? 'Salvar alterações' : 'Criar empréstimo'}</span></button>
          </div>
        </form>
        <aside class="card preview" id="preview" aria-live="polite"></aside>
      </div>`,
    montar(root) {
      const form = root.querySelector('#form-emprestimo');
      const venc = form.elements.venc1;
      const atualizar = (ev) => {
        const nome = ev?.target?.name;
        if (nome === 'venc1') venc.dataset.manual = '1';
        // recalcula o 1º vencimento enquanto a pessoa não escolher um manualmente
        if ((nome === 'data' || nome === 'periodo') && !venc.dataset.manual && isISODate(form.elements.data.value)) {
          venc.value = primeiroVencimentoPadrao(form.elements.data.value, form.elements.periodo.value);
        }
        // a opção de pular domingo só faz sentido nas parcelas diárias
        form.querySelector('[data-campo="pularDomingo"]').hidden = form.elements.periodo.value !== 'diario';
        root.querySelector('#preview').innerHTML = previa(lerDoForm(form));
      };
      form.addEventListener('input', atualizar);
      form.addEventListener('change', atualizar);
      atualizar();
    },
  };
}

function lerDoForm(form) {
  const v = lerForm(form);
  return {
    ...v,
    valor: parseMoney(v.valor),
    taxa: parseDecimal(v.taxa),
    n: Number(v.n),
    multaPct: parseDecimal(v.multaPct) || 0,
    moraDiaPct: parseDecimal(v.moraDiaPct) || 0,
  };
}

function previa(v) {
  const { emprestimo, erros } = montarEmprestimo({ ...v, clienteId: v.clienteId || 'x' });
  if (erros) {
    return `<h2>Resumo</h2><p class="muted">Preencha valor, juros e parcelas para ver o cálculo.</p>`;
  }
  const total = emprestimo.parcelas.reduce((t, p) => t + p.valor, 0);
  const iguais = emprestimo.parcelas.every((p) => p.valor === emprestimo.parcelas[0].valor);
  const ps = emprestimo.parcelas;
  const mostrar = ps.length <= 6 ? ps : [...ps.slice(0, 3), null, ps.at(-1)];
  return `
    <h2>Resumo</h2>
    <div class="preview-big"><span>${ps.length}x de</span><strong>${money(ps[0].valor)}</strong>${iguais ? '' : '<small>(centavos ajustados nas primeiras)</small>'}</div>
    <dl class="preview-dl">
      <div><dt>Emprestado</dt><dd>${money(emprestimo.valor)}</dd></div>
      <div><dt>Juros</dt><dd>${money(total - emprestimo.valor)}</dd></div>
      <div class="total"><dt>Total a receber</dt><dd>${money(total)}</dd></div>
    </dl>
    <p class="help">${esc(MODELOS[emprestimo.modelo].ajuda)}</p>
    <h3>Vencimentos</h3>
    <ol class="venc-list">
      ${mostrar.map((p) => (p ? `<li><span>${p.n}ª</span><span>${fmtDate(p.venc)}</span><strong>${money(p.valor)}</strong></li>` : '<li class="gap">…</li>')).join('')}
    </ol>`;
}

/* ---------- Detalhe ---------- */

function naoEncontrado() {
  return { titulo: 'Empréstimo', html: vazio({ ic: 'money', titulo: 'Empréstimo não encontrado', acoes: '<a class="btn btn-secondary" href="#/emprestimos">Ver empréstimos</a>' }) };
}

export function detalhe({ d, hoje, params }) {
  const emp = d.emprestimos.find((e) => e.id === params.id);
  if (!emp) return naoEncontrado();
  const cliente = d.clientes.find((c) => c.id === emp.clienteId);
  const r = resumoEmprestimo(emp, d.pagamentos, hoje);
  const pags = d.pagamentos.filter((p) => p.emprestimoId === emp.id).sort((a, b) => b.data.localeCompare(a.data));
  const cobrarParcela = r.atrasadas[0] || (r.proxima && r.proxima.status !== 'paga' ? r.proxima : null);

  // saldo depois de cada pagamento, para o recibo
  const saldoApos = new Map();
  let acumulado = 0;
  for (const p of [...pags].reverse()) {
    acumulado += p.valor;
    saldoApos.set(p.id, r.total - acumulado);
  }

  const linhasParcelas = r.parcelas.map((p) => `
    <tr class="st-${p.status}">
      <td data-label="Parcela">${p.n}/${emp.parcelas.length}</td>
      <td data-label="Vencimento">${fmtDate(p.venc)}${p.status === 'atrasada' ? `<small class="t-danger">${p.encargos.dias} dia(s) de atraso</small>` : ''}</td>
      <td data-label="Valor" class="num">${money(p.valor)}</td>
      <td data-label="Pago" class="num">${p.pago ? money(p.pago) : '—'}</td>
      <td data-label="A pagar" class="num">${p.saldo ? `<strong>${money(p.devido)}</strong>${p.encargos.total ? `<small>inclui ${money(p.encargos.total)} de atraso</small>` : ''}` : '—'}</td>
      <td data-label="Situação">${badge(p.status)}</td>
      <td class="td-actions">${p.saldo ? `<a class="btn-icon btn-icon-whats" href="${esc(linkCobranca(d, cliente, emp, p))}" target="_blank" rel="noopener" title="Enviar no WhatsApp" aria-label="Enviar parcela ${p.n} no WhatsApp">${icon('whatsapp')}</a><button type="button" class="btn btn-sm btn-secondary" data-acao="receber" data-emp="${esc(emp.id)}" data-parcela="${p.n}">Receber</button>` : ''}</td>
    </tr>`).join('');

  const linhasPags = pags.map((p) => `
    <li class="row">
      <span class="row-main">
        <span class="avatar avatar-ok">${icon('check')}</span>
        <span class="row-text"><strong>${money(p.valor + (p.multa || 0))}</strong>
        <small>${fmtDate(p.data)} · ${esc(p.forma || '')} · ${p.alocacao?.length ? `parcela${p.alocacao.length > 1 ? 's' : ''} ${p.alocacao.map((a) => a.n).join(', ')}` : ''}${p.multa ? ` · ${money(p.multa)} de multa/juros` : ''}${p.obs ? ` · ${esc(p.obs)}` : ''}</small></span>
      </span>
      <span class="row-actions">
        <a class="btn-icon btn-icon-whats" href="${esc(linkRecibo(d, cliente, emp, p, saldoApos.get(p.id)))}" target="_blank" rel="noopener" title="Enviar recibo no WhatsApp" aria-label="Enviar recibo no WhatsApp">${icon('whatsapp')}</a>
        <button type="button" class="btn-icon" data-acao="excluir-pagamento" data-id="${esc(p.id)}" title="Excluir pagamento" aria-label="Excluir pagamento">${icon('trash')}</button>
      </span>
    </li>`).join('');

  return {
    titulo: `Empréstimo #${emp.n}`,
    html: `
      <a class="back" href="#/emprestimos">${icon('left')}<span>Empréstimos</span></a>
      <header class="page-head">
        <div class="head-with-avatar">${avatar(cliente?.nome)}<div>
          <h1>${cliente ? `<a href="#/clientes/${esc(cliente.id)}">${esc(cliente.nome)}</a>` : 'Cliente removido'}</h1>
          <p class="muted">Empréstimo #${emp.n} · ${money(emp.valor)} em ${fmtDate(emp.data)} · ${badge(r.status)}</p>
        </div></div>
        <div class="head-actions">
          ${cobrarParcela && cliente ? `<a class="btn btn-whats" href="${esc(linkCobranca(d, cliente, emp, cobrarParcela))}" target="_blank" rel="noopener">${icon('whatsapp')}<span>${cobrarParcela.status === 'atrasada' ? 'Cobrar' : 'Lembrar'}</span></a>` : ''}
          ${r.saldo ? `<button type="button" class="btn btn-primary" data-acao="receber" data-emp="${esc(emp.id)}">${icon('check')}<span>Registrar pagamento</span></button>` : ''}
        </div>
      </header>
      <section class="kpis">
        <div class="kpi kpi-brand"><span class="kpi-label">Falta receber</span><strong class="kpi-value">${money(r.saldo)}</strong><span class="kpi-sub">${r.pagas}/${emp.parcelas.length} parcelas pagas</span></div>
        <div class="kpi ${r.atrasadas.length ? 'kpi-danger' : ''}"><span class="kpi-label">Em atraso</span><strong class="kpi-value">${money(r.atrasadas.reduce((t, p) => t + p.devido, 0))}</strong><span class="kpi-sub">${r.atrasadas.length ? plural(r.atrasadas.length, 'parcela', 'parcelas') : 'nada atrasado'}</span></div>
        <div class="kpi"><span class="kpi-label">Já recebido</span><strong class="kpi-value">${money(r.pago + r.encargosPagos)}</strong>${r.encargosPagos ? `<span class="kpi-sub">inclui ${money(r.encargosPagos)} de multa/juros</span>` : ''}</div>
        <div class="kpi"><span class="kpi-label">Total com juros</span><strong class="kpi-value">${money(r.total)}</strong><span class="kpi-sub">${money(r.juros)} de juros</span></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Condições</h2>${pags.length ? '' : `<a class="btn btn-sm btn-ghost" href="#/emprestimos/${esc(emp.id)}/editar">${icon('edit')}<span>Editar</span></a>`}</div>
        <dl class="info">
          <div><dt>Juros</dt><dd>${taxaTexto(emp)} · ${esc(MODELOS[emp.modelo]?.nome || '')}</dd></div>
          <div><dt>Parcelas</dt><dd>${emp.parcelas.length} · ${esc(PERIODOS[emp.periodo]?.nome || '')}${emp.periodo === 'diario' && emp.pularDomingo ? ' (sem domingos)' : ''}</dd></div>
          <div><dt>Atraso</dt><dd>${decimalInput(emp.multaPct)}% de multa + ${decimalInput(emp.moraDiaPct)}% ao dia</dd></div>
          ${r.proxima ? `<div><dt>Próximo vencimento</dt><dd>${fmtDate(r.proxima.venc)} (${relDays(r.proxima.venc, hoje)})</dd></div>` : ''}
          ${emp.obs ? `<div class="span-2"><dt>Observações</dt><dd>${esc(emp.obs)}</dd></div>` : ''}
        </dl>
      </section>
      <section class="card">
        <div class="card-head"><h2>Parcelas</h2>${progresso(r.pagas, emp.parcelas.length)}</div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Parcela</th><th>Vencimento</th><th class="num">Valor</th><th class="num">Pago</th><th class="num">A pagar</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
          <tbody>${linhasParcelas}</tbody>
        </table></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Pagamentos</h2><span class="count">${pags.length}</span></div>
        ${pags.length ? `<ul class="list">${linhasPags}</ul>` : '<p class="muted pad">Nenhum pagamento registrado.</p>'}
      </section>
      <div class="danger-zone">
        <button type="button" class="btn btn-ghost btn-danger-text" data-acao="excluir-emprestimo" data-id="${esc(emp.id)}">${icon('trash')}<span>Excluir empréstimo</span></button>
      </div>`,
  };
}

/* ---------- Registrar pagamento (modal) ---------- */

const FORMAS = ['Pix', 'Dinheiro', 'Transferência', 'Cartão', 'Outro'];

export function abrirPagamento(empId, parcelaN, hoje) {
  const d = store.get();
  const emp = d.emprestimos.find((e) => e.id === empId);
  if (!emp) return;
  const cliente = d.clientes.find((c) => c.id === emp.clienteId);
  const r = resumoEmprestimo(emp, d.pagamentos, hoje);
  const alvo = (parcelaN && r.parcelas.find((p) => p.n === Number(parcelaN) && p.saldo > 0)) || r.proxima;
  if (!alvo) return toast('Este empréstimo já está quitado.');
  // valor padrão: tudo que está aberto até a parcela escolhida (inclusive)
  const ate = r.parcelas.filter((p) => p.saldo > 0 && p.n <= alvo.n);
  const valorPadrao = ate.reduce((t, p) => t + p.saldo, 0);
  const encargosPadrao = ate.reduce((t, p) => t + p.encargos.total, 0);

  abrirModal({
    titulo: 'Registrar pagamento',
    corpo: `
      <p class="muted">${esc(cliente?.nome || '')} · Empréstimo #${emp.n} · falta ${money(r.saldo)}</p>
      <form data-form="pagamento" id="form-pagamento" novalidate>
        <input type="hidden" name="emprestimoId" value="${esc(emp.id)}">
        <div class="grid-2">
          ${campo({ name: 'valor', label: 'Valor das parcelas', value: moneyInput(valorPadrao), prefixo: 'R$', attrs: 'inputmode="decimal" required autocomplete="off" autofocus' })}
          ${campo({ name: 'multa', label: 'Multa e juros de atraso', value: moneyInput(encargosPadrao), prefixo: 'R$', attrs: 'inputmode="decimal" autocomplete="off"', ajuda: encargosPadrao ? 'Calculado pelo atraso. Pode mudar ou zerar.' : '' })}
        </div>
        <div class="quick">
          <button type="button" class="chip" data-preencher="${valorPadrao}">Até a parcela ${alvo.n}: ${money(valorPadrao)}</button>
          ${r.saldo !== valorPadrao ? `<button type="button" class="chip" data-preencher="${r.saldo}">Quitar tudo: ${money(r.saldo)}</button>` : ''}
        </div>
        <div class="grid-2">
          ${campo({ name: 'data', label: 'Data do pagamento', value: hoje, type: 'date', attrs: 'required' })}
          ${campo({ name: 'forma', label: 'Forma', value: 'Pix', opcoes: FORMAS.map((f) => [f, f]) })}
        </div>
        ${campo({ name: 'obs', label: 'Observação', value: '', attrs: 'autocomplete="off"' })}
        <div class="alocacao" id="alocacao" aria-live="polite"></div>
      </form>`,
    rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
             <button type="submit" form="form-pagamento" class="btn btn-primary">${icon('check')}<span>Confirmar pagamento</span></button>`,
  });

  const form = document.getElementById('form-pagamento');
  const mostrar = () => {
    const valor = parseMoney(form.elements.valor.value);
    const box = form.querySelector('#alocacao');
    if (!Number.isFinite(valor) || valor <= 0) { box.innerHTML = ''; return; }
    const { alocacao, sobra } = alocarPagamento(emp, store.get().pagamentos, valor, hoje);
    const partes = alocacao.map((a) => {
      const p = r.parcelas.find((x) => x.n === a.n);
      return a.valor === p.saldo ? `quita a parcela ${a.n}` : `abate ${money(a.valor)} da parcela ${a.n}`;
    });
    box.innerHTML = sobra > 0
      ? `<p class="t-danger">${icon('alert')} O valor passa ${money(sobra)} do que falta. Use no máximo ${money(r.saldo)}.</p>`
      : `<p>${icon('check')} Este pagamento ${partes.join(', ')}.</p>`;
  };
  form.addEventListener('input', mostrar);
  form.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-preencher]');
    if (!b) return;
    form.elements.valor.value = moneyInput(Number(b.dataset.preencher));
    mostrar();
  });
  mostrar();
}

/* ---------- Ações e formulários ---------- */

export const forms = {
  emprestimo(form, ctx) {
    const v = lerDoForm(form);
    const { emprestimo, erros } = montarEmprestimo(v);
    if (erros) return mostrarErros(form, erros);
    mostrarErros(form, {});
    const id = store.salvarEmprestimo(emprestimo, v.id || null);
    toast(v.id ? 'Empréstimo atualizado.' : 'Empréstimo criado.');
    ctx.ir(`#/emprestimos/${id}`);
  },
  pagamento(form, ctx) {
    const v = lerForm(form);
    const d = store.get();
    const emp = d.emprestimos.find((e) => e.id === v.emprestimoId);
    const valor = parseMoney(v.valor);
    const multa = v.multa.trim() ? parseMoney(v.multa) : 0;
    const erros = {};
    if (!Number.isFinite(valor) || valor <= 0) erros.valor = 'Informe o valor pago.';
    if (!Number.isFinite(multa) || multa < 0) erros.multa = 'Valor inválido.';
    if (!isISODate(v.data)) erros.data = 'Informe a data.';
    let aloc;
    if (!erros.valor) {
      aloc = alocarPagamento(emp, d.pagamentos, valor, ctx.hoje);
      if (aloc.sobra > 0) erros.valor = 'O valor é maior do que falta pagar.';
    }
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    const pagamento = { emprestimoId: emp.id, data: v.data, valor, multa, forma: v.forma, obs: v.obs.trim(), alocacao: aloc.alocacao };
    store.registrarPagamento(pagamento);
    fecharModal();
    const r = resumoEmprestimo(emp, store.get().pagamentos, ctx.hoje);
    const cliente = d.clientes.find((c) => c.id === emp.clienteId);
    toast(r.status === 'quitado' ? 'Pagamento registrado. Empréstimo quitado!' : 'Pagamento registrado.', {
      link: cliente ? { texto: 'Enviar recibo', href: linkRecibo(store.get(), cliente, emp, pagamento, r.saldo) } : null,
      ms: 8000,
    });
  },
};

export const acoes = {
  receber({ emp, parcela }, el, ctx) {
    abrirPagamento(emp, parcela, ctx.hoje);
  },
  'filtro-emprestimos'({ filtro }, el, ctx) {
    filtroAtual = filtro;
    ctx.render();
  },
  'novo-cliente-no-form'(dados, el, ctx) {
    abrirFormCliente(null, (id) => {
      const sel = document.querySelector('#form-emprestimo select[name="clienteId"]');
      if (!sel) return ctx.render();
      const c = store.get().clientes.find((x) => x.id === id);
      sel.add(new Option(c.nome, c.id, true, true));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
  },
  async 'excluir-emprestimo'({ id }, el, ctx) {
    const emp = store.get().emprestimos.find((e) => e.id === id);
    if (!emp) return;
    const n = store.get().pagamentos.filter((p) => p.emprestimoId === id).length;
    const ok = await confirmar({
      titulo: 'Excluir empréstimo',
      texto: `Excluir o empréstimo #${emp.n}${n ? ` e os ${n} pagamento(s) registrados` : ''}? Essa ação não pode ser desfeita.`,
      ok: 'Excluir',
      perigo: true,
    });
    if (!ok) return;
    store.excluirEmprestimo(id);
    toast('Empréstimo excluído.');
    ctx.ir('#/emprestimos');
  },
  async 'excluir-pagamento'({ id }) {
    const p = store.get().pagamentos.find((x) => x.id === id);
    if (!p) return;
    const ok = await confirmar({ titulo: 'Excluir pagamento', texto: `Excluir o pagamento de ${money(p.valor + (p.multa || 0))} em ${fmtDate(p.data)}? As parcelas voltam a ficar em aberto.`, ok: 'Excluir', perigo: true });
    if (!ok) return;
    store.excluirPagamento(id);
    toast('Pagamento excluído.');
  },
};
