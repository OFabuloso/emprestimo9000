// Formatação e utilidades.
// Dinheiro é sempre guardado em centavos (inteiros) para evitar erros de arredondamento.
// Datas são strings ISO "AAAA-MM-DD" e toda a conta de datas é feita em UTC.

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });

export function money(cents) {
  return brl.format((Number(cents) || 0) / 100);
}

export function fmtNum(n) {
  return num.format(Number(n) || 0);
}

// Converte o que a pessoa digitou em centavos.
// Aceita "1.234,56", "1234,56", "1234.56", "1.234", "R$ 50".
export function parseMoney(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? Math.round(input * 100) : NaN;
  const n = parseDecimal(input);
  return Number.isNaN(n) ? NaN : Math.round(n * 100);
}

// Número decimal no formato brasileiro ou internacional. Devolve NaN se vazio.
export function parseDecimal(input) {
  let s = String(input ?? '').replace(/[^\d,.-]/g, '').trim();
  if (!s || s === '-') return NaN;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > -1 && lastComma > lastDot) {
    // vírgula é o separador decimal: 1.234,56
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (lastComma > -1 && lastDot > lastComma) {
    // ponto é o separador decimal: 1,234.56
    s = s.replace(/,/g, '');
  } else if (lastDot > -1) {
    // só pontos: "1.234" e "1.234.567" são milhar; "12.5" é decimal
    const parts = s.split('.');
    const milhar = parts.length > 2 || parts[parts.length - 1].length === 3;
    if (milhar) s = parts.join('');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

// Valor em centavos para preencher um campo de texto ("1234,56").
export function moneyInput(cents) {
  if (cents == null || Number.isNaN(cents)) return '';
  return (cents / 100).toFixed(2).replace('.', ',');
}

export function decimalInput(n) {
  if (n == null || Number.isNaN(n)) return '';
  return String(n).replace('.', ',');
}

/* ---------- Datas ---------- */

const pad = (n) => String(n).padStart(2, '0');

export function iso(y, m, d) {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parts(isoStr) {
  const [y, m, d] = String(isoStr).split('-').map(Number);
  return { y, m, d };
}

function toUTC(isoStr) {
  const { y, m, d } = parts(isoStr);
  return Date.UTC(y, m - 1, d);
}

function fromUTC(t) {
  const dt = new Date(t);
  return iso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function isISODate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  return fromUTC(toUTC(s)) === s;
}

// Data de hoje no fuso do aparelho.
export function today(now = new Date()) {
  return iso(now.getFullYear(), now.getMonth() + 1, now.getDate());
}

export function addDays(isoStr, n) {
  return fromUTC(toUTC(isoStr) + n * 864e5);
}

// Soma meses mantendo o dia; se o mês não tem o dia (ex.: 31), usa o último dia.
export function addMonths(isoStr, n) {
  const { y, m, d } = parts(isoStr);
  const total = (y * 12 + (m - 1)) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  return iso(ny, nm, Math.min(d, last));
}

// Dias de a até b (b - a).
export function diffDays(a, b) {
  return Math.round((toUTC(b) - toUTC(a)) / 864e5);
}

// 0 = domingo ... 6 = sábado
export function weekday(isoStr) {
  return new Date(toUTC(isoStr)).getUTCDay();
}

export function fmtDate(isoStr) {
  if (!isoStr) return '';
  const { y, m, d } = parts(isoStr);
  return `${pad(d)}/${pad(m)}/${y}`;
}

export function fmtDateShort(isoStr) {
  if (!isoStr) return '';
  const { m, d } = parts(isoStr);
  return `${pad(d)}/${pad(m)}`;
}

export function monthKey(isoStr) {
  return String(isoStr).slice(0, 7);
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
  'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

export function monthName(isoStr) {
  const { m } = parts(isoStr);
  return MESES.at(m - 1);
}

// "hoje", "amanhã", "há 3 dias", "em 5 dias"
export function relDays(isoStr, ref) {
  const d = diffDays(ref, isoStr);
  if (d === 0) return 'hoje';
  if (d === 1) return 'amanhã';
  if (d === -1) return 'ontem';
  return d < 0 ? `há ${-d} dias` : `em ${d} dias`;
}

/* ---------- Texto ---------- */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

// Sempre passe texto digitado pela pessoa por esc() antes de pôr em HTML.
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
}

export function onlyDigits(s) {
  return String(s ?? '').replace(/\D/g, '');
}

export function fmtPhone(s) {
  const d = onlyDigits(s);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return s || '';
}

export function normalize(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export function plural(n, um, varios) {
  return `${n} ${n === 1 ? um : varios}`;
}

/* ---------- Meses ('AAAA-MM') ---------- */

export function mesExtenso(mes) {
  return `${MESES.at(Number(String(mes).slice(5, 7)) - 1)} de ${String(mes).slice(0, 4)}`;
}

export function somarMes(mes, delta) {
  const [y, m] = String(mes).split('-').map(Number);
  const t = y * 12 + (m - 1) + delta;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`;
}

export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// Data e hora vindas do servidor (UTC, ISO) mostradas no fuso do aparelho.
export function dataLocal(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
}
