// Sincronização com o servidor.
// Toda alteração feita neste aparelho vira uma "operação" numa fila guardada no aparelho; a fila é
// enviada assim que houver internet. Depois o app baixa o que mudou desde a última vez.
import * as store from './store.js';
import { chamar, ErroApi } from './api.js';
import * as sessao from './sessao.js';

const LOTE = 400;
let indice = new Map(); // "tipo:id" -> JSON do registro como está no aparelho
let fila = new Map(); // "tipo:id" -> { tipo, id, dados, versao }
let versao = 0;
let rodando = null;
let deNovo = false;
let timer = null;
let intervalo = null;
let ativo = false;
let inscrito = false;
const ouvintes = new Set();
export const estado = { situacao: 'ok', pendentes: 0, ultima: null, erro: null };

const chaveFila = () => sessao.chaveDoUsuario('fila');
const chaveCursor = () => sessao.chaveDoUsuario('cursor');

function avisar(mudanca) {
  Object.assign(estado, mudanca, { pendentes: fila.size });
  ouvintes.forEach((fn) => fn(estado));
}

export function aoMudar(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

function lerCursor() {
  try { return Number(localStorage.getItem(chaveCursor())) || 0; } catch { return 0; }
}
function gravarCursor(n) {
  try { localStorage.setItem(chaveCursor(), String(n)); } catch { /* sem armazenamento */ }
}
function gravarFila() {
  try { localStorage.setItem(chaveFila(), JSON.stringify([...fila.values()])); } catch { /* cheio */ }
}

// Todos os registros do documento local, um por chave "tipo:id".
export function registros(d) {
  const m = new Map();
  m.set('config:config', { tipo: 'config', id: 'config', dados: d.config });
  for (const [tipo, col] of Object.entries(store.COLECOES)) {
    for (const r of d[col]) if (r?.id) m.set(`${tipo}:${r.id}`, { tipo, id: r.id, dados: r });
  }
  return m;
}

function reindexar() {
  indice = new Map([...registros(store.get())].map(([k, r]) => [k, JSON.stringify(r.dados)]));
}

// Compara o documento com o índice e põe na fila o que mudou.
function detectarMudancas() {
  const atuais = registros(store.get());
  let mudou = false;
  for (const [k, r] of atuais) {
    const json = JSON.stringify(r.dados);
    if (indice.get(k) !== json) {
      fila.set(k, { tipo: r.tipo, id: r.id, dados: r.dados, versao: ++versao });
      indice.set(k, json);
      mudou = true;
    }
  }
  for (const k of [...indice.keys()]) {
    if (!atuais.has(k)) {
      const [tipo, ...resto] = k.split(':');
      fila.set(k, { tipo, id: resto.join(':'), dados: null, versao: ++versao });
      indice.delete(k);
      mudou = true;
    }
  }
  if (mudou) {
    gravarFila();
    avisar({ situacao: navigator.onLine === false ? 'offline' : 'pendente' });
    agendar(600);
  }
}

export function agendar(ms = 0) {
  if (!ativo) return;
  clearTimeout(timer);
  timer = setTimeout(() => sincronizar().catch(() => {}), ms);
}

async function enviarFila() {
  while (fila.size) {
    const lote = [...fila.values()].slice(0, LOTE);
    const r = await chamar('sync', { dados: { ops: lote.map(({ tipo, id, dados }) => ({ tipo, id, dados })) } });
    for (const op of lote) {
      const k = `${op.tipo}:${op.id}`;
      if (fila.get(k)?.versao === op.versao) fila.delete(k); // mudou de novo durante o envio: fica na fila
    }
    gravarFila();
    // o servidor pode ajustar campos (número do empréstimo, carteira): aplica a versão dele
    const ajustados = r.aplicados.filter((a) => a.dados && !fila.has(`${a.tipo}:${a.id}`));
    if (ajustados.length) {
      store.aplicarRemoto(ajustados, { manter: new Set(fila.keys()) });
      reindexar();
    }
    if (r.recusados.length) {
      estado.recusados = r.recusados;
      gravarCursor(0); // volta ao que está no servidor
    }
  }
}

async function baixar() {
  const desde = lerCursor();
  const r = await chamar('sync', { params: { desde } });
  if (r.semMudancas) return;
  if (r.completo || r.registros.length) {
    store.aplicarRemoto(r.registros, { completo: r.completo, manter: new Set(fila.keys()) });
    reindexar();
  }
  gravarCursor(r.seq);
}

export async function sincronizar() {
  if (!ativo) return;
  if (rodando) { deNovo = true; return rodando; }
  rodando = (async () => {
    avisar({ situacao: 'enviando' });
    try {
      await enviarFila();
      await baixar();
      avisar({ situacao: 'ok', ultima: new Date(), erro: null });
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) { avisar({ situacao: 'erro', erro: e }); return; }
      avisar({ situacao: e?.semInternet ? 'offline' : 'erro', erro: e });
      throw e;
    } finally {
      rodando = null;
      if (deNovo) { deNovo = false; agendar(300); }
    }
  })();
  return rodando;
}

