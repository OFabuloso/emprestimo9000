// Armazenamento local (localStorage). Todos os dados ficam num único documento JSON.
import { APP } from './marca.js';
import { uid, today, isISODate } from './format.js';

export const VERSAO = 1;

export const MENSAGENS_PADRAO = {
  lembrete: 'Olá, {nome}! Passando para lembrar da parcela {parcela} de {valor}, com vencimento {vencimento}. {pix}',
  atraso: 'Olá, {nome}. A parcela {parcela} venceu em {vencimento} e está com {dias} dia(s) de atraso. Valor atualizado: {valor}. {pix}',
  recibo: 'Olá, {nome}! Confirmo o recebimento de {valor} em {data}, referente ao empréstimo #{emprestimo}. Saldo restante: {saldo}. Obrigado!',
};

const LOGO_OK = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function vazio() {
  return {
    v: VERSAO,
    seq: 0,
    config: {
      nomeNegocio: '',
      pix: '',
      // multa por dia de atraso: 'pct' (% composta ao dia) ou 'fixo' (centavos por dia)
      atrasoTipo: 'pct',
      atrasoValor: 0,
      saldoInicial: 0, // centavos: dinheiro em caixa antes do primeiro lançamento
      logo: '', // imagem pequena (data URL) que aparece no menu, no topo e na tela do PIN
      mensagens: { ...MENSAGENS_PADRAO },
    },
    clientes: [],
    emprestimos: [],
    pagamentos: [],
    lancamentos: [], // entradas e saídas avulsas do caixa: { id, data, tipo: 'entrada'|'saida', valor, descricao }
    ultimoBackup: null,
  };
}

let dados = null;
const ouvintes = new Set();

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

// Completa campos que faltam (documentos antigos ou importados).
export function normalizar(d) {
  const base = vazio();
  const out = { ...base, ...d };
  out.config = { ...base.config, ...(d.config || {}) };
  out.config.mensagens = { ...MENSAGENS_PADRAO, ...(d.config?.mensagens || {}) };
  // versão 0.1 tinha multa única + mora por dia
  if (d.config && d.config.atrasoTipo == null && ('moraDiaPct' in d.config || 'multaPct' in d.config)) {
    out.config.atrasoTipo = 'pct';
    out.config.atrasoValor = Number(d.config.moraDiaPct) || 0;
  }
  delete out.config.multaPct;
  delete out.config.moraDiaPct;
  // a logo só pode ser uma imagem comum embutida (vem também de backups importados)
  if (typeof out.config.logo !== 'string' || !LOGO_OK.test(out.config.logo) || out.config.logo.length > 400000) out.config.logo = '';
  out.clientes = Array.isArray(d.clientes) ? d.clientes : [];
  out.emprestimos = (Array.isArray(d.emprestimos) ? d.emprestimos : []).map((e) => ({
    tipo: 'parcelado',
    ...e,
    modelo: e.modelo === 'simples' ? 'parcela' : e.modelo ?? null,
    venc1: e.venc1 || e.parcelas?.[0]?.venc || e.data,
    parcelas: Array.isArray(e.parcelas) ? e.parcelas : [],
  }));
  out.pagamentos = Array.isArray(d.pagamentos) ? d.pagamentos : [];
  out.lancamentos = Array.isArray(d.lancamentos) ? d.lancamentos : [];
  out.v = VERSAO;
  return out;
}

// Confere se um arquivo de backup tem o formato certo antes de substituir os dados.
export function validarBackup(d) {
  if (!d || typeof d !== 'object') return 'O arquivo não é um backup válido.';
  for (const k of ['clientes', 'emprestimos', 'pagamentos']) {
    if (!Array.isArray(d[k])) return `O backup não tem a lista "${k}".`;
  }
  for (const e of d.emprestimos) {
    if (!e.id || !Array.isArray(e.parcelas) || !isISODate(e.data)) return 'Há um empréstimo com dados incompletos no backup.';
  }
  return null;
}

export function carregar() {
  const s = storage();
  let bruto = null;
  try {
    bruto = s && s.getItem(APP.storageKey);
  } catch {
    bruto = null;
  }
  try {
    dados = bruto ? normalizar(JSON.parse(bruto)) : vazio();
  } catch {
    dados = vazio();
  }
  return dados;
}

export function get() {
  return dados || carregar();
}

