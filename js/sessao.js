// Quem está usando o app: modo local (sem servidor, como antes) ou conta no servidor.
import { APP } from './marca.js';
import { chamar } from './api.js';

const CHAVE_SERVIDOR = 'emprestimo9000:servidor';
const CHAVE_SESSAO = 'emprestimo9000:sessao';
const CHAVE_APARELHO = 'emprestimo9000:aparelho';

let modoAtual = 'local';
let info = null;

const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const gravar = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };

export const modo = () => modoAtual;
export const comServidor = () => modoAtual === 'servidor';
export const logado = () => comServidor() && !!info;
export const dados = () => info;
export const usuario = () => info?.usuario || null;
export const ehDono = () => !comServidor() || info?.usuario?.papel === 'dono';
export const ehFuncionario = () => comServidor() && info?.usuario?.papel === 'funcionario';
export const ehAdmin = () => comServidor() && !!info?.usuario?.admin;
export const equipe = () => info?.equipe || [];
export const funcionarios = () => equipe().filter((p) => p.papel === 'funcionario');

// Nome de quem cuida de uma carteira (null = o dono).
export function nomeCarteira(id) {
  if (id === null || id === undefined || id === '') return 'Você';
  const p = equipe().find((x) => x.id === Number(id));
  if (!p) return 'Funcionário removido';
  return ehFuncionario() && p.id === info.usuario.id ? 'Você' : p.nome;
}

// Decide o modo ao abrir: com sessão guardada ou servidor já visto, é servidor (funciona sem internet).
export async function detectar(temServidor) {
  if (APP.demo) return (modoAtual = 'local');
  try { info = JSON.parse(ler(CHAVE_SESSAO) || 'null'); } catch { info = null; }
  if (info || ler(CHAVE_SERVIDOR) === '1') return (modoAtual = 'servidor');
  if (await temServidor()) {
    gravar(CHAVE_SERVIDOR, '1');
    return (modoAtual = 'servidor');
  }
  return (modoAtual = 'local');
}

export function chaveDados() {
  return info ? `emprestimo9000:u${info.usuario.id}:dados` : APP.storageKey;
}

export function chaveDoUsuario(sufixo) {
  return `emprestimo9000:u${info?.usuario?.id ?? 0}:${sufixo}`;
}

/* ---------- Aparelho ---------- */

function nomeDoAparelho() {
  const ua = navigator.userAgent || '';
  const so = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'iPad'
    : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'aparelho';
  const nav = /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Navegador';
  const app = matchMedia?.('(display-mode: standalone)').matches || navigator.standalone ? ' (app)' : '';
  return `${nav} no ${so}${app}`;
}

export function aparelho() {
  let id = ler(CHAVE_APARELHO);
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    const b = crypto.getRandomValues(new Uint8Array(16));
    id = 'ap' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    gravar(CHAVE_APARELHO, id);
  }
  return { id, nome: nomeDoAparelho() };
}

/* ---------- Entrar e sair ---------- */

function guardar(novo) {
  info = novo;
  gravar(CHAVE_SESSAO, JSON.stringify(novo));
  gravar(CHAVE_SERVIDOR, '1');
}

export async function entrar(email, senha, derrubar = null) {
  const r = await chamar('entrar', { dados: { email, senha, aparelho: aparelho(), ...(derrubar ? { derrubar } : {}) } });
  guardar(r);
  return r;
}

export async function cadastrar(campos) {
  const r = await chamar('cadastrar', { dados: { ...campos, aparelho: aparelho() } });
  guardar(r);
  return r;
}

// Confere a sessão no servidor e atualiza nome, equipe etc.
export async function atualizar() {
  const r = await chamar('eu');
  guardar(r);
  return r;
}

// Esquece a sessão e apaga os dados guardados deste usuário neste aparelho.
export function limpar() {
  if (info) {
    const prefixo = `emprestimo9000:u${info.usuario.id}:`;
    try {
      Object.keys(localStorage).filter((k) => k.startsWith(prefixo)).forEach((k) => localStorage.removeItem(k));
    } catch { /* sem armazenamento */ }
  }
  info = null;
  gravar(CHAVE_SESSAO, null);
}

export async function sair() {
  try { await chamar('sair', { dados: {} }); } catch { /* sem internet: sai só deste aparelho */ }
  limpar();
}
