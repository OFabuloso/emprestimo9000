// Pagamentos: tudo o que foi recebido, mês a mês.
import { resumoEmprestimo, jurosDoPagamento } from '../calc.js';
import { money, esc, fmtDate, monthKey, normalize, plural, mesExtenso, somarMes } from '../format.js';
import { icon, avatar, vazio, abrirModal, campo, lerForm, mostrarErros, navMes } from '../ui.js';
import { linkRecibo } from '../mensagens.js';
import { abrirPagamento, descreverPagamento } from './emprestimos.js';

let mes = null;

const soma = (arr, f) => arr.reduce((t, x) => t + (f(x) || 0), 0);

export function lista({ d, hoje }) {
  mes ||= monthKey(hoje);
  const emps = new Map(d.emprestimos.map((e) => [e.id, e]));
  const clientes = new Map(d.clientes.map((c) => [c.id, c]));
  const doMes = d.pagamentos.filter((p) => monthKey(p.data) === mes).sort((a, b) => b.data.localeCompare(a.data));
  const recebido = soma(doMes, (p) => p.valor + (p.multa || 0));
  const juros = soma(doMes, (p) => jurosDoPagamento(emps.get(p.emprestimoId), p));
  const multas = soma(doMes, (p) => p.multa);
  const devolvido = soma(doMes, (p) => p.amortizacao);

  // saldo de cada empréstimo logo depois de cada pagamento, para o recibo
  const saldoApos = new Map();
  for (const emp of d.emprestimos) {
    const r = resumoEmprestimo(emp, d.pagamentos, hoje);
    let depois = 0;
    for (const p of d.pagamentos.filter((x) => x.emprestimoId === emp.id).sort((a, b) => b.data.localeCompare(a.data))) {
      saldoApos.set(p.id, r.saldo + depois);
      depois += p.valor;
    }
  }

  const linhas = doMes.map((p) => {
    const emp = emps.get(p.emprestimoId);
    const cliente = clientes.get(emp?.clienteId);
    const j = jurosDoPagamento(emp, p);
    return `
      <li class="row" data-busca="${esc(normalize(`${cliente?.nome || ''} ${emp?.n || ''} ${p.forma || ''}`))}">
        <a class="row-main" href="#/emprestimos/${esc(p.emprestimoId)}">
          ${avatar(cliente?.nome)}
          <span class="row-text"><strong>${esc(cliente?.nome || 'Cliente removido')}</strong>
          <small>${fmtDate(p.data)} · ${esc(p.forma || '')} · #${emp?.n ?? '?'} · ${esc(emp ? descreverPagamento(emp, p) : '')}</small></span>
        </a>
        <span class="row-amount"><strong class="t-ok">${money(p.valor + (p.multa || 0))}</strong>${j ? `<small>${money(j)} de juros</small>` : ''}</span>
        <span class="row-actions">
          ${emp && cliente ? `<a class="btn-icon btn-icon-whats" href="${esc(linkRecibo(d, cliente, emp, p, saldoApos.get(p.id) ?? 0))}" target="_blank" rel="noopener" title="Enviar recibo no WhatsApp" aria-label="Enviar recibo no WhatsApp">${icon('whatsapp')}</a>` : ''}
          <button type="button" class="btn-icon" data-acao="excluir-pagamento" data-id="${esc(p.id)}" title="Excluir pagamento" aria-label="Excluir pagamento">${icon('trash')}</button>
        </span>
      </li>`;
  }).join('');

  const temAtivo = d.emprestimos.some((e) => resumoEmprestimo(e, d.pagamentos, hoje).status !== 'quitado');
  const btn = temAtivo ? `<button type="button" class="btn btn-primary" data-acao="pagamento-novo">${icon('check')}<span>Registrar pagamento</span></button>` : '';

  return {
    titulo: 'Pagamentos',
    html: `
      <header class="page-head">
        <div><h1>Pagamentos</h1><p class="muted">${plural(doMes.length, 'pagamento', 'pagamentos')} em ${esc(mesExtenso(mes))}</p></div>
        ${btn}
      </header>
      <div class="toolbar">
        ${navMes(mes, 'pag-mes')}
        ${doMes.length ? `<label class="search">${icon('search')}<input type="search" placeholder="Buscar por cliente, número ou forma" data-filtro-lista="pagamentos" aria-label="Buscar pagamentos"></label>` : ''}
      </div>
      <section class="kpis" aria-label="Resumo do mês">
        <div class="kpi kpi-ok"><span class="kpi-label">Recebido no mês</span><strong class="kpi-value">${money(recebido)}</strong><span class="kpi-sub">${plural(doMes.length, 'pagamento', 'pagamentos')}</span></div>
        <div class="kpi"><span class="kpi-label">Juros recebidos</span><strong class="kpi-value">${money(juros)}</strong><span class="kpi-sub">parte do recebido que é juros</span></div>
        <div class="kpi"><span class="kpi-label">Multas recebidas</span><strong class="kpi-value">${money(multas)}</strong></div>
        ${devolvido ? `<div class="kpi"><span class="kpi-label">Emprestado devolvido</span><strong class="kpi-value">${money(devolvido)}</strong><span class="kpi-sub">nos empréstimos só de juros</span></div>` : ''}
      </section>
      <section class="card">
        ${doMes.length
          ? `<ul class="list">${linhas}</ul><p class="muted pad sem-resultado" hidden>Nenhum pagamento encontrado.</p>`
          : vazio({ ic: 'receipt', titulo: `Nenhum pagamento em ${mesExtenso(mes)}`, texto: 'Os pagamentos que você registrar nos empréstimos aparecem aqui.' })}
      </section>`,
  };
}

export const acoes = {
  'pag-mes'({ delta }, el, ctx) {
    mes = somarMes(mes, Number(delta));
    ctx.render(true);
  },
  'pagamento-novo'(dados, el, ctx) {
    const d = ctx.d;
    const clientes = new Map(d.clientes.map((c) => [c.id, c]));
    const ativos = d.emprestimos
      .map((e) => ({ e, r: resumoEmprestimo(e, d.pagamentos, ctx.hoje) }))
      .filter(({ r }) => r.status !== 'quitado')
      .sort((a, b) => (clientes.get(a.e.clienteId)?.nome || '').localeCompare(clientes.get(b.e.clienteId)?.nome || '', 'pt-BR') || a.e.n - b.e.n);
    const opcoes = [['', 'Escolha o empréstimo'], ...ativos.map(({ e, r }) => [e.id, `${clientes.get(e.clienteId)?.nome || 'Cliente removido'} · #${e.n} · falta ${money(r.saldo)}${r.status === 'atrasado' ? ' · em atraso' : ''}`])];
    abrirModal({
      titulo: 'Registrar pagamento',
      corpo: `<form data-form="escolher-emprestimo" id="form-escolher" novalidate>
        ${campo({ name: 'emp', label: 'De qual empréstimo?', opcoes, attrs: 'required autofocus' })}
      </form>`,
      rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
               <button type="submit" form="form-escolher" class="btn btn-primary">Continuar</button>`,
    });
  },
};

export const forms = {
  'escolher-emprestimo'(form, ctx) {
    const v = lerForm(form);
    if (!v.emp) return mostrarErros(form, { emp: 'Escolha o empréstimo.' });
    abrirPagamento(v.emp, null, ctx.hoje);
  },
};
