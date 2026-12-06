// Simulador: calcula um empréstimo sem cliente, compara os jeitos de cobrar juros
// e manda a simulação pelo WhatsApp ou vira um empréstimo de verdade.
import { PERIODOS, MODELOS, TIPOS, montarEmprestimo, calcularValores, taxaTexto } from '../calc.js';
import { money, esc, fmtDate, parseMoney, parseDecimal, moneyInput } from '../format.js';
import { icon, campo, segmentado, lerForm, toast, copiarTexto } from '../ui.js';
import { linkWhatsApp } from '../calc.js';
import { previa } from './emprestimos.js';

const PLURAL_PERIODO = { diario: 'diárias', semanal: 'semanais', quinzenal: 'quinzenais', mensal: 'mensais', anual: 'anuais' };

let ultimo = null; // última simulação válida, para copiar e enviar

function ler(form, d) {
  const v = lerForm(form);
  return {
    ...v,
    clienteId: 'simulacao',
    valor: parseMoney(v.valor),
    taxa: parseDecimal(v.taxa),
    n: Number(v.n),
    valorParcela: v.valorParcela?.trim() ? parseMoney(v.valorParcela) : null,
    atrasoTipo: d.config.atrasoTipo,
    atrasoValor: d.config.atrasoValor,
  };
}

export function textoSimulacao(e) {
  const linhas = ['*Simulação de empréstimo*', `Valor: ${money(e.valor)}`];
  if (e.tipo === 'sojuros') {
    const juros = Math.round((e.valor * e.taxa) / 100);
    linhas.push(`Juros: ${taxaTexto(e)} (${money(juros)} por ${PERIODOS[e.periodo].unidade})`);
    linhas.push('Você paga só os juros a cada vencimento e devolve o valor quando quiser quitar.');
  } else {
    const ps = e.parcelas;
    const total = ps.reduce((t, p) => t + p.valor, 0);
    const n = ps.length;
    const iguais = Math.abs(ps[0].valor - ps.at(-1).valor) <= 1;
    const tipoParc = n === 1 ? '1 parcela' : `${n} parcelas ${PLURAL_PERIODO[e.periodo]}`;
    linhas.push(`Juros: ${taxaTexto(e)}`);
    linhas.push(iguais ? `${tipoParc} de ${money(ps[0].valor)}` : `${tipoParc}, de ${money(ps[0].valor)} a ${money(ps.at(-1).valor)}`);
    linhas.push(`Total a pagar: ${money(total)}`);
  }
  linhas.push(`1º vencimento: ${fmtDate(e.venc1)}`);
  return linhas.join('\n');
}

function comparacao(v) {
  if (v.tipo === 'sojuros') return '';
  const linhas = Object.entries(MODELOS).map(([k, m]) => {
    const { emprestimo: e, erros } = montarEmprestimo({ ...v, modelo: k, valorParcela: null });
    if (erros) return '';
    const ps = e.parcelas;
    const total = ps.reduce((t, p) => t + p.valor, 0);
    const parcela = Math.abs(ps[0].valor - ps.at(-1).valor) <= 1 ? money(ps[0].valor) : `${money(ps[0].valor)} → ${money(ps.at(-1).valor)}`;
    return `<tr${k === v.modelo ? ' class="atual"' : ''}><td data-label="Juros sobre"><button type="button" class="link-btn" data-sim-modelo="${k}">${esc(m.nome)}</button></td><td data-label="Parcela" class="num">${parcela}</td><td data-label="Total" class="num">${money(total)}</td><td data-label="Juros" class="num">${money(total - e.valor)}</td></tr>`;
  }).join('');
  if (!linhas) return '';
  return `
    <section class="card">
      <div class="card-head"><h2>Comparar os jeitos de cobrar</h2></div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Juros sobre</th><th class="num">Parcela</th><th class="num">Total</th><th class="num">Juros</th></tr></thead>
        <tbody>${linhas}</tbody>
      </table></div>
    </section>`;
}