function gravar() {
  dados.seq = (dados.seq || 0) + 1;
  const s = storage();
  if (s) {
    try {
      s.setItem(APP.storageKey, JSON.stringify(dados));
    } catch (e) {
      ouvintes.forEach((fn) => fn({ erro: 'Não foi possível salvar no aparelho. O armazenamento pode estar cheio.' }));
      return;
    }
  }
  ouvintes.forEach((fn) => fn({}));
}

export function onChange(fn) {
  ouvintes.add(fn);
  return () => ouvintes.delete(fn);
}

// Toda alteração passa por aqui: muda o documento e grava.
export function update(fn) {
  const d = get();
  const r = fn(d);
  gravar();
  return r;
}

/* ---------- Operações ---------- */

export function salvarCliente(c) {
  return update((d) => {
    const limpo = {
      nome: String(c.nome || '').trim(),
      tel: String(c.tel || '').trim(),
      cpf: String(c.cpf || '').trim(),
      end: String(c.end || '').trim(),
      obs: String(c.obs || '').trim(),
    };
    if (c.id) {
      const i = d.clientes.findIndex((x) => x.id === c.id);
      if (i > -1) d.clientes[i] = { ...d.clientes[i], ...limpo };
      return c.id;
    }
    const novo = { id: uid(), criadoEm: today(), ...limpo };
    d.clientes.push(novo);
    return novo.id;
  });
}

export function excluirCliente(id) {
  return update((d) => {
    if (d.emprestimos.some((e) => e.clienteId === id)) return false;
    d.clientes = d.clientes.filter((c) => c.id !== id);
    return true;
  });
}

export function proximoNumero(d) {
  return d.emprestimos.reduce((m, e) => Math.max(m, e.n || 0), 0) + 1;
}

export function salvarEmprestimo(emp, id) {
  return update((d) => {
    if (id) {
      const i = d.emprestimos.findIndex((x) => x.id === id);
      if (i > -1) d.emprestimos[i] = { ...d.emprestimos[i], ...emp, id };
      return id;
    }
    const novo = { id: uid(), n: proximoNumero(d), criadoEm: today(), ...emp };
    d.emprestimos.push(novo);
    return novo.id;
  });
}

export function excluirEmprestimo(id) {
  return update((d) => {
    d.emprestimos = d.emprestimos.filter((e) => e.id !== id);
    d.pagamentos = d.pagamentos.filter((p) => p.emprestimoId !== id);
  });
}

export function registrarPagamento(p) {
  return update((d) => {
    const novo = { id: uid(), ...p };
    d.pagamentos.push(novo);
    return novo.id;
  });
}

export function excluirPagamento(id) {
  return update((d) => {
    d.pagamentos = d.pagamentos.filter((p) => p.id !== id);
  });
}

export function salvarLancamento(l) {
  return update((d) => {
    const limpo = { data: l.data, tipo: l.tipo === 'entrada' ? 'entrada' : 'saida', valor: l.valor, descricao: String(l.descricao || '').trim() };
    if (l.id) {
      const i = d.lancamentos.findIndex((x) => x.id === l.id);
      if (i > -1) d.lancamentos[i] = { ...d.lancamentos[i], ...limpo };
      return l.id;
    }
    const novo = { id: uid(), ...limpo };
    d.lancamentos.push(novo);
    return novo.id;
  });
}

export function excluirLancamento(id) {
  return update((d) => {
    d.lancamentos = d.lancamentos.filter((l) => l.id !== id);
  });
}

export function salvarConfig(parcial) {
  return update((d) => {
    d.config = { ...d.config, ...parcial, mensagens: { ...d.config.mensagens, ...(parcial.mensagens || {}) } };
  });
}

/* ---------- Backup ---------- */

export function exportarJSON() {
  const d = update((x) => {
    x.ultimoBackup = new Date().toISOString();
    return x;
  });
  return JSON.stringify(d, null, 2);
}

export function importarJSON(texto) {
  let d;
  try {
    d = JSON.parse(texto);
  } catch {
    return 'O arquivo não é um JSON válido.';
  }
  const erro = validarBackup(d);
  if (erro) return erro;
  dados = normalizar(d);
  gravar();
  return null;
}

export function apagarTudo() {
  dados = vazio();
  gravar();
}

export function substituir(novo) {
  dados = normalizar(novo);
  gravar();
}

// Pede ao navegador para não apagar os dados quando faltar espaço.
export async function pedirPersistencia() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist();
    }
  } catch {
    /* sem suporte: segue normal */
  }
}
