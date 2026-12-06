// Instalação como app no celular (PWA), pelo navegador.
// Android/Chrome avisa com o evento beforeinstallprompt; no iPhone a pessoa instala pelo menu Compartilhar.
import { icon } from './ui.js';

const KEY = 'emprestimo9000:instalar-dispensado';
let pedido = null;

export function guardarPedido(ev) {
  pedido = ev;
}

export const podeInstalar = () => !!pedido;

export function instalado() {
  return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

export function ehIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function ehCelular() {
  return matchMedia('(pointer: coarse)').matches;
}

export async function instalar() {
  if (!pedido) return false;
  const ev = pedido;
  pedido = null;
  ev.prompt();
  const escolha = await ev.userChoice.catch(() => null);
  return escolha?.outcome === 'accepted';
}

function dispensado() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function dispensar() {
  try { localStorage.setItem(KEY, '1'); } catch { /* sem armazenamento */ }
}

const ICONE_COMPARTILHAR = '<svg class="ic ic-inline" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="Compartilhar"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';

export const PASSOS_IOS = `No Safari, toque em ${ICONE_COMPARTILHAR} <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.`;
export const PASSOS_ANDROID = 'No Chrome, toque no menu <strong>⋮</strong> e depois em <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).';

// Aviso no painel: só aparece quando dá para instalar e a pessoa ainda não dispensou.
export function avisoInstalar() {
  if (instalado() || dispensado()) return '';
  const fechar = '<button type="button" class="btn btn-sm btn-ghost" data-acao="dispensar-instalacao">Agora não</button>';
  if (podeInstalar()) {
    return `<div class="banner banner-brand">${icon('download')}<span><strong>Instale o app neste aparelho.</strong> Abre pelo ícone, em tela cheia, e funciona sem internet.</span><div class="banner-actions"><button type="button" class="btn btn-sm btn-primary" data-acao="instalar">Instalar</button>${fechar}</div></div>`;
  }
  if (ehIOS()) {
    return `<div class="banner banner-brand">${icon('download')}<span><strong>Use como app no iPhone.</strong> ${PASSOS_IOS}</span><div class="banner-actions">${fechar}</div></div>`;
  }
  return '';
}

// Seção de Ajustes: situação e como instalar.
export function secaoInstalar() {
  if (instalado()) {
    return '<p>Você está usando o app instalado. Ele abre pelo ícone na tela inicial e funciona sem internet.</p>';
  }
  return `
    <p>O Emprestimo9000 pode ser instalado no celular direto do navegador, sem loja de aplicativos. Ele ganha um ícone na tela inicial, abre em tela cheia e funciona sem internet.</p>
    ${podeInstalar() ? `<button type="button" class="btn btn-primary" data-acao="instalar">${icon('download')}<span>Instalar neste aparelho</span></button>` : ''}
    <ul class="passos">
      <li><strong>iPhone:</strong> ${PASSOS_IOS}</li>
      <li><strong>Android:</strong> ${PASSOS_ANDROID}</li>
      <li><strong>Computador:</strong> no Chrome ou no Edge, clique no ícone de instalar na barra de endereço.</li>
    </ul>`;
}
