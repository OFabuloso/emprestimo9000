// Peças de interface reutilizadas pelas telas: ícones, modal, avisos, campos de formulário.
import { esc, mesExtenso } from './format.js';

/* ---------- Ícones (traço 2px, 24x24) ---------- */

const PATHS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20v-.5A5.5 5.5 0 0 1 8 14h2a5.5 5.5 0 0 1 5.5 5.5v.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M21.5 20v-.5a5.5 5.5 0 0 0-3.5-5.1"/>',
  money: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  sliders: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  whatsapp: '<path d="M20.5 12a8.5 8.5 0 0 1-12.6 7.4L3.5 20.5l1.1-4.2A8.5 8.5 0 1 1 20.5 12z"/><path d="M9 9.2c.3 2.5 2.3 4.6 4.9 5.3l1.1-1.2 1.6.7-.3 1.6c-3.8.4-8-3.7-7.6-7.6l1.6-.3.7 1.6z"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  edit: '<path d="M4 20h4L19.5 8.5l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  download: '<path d="M12 3.5v11M7 10l5 5 5-5M4 20.5h16"/>',
  upload: '<path d="M12 15.5v-11M7 9l5-5 5 5M4 20.5h16"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  right: '<path d="M9.5 6l6 6-6 6"/>',
  left: '<path d="M14.5 6l-6 6 6 6"/>',
  alert: '<path d="M12 3.5 21.5 20h-19z"/><path d="M12 10v4.5M12 17.2v.01"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.5 9.3c-.4-.9-1.3-1.3-2.5-1.3-1.5 0-2.5.8-2.5 1.9 0 2.6 5 1.4 5 4.2 0 1.1-1 1.9-2.5 1.9-1.2 0-2.2-.5-2.6-1.4M12 6.5V8M12 16v1.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  phone: '<path d="M5 3.5h3.5l1.5 4.5-2 1.5a11 11 0 0 0 6.5 6.5l1.5-2 4.5 1.5V19a1.5 1.5 0 0 1-1.5 1.5A16.5 16.5 0 0 1 3.5 5 1.5 1.5 0 0 1 5 3.5z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.5 3.2 8.2 7.5 9.5 4.3-1.3 7.5-5 7.5-9.5V6z"/><path d="M9 12l2 2 4-4"/>',
  receipt: '<path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5z"/><path d="M9 8.5h6M9 12h6M9 15.5h3.5"/>',
  arrows: '<path d="M7 20V5M3.5 8.5 7 5l3.5 3.5"/><path d="M17 4v15M13.5 15.5 17 19l3.5-3.5"/>',
  chart: '<path d="M4 4v16h16"/><path d="M8 15l3.5-4 3 2.5L20 7"/>',
  calculator: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8.5 7h7M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01M8.5 15h.01M12 15h.01M15.5 15v2.5M8.5 18h.01M12 18h.01"/>',
  chat: '<path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12z"/>',
  help: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7M12 17v.01"/>',
  bulb: '<path d="M9 18h6M10 21h4M8.5 14.5A6 6 0 1 1 15.5 14.5c-.8.7-1 1.5-1 2.5h-5c0-1-.2-1.8-1-2.5z"/>',
  headset: '<path d="M4.5 15v-3a7.5 7.5 0 0 1 15 0v3"/><rect x="3.5" y="13.5" width="4" height="6" rx="1.5"/><rect x="16.5" y="13.5" width="4" height="6" rx="1.5"/><path d="M18.5 19.5c0 1.2-1.5 2-4 2h-1.5"/>',
  sparkle: '<path d="M12 3.5l1.8 5.2 5.2 1.8-5.2 1.8L12 17.5l-1.8-5.2L5 10.5l5.2-1.8z"/><path d="M18.5 15.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z"/>',
  share: '<circle cx="17.5" cy="5.5" r="2.5"/><circle cx="6.5" cy="12" r="2.5"/><circle cx="17.5" cy="18.5" r="2.5"/><path d="M8.7 10.8l6.6-4M8.7 13.2l6.6 4"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  more: '<circle cx="5.5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18.5" cy="12" r="1.3"/>',
  collapse: '<path d="M15 6l-6 6 6 6"/><path d="M20 5v14"/>',
  copy: '<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2"/>',
  device: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8.5"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" stroke="none"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10"/>',
  restore: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4v4h4"/>',
  store: '<path d="M4 9.5 5.5 4h13L20 9.5"/><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0"/><path d="M5.5 11.5V20h13v-8.5M10 20v-5h4v5"/>',
  cracha: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><circle cx="9" cy="11" r="2.3"/><path d="M5.8 16.2a3.4 3.4 0 0 1 6.4 0M14 10h4M14 13.5h3"/>',
  logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M10 16l-4-4 4-4M6 12h10"/>',
  key: '<circle cx="8" cy="15" r="3.5"/><path d="M10.5 12.5 19 4M15.5 7.5l2.5 2.5M17.5 5.5 20 8"/>',
  sync: '<path d="M4.5 12a7.5 7.5 0 0 1 12.9-5.2L20 9.5"/><path d="M20 4.5v5h-5"/><path d="M19.5 12a7.5 7.5 0 0 1-12.9 5.2L4 14.5"/><path d="M4 19.5v-5h5"/>',
};

