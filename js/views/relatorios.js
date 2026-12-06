// Relatórios: o ano mês a mês e a situação de cada cliente.
import { relatorioAno, relatorioClientes, anosComDados } from '../calc.js';
import { money, esc, MESES_CURTOS, mesExtenso, today, plural } from '../format.js';
import { icon, vazio, baixarArquivo, toast } from '../ui.js';
import { APP } from '../marca.js';

let ano = null;

const reais = (c) => (c / 100).toFixed(2).replace('.', ',');

function grafico(meses) {
  const max = Math.max(1, ...meses.flatMap((m) => [m.emprestado, m.recebido]));
  const barras = meses.map((m, i) => `
    <div class="bar-grupo" title="${esc(mesExtenso(m.mes))}: emprestado ${money(m.emprestado)}, recebido ${money(m.recebido)}">
      <div class="bar-par">
        <span class="bar bar-emprestado" style="height:${Math.round((m.emprestado / max) * 100)}%"></span>
        <span class="bar bar-recebido" style="height:${Math.round((m.recebido / max) * 100)}%"></span>
      </div>
      <span class="bar-mes">${MESES_CURTOS.at(i)}</span>
    </div>`).join('');
  return `
    <div class="grafico" role="img" aria-label="Emprestado e recebido por mês">
      <div class="grafico-barras">${barras}</div>
      <div class="legenda"><span><i class="leg leg-emprestado"></i>Emprestado</span><span><i class="leg leg-recebido"></i>Recebido</span></div>
    </div>`;
}

export function render({ d, hoje }) {
  if (!d.emprestimos.length) {
    return {
      titulo: 'Relatórios',
      html: `<header class="page-head"><h1>Relatórios</h1></header>${vazio({ ic: 'chart', titulo: 'Sem dados ainda', texto: 'Os relatórios aparecem quando houver empréstimos lançados.', acoes: '<a class="btn btn-primary" href="#/emprestimos/novo">Novo empréstimo</a>' })}`,
    };
  }
  const anos = anosComDados(d, hoje);
  if (!ano || !anos.includes(ano)) ano = anos[0];
  const { meses, total } = relatorioAno(d, ano);
  const clientes = relatorioClientes(d, hoje);
  const resultado = total.recebido - total.emprestado;

  // mostra do primeiro ao último mês com movimento (o resto do ano fica só no total)
  const comDados = meses.map((m, i) => (m.emprestado || m.recebido ? i : -1)).filter((i) => i > -1);
  const visiveis = comDados.length ? meses.slice(comDados[0], comDados.at(-1) + 1) : meses;
  const linhasMes = visiveis.map((m) => `
    <tr${m.emprestado || m.recebido ? '' : ' class="vazio"'}>
      <td data-label="Mês">${esc(mesExtenso(m.mes).replace(/ de \d+$/, ''))}</td>
      <td data-label="Emprestado" class="num">${m.emprestado ? money(m.emprestado) : '—'}</td>
      <td data-label="Recebido" class="num">${m.recebido ? money(m.recebido) : '—'}</td>
      <td data-label="Juros" class="num">${m.juros ? money(m.juros) : '—'}</td>
      <td data-label="Multas" class="num">${m.multas ? money(m.multas) : '—'}</td>
    </tr>`).join('');

  const linhasCli = clientes.map((c) => `
    <tr>
      <td data-label="Cliente"><a href="#/clientes/${esc(c.cliente.id)}">${esc(c.cliente.nome)}</a></td>
      <td data-label="Em aberto" class="num">${c.aberto ? `<strong>${money(c.aberto)}</strong>` : '—'}</td>
      <td data-label="Em atraso" class="num">${c.atraso ? `<span class="t-danger">${money(c.atraso)}</span>` : '—'}</td>
      <td data-label="Recebido" class="num">${c.recebido ? money(c.recebido) : '—'}</td>
      <td data-label="Emprestado" class="num">${money(c.emprestado)}</td>
    </tr>`).join('');

  return {
    titulo: 'Relatórios',
    html: `
      <header class="page-head">
        <div><h1>Relatórios</h1><p class="muted">${ano}: ${plural(total.novos, 'empréstimo novo', 'empréstimos novos')}</p></div>
        <button type="button" class="btn btn-secondary" data-acao="relatorio-csv">${icon('download')}<span>Exportar planilha</span></button>
      </header>
      ${anos.length > 1 ? `<div class="toolbar"><div class="chips" role="tablist" aria-label="Ano">${anos.map((a) => `<button type="button" role="tab" class="chip${a === ano ? ' active' : ''}" aria-selected="${a === ano}" data-acao="relatorio-ano" data-ano="${a}">${a}</button>`).join('')}</div></div>` : ''}
      <section class="kpis" aria-label="Resumo do ano">
        <div class="kpi"><span class="kpi-label">Emprestado em ${ano}</span><strong class="kpi-value">${money(total.emprestado)}</strong></div>
        <div class="kpi kpi-ok"><span class="kpi-label">Recebido em ${ano}</span><strong class="kpi-value">${money(total.recebido)}</strong></div>
        <div class="kpi kpi-brand"><span class="kpi-label">Juros recebidos</span><strong class="kpi-value">${money(total.juros)}</strong><span class="kpi-sub">+ ${money(total.multas)} de multas</span></div>
        <div class="kpi ${resultado < 0 ? '' : 'kpi-ok'}"><span class="kpi-label">Recebido − emprestado</span><strong class="kpi-value">${resultado < 0 ? '−' : ''} ${money(Math.abs(resultado))}</strong><span class="kpi-sub">no ano, em dinheiro</span></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Mês a mês</h2></div>
        <div class="pad-grafico">${grafico(meses)}</div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Mês</th><th class="num">Emprestado</th><th class="num">Recebido</th><th class="num">Juros</th><th class="num">Multas</th></tr></thead>
          <tbody>${linhasMes}</tbody>
          <tfoot><tr><td>Total</td><td class="num">${money(total.emprestado)}</td><td class="num">${money(total.recebido)}</td><td class="num">${money(total.juros)}</td><td class="num">${money(total.multas)}</td></tr></tfoot>
        </table></div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Por cliente</h2><span class="count">${clientes.length}</span></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Cliente</th><th class="num">Em aberto</th><th class="num">Em atraso</th><th class="num">Recebido</th><th class="num">Emprestado</th></tr></thead>
          <tbody>${linhasCli}</tbody>
        </table></div>
      </section>
      <p class="muted small">Juros recebidos: no parcelado, a parte de juros de cada pagamento segue a proporção de juros do empréstimo; no só juros, é o que foi pago dos períodos. Valores de todos os anos em "Por cliente".</p>`,
  };
}

