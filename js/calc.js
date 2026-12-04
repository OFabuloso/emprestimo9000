// Regras de negócio puras: sem DOM e sem armazenamento, para poderem ser testadas com node --test.
import { addDays, addMonths, diffDays, weekday, monthKey } from './format.js';

export const PERIODOS = {
  diario: { nome: 'Diário', unidade: 'dia' },
  semanal: { nome: 'Semanal', unidade: 'semana' },
  quinzenal: { nome: 'Quinzenal', unidade: 'quinzena' },
  mensal: { nome: 'Mensal', unidade: 'mês' },
};

export const MODELOS = {
  simples: { nome: 'Juros simples', ajuda: 'Juros sobre o valor emprestado em cada período, divididos igualmente entre as parcelas.' },
  price: { nome: 'Tabela Price', ajuda: 'Parcelas iguais com juros compostos sobre o saldo que falta pagar.' },
};

const soma = (arr, f = (x) => x) => arr.reduce((t, x) => t + (f(x) || 0), 0);

/* ---------- Criação do empréstimo ---------- */

// Primeiro vencimento padrão: um período depois da data do empréstimo.
export function primeiroVencimentoPadrao(data, periodo) {
  if (periodo === 'mensal') return addMonths(data, 1);
  if (periodo === 'quinzenal') return addDays(data, 15);
  if (periodo === 'semanal') return addDays(data, 7);
  return addDays(data, 1);
}

export function gerarVencimentos(primeiro, n, periodo, { pularDomingo = false } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    let v;
    if (periodo === 'mensal') v = addMonths(primeiro, i);
    else if (periodo === 'quinzenal') v = addDays(primeiro, 15 * i);
    else if (periodo === 'semanal') v = addDays(primeiro, 7 * i);
    else v = i === 0 ? primeiro : addDays(out[i - 1], 1);
    if (periodo === 'diario' && pularDomingo) {
      while (weekday(v) === 0) v = addDays(v, 1);
    }
    out.push(v);
  }
  return out;
}

// Divide um total em n parcelas que somam exatamente o total (centavos que sobram vão nas primeiras).
export function dividir(total, n) {
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, k) => base + (k < resto ? 1 : 0));
}

// valor em centavos, taxa em % por período, n = número de parcelas.
export function calcularValores({ valor, taxa, n, modelo }) {
  const i = (Number(taxa) || 0) / 100;
  if (modelo === 'price' && i > 0) {
    const pmt = Math.round((valor * i) / (1 - Math.pow(1 + i, -n)));
    return Array.from({ length: n }, () => pmt);
  }
  const total = Math.round(valor * (1 + i * n));
  return dividir(total, n);
}

// Valida e monta um empréstimo completo, com parcelas. Devolve { erros } ou { emprestimo }.
export function montarEmprestimo(form) {
  const erros = {};
  const valor = Number(form.valor);
  const taxa = Number(form.taxa);
  const n = Number(form.n);
  if (!form.clienteId) erros.clienteId = 'Escolha o cliente.';
  if (!Number.isFinite(valor) || valor <= 0) erros.valor = 'Informe um valor maior que zero.';
  if (!Number.isFinite(taxa) || taxa < 0) erros.taxa = 'Informe a taxa (pode ser 0).';
  if (!Number.isInteger(n) || n < 1 || n > 360) erros.n = 'Entre 1 e 360 parcelas.';
  if (!PERIODOS[form.periodo]) erros.periodo = 'Escolha a periodicidade.';
  if (!MODELOS[form.modelo]) erros.modelo = 'Escolha o modelo de juros.';
  if (!form.data) erros.data = 'Informe a data.';
  if (!form.venc1) erros.venc1 = 'Informe o primeiro vencimento.';
  else if (form.data && form.venc1 < form.data) erros.venc1 = 'O vencimento não pode ser antes do empréstimo.';
  if (Object.keys(erros).length) return { erros };

  const datas = gerarVencimentos(form.venc1, n, form.periodo, { pularDomingo: !!form.pularDomingo });
  const valores = calcularValores({ valor, taxa, n, modelo: form.modelo });
  const parcelas = datas.map((venc, k) => ({ n: k + 1, venc, valor: valores[k] }));
  return {
    emprestimo: {
      clienteId: form.clienteId,
      data: form.data,
      valor,
      taxa,
      modelo: form.modelo,
      periodo: form.periodo,
      pularDomingo: !!form.pularDomingo,
      multaPct: Number(form.multaPct) || 0,
      moraDiaPct: Number(form.moraDiaPct) || 0,
      obs: String(form.obs || '').trim(),
      parcelas,
    },
  };
}

/* ---------- Atraso ---------- */

// Multa (uma vez) + juros de mora por dia, sobre o saldo da parcela em atraso.
export function encargos(saldo, venc, hoje, { multaPct = 0, moraDiaPct = 0 } = {}) {
  const dias = diffDays(venc, hoje);
  if (saldo <= 0 || dias <= 0) return { dias: Math.max(0, dias), multa: 0, mora: 0, total: 0 };
  const multa = Math.round((saldo * multaPct) / 100);
  const mora = Math.round((saldo * moraDiaPct * dias) / 100);
  return { dias, multa, mora, total: multa + mora };
}

/* ---------- Situação ---------- */

