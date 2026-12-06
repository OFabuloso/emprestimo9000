// Entradas e saídas: o caixa. Empréstimos saem, pagamentos entram, e gastos ou aportes avulsos se lançam à mão.
import * as store from '../store.js';
import { resumoCaixa } from '../calc.js';
import { money, esc, fmtDate, monthKey, normalize, plural, mesExtenso, somarMes, parseMoney, moneyInput, isISODate } from '../format.js';
import { icon, vazio, abrirModal, fecharModal, campo, segmentado, lerForm, mostrarErros, navMes, toast, confirmar } from '../ui.js';

let mes = null;

const ORIGEM = { emprestimo: 'Empréstimo', pagamento: 'Recebimento', lancamento: 'Avulso' };

export function render({ d, hoje }) {
  mes ||= monthKey(hoje);
  const r = resumoCaixa(d, mes);
  const linhas = r.movimentos.map((m) => {
    const entrada = m.tipo === 'entrada';
    const link = m.origem === 'lancamento' ? null : `#/emprestimos/${esc(m.ref)}`;
    const corpo = `
      <span class="mov-ic ${entrada ? 'mov-entrada' : 'mov-saida'}" aria-hidden="true">${icon(entrada ? 'download' : 'upload')}</span>
      <span class="row-text"><strong>${esc(m.descricao)}</strong><small>${fmtDate(m.data)} · ${ORIGEM[m.origem]}</small></span>`;
    return `
      <li class="row" data-busca="${esc(normalize(m.descricao))}">
        ${link ? `<a class="row-main" href="${link}">${corpo}</a>` : `<span class="row-main">${corpo}</span>`}
        <span class="row-amount"><strong class="${entrada ? 't-ok' : 't-danger'}">${entrada ? '+' : '−'} ${money(m.valor)}</strong></span>
        <span class="row-actions">${m.origem === 'lancamento' ? `
          <button type="button" class="btn-icon" data-acao="lanc-editar" data-id="${esc(m.ref)}" title="Editar" aria-label="Editar lançamento">${icon('edit')}</button>
          <button type="button" class="btn-icon" data-acao="lanc-excluir" data-id="${esc(m.ref)}" title="Excluir" aria-label="Excluir lançamento">${icon('trash')}</button>` : ''}</span>
      </li>`;
  }).join('');

  return {
    titulo: 'Entradas e saídas',
    html: `
      <header class="page-head">
        <div><h1>Entradas e saídas</h1><p class="muted">O dinheiro que entrou e saiu do seu caixa</p></div>
        <div class="head-actions">
          <button type="button" class="btn btn-secondary" data-acao="lanc-novo" data-tipo="entrada">${icon('download')}<span>Entrada</span></button>
          <button type="button" class="btn btn-secondary" data-acao="lanc-novo" data-tipo="saida">${icon('upload')}<span>Saída</span></button>
        </div>
      </header>
      <section class="kpis" aria-label="Caixa">
        <div class="kpi kpi-brand"><span class="kpi-label">Saldo em caixa hoje</span><strong class="kpi-value">${money(r.saldoAtual)}</strong><span class="kpi-sub"><button type="button" class="link-btn" data-acao="saldo-inicial">Saldo inicial: ${money(d.config.saldoInicial || 0)}</button></span></div>
        <div class="kpi kpi-ok"><span class="kpi-label">Entradas no mês</span><strong class="kpi-value">${money(r.entradas)}</strong></div>
        <div class="kpi"><span class="kpi-label">Saídas no mês</span><strong class="kpi-value">${money(r.saidas)}</strong></div>
        <div class="kpi ${r.resultado < 0 ? 'kpi-danger' : ''}"><span class="kpi-label">Resultado do mês</span><strong class="kpi-value">${r.resultado < 0 ? '−' : ''} ${money(Math.abs(r.resultado))}</strong><span class="kpi-sub">entradas menos saídas</span></div>
      </section>
      <div class="toolbar">
        ${navMes(mes, 'caixa-mes')}
        <p class="muted small saldo-mes">Saldo no início do mês: <strong>${money(r.saldoAntes)}</strong> · no fim: <strong>${money(r.saldoDepois)}</strong></p>
      </div>
      <section class="card">
        ${r.movimentos.length
          ? `<div class="card-head"><h2>Movimentos de ${esc(mesExtenso(mes))}</h2><span class="count">${r.movimentos.length}</span></div><ul class="list">${linhas}</ul>`
          : vazio({ ic: 'arrows', titulo: `Nada em ${mesExtenso(mes)}`, texto: 'Empréstimos dados, pagamentos recebidos e lançamentos avulsos do mês aparecem aqui.' })}
      </section>
      <p class="muted small">Empréstimos e recebimentos entram sozinhos. Use <strong>Entrada</strong> e <strong>Saída</strong> para o resto: dinheiro que você pôs no caixa, retiradas, gastos.</p>`,
  };
}