export const acoes = {
  'relatorio-ano'({ ano: a }, el, ctx) {
    ano = Number(a);
    ctx.render(true);
  },
  'relatorio-csv'(dados, el, ctx) {
    const { meses, total } = relatorioAno(ctx.d, ano);
    const clientes = relatorioClientes(ctx.d, ctx.hoje);
    const q = (t) => `"${String(t).replace(/"/g, '""')}"`;
    const linhas = [
      [`Relatório ${ano}`],
      ['Mês', 'Emprestado (R$)', 'Recebido (R$)', 'Juros (R$)', 'Multas (R$)'],
      ...meses.map((m) => [mesExtenso(m.mes), reais(m.emprestado), reais(m.recebido), reais(m.juros), reais(m.multas)]),
      ['Total', reais(total.emprestado), reais(total.recebido), reais(total.juros), reais(total.multas)],
      [],
      ['Cliente', 'Em aberto (R$)', 'Em atraso (R$)', 'Recebido (R$)', 'Emprestado (R$)'],
      ...clientes.map((c) => [c.cliente.nome, reais(c.aberto), reais(c.atraso), reais(c.recebido), reais(c.emprestado)]),
    ];
    // ponto e vírgula e vírgula decimal: abre direto no Excel em português
    const csv = '﻿' + linhas.map((l) => l.map(q).join(';')).join('\r\n');
    baixarArquivo(`${APP.nome.toLowerCase()}-relatorio-${ano}-${today()}.csv`, csv, 'text/csv;charset=utf-8');
    toast('Planilha baixada.');
  },
};
