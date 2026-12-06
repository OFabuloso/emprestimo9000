import * as store from '../store.js';
import {
  PERIODOS, MODELOS, TIPOS, ATRASO, montarEmprestimo, resumoEmprestimo, alocarPagamento,
  valorParaQuitar, gerarVencimentos, taxaTexto, modeloDe, rotuloParcela, ehSoJuros,
} from '../calc.js';
import {
  money, esc, fmtDate, fmtDateShort, parseMoney, parseDecimal, moneyInput, decimalInput, normalize, plural, relDays, isISODate,
} from '../format.js';
import {
  icon, avatar, badge, progresso, vazio, campo, segmentado, lerForm, mostrarErros, abrirModal, fecharModal, toast, confirmar,
} from '../ui.js';
import { linkCobranca, linkRecibo } from '../mensagens.js';
import { abrirFormCliente } from './clientes.js';

const porPeriodo = (p) => `por ${PERIODOS[p]?.unidade || p}`;

export function atrasoTexto(e) {
  if (e.atraso) {
    if (!e.atraso.valor) return 'Sem multa por atraso';
    return e.atraso.tipo === 'fixo'
      ? `${money(e.atraso.valor)} por dia em cada parcela vencida`
      : `${decimalInput(e.atraso.valor)}% ao dia, composto, sobre cada parcela vencida`;
  }
  return `${decimalInput(e.multaPct || 0)}% de multa + ${decimalInput(e.moraDiaPct || 0)}% ao dia`;
}

const ATRASO_CAMPO = {
  pct: { sufixo: '% ao dia', ajuda: 'Composta, sobre cada parcela vencida.', placeholder: '0,1' },
  fixo: { sufixo: 'R$ por dia', ajuda: 'Cobrada por dia em cada parcela vencida.', placeholder: '5,00' },
};

/* ---------- Linha reaproveitada em várias telas ---------- */