export function icon(nome, cls = '') {
  return `<svg class="ic ic-${nome} ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[nome] || ''}</svg>`;
}

/* ---------- Componentes simples ---------- */

const STATUS = {
  paga: ['ok', 'Paga'],
  quitado: ['ok', 'Quitado'],
  'em-dia': ['info', 'Em dia'],
  aberta: ['neutral', 'Aberta'],
  parcial: ['info', 'Parcial'],
  hoje: ['warn', 'Vence hoje'],
  atrasada: ['danger', 'Atrasada'],
  atrasado: ['danger', 'Em atraso'],
};

export function badge(status, texto) {
  const [tipo, rotulo] = STATUS[status] || ['neutral', status];
  return `<span class="badge badge-${tipo}">${esc(texto || rotulo)}</span>`;
}

// Cada cliente ganha sempre a mesma cor (uma das 6 do CSS: .av-1 a .av-6), calculada a partir do nome.
function corAvatar(nome) {
  let h = 0;
  for (const ch of String(nome || '').trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return (h % 6) + 1;
}

export function avatar(nome) {
  const ini = String(nome || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
  return `<span class="avatar av-${corAvatar(nome)}" aria-hidden="true">${esc(ini)}</span>`;
}

export function progresso(feito, total) {
  const pct = total ? Math.round((feito / total) * 100) : 0;
  return `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${feito}"><span style="width:${pct}%"></span></div>`;
}

export function vazio({ ic = 'money', titulo, texto = '', acoes = '' }) {
  return `<div class="empty">${icon(ic, 'empty-ic')}<h3>${esc(titulo)}</h3>${texto ? `<p>${esc(texto)}</p>` : ''}${acoes ? `<div class="empty-actions">${acoes}</div>` : ''}</div>`;
}

// Campo de formulário com rótulo, ajuda e espaço para erro.
export function campo({ name, label, value = '', type = 'text', ajuda = '', attrs = '', opcoes = null, prefixo = '', sufixo = '', cls = '' }) {
  const id = `f-${name}`;
  let input;
  if (opcoes) {
    input = `<select id="${id}" name="${name}" ${attrs}>${opcoes.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  } else if (type === 'textarea') {
    input = `<textarea id="${id}" name="${name}" rows="3" ${attrs}>${esc(value)}</textarea>`;
  } else {
    input = `<input id="${id}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}>`;
  }
  if (prefixo || sufixo) {
    input = `<div class="input-group">${prefixo ? `<span class="affix">${esc(prefixo)}</span>` : ''}${input}${sufixo ? `<span class="affix">${esc(sufixo)}</span>` : ''}</div>`;
  }
  return `<div class="field ${cls}" data-campo="${name}"><label for="${id}">${esc(label)}</label>${input}${ajuda ? `<small class="help">${esc(ajuda)}</small>` : ''}<small class="error" aria-live="polite"></small></div>`;
}

// Grupo de opções em botões lado a lado (radio por baixo, para teclado e leitores de tela).
export function segmentado({ name, label, value, opcoes, attrs = '' }) {
  return `<fieldset class="field seg-field" data-campo="${name}" ${attrs}><legend>${esc(label)}</legend>
    <div class="seg-wrap"><div class="seg seg-${opcoes.length}">${opcoes.map(([v, t]) => `<label class="seg-opt"><input type="radio" name="${name}" value="${esc(v)}"${String(v) === String(value) ? ' checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></div>
    <small class="error" aria-live="polite"></small></fieldset>`;
}

export function lerForm(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value;
  }
  return out;
}

export function mostrarErros(form, erros = {}) {
  form.querySelectorAll('.field').forEach((f) => {
    const msg = erros[f.dataset.campo] || '';
    f.classList.toggle('has-error', !!msg);
    const el = f.querySelector('.error');
    if (el) el.textContent = msg;
  });
  const primeiro = Object.keys(erros)[0];
  if (primeiro) {
    const el = form.querySelector(`[name="${primeiro}"]`);
    el?.focus();
    el?.closest('.field')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
}

/* ---------- Avisos rápidos ---------- */

export function toast(msg, { tipo = 'ok', link = null, acao = null, ms = 5000 } = {}) {
  const box = document.getElementById('toasts');
  if (!box) return;
  const el = document.createElement('div');
  el.className = `toast toast-${tipo}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>${link ? `<a href="${esc(link.href)}" target="_blank" rel="noopener">${esc(link.texto)}</a>` : ''}${acao ? `<button type="button" data-acao="${esc(acao.nome)}">${esc(acao.texto)}</button>` : ''}`;
  box.appendChild(el);
  // no máximo dois avisos na tela
  while (box.children.length > 2) box.firstElementChild.remove();
  setTimeout(() => el.classList.add('saindo'), ms);
  setTimeout(() => el.remove(), ms + 400);
  return el;
}

/* ---------- Modal ---------- */

let aoFechar = null;

export function abrirModal({ titulo, corpo, rodape = '', largo = false, onClose = null }) {
  const dlg = document.getElementById('modal');
  dlg.className = largo ? 'modal modal-largo' : 'modal';
  dlg.innerHTML = `
    <div class="modal-head"><h2>${esc(titulo)}</h2><button type="button" class="btn-icon" data-acao="fechar-modal" aria-label="Fechar">${icon('x')}</button></div>
    <div class="modal-body">${corpo}</div>
    ${rodape ? `<div class="modal-foot">${rodape}</div>` : ''}`;
  aoFechar = onClose;
  if (!dlg.open) {
    dlg.showModal();
    // uma entrada no histórico: o botão/gesto de voltar fecha a janela
    if (!history.state?.modal) history.pushState({ modal: true }, '');
  }
  const foco = dlg.querySelector('[autofocus], input:not([type=hidden]), select, textarea, button.btn-primary');
  foco?.focus();
  return dlg;
}

export function fecharModal() {
  const dlg = document.getElementById('modal');
  if (dlg?.open) dlg.close();
}

let fechandoPorVoltar = false;

export function iniciarModal() {
  const dlg = document.getElementById('modal');
  window.addEventListener('popstate', () => {
    if (!dlg.open) return;
    fechandoPorVoltar = true;
    dlg.close();
  });
  dlg.addEventListener('close', () => {
    // fechou pelo X, Esc ou salvando: tira a marca da entrada extra do histórico
    if (!fechandoPorVoltar && history.state?.modal) history.replaceState(null, '');
    fechandoPorVoltar = false;
    const fn = aoFechar;
    aoFechar = null;
    dlg.innerHTML = '';
    fn?.();
  });
  // clique fora do conteúdo fecha
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
}

// Substitui window.confirm (que trava a página) por um modal.
export function confirmar({ titulo, texto, ok = 'Confirmar', perigo = false }) {
  return new Promise((resolve) => {
    let resposta = false;
    const dlg = abrirModal({
      titulo,
      corpo: `<p>${esc(texto)}</p>`,
      rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
               <button type="button" class="btn ${perigo ? 'btn-danger' : 'btn-primary'}" id="confirmar-ok">${esc(ok)}</button>`,
      onClose: () => resolve(resposta),
    });
    dlg.querySelector('#confirmar-ok').addEventListener('click', () => {
      resposta = true;
      fecharModal();
    });
  });
}

export function baixarArquivo(nome, conteudo, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Navegação de mês: ‹ dezembro de 2026 ›
export function navMes(mes, acao, { podeAvancar = true } = {}) {
  return `<div class="mes-nav" role="group" aria-label="Mês">
    <button type="button" class="btn-icon" data-acao="${acao}" data-delta="-1" aria-label="Mês anterior">${icon('left')}</button>
    <strong>${esc(mesExtenso(mes))}</strong>
    <button type="button" class="btn-icon" data-acao="${acao}" data-delta="1" aria-label="Próximo mês" ${podeAvancar ? '' : 'disabled'}>${icon('right')}</button>
  </div>`;
}

// Copia texto; devolve true se deu certo.
export async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const t = document.createElement('textarea');
    t.value = texto;
    t.setAttribute('readonly', '');
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    t.remove();
    return ok;
  }
}