export function render({ d, hoje }) {
  return {
    titulo: 'Simulador',
    estatico: true,
    html: `
      <header class="page-head"><div><h1>Simulador</h1><p class="muted">Faça as contas antes de emprestar. Nada é salvo.</p></div></header>
      <div class="form-layout">
        <div>
          <form class="card form-card" data-form="simulador" id="form-sim" novalidate>
            <input type="hidden" name="data" value="${esc(hoje)}">
            ${segmentado({ name: 'tipo', label: 'Tipo de empréstimo', value: 'parcelado', opcoes: Object.entries(TIPOS).map(([k, t]) => [k, t.nome]) })}
            <div class="grid-2">
              ${campo({ name: 'valor', label: 'Valor', value: '', prefixo: 'R$', attrs: 'inputmode="decimal" placeholder="1.000,00" autocomplete="off" autofocus' })}
              ${campo({ name: 'taxa', label: 'Juros', value: '', sufixo: '%', attrs: 'inputmode="decimal" placeholder="20" autocomplete="off"' })}
            </div>
            ${segmentado({ name: 'modelo', label: 'Juros sobre', value: 'total', opcoes: Object.entries(MODELOS).map(([k, m]) => [k, m.nome]), attrs: 'data-so="parcelado"' })}
            ${segmentado({ name: 'periodo', label: 'Intervalo', value: 'mensal', opcoes: Object.entries(PERIODOS).map(([k, p]) => [k, p.nome]) })}
            <div class="grid-2" data-so="parcelado">
              ${campo({ name: 'n', label: 'Nº de parcelas', value: 1, type: 'number', attrs: 'min="1" max="360" step="1" inputmode="numeric"' })}
              ${campo({ name: 'valorParcela', label: 'Valor da parcela (opcional)', value: '', prefixo: 'R$', attrs: 'inputmode="decimal" placeholder="calculado" autocomplete="off"' })}
            </div>
            ${campo({ name: 'venc1', label: '1º vencimento (opcional)', value: '', type: 'date', ajuda: 'Em branco, vence um intervalo depois de hoje.' })}
            <div class="form-actions">
              <button type="button" class="btn btn-secondary" data-sim-copiar>${icon('copy')}<span>Copiar</span></button>
              <a class="btn btn-whats" data-sim-whats href="#" target="_blank" rel="noopener">${icon('whatsapp')}<span>Enviar</span></a>
              <button type="submit" class="btn btn-primary">${icon('plus')}<span>Criar empréstimo</span></button>
            </div>
          </form>
          <div id="sim-comparar"></div>
        </div>
        <aside class="card preview" id="preview" aria-live="polite"></aside>
      </div>`,
    montar(root) {
      const form = root.querySelector('#form-sim');
      const whats = root.querySelector('[data-sim-whats]');
      const atualizar = () => {
        const v = ler(form, d);
        const sojuros = v.tipo === 'sojuros';
        root.querySelectorAll('[data-so]').forEach((el) => { el.hidden = el.dataset.so === 'parcelado' ? sojuros : false; });
        form.querySelector('[data-campo="valorParcela"]').hidden = v.modelo === 'sac';
        const r = montarEmprestimo(v);
        ultimo = r.emprestimo || null;
        const calc = montarEmprestimo({ ...v, valorParcela: null });
        form.elements.valorParcela.placeholder = calc.emprestimo?.parcelas[0] ? `${moneyInput(calc.emprestimo.parcelas[0].valor)} (calculado)` : 'calculado';
        root.querySelector('#preview').innerHTML = previa(v);
        root.querySelector('#sim-comparar').innerHTML = r.emprestimo ? comparacao(v) : '';
        whats.href = ultimo ? linkWhatsApp('', textoSimulacao(ultimo)) : '#';
        whats.classList.toggle('desligado', !ultimo);
      };
      form.addEventListener('input', atualizar);
      form.addEventListener('change', atualizar);
      root.addEventListener('click', async (ev) => {
        const m = ev.target.closest('[data-sim-modelo]');
        if (m) {
          const r = form.querySelector(`input[name="modelo"][value="${m.dataset.simModelo}"]`);
          if (r) { r.checked = true; atualizar(); }
          return;
        }
        if (ev.target.closest('[data-sim-whats]') && !ultimo) {
          ev.preventDefault();
          toast('Preencha valor e juros para simular.', { tipo: 'erro' });
          return;
        }
        if (ev.target.closest('[data-sim-copiar]')) {
          if (!ultimo) return toast('Preencha valor e juros para simular.', { tipo: 'erro' });
          toast((await copiarTexto(textoSimulacao(ultimo))) ? 'Simulação copiada.' : 'Não foi possível copiar.', { tipo: 'ok' });
        }
      });
      atualizar();
    },
  };
}

export const forms = {
  simulador(form, ctx) {
    if (!ultimo) return toast('Preencha valor e juros para simular.', { tipo: 'erro' });
    const e = ultimo;
    const q = new URLSearchParams({ tipo: e.tipo, valor: e.valor, taxa: e.taxa, periodo: e.periodo });
    if (e.tipo !== 'sojuros') {
      q.set('modelo', e.modelo);
      q.set('n', e.parcelas.length);
      if (e.valorParcela) q.set('valorParcela', e.valorParcela);
    }
    const venc1 = form.elements.venc1.value;
    if (venc1) q.set('venc1', venc1);
    ctx.ir(`#/emprestimos/novo?${q}`);
  },
};