export function linhaEmprestimo(d, emp, hoje, { mostrarCliente = true } = {}) {
  const r = resumoEmprestimo(emp, d.pagamentos, hoje);
  const cliente = d.clientes.find((c) => c.id === emp.clienteId);
  const titulo = mostrarCliente ? esc(cliente?.nome || 'Cliente removido') : `${money(emp.valor)} em ${fmtDate(emp.data)}`;
  const comoCobra = r.sojuros ? 'Só juros' : MODELOS[modeloDe(emp.modelo)]?.nome || '';
  const sub = mostrarCliente
    ? `#${emp.n} · ${money(emp.valor)} · ${taxaTexto(emp)}${r.sojuros ? ' · só juros' : ''}`
    : `#${emp.n} · ${taxaTexto(emp)} · ${comoCobra}`;
  const proxima = r.proxima ? ` · Próx.: ${fmtDateShort(r.proxima.venc)}` : '';
  const andamento = r.sojuros
    ? `<span class="row-progress"><small>${plural(r.pagas, 'período pago', 'períodos pagos')}${proxima}</small></span>`
    : `<span class="row-progress">${progresso(r.pagas, r.parcelas.length)}<small>${r.pagas}/${r.parcelas.length} pagas${proxima}</small></span>`;
  return `
    <li class="row" data-busca="${esc(normalize((cliente?.nome || '') + ' ' + emp.n))}" data-status="${r.status}">
      <a class="row-main" href="#/emprestimos/${esc(emp.id)}">
        ${mostrarCliente ? avatar(cliente?.nome) : `<span class="avatar avatar-num">#${emp.n}</span>`}
        <span class="row-text"><strong>${titulo}</strong><small>${sub}</small>${andamento}</span>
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

function passaFiltro(status, f = filtroAtual) {
  if (f === 'todos') return true;
  if (f === 'ativos') return status !== 'quitado';
  return status === f;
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
  const conta = (f) => comStatus.filter(({ s }) => passaFiltro(s, f)).length;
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

function opcoesClientes(d, termo = '', selecionado = '') {
  const t = normalize(termo.trim());
  const lista = [...d.clientes]
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    .filter((c) => !t || normalize(`${c.nome} ${c.tel} ${c.cpf}`).includes(t) || c.id === selecionado);
  const vazioTxt = t && !lista.length ? 'Nenhum cliente encontrado' : 'Escolha o cliente';
  return `<option value="">${vazioTxt}</option>${lista.map((c) => `<option value="${esc(c.id)}"${c.id === selecionado ? ' selected' : ''}>${esc(c.nome)}</option>`).join('')}`;
}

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

  const e = editando
    ? {
      ...editando,
      tipo: editando.tipo || 'parcelado',
      modelo: modeloDe(editando.modelo) || 'total',
      n: editando.parcelas.length || 1,
      atraso: editando.atraso || { tipo: 'pct', valor: editando.moraDiaPct || 0 },
    }
    : {
      // o Simulador manda os valores pelo endereço (#/emprestimos/novo?valor=...)
      clienteId: query.cliente || '',
      tipo: TIPOS[query.tipo] ? query.tipo : 'parcelado',
      valor: query.valor ? Number(query.valor) : NaN,
      taxa: query.taxa ? Number(query.taxa) : NaN,
      modelo: MODELOS[query.modelo] ? query.modelo : 'total',
      periodo: PERIODOS[query.periodo] ? query.periodo : 'mensal',
      n: Number(query.n) || 1,
      valorParcela: query.valorParcela ? Number(query.valorParcela) : null,
      data: hoje,
      venc1: isISODate(query.venc1) ? query.venc1 : '',
      pularDomingo: true,
      atraso: { tipo: d.config.atrasoTipo || 'pct', valor: d.config.atrasoValor || 0 },
      obs: '',
    };
  const fixo = e.atraso.tipo === 'fixo';
  const voltar = editando ? `#/emprestimos/${esc(editando.id)}` : '#/emprestimos';

  return {
    titulo: editando ? `Editar empréstimo #${editando.n}` : 'Novo empréstimo',
    estatico: true,
    html: `
      <a class="back" href="${voltar}">${icon('left')}<span>${editando ? 'Voltar' : 'Empréstimos'}</span></a>
      <header class="page-head"><h1>${editando ? `Editar empréstimo #${editando.n}` : 'Novo empréstimo'}</h1></header>
      <div class="form-layout">
        <form class="card form-card" data-form="emprestimo" id="form-emprestimo" novalidate>
          <input type="hidden" name="id" value="${esc(editando?.id || '')}">

          <div class="field" data-campo="clienteId">
            <label for="f-clienteId">Cliente</label>
            <label class="search search-block">${icon('search')}<input type="search" id="busca-cliente" placeholder="Buscar cliente" autocomplete="off" aria-label="Buscar cliente"></label>
            <div class="cliente-row">
              <select id="f-clienteId" name="clienteId" required>${opcoesClientes(d, '', e.clienteId)}</select>
              <button type="button" class="btn btn-secondary" data-acao="novo-cliente-no-form">${icon('plus')}<span>Novo</span></button>
            </div>
            <small class="error" aria-live="polite"></small>
          </div>

          ${segmentado({ name: 'tipo', label: 'Tipo de empréstimo', value: e.tipo, opcoes: Object.entries(TIPOS).map(([k, v]) => [k, v.nome]) })}
          <p class="nota" data-so="sojuros">${esc(TIPOS.sojuros.ajuda)}</p>

          <div class="grid-2">
            ${campo({ name: 'data', label: 'Data do empréstimo', value: e.data, type: 'date', attrs: 'required' })}
            ${campo({ name: 'valor', label: 'Valor emprestado', value: moneyInput(e.valor), prefixo: 'R$', attrs: 'inputmode="decimal" placeholder="0,00" required autocomplete="off"' })}
          </div>

          <div class="grid-2">
            ${campo({ name: 'taxa', label: 'Juros', value: decimalInput(e.taxa), sufixo: '%', attrs: 'inputmode="decimal" placeholder="20" required autocomplete="off"', ajuda: 'Você define a taxa. Respeite os limites da lei.' })}
            ${segmentado({ name: 'modelo', label: 'Juros sobre', value: e.modelo, opcoes: Object.entries(MODELOS).map(([k, v]) => [k, v.nome]), attrs: 'data-so="parcelado"' })}
          </div>

          ${segmentado({ name: 'periodo', label: 'Intervalo das parcelas', value: e.periodo, opcoes: Object.entries(PERIODOS).map(([k, v]) => [k, v.nome]) })}
          <div class="field" data-campo="pularDomingo" data-so="diario"><label class="check"><input type="checkbox" name="pularDomingo" ${e.pularDomingo ? 'checked' : ''}><span>Pular domingos</span></label></div>

          <div class="grid-2" data-so="parcelado">
            ${campo({ name: 'n', label: 'Nº de parcelas', value: e.n, type: 'number', attrs: 'min="1" max="360" step="1" inputmode="numeric" required' })}
            ${campo({ name: 'valorParcela', label: 'Valor da parcela (opcional)', value: moneyInput(e.valorParcela), prefixo: 'R$', attrs: 'inputmode="decimal" placeholder="calculado" autocomplete="off"', ajuda: 'Para arredondar (ex.: 184,00). Os juros se ajustam ao total.' })}
          </div>

          ${segmentado({ name: 'atrasoTipo', label: 'Multa por dia de atraso', value: e.atraso.tipo, opcoes: Object.entries(ATRASO).map(([k, v]) => [k, v.nome]) })}
          <div class="grid-2">
            ${campo({ name: 'atrasoValor', label: 'Multa por dia', value: fixo ? moneyInput(e.atraso.valor) : decimalInput(e.atraso.valor), sufixo: ATRASO_CAMPO[e.atraso.tipo].sufixo, attrs: `inputmode="decimal" autocomplete="off" placeholder="${ATRASO_CAMPO[e.atraso.tipo].placeholder}"`, ajuda: ATRASO_CAMPO[e.atraso.tipo].ajuda })}
          </div>

          ${campo({ name: 'venc1', label: '1º vencimento (opcional)', value: e.venc1, type: 'date', ajuda: 'Deixe em branco para vencer um intervalo depois do empréstimo.' })}
          ${campo({ name: 'obs', label: 'Anotação deste empréstimo (opcional)', value: e.obs, type: 'textarea', attrs: 'placeholder="Ex.: pegou para o irmão, João"' })}

          <div class="form-actions">
            <a class="btn btn-secondary" href="${voltar}">Cancelar</a>
            <button type="submit" class="btn btn-primary">${icon('check')}<span>${editando ? 'Salvar alterações' : 'Criar empréstimo'}</span></button>
          </div>
        </form>
        <aside class="card preview" id="preview" aria-live="polite"></aside>
      </div>`,
    montar(root) {
      const form = root.querySelector('#form-emprestimo');
      const busca = root.querySelector('#busca-cliente');
      const sel = form.elements.clienteId;

      busca.addEventListener('input', () => {
        const atual = sel.value;
        sel.innerHTML = opcoesClientes(store.get(), busca.value, atual);
        // um resultado só: já escolhe
        if (sel.options.length === 2 && busca.value.trim()) sel.selectedIndex = 1;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      });

      const atualizar = () => {
        const v = lerDoForm(form);
        const sojuros = v.tipo === 'sojuros';
        root.querySelectorAll('[data-so]').forEach((el) => {
          const so = el.dataset.so;
          el.hidden = so === 'sojuros' ? !sojuros : so === 'parcelado' ? sojuros : so === 'diario' ? v.periodo !== 'diario' : false;
        });
        form.querySelector('[data-campo="valorParcela"]').hidden = v.modelo === 'sac';
        form.querySelector('[data-campo="periodo"] legend').textContent = sojuros ? 'Intervalo dos juros' : 'Intervalo das parcelas';

        const at = ATRASO_CAMPO[v.atrasoTipo] || ATRASO_CAMPO.pct;
        const campoAtraso = form.querySelector('[data-campo="atrasoValor"]');
        campoAtraso.querySelector('.affix').textContent = at.sufixo;
        campoAtraso.querySelector('.help').textContent = at.ajuda;
        form.elements.atrasoValor.placeholder = at.placeholder;

        // mostra no campo opcional quanto daria a parcela calculada
        const calc = montarEmprestimo({ ...v, clienteId: 'x', valorParcela: null });
        form.elements.valorParcela.placeholder = calc.emprestimo?.parcelas[0]
          ? `${moneyInput(calc.emprestimo.parcelas[0].valor)} (calculado)` : 'calculado';
        form.elements.venc1.title = calc.emprestimo ? `Sem data: vence em ${fmtDate(calc.emprestimo.venc1)}` : '';

        root.querySelector('#preview').innerHTML = previa(v);
      };
      form.addEventListener('input', atualizar);
      form.addEventListener('change', atualizar);
      atualizar();
    },
  };
}

function lerDoForm(form) {
  const v = lerForm(form);
  const fixo = v.atrasoTipo === 'fixo';
  return {
    ...v,
    valor: parseMoney(v.valor),
    taxa: parseDecimal(v.taxa),
    n: Number(v.n),
    valorParcela: v.valorParcela?.trim() ? parseMoney(v.valorParcela) : null,
    atrasoValor: v.atrasoValor?.trim() ? (fixo ? parseMoney(v.atrasoValor) : parseDecimal(v.atrasoValor)) : 0,
  };
}

export function previa(v) {
  const sojuros = v.tipo === 'sojuros';
  const { emprestimo: e, erros } = montarEmprestimo({ ...v, clienteId: v.clienteId || 'x' });
  if (erros) {
    const msg = erros.valorParcela || erros.venc1 || (sojuros && erros.taxa)
      || `Preencha o valor, os juros${sojuros ? '' : ' e o número de parcelas'} para ver o cálculo.`;
    return `<h2>Resumo</h2><p class="muted">${esc(msg)}</p>`;
  }
  const atraso = `<p class="help">Atraso: ${esc(atrasoTexto(e).toLowerCase())}.</p>`;

  if (sojuros) {
    const juros = Math.round((e.valor * e.taxa) / 100);
    const datas = gerarVencimentos(e.venc1, 3, e.periodo, { pularDomingo: e.pularDomingo });
    return `
      <h2>Resumo</h2>
      <div class="preview-big"><span>Juros de</span><strong>${money(juros)}</strong><span>${porPeriodo(e.periodo)}</span></div>
      <dl class="preview-dl">
        <div><dt>Emprestado</dt><dd>${money(e.valor)}</dd></div>
        <div><dt>Taxa</dt><dd>${taxaTexto(e)}</dd></div>
        <div class="total"><dt>Para quitar no 1º vencimento</dt><dd>${money(e.valor + juros)}</dd></div>
      </dl>
      <p class="help">${esc(TIPOS.sojuros.ajuda)}</p>
      ${atraso}
      <h3>Próximos vencimentos</h3>
      <ol class="venc-list">
        ${datas.map((dt, k) => `<li><span>${k + 1}º</span><span>${fmtDate(dt)}</span><strong>${money(juros)}</strong></li>`).join('')}
        <li class="gap">… até devolver o emprestado</li>
      </ol>`;
  }

  const ps = e.parcelas;
  const total = ps.reduce((t, p) => t + p.valor, 0);
  const iguais = ps.every((p) => p.valor === ps[0].valor);
  const centavos = !iguais && Math.abs(ps[0].valor - ps.at(-1).valor) <= 1;
  const mostrar = ps.length <= 6 ? ps : [...ps.slice(0, 3), null, ps.at(-1)];
  const grande = iguais || centavos
    ? `<span>${ps.length}x de</span><strong>${money(ps[0].valor)}</strong>${centavos ? '<small>(centavos ajustados nas primeiras)</small>' : ''}`
    : `<span>${ps.length}x, de</span><strong>${money(ps[0].valor)}</strong><span>a ${money(ps.at(-1).valor)}</span>`;
  return `
    <h2>Resumo</h2>
    <div class="preview-big">${grande}</div>
    <dl class="preview-dl">
      <div><dt>Emprestado</dt><dd>${money(e.valor)}</dd></div>
      <div><dt>Juros${e.valorParcela ? ' (ajustados)' : ''}</dt><dd>${money(total - e.valor)}</dd></div>
      <div class="total"><dt>Total a receber</dt><dd>${money(total)}</dd></div>
    </dl>
    <p class="help">${esc(e.valorParcela ? 'Você definiu o valor da parcela: os juros foram ajustados ao total.' : MODELOS[e.modelo].ajuda)}</p>
    ${atraso}
    <h3>Vencimentos</h3>
    <ol class="venc-list">
      ${mostrar.map((p) => (p ? `<li><span>${p.n}ª</span><span>${fmtDate(p.venc)}</span><strong>${money(p.valor)}</strong></li>` : '<li class="gap">…</li>')).join('')}
    </ol>`;
}

/* ---------- Detalhe ---------- */

function naoEncontrado() {
  return { titulo: 'Empréstimo', html: vazio({ ic: 'money', titulo: 'Empréstimo não encontrado', acoes: '<a class="btn btn-secondary" href="#/emprestimos">Ver empréstimos</a>' }) };
}

export function descreverPagamento(emp, p) {
  const partes = [];
  if (p.alocacao?.length) {
    const nums = p.alocacao.map((a) => a.n).join(', ');
    partes.push(ehSoJuros(emp) ? `juros nº ${nums}` : `parcela${p.alocacao.length > 1 ? 's' : ''} ${nums}`);
  }
  if (p.amortizacao) partes.push(`${money(p.amortizacao)} do emprestado`);
  if (p.multa) partes.push(`${money(p.multa)} de multa`);
  return partes.join(' · ');
}

export function detalhe({ d, hoje, params }) {
  const emp = d.emprestimos.find((e) => e.id === params.id);
  if (!emp) return naoEncontrado();
  const cliente = d.clientes.find((c) => c.id === emp.clienteId);
  const r = resumoEmprestimo(emp, d.pagamentos, hoje);
  const pags = d.pagamentos.filter((p) => p.emprestimoId === emp.id).sort((a, b) => b.data.localeCompare(a.data));
  const cobrarParcela = r.atrasadas[0] || r.proxima;

  // saldo logo depois de cada pagamento, para o recibo
  const saldoApos = new Map();
  let depois = 0;
  for (const p of pags) {
    saldoApos.set(p.id, r.saldo + depois);
    depois += p.valor;
  }

  const linhasParcelas = r.parcelas.map((p) => `
    <tr class="st-${p.status}">
      <td data-label="${r.sojuros ? 'Período' : 'Parcela'}">${r.sojuros ? `${p.n}º` : `${p.n}/${r.parcelas.length}`}</td>
      <td data-label="Vencimento">${fmtDate(p.venc)}${p.status === 'atrasada' ? `<small class="t-danger">${p.encargos.dias} dia(s) de atraso</small>` : ''}</td>
      <td data-label="${r.sojuros ? 'Juros' : 'Valor'}" class="num">${money(p.valor)}${r.sojuros && p.base !== emp.valor ? `<small>sobre ${money(p.base)}</small>` : ''}</td>
      <td data-label="Pago" class="num">${p.pago ? `<span class="t-ok">${money(p.pago)}</span>` : '—'}</td>
      <td data-label="A pagar" class="num">${p.saldo ? `<strong>${money(p.devido)}</strong>${p.encargos.total ? `<small>inclui ${money(p.encargos.total)} de multa</small>` : ''}` : '—'}</td>
      <td data-label="Situação">${badge(p.status)}</td>
      <td class="td-actions">${p.saldo ? `<a class="btn-icon btn-icon-whats" href="${esc(linkCobranca(d, cliente, emp, p))}" target="_blank" rel="noopener" title="Enviar no WhatsApp" aria-label="Enviar ${esc(rotuloParcela(emp, p))} no WhatsApp">${icon('whatsapp')}</a><button type="button" class="btn btn-sm btn-tonal" data-acao="receber" data-emp="${esc(emp.id)}" data-parcela="${p.n}">Receber</button>` : ''}</td>
    </tr>`).join('');

  const linhasPags = pags.map((p) => `
    <li class="row">
      <span class="row-main">
        <span class="avatar avatar-ok">${icon('check')}</span>
        <span class="row-text"><strong class="t-ok">${money(p.valor + (p.multa || 0))}</strong>
        <small>${fmtDate(p.data)} · ${esc(p.forma || '')} · ${esc(descreverPagamento(emp, p))}${p.obs ? ` · ${esc(p.obs)}` : ''}</small></span>
      </span>
      <span class="row-actions">
        <a class="btn-icon btn-icon-whats" href="${esc(linkRecibo(d, cliente, emp, p, saldoApos.get(p.id)))}" target="_blank" rel="noopener" title="Enviar recibo no WhatsApp" aria-label="Enviar recibo no WhatsApp">${icon('whatsapp')}</a>
        <button type="button" class="btn-icon" data-acao="excluir-pagamento" data-id="${esc(p.id)}" title="Excluir pagamento" aria-label="Excluir pagamento">${icon('trash')}</button>
      </span>
    </li>`).join('');

  const kpis = r.sojuros
    ? `<div class="kpi kpi-brand"><span class="kpi-label">Falta receber</span><strong class="kpi-value">${money(r.saldo)}</strong><span class="kpi-sub">${money(r.principal)} emprestado + ${money(r.jurosAbertos)} de juros</span></div>
       <div class="kpi ${r.atrasadas.length ? 'kpi-danger' : ''}"><span class="kpi-label">Em atraso</span><strong class="kpi-value">${money(r.atrasadas.reduce((t, p) => t + p.devido, 0))}</strong><span class="kpi-sub">${r.atrasadas.length ? plural(r.atrasadas.length, 'período', 'períodos') : 'nada atrasado'}</span></div>
       <div class="kpi kpi-ok"><span class="kpi-label">Juros recebidos</span><strong class="kpi-value">${money(r.pago - r.amortizado)}</strong><span class="kpi-sub">${plural(r.pagas, 'período pago', 'períodos pagos')}</span></div>
       <div class="kpi kpi-ok"><span class="kpi-label">Emprestado devolvido</span><strong class="kpi-value">${money(r.amortizado)}</strong><span class="kpi-sub">de ${money(emp.valor)}</span></div>`
    : `<div class="kpi kpi-brand"><span class="kpi-label">Falta receber</span><strong class="kpi-value">${money(r.saldo)}</strong><span class="kpi-sub">${r.pagas}/${r.parcelas.length} parcelas pagas</span></div>
       <div class="kpi ${r.atrasadas.length ? 'kpi-danger' : ''}"><span class="kpi-label">Em atraso</span><strong class="kpi-value">${money(r.atrasadas.reduce((t, p) => t + p.devido, 0))}</strong><span class="kpi-sub">${r.atrasadas.length ? plural(r.atrasadas.length, 'parcela', 'parcelas') : 'nada atrasado'}</span></div>
       <div class="kpi kpi-ok"><span class="kpi-label">Já recebido</span><strong class="kpi-value">${money(r.pago + r.encargosPagos)}</strong>${r.encargosPagos ? `<span class="kpi-sub">inclui ${money(r.encargosPagos)} de multa</span>` : ''}</div>
       <div class="kpi"><span class="kpi-label">Total com juros</span><strong class="kpi-value">${money(r.total)}</strong><span class="kpi-sub">${money(r.juros)} de juros</span></div>`;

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
      <section class="kpis">${kpis}</section>
      <section class="card">
        <div class="card-head"><h2>Condições</h2>${pags.length ? '' : `<a class="btn btn-sm btn-ghost" href="#/emprestimos/${esc(emp.id)}/editar">${icon('edit')}<span>Editar</span></a>`}</div>
        <dl class="info">
          <div><dt>Tipo</dt><dd>${r.sojuros ? 'Só juros' : `Parcelado · juros ${esc((MODELOS[modeloDe(emp.modelo)]?.nome || '').toLowerCase())}`}</dd></div>
          <div><dt>Juros</dt><dd>${taxaTexto(emp)}${r.sojuros ? ` · ${money(Math.round((r.principal || emp.valor) * emp.taxa / 100))} ${porPeriodo(emp.periodo)}` : ''}</dd></div>
          <div><dt>${r.sojuros ? 'Intervalo' : 'Parcelas'}</dt><dd>${r.sojuros ? '' : `${r.parcelas.length} · `}${esc(PERIODOS[emp.periodo]?.nome || '')}${emp.periodo === 'diario' && emp.pularDomingo ? ' (sem domingos)' : ''}</dd></div>
          <div><dt>Atraso</dt><dd>${esc(atrasoTexto(emp))}</dd></div>
          ${r.proxima ? `<div><dt>Próximo vencimento</dt><dd>${fmtDate(r.proxima.venc)} (${relDays(r.proxima.venc, hoje)})</dd></div>` : ''}
          ${emp.obs ? `<div class="span-2"><dt>Anotação</dt><dd>${esc(emp.obs)}</dd></div>` : ''}
        </dl>
      </section>
      <section class="card">
        <div class="card-head"><h2>${r.sojuros ? 'Juros por período' : 'Parcelas'}</h2>${r.sojuros ? '' : progresso(r.pagas, r.parcelas.length)}</div>
        ${r.sojuros && r.status !== 'quitado' ? '<p class="muted pad-x">Um novo período aparece a cada vencimento, até o valor emprestado ser devolvido.</p>' : ''}
        <div class="table-wrap"><table class="table">
          <thead><tr><th>${r.sojuros ? 'Período' : 'Parcela'}</th><th>Vencimento</th><th class="num">${r.sojuros ? 'Juros' : 'Valor'}</th><th class="num">Pago</th><th class="num">A pagar</th><th>Situação</th><th><span class="sr-only">Ações</span></th></tr></thead>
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
  const multaPadrao = ate.reduce((t, p) => t + p.encargos.total, 0);
  const quitar = valorParaQuitar(emp, d.pagamentos, hoje);
  const resumoTopo = r.sojuros
    ? `falta ${money(r.principal)} do emprestado + ${money(r.jurosAbertos)} de juros`
    : `falta ${money(r.saldo)}`;

  abrirModal({
    titulo: 'Registrar pagamento',
    corpo: `
      <p class="muted">${esc(cliente?.nome || '')} · Empréstimo #${emp.n} · ${resumoTopo}</p>
      <form data-form="pagamento" id="form-pagamento" novalidate>
        <input type="hidden" name="emprestimoId" value="${esc(emp.id)}">
        <div class="grid-2">
          ${campo({ name: 'valor', label: 'Valor pago', value: moneyInput(valorPadrao), prefixo: 'R$', attrs: 'inputmode="decimal" required autocomplete="off" autofocus', ajuda: r.sojuros ? 'O que passar dos juros abate o valor emprestado.' : '' })}
          ${campo({ name: 'multa', label: 'Multa por atraso', value: moneyInput(multaPadrao), prefixo: 'R$', attrs: 'inputmode="decimal" autocomplete="off"', ajuda: multaPadrao ? 'Calculada pelo atraso. Pode mudar ou zerar.' : '' })}
        </div>
        <div class="quick">
          <button type="button" class="chip" data-preencher="${valorPadrao}">${r.sojuros ? 'Juros' : 'Até a parcela'} ${r.sojuros ? `até o nº ${alvo.n}` : alvo.n}: ${money(valorPadrao)}</button>
          ${quitar !== valorPadrao ? `<button type="button" class="chip" data-preencher="${quitar}">Quitar tudo: ${money(quitar)}</button>` : ''}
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
    const data = isISODate(form.elements.data.value) ? form.elements.data.value : hoje;
    const box = form.querySelector('#alocacao');
    if (!Number.isFinite(valor) || valor <= 0) { box.innerHTML = ''; return; }
    const pagamentos = store.get().pagamentos;
    const { alocacao, amortizacao, sobra } = alocarPagamento(emp, pagamentos, valor, hoje, data);
    if (sobra > 0) {
      box.innerHTML = `<p class="t-danger">${icon('alert')} Passa ${money(sobra)} do necessário. Para quitar nesta data: ${money(valorParaQuitar(emp, pagamentos, hoje, data))}.</p>`;
      return;
    }
    const partes = alocacao.map((a) => {
      const p = r.parcelas.find((x) => x.n === a.n);
      const nome = r.sojuros ? `os juros nº ${a.n}` : `a parcela ${a.n}`;
      return p && a.valor === p.saldo ? `paga ${nome}` : `abate ${money(a.valor)} d${r.sojuros ? 'os juros' : 'a parcela'} nº ${a.n}`;
    });
    if (amortizacao) partes.push(`devolve ${money(amortizacao)} do valor emprestado`);
    const quita = valor === valorParaQuitar(emp, pagamentos, hoje, data);
    box.innerHTML = `<p>${icon('check')} Este pagamento ${partes.join(', ')}${quita ? ' e quita o empréstimo' : ''}.</p>`;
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
    if (!erros.valor && !erros.data) {
      aloc = alocarPagamento(emp, d.pagamentos, valor, ctx.hoje, v.data);
      if (aloc.sobra > 0) erros.valor = 'O valor é maior do que falta pagar.';
    }
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    const pagamento = {
      emprestimoId: emp.id, data: v.data, valor, multa, forma: v.forma, obs: v.obs.trim(),
      alocacao: aloc.alocacao, amortizacao: aloc.amortizacao,
    };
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
      if (!sel) return ctx.render(true);
      const busca = document.getElementById('busca-cliente');
      if (busca) busca.value = '';
      sel.innerHTML = opcoesClientes(store.get(), '', id);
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
