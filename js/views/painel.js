import { painel, rotuloParcela } from '../calc.js';
import { money, esc, fmtDate, relDays, monthName, diffDays, plural } from '../format.js';
import { icon, avatar, vazio } from '../ui.js';
import { linkCobranca } from '../mensagens.js';
import { APP } from '../marca.js';
import { avisoInstalar } from '../instalar.js';
import * as sessao from '../sessao.js';

const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

function dataExtenso(hoje) {
  const [y, m, d] = hoje.split('-').map(Number);
  const dia = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DIAS_SEMANA.at(dia)}, ${d} de ${monthName(hoje)}`;
}

function kpi(rotulo, valor, sub = '', cls = '') {
  return `<div class="kpi ${cls}"><span class="kpi-label">${esc(rotulo)}</span><strong class="kpi-value">${valor}</strong>${sub ? `<span class="kpi-sub">${sub}</span>` : ''}</div>`;
}

export function linhaParcela(d, item, hoje, { receber = true } = {}) {
  const { emprestimo: emp, cliente, parcela: p } = item;
  // vence em até 3 dias: alerta em âmbar, como "vence hoje"
  const logo = p.status !== 'atrasada' && p.status !== 'hoje' && diffDays(hoje, p.venc) <= 3;
  const quando = p.status === 'atrasada'
    ? `<span class="t-danger">venceu ${relDays(p.venc, hoje)}</span>`
    : p.status === 'hoje' ? '<span class="t-warn">vence hoje</span>'
    : logo ? `<span class="t-warn">vence ${relDays(p.venc, hoje)}</span> · ${fmtDate(p.venc)}`
    : `vence ${relDays(p.venc, hoje)} · ${fmtDate(p.venc)}`;
  const extra = p.encargos.total ? `<small>+ ${money(p.encargos.total)} de multa</small>` : '';
  return `
    <li class="row st-${esc(p.status)}${logo ? ' st-proxima' : ''}">
      <a class="row-main" href="#/emprestimos/${esc(emp.id)}">
        ${avatar(cliente?.nome)}
        <span class="row-text"><strong>${esc(cliente?.nome || 'Cliente removido')}</strong>
        <small>${rotuloParcela(emp, p)} · ${quando}</small></span>
      </a>
      <span class="row-amount"><strong>${money(p.devido)}</strong>${extra}</span>
      <span class="row-actions">
        <a class="btn btn-sm btn-whats" href="${esc(linkCobranca(d, cliente, emp, p))}" target="_blank" rel="noopener" aria-label="${p.status === 'atrasada' ? 'Cobrar' : 'Lembrar'} ${esc(cliente?.nome || '')} pelo WhatsApp">${icon('whatsapp')}<span>${p.status === 'atrasada' ? 'Cobrar' : 'Lembrar'}</span></a>
        ${receber ? `<button type="button" class="btn btn-sm btn-tonal" data-acao="receber" data-emp="${esc(emp.id)}" data-parcela="${p.n}">${icon('check')}<span>Receber</span></button>` : ''}
      </span>
    </li>`;
}

function avisos(d, hoje) {
  const out = [avisoInstalar()];
  if (d.exemplo && APP.demo) {
    out.push(`<div class="banner banner-info">${icon('alert')}<span><strong>Demonstração</strong> com clientes e empréstimos fictícios. Teste à vontade: cadastre, receba e cobre. Nada sai deste navegador.</span><button type="button" class="btn btn-sm btn-secondary" data-acao="recomecar-demo">Recomeçar demonstração</button></div>`);
  } else if (d.exemplo) {
    out.push(`<div class="banner banner-info">${icon('alert')}<span>Você está vendo <strong>dados de exemplo</strong>. Quando quiser começar de verdade, apague tudo.</span><button type="button" class="btn btn-sm btn-secondary" data-acao="apagar-exemplo">Apagar exemplo</button></div>`);
  } else if (d.emprestimos.length && !sessao.comServidor()) {
    // com conta os dados já ficam no servidor; o lembrete de backup é só para o modo sem conta
    const dias = d.ultimoBackup ? diffDays(d.ultimoBackup.slice(0, 10), hoje) : null;
    if (dias === null || dias >= 7) {
      const quando = dias === null ? 'Você ainda não fez nenhum backup.' : `Seu último backup foi há ${dias} dias.`;
      out.push(`<div class="banner banner-warn">${icon('shield')}<span>${quando} Os dados ficam só neste aparelho: guarde uma cópia.</span><button type="button" class="btn btn-sm btn-secondary" data-acao="exportar">${icon('download')}<span>Fazer backup</span></button></div>`);
    }
  }
  return out.join('');
}

export function render({ d, hoje }) {
  if (!d.clientes.length && !d.emprestimos.length) {
    return {
      titulo: 'Painel',
      html: `
        <header class="page-head"><div><h1>Bem-vindo</h1><p class="muted">${dataExtenso(hoje)}</p></div></header>
        ${avisoInstalar()}
        ${vazio({
          ic: 'coin',
          titulo: 'Comece cadastrando um cliente',
          texto: 'Depois é só lançar o empréstimo: o app calcula as parcelas, avisa quem está atrasado e monta a cobrança no WhatsApp.',
          acoes: `<button type="button" class="btn btn-primary" data-acao="novo-cliente">${icon('plus')}<span>Cadastrar cliente</span></button>
                  <button type="button" class="btn btn-secondary" data-acao="carregar-exemplo">Ver com dados de exemplo</button>`,
        })}`,
    };
  }

  const p = painel(d, hoje);
  const listaCobrar = p.cobrar.length
    ? `<ul class="list">${p.cobrar.map((i) => linhaParcela(d, i, hoje)).join('')}</ul>`
    : `<p class="muted pad">Ninguém para cobrar hoje.</p>`;
  const listaProximos = p.proximos.length
    ? `<ul class="list">${p.proximos.map((i) => linhaParcela(d, i, hoje)).join('')}</ul>`
    : `<p class="muted pad">Nenhum vencimento nos próximos 7 dias.</p>`;

  return {
    titulo: 'Painel',
    html: `
      <header class="page-head">
        <div><h1>Painel</h1><p class="muted">${dataExtenso(hoje)}</p></div>
        <a class="btn btn-primary hide-mobile" href="#/emprestimos/novo">${icon('plus')}<span>Novo empréstimo</span></a>
      </header>
      ${avisos(d, hoje)}
      <section class="kpis" aria-label="Resumo">
        ${kpi('A receber', money(p.aReceber), plural(p.ativos, 'empréstimo ativo', 'empréstimos ativos'), 'kpi-brand')}
        ${kpi('Em atraso', money(p.emAtraso), p.clientesAtrasados ? plural(p.clientesAtrasados, 'cliente', 'clientes') : 'ninguém atrasado', p.emAtraso ? 'kpi-danger' : '')}
        ${kpi(`Recebido em ${monthName(hoje)}`, money(p.recebidoMes), '', 'kpi-ok')}
        ${kpi('Capital emprestado', money(p.capital), 'nos empréstimos ativos')}
        ${kpi('Juros previstos', money(p.jurosPrevistos), 'nos empréstimos ativos')}
      </section>
      <section class="card">
        <div class="card-head"><h2>Cobrar hoje</h2><span class="count">${p.cobrar.length}</span></div>
        ${listaCobrar}
      </section>
      <section class="card">
        <div class="card-head"><h2>Próximos 7 dias</h2><span class="count">${p.proximos.length}</span></div>
        ${listaProximos}
      </section>`,
  };
}