// Quanto de cada parcela já foi pago, somando as alocações dos pagamentos.
function pagoPorParcela(emp, pagamentos) {
  const mapa = new Map();
  for (const p of pagamentos) {
    if (p.emprestimoId !== emp.id) continue;
    for (const a of p.alocacao || []) mapa.set(a.n, (mapa.get(a.n) || 0) + a.valor);
  }
  return mapa;
}

export function situacaoParcelas(emp, pagamentos, hoje) {
  const pagos = pagoPorParcela(emp, pagamentos);
  return emp.parcelas.map((parc) => {
    const pago = Math.min(parc.valor, pagos.get(parc.n) || 0);
    const saldo = parc.valor - pago;
    let status;
    if (saldo === 0) status = 'paga';
    else if (parc.venc < hoje) status = 'atrasada';
    else if (parc.venc === hoje) status = 'hoje';
    else status = pago > 0 ? 'parcial' : 'aberta';
    const enc = status === 'atrasada' ? encargos(saldo, parc.venc, hoje, emp) : { dias: 0, multa: 0, mora: 0, total: 0 };
    return { ...parc, pago, saldo, status, encargos: enc, devido: saldo + enc.total };
  });
}

export function resumoEmprestimo(emp, pagamentos, hoje) {
  const parcelas = situacaoParcelas(emp, pagamentos, hoje);
  const total = soma(parcelas, (p) => p.valor);
  const pago = soma(parcelas, (p) => p.pago);
  const saldo = total - pago;
  const atrasadas = parcelas.filter((p) => p.status === 'atrasada');
  const encargosAbertos = soma(atrasadas, (p) => p.encargos.total);
  const pagamentosEmp = pagamentos.filter((p) => p.emprestimoId === emp.id);
  const encargosPagos = soma(pagamentosEmp, (p) => p.multa);
  const proxima = parcelas.find((p) => p.saldo > 0) || null;
  const status = saldo === 0 ? 'quitado' : atrasadas.length ? 'atrasado' : 'em-dia';
  return {
    parcelas,
    total,
    pago,
    saldo,
    juros: total - emp.valor,
    atrasadas,
    encargosAbertos,
    encargosPagos,
    devidoHoje: soma(parcelas.filter((p) => p.status === 'atrasada' || p.status === 'hoje'), (p) => p.devido),
    pagas: parcelas.filter((p) => p.status === 'paga').length,
    proxima,
    status,
  };
}

// Distribui um pagamento nas parcelas em aberto, da mais antiga para a mais nova.
export function alocarPagamento(emp, pagamentos, valor, hoje) {
  const parcelas = situacaoParcelas(emp, pagamentos, hoje).filter((p) => p.saldo > 0);
  const alocacao = [];
  let resta = valor;
  for (const p of parcelas) {
    if (resta <= 0) break;
    const v = Math.min(resta, p.saldo);
    alocacao.push({ n: p.n, valor: v });
    resta -= v;
  }
  return { alocacao, sobra: resta };
}

/* ---------- Painel ---------- */

export function painel(dados, hoje, { diasProximos = 7 } = {}) {
  const clientes = new Map(dados.clientes.map((c) => [c.id, c]));
  const mes = monthKey(hoje);
  let capital = 0, aReceber = 0, emAtraso = 0, jurosPrevistos = 0, ativos = 0;
  const cobrar = [];
  const proximos = [];
  const clientesAtrasados = new Set();

  for (const emp of dados.emprestimos) {
    const r = resumoEmprestimo(emp, dados.pagamentos, hoje);
    if (r.status === 'quitado') continue;
    ativos++;
    capital += emp.valor;
    aReceber += r.saldo;
    jurosPrevistos += r.juros;
    for (const p of r.parcelas) {
      if (p.saldo === 0) continue;
      const item = { emprestimo: emp, cliente: clientes.get(emp.clienteId), parcela: p, totalParcelas: emp.parcelas.length };
      if (p.status === 'atrasada') {
        emAtraso += p.devido;
        clientesAtrasados.add(emp.clienteId);
        cobrar.push(item);
      } else if (p.status === 'hoje') {
        cobrar.push(item);
      } else if (diffDays(hoje, p.venc) <= diasProximos) {
        proximos.push(item);
      }
    }
  }

  const doMes = dados.pagamentos.filter((p) => monthKey(p.data) === mes);
  const recebidoMes = soma(doMes, (p) => p.valor + (p.multa || 0));

  cobrar.sort((a, b) => a.parcela.venc.localeCompare(b.parcela.venc));
  proximos.sort((a, b) => a.parcela.venc.localeCompare(b.parcela.venc));

  return {
    capital, aReceber, emAtraso, jurosPrevistos, ativos, recebidoMes,
    clientesAtrasados: clientesAtrasados.size,
    cobrar, proximos,
  };
}

/* ---------- Mensagens ---------- */

// Troca {campo} pelos valores. Campos desconhecidos ficam como estão.
export function preencher(modelo, campos) {
  return String(modelo || '').replace(/\{(\w+)\}/g, (m, k) => (k in campos ? String(campos[k]) : m)).trim();
}

export function linkWhatsApp(telefone, texto) {
  let d = String(telefone || '').replace(/\D/g, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  const q = 'text=' + encodeURIComponent(texto);
  return d ? `https://wa.me/${d}?${q}` : `https://wa.me/?${q}`;
}