function abrirLancamento(l, tipo, hoje) {
  abrirModal({
    titulo: l ? 'Editar lançamento' : tipo === 'entrada' ? 'Nova entrada' : 'Nova saída',
    corpo: `<form data-form="lancamento" id="form-lanc" novalidate>
      <input type="hidden" name="id" value="${esc(l?.id || '')}">
      ${segmentado({ name: 'tipo', label: 'Tipo', value: l?.tipo || tipo, opcoes: [['entrada', 'Entrada'], ['saida', 'Saída']] })}
      <div class="grid-2">
        ${campo({ name: 'valor', label: 'Valor', value: moneyInput(l?.valor), prefixo: 'R$', attrs: 'inputmode="decimal" required autocomplete="off" autofocus' })}
        ${campo({ name: 'data', label: 'Data', value: l?.data || hoje, type: 'date', attrs: 'required' })}
      </div>
      ${campo({ name: 'descricao', label: 'Descrição', value: l?.descricao || '', attrs: 'autocomplete="off" placeholder="Ex.: aporte, retirada, gasolina"' })}
    </form>`,
    rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
             <button type="submit" form="form-lanc" class="btn btn-primary">${icon('check')}<span>Salvar</span></button>`,
  });
}

export const acoes = {
  'caixa-mes'({ delta }, el, ctx) {
    mes = somarMes(mes, Number(delta));
    ctx.render(true);
  },
  'lanc-novo'({ tipo }, el, ctx) {
    abrirLancamento(null, tipo, ctx.hoje);
  },
  'lanc-editar'({ id }, el, ctx) {
    const l = ctx.d.lancamentos.find((x) => x.id === id);
    if (l) abrirLancamento(l, l.tipo, ctx.hoje);
  },
  async 'lanc-excluir'({ id }, el, ctx) {
    const l = ctx.d.lancamentos.find((x) => x.id === id);
    if (!l) return;
    const ok = await confirmar({ titulo: 'Excluir lançamento', texto: `Excluir "${l.descricao || (l.tipo === 'entrada' ? 'Entrada' : 'Saída')}" de ${money(l.valor)} em ${fmtDate(l.data)}?`, ok: 'Excluir', perigo: true });
    if (!ok) return;
    store.excluirLancamento(id);
    toast('Lançamento excluído.');
  },
  'saldo-inicial'(dados, el, ctx) {
    abrirModal({
      titulo: 'Saldo inicial do caixa',
      corpo: `<p class="muted">Quanto você tinha em caixa antes do primeiro empréstimo lançado no app. Entra no saldo de todos os meses.</p>
        <form data-form="saldo-inicial" id="form-saldo" novalidate>
          ${campo({ name: 'saldo', label: 'Saldo inicial', value: moneyInput(ctx.d.config.saldoInicial || 0), prefixo: 'R$', attrs: 'inputmode="decimal" autocomplete="off" autofocus' })}
        </form>`,
      rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
               <button type="submit" form="form-saldo" class="btn btn-primary">${icon('check')}<span>Salvar</span></button>`,
    });
  },
};

export const forms = {
  lancamento(form) {
    const v = lerForm(form);
    const valor = parseMoney(v.valor);
    const erros = {};
    if (!Number.isFinite(valor) || valor <= 0) erros.valor = 'Informe um valor maior que zero.';
    if (!isISODate(v.data)) erros.data = 'Informe a data.';
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    store.salvarLancamento({ id: v.id || null, tipo: v.tipo, valor, data: v.data, descricao: v.descricao });
    fecharModal();
    toast(v.id ? 'Lançamento atualizado.' : `${v.tipo === 'entrada' ? 'Entrada' : 'Saída'} lançada.`);
  },
  'saldo-inicial'(form) {
    const v = lerForm(form);
    const saldo = v.saldo.trim() ? parseMoney(v.saldo) : 0;
    if (!Number.isFinite(saldo) || saldo < 0) return mostrarErros(form, { saldo: 'Valor inválido.' });
    store.salvarConfig({ saldoInicial: saldo });
    fecharModal();
    toast('Saldo inicial salvo.');
  },
};