export function iniciar() {
  try {
    fila = new Map((JSON.parse(localStorage.getItem(chaveFila()) || '[]')).map((op) => [`${op.tipo}:${op.id}`, { ...op, versao: ++versao }]));
  } catch { fila = new Map(); }
  reindexar();
  // alterações pendentes guardadas que ainda não estão no índice (ex.: app fechado sem internet)
  for (const k of fila.keys()) indice.delete(k);
  for (const [k, op] of fila) if (op.dados) indice.set(k, JSON.stringify(op.dados));
  ativo = true;
  if (!inscrito) {
    inscrito = true;
    store.onChange(({ remoto }) => { if (ativo && !remoto) detectarMudancas(); });
    window.addEventListener('online', () => agendar(0));
    window.addEventListener('offline', () => { if (ativo) avisar({ situacao: 'offline' }); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') agendar(0); });
  }
  clearInterval(intervalo);
  intervalo = setInterval(() => { if (document.visibilityState === 'visible') agendar(0); }, 30000);
  avisar({ situacao: fila.size ? 'pendente' : 'ok' });
  agendar(0);
}

export function parar() {
  ativo = false;
  fila = new Map();
  indice = new Map();
  clearTimeout(timer);
  clearInterval(intervalo);
}

export const pendentes = () => fila.size;

// Envia dados que estavam só neste aparelho (modo sem conta ou backup) para a conta.
export async function enviarTudo(d, aoProgresso) {
  const ops = [...registros(d).values()].map(({ tipo, id, dados }) => ({ tipo, id, dados }));
  const ordem = { config: 0, cliente: 1, emprestimo: 2, pagamento: 3, lancamento: 4 };
  ops.sort((a, b) => ordem[a.tipo] - ordem[b.tipo]);
  for (let i = 0; i < ops.length; i += LOTE) {
    await chamar('sync', { dados: { ops: ops.slice(i, i + LOTE), importar: true } });
    aoProgresso?.(Math.min(ops.length, i + LOTE), ops.length);
  }
  gravarCursor(0);
  await baixar();
}

// Descarta a fila e baixa tudo de novo do servidor.
export async function baixarTudoDeNovo() {
  fila = new Map();
  gravarFila();
  gravarCursor(0);
  await sincronizar();
}

// Troca todos os dados da conta pelos de um backup (vale para todos os aparelhos e funcionários).
export async function substituirConta(d, aoProgresso) {
  fila = new Map();
  gravarFila();
  await chamar('apagar-dados', { dados: {} });
  await enviarTudo(d, aoProgresso);
  avisar({ situacao: 'ok', ultima: new Date() });
}

export async function apagarConta() {
  await chamar('apagar-dados', { dados: {} });
  await baixarTudoDeNovo();
}
