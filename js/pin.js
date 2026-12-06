// PIN para abrir o app. Fica só neste aparelho (não vai no backup) e é guardado como resumo
// SHA-256 com sal, nunca o número em si. Protege contra quem pegar o celular destravado;
// não substitui o bloqueio de tela do próprio aparelho.
import { APP } from './marca.js';

const TEMPO_FORA = 60 * 1000; // pede o PIN de novo depois de 1 minuto fora do app
const MAX_TENTATIVAS = 5;
const ESPERA = 30 * 1000;

const chave = () => `${APP.storageKey}:pin`;

function ler() {
  try { return JSON.parse(localStorage.getItem(chave()) || 'null'); } catch { return null; }
}

export const temPin = () => !!ler()?.hash;
export const pinValido = (pin) => /^\d{4,6}$/.test(String(pin));
export const tamanhoPin = () => ler()?.tamanho || 4;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function resumoPin(pin, sal) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sal}:${pin}`)));
}

export async function definirPin(pin) {
  if (!pinValido(pin)) throw new Error('PIN inválido');
  const sal = hex(crypto.getRandomValues(new Uint8Array(16)));
  localStorage.setItem(chave(), JSON.stringify({ sal, hash: await resumoPin(pin, sal), tamanho: String(pin).length }));
}

export async function conferirPin(pin) {
  const p = ler();
  if (!p?.hash) return true;
  return (await resumoPin(pin, p.sal)) === p.hash;
}

export function tirarPin() {
  try { localStorage.removeItem(chave()); } catch { /* sem armazenamento */ }
}

/* ---------- Tela de bloqueio ---------- */

let tentativas = 0;
let esperaAte = 0;
let aoTeclar = null;

const ICONE_APAGAR = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/></svg>';

export function bloqueado() {
  return !!document.getElementById('bloqueio');
}

export function desbloquear() {
  document.getElementById('bloqueio')?.remove();
  document.body.classList.remove('bloqueado');
  if (aoTeclar) document.removeEventListener('keydown', aoTeclar);
  aoTeclar = null;
}

export function bloquear({ aoEsquecer, logo = 'icons/icon.svg', nome = APP.nome } = {}) {
  if (!temPin() || bloqueado()) return;
  const n = tamanhoPin();
  document.body.classList.add('bloqueado');
  const el = document.createElement('div');
  el.id = 'bloqueio';
  el.className = 'bloqueio';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'App bloqueado: digite o PIN');
  const tecla = (d) => `<button type="button" class="pin-tecla" data-pin="${d}">${d}</button>`;
  el.innerHTML = `
    <div class="bloqueio-caixa" tabindex="-1">
      <img class="bloqueio-logo" src="${logo}" alt="" width="56" height="56">
      <p class="bloqueio-nome"></p>
      <h2>Digite seu PIN</h2>
      <div class="pin-pontos" aria-hidden="true">${'<span></span>'.repeat(n)}</div>
      <p class="pin-erro" aria-live="assertive"></p>
      <div class="pin-teclado">
        ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(tecla).join('')}
        <button type="button" class="pin-tecla pin-texto" data-pin-esqueci>Esqueci</button>
        ${tecla(0)}
        <button type="button" class="pin-tecla" data-pin-apagar aria-label="Apagar">${ICONE_APAGAR}</button>
      </div>
    </div>`;
  el.querySelector('.bloqueio-nome').textContent = nome;
  document.body.appendChild(el);

  let digitado = '';
  const pontos = [...el.querySelectorAll('.pin-pontos span')];
  const erro = el.querySelector('.pin-erro');
  const mostrar = () => pontos.forEach((p, i) => p.classList.toggle('cheio', i < digitado.length));

  const contar = () => {
    const falta = Math.ceil((esperaAte - Date.now()) / 1000);
    if (falta > 0 && bloqueado()) {
      erro.textContent = `Muitas tentativas. Tente de novo em ${falta} s.`;
      setTimeout(contar, 1000);
    } else if (bloqueado()) {
      erro.textContent = '';
    }
  };

  const tentar = async () => {
    if (Date.now() < esperaAte) { digitado = ''; mostrar(); return; }
    if (await conferirPin(digitado)) {
      tentativas = 0;
      desbloquear();
      return;
    }
    tentativas++;
    digitado = '';
    mostrar();
    el.querySelector('.pin-pontos').classList.remove('tremer');
    void el.offsetWidth; // reinicia a animação
    el.querySelector('.pin-pontos').classList.add('tremer');
    if (tentativas >= MAX_TENTATIVAS) {
      tentativas = 0;
      esperaAte = Date.now() + ESPERA;
      contar();
    } else {
      erro.textContent = `PIN errado. ${MAX_TENTATIVAS - tentativas} tentativa(s) antes de esperar.`;
    }
  };

  const digitar = (d) => {
    if (digitado.length >= n) return;
    digitado += d;
    mostrar();
    if (digitado.length === n) setTimeout(tentar, 80);
  };
  const apagar = () => { digitado = digitado.slice(0, -1); mostrar(); };

  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-pin]');
    if (t) return digitar(t.dataset.pin);
    if (e.target.closest('[data-pin-apagar]')) return apagar();
    if (e.target.closest('[data-pin-esqueci]')) aoEsquecer?.();
  });
  aoTeclar = (e) => {
    if (document.querySelector('dialog[open]')) return; // confirmação aberta por cima
    if (/^\d$/.test(e.key)) { e.preventDefault(); digitar(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); apagar(); }
  };
  document.addEventListener('keydown', aoTeclar);
  if (esperaAte > Date.now()) contar();
  // foco na caixa (sem destacar uma tecla): o teclado físico já funciona pela página toda
  el.querySelector('.bloqueio-caixa').focus({ preventScroll: true });
}

// Pede o PIN ao abrir e ao voltar depois de um tempo fora do app.
export function iniciarPin(opcoes) {
  if (temPin()) bloquear(opcoes());
  let saiuEm = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { saiuEm = Date.now(); return; }
    if (temPin() && saiuEm && Date.now() - saiuEm > TEMPO_FORA) bloquear(opcoes());
  });
}
