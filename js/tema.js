// Tema claro/escuro: preferência salva no aparelho ('auto', 'claro' ou 'escuro').
// 'auto' segue o sistema. Os controles de tema (topo no celular, menu no computador, Ajustes)
// são atualizados aqui sempre que o tema muda.
import { APP } from './marca.js';

const COR_BARRA = { claro: '#f4f5f7', escuro: '#0b0f19' };

export function lerTema() {
  try { return localStorage.getItem(APP.temaKey) || 'auto'; } catch { return 'auto'; }
}

// O tema que está na tela agora, já resolvendo o 'auto'.
export function temaEfetivo(tema = lerTema()) {
  if (tema === 'claro' || tema === 'escuro') return tema;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro';
}

export function aplicarTema(tema = lerTema()) {
  const html = document.documentElement;
  if (tema === 'auto') html.removeAttribute('data-theme');
  else html.setAttribute('data-theme', tema);
  const efetivo = temaEfetivo(tema);
  html.dataset.temaEfetivo = efetivo;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COR_BARRA[efetivo]);

  // botão do topo (celular): diz o que acontece ao tocar
  document.querySelectorAll('[data-tema-alternar]').forEach((b) => {
    const rotulo = efetivo === 'escuro' ? 'Usar tema claro' : 'Usar tema escuro';
    b.setAttribute('aria-label', rotulo);
    b.title = rotulo;
  });
  // chave Claro | Escuro (menu do computador)
  document.querySelectorAll('[data-tema-opcao]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.temaOpcao === efetivo));
  });
  // opções em Ajustes (Automático, Claro, Escuro)
  document.querySelectorAll('[data-acao="tema"][data-tema]').forEach((b) => {
    const ativo = b.dataset.tema === tema;
    b.setAttribute('aria-checked', String(ativo));
    b.classList.toggle('active', ativo);
  });
}

// Troca com uma transição suave (quando o navegador permite e a pessoa não pediu menos movimento).
export function escolherTema(tema) {
  try { localStorage.setItem(APP.temaKey, tema); } catch { /* sem armazenamento */ }
  const mudar = () => aplicarTema(tema);
  const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !calmo) document.startViewTransition(mudar);
  else mudar();
}

export function alternarTema() {
  escolherTema(temaEfetivo() === 'escuro' ? 'claro' : 'escuro');
}

export function iniciarTema() {
  aplicarTema();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => aplicarTema());
  document.addEventListener('click', (e) => {
    const alternar = e.target.closest('[data-tema-alternar]');
    if (alternar) { alternarTema(); return; }
    const opcao = e.target.closest('[data-tema-opcao]');
    if (opcao) escolherTema(opcao.dataset.temaOpcao);
  });
}
