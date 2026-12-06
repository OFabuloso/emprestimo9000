// Mensagens: as cobranças do dia num lugar só e os modelos das mensagens do WhatsApp.
import * as store from '../store.js';
import { painel, rotuloParcela, preencher } from '../calc.js';
import { money, esc, fmtDate, relDays } from '../format.js';
import { icon, avatar, vazio, campo, lerForm, toast } from '../ui.js';
import { linkCobranca, textoCobranca, enviadosHoje, marcarEnviado, CAMPOS_AJUDA } from '../mensagens.js';

const EXEMPLO = {
  nome: 'Ana', parcela: '2/4', valor: 'R$ 350,00', vencimento: '10/12/2026', dias: 3,
  emprestimo: 12, data: '10/12/2026', saldo: 'R$ 700,00',
};

function linha(d, item, hoje, enviados) {
  const { emprestimo: emp, cliente, parcela: p } = item;
  const chave = `${emp.id}:${p.n}`;
  const enviada = enviados.has(chave);
  const quando = p.status === 'atrasada' ? `venceu ${relDays(p.venc, hoje)}` : p.status === 'hoje' ? 'vence hoje' : `vence ${relDays(p.venc, hoje)} · ${fmtDate(p.venc)}`;
  return `
    <li class="row msg-row${enviada ? ' enviada' : ''}">
      <a class="row-main" href="#/emprestimos/${esc(emp.id)}">
        ${avatar(cliente?.nome)}
        <span class="row-text"><strong>${esc(cliente?.nome || 'Cliente removido')}</strong>
        <small>${esc(rotuloParcela(emp, p))} · ${quando} · ${money(p.devido)}</small>
        <small class="msg-previa">${esc(textoCobranca(d, cliente, emp, p))}</small></span>
      </a>
      <span class="row-actions">
        <span class="msg-ok" aria-hidden="${!enviada}">${icon('check')}<span>Enviada</span></span>
        ${cliente?.tel ? '' : '<small class="muted">sem telefone</small>'}
        <a class="btn btn-sm btn-whats" href="${esc(linkCobranca(d, cliente, emp, p))}" target="_blank" rel="noopener" data-enviar="${esc(chave)}">${icon('whatsapp')}<span>${enviada ? 'De novo' : p.status === 'atrasada' ? 'Cobrar' : 'Lembrar'}</span></a>
      </span>
    </li>`;
}

function grupo(titulo, itens, d, hoje, enviados) {
  if (!itens.length) return '';
  return `
    <section class="card">
      <div class="card-head"><h2>${esc(titulo)}</h2><span class="count">${itens.length}</span></div>
      <ul class="list">${itens.map((i) => linha(d, i, hoje, enviados)).join('')}</ul>
    </section>`;
}

export function render({ d, hoje }) {
  const p = painel(d, hoje, { diasProximos: 3 });
  const enviados = enviadosHoje(hoje);
  const atrasadas = p.cobrar.filter((i) => i.parcela.status === 'atrasada');
  const deHoje = p.cobrar.filter((i) => i.parcela.status === 'hoje');
  const total = p.cobrar.length + p.proximos.length;
  const feitas = [...p.cobrar, ...p.proximos].filter((i) => enviados.has(`${i.emprestimo.id}:${i.parcela.n}`)).length;
  const m = d.config.mensagens;

  return {
    titulo: 'Mensagens',
    estatico: true,
    html: `
      <header class="page-head">
        <div><h1>Mensagens</h1><p class="muted" id="msg-progresso">${total ? `${feitas} de ${total} enviadas hoje` : 'Nada para enviar hoje'}</p></div>
      </header>
      ${total ? '' : vazio({ ic: 'chat', titulo: 'Ninguém para cobrar ou lembrar', texto: 'Parcelas atrasadas, que vencem hoje ou nos próximos 3 dias aparecem aqui, com a mensagem pronta para o WhatsApp.' })}
      ${grupo('Atrasadas', atrasadas, d, hoje, enviados)}
      ${grupo('Vencem hoje', deHoje, d, hoje, enviados)}
      ${grupo('Próximos 3 dias', p.proximos, d, hoje, enviados)}

      <form class="card form-card" data-form="mensagens-modelos" id="form-modelos" novalidate>
        <h2>Modelos das mensagens</h2>
        <p class="help">Campos que você pode usar: ${esc(CAMPOS_AJUDA)}. O nome do negócio e a chave Pix ficam em <a href="#/ajustes">Ajustes</a>.</p>
        ${campo({ name: 'lembrete', label: 'Lembrete de vencimento', value: m.lembrete, type: 'textarea' })}
        <p class="msg-exemplo" data-exemplo="lembrete"></p>
        ${campo({ name: 'atraso', label: 'Cobrança de parcela atrasada', value: m.atraso, type: 'textarea' })}
        <p class="msg-exemplo" data-exemplo="atraso"></p>
        ${campo({ name: 'recibo', label: 'Recibo de pagamento', value: m.recibo, type: 'textarea' })}
        <p class="msg-exemplo" data-exemplo="recibo"></p>
        <div class="form-actions">
          <button type="button" class="btn btn-ghost" data-acao="restaurar-mensagens">Restaurar padrão</button>
          <button type="submit" class="btn btn-primary">${icon('check')}<span>Salvar modelos</span></button>
        </div>
      </form>`,
    montar(root) {
      const form = root.querySelector('#form-modelos');
      const pix = d.config.pix ? `Chave Pix: ${d.config.pix}` : '';
      const exemplos = () => {
        for (const k of ['lembrete', 'atraso', 'recibo']) {
          const el = form.querySelector(`[data-exemplo="${k}"]`);
          el.textContent = `Exemplo: ${preencher(form.elements[k].value, { ...EXEMPLO, pix, negocio: d.config.nomeNegocio || '' })}`;
        }
      };
      form.addEventListener('input', exemplos);
      exemplos();
      // ao abrir o WhatsApp, marca como enviada (sem redesenhar a página)
      root.addEventListener('click', (ev) => {
        const a = ev.target.closest('[data-enviar]');
        if (!a) return;
        marcarEnviado(hoje, a.dataset.enviar);
        const row = a.closest('.msg-row');
        row?.classList.add('enviada');
        row?.querySelector('.msg-ok')?.setAttribute('aria-hidden', 'false');
        const rotulo = a.querySelector('span');
        if (rotulo) rotulo.textContent = 'De novo';
        const feitasAgora = root.querySelectorAll('.msg-row.enviada').length;
        const prog = root.querySelector('#msg-progresso');
        if (prog) prog.textContent = `${feitasAgora} de ${total} enviadas hoje`;
      });
    },
  };
}

export const forms = {
  'mensagens-modelos'(form) {
    const v = lerForm(form);
    store.salvarConfig({ mensagens: { lembrete: v.lembrete, atraso: v.atraso, recibo: v.recibo } });
    toast('Modelos salvos.');
  },
};

export const acoes = {
  'restaurar-mensagens'() {
    const form = document.getElementById('form-modelos');
    if (!form) return;
    form.elements.lembrete.value = store.MENSAGENS_PADRAO.lembrete;
    form.elements.atraso.value = store.MENSAGENS_PADRAO.atraso;
    form.elements.recibo.value = store.MENSAGENS_PADRAO.recibo;
    form.dispatchEvent(new Event('input'));
    toast('Modelos padrão de volta. Clique em Salvar modelos para manter.');
  },
};
