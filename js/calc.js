// Regras de negócio puras: sem DOM e sem armazenamento, para poderem ser testadas com node --test.
import { addDays, addMonths, diffDays, weekday, monthKey } from './format.js';

export const PERIODOS = {
  diario: { nome: 'Diário', unidade: 'dia', taxa: 'ao dia' },
  semanal: { nome: 'Semanal', unidade: 'semana', taxa: 'por semana' },
  quinzenal: { nome: 'Quinzenal', unidade: 'quinzena', taxa: 'por quinzena' },
  mensal: { nome: 'Mensal', unidade: 'mês', taxa: 'ao mês' },
  anual: { nome: 'Anual', unidade: 'ano', taxa: 'ao ano' },
};

export const TIPOS = {
  parcelado: { nome: 'Parcelado' },
  sojuros: {
    nome: 'Só juros',
    ajuda: 'O cliente paga só os juros a cada período e devolve o valor emprestado quando quiser quitar. Pagamentos acima dos juros abatem o valor emprestado, e os juros seguintes diminuem.',
  },
};

export const MODELOS = {
  total: { nome: 'No total', ajuda: 'Os juros entram uma vez sobre o valor emprestado e o total é dividido nas parcelas.' },
  parcela: { nome: 'Por parcela', ajuda: 'Os juros são cobrados em cada parcela, sempre sobre o valor emprestado.' },
  price: { nome: 'Tabela Price', ajuda: 'Parcelas iguais, com juros compostos sobre o saldo que falta pagar.' },
  sac: { nome: 'Decrescente', ajuda: 'A mesma amortização em todas as parcelas e juros sobre o saldo: as parcelas diminuem com o tempo.' },
};

export const ATRASO = {
  pct: { nome: 'Porcentagem (%)' },
  fixo: { nome: 'Valor fixo (R$)' },
};

// "simples" era o nome de "por parcela" na versão 0.1
export const modeloDe = (m) => (m === 'simples' ? 'parcela' : m);
export const ehSoJuros = (emp) => emp?.tipo === 'sojuros';

const soma = (arr, f = (x) => x) => arr.reduce((t, x) => t + (f(x) || 0), 0);
const virgula = (n) => String(Number(n) || 0).replace('.', ',');

export function taxaTexto(emp) {
  if (!ehSoJuros(emp) && modeloDe(emp.modelo) === 'total') return `${virgula(emp.taxa)}% no total`;
  return `${virgula(emp.taxa)}% ${PERIODOS[emp.periodo]?.taxa || ''}`.trim();
}

export function rotuloParcela(emp, p) {
  return ehSoJuros(emp) ? `Juros nº ${p.n}` : `Parcela ${p.n}/${emp.parcelas.length}`;
}

/* ---------- Vencimentos ---------- */

function vencimentoK(primeiro, periodo, k) {
  if (periodo === 'mensal') return addMonths(primeiro, k);
  if (periodo === 'anual') return addMonths(primeiro, 12 * k);
  if (periodo === 'quinzenal') return addDays(primeiro, 15 * k);
  if (periodo === 'semanal') return addDays(primeiro, 7 * k);
  return addDays(primeiro, k);
}

export function pularDomingo(d) {
  let v = d;
  while (weekday(v) === 0) v = addDays(v, 1);
  return v;
}

// Sequência sem fim de vencimentos. Mensal e anual mantêm o dia do primeiro vencimento
// (ou o último dia do mês, quando ele não existe).
function* serieVencimentos(primeiro, periodo, semDomingo = false) {
  let anterior = null;
  for (let k = 0; ; k++) {
    let v;
    if (periodo === 'diario') {
      v = k === 0 ? primeiro : addDays(anterior, 1);
      if (semDomingo) v = pularDomingo(v);
    } else {
      v = vencimentoK(primeiro, periodo, k);
    }
    anterior = v;
    yield v;
  }
}

export function gerarVencimentos(primeiro, n, periodo, { pularDomingo: semDomingo = false } = {}) {
  const out = [];
  const it = serieVencimentos(primeiro, periodo, semDomingo);
  while (out.length < n) out.push(it.next().value);
  return out;
}

// Primeiro vencimento padrão: um intervalo depois da data do empréstimo.
export function primeiroVencimentoPadrao(data, periodo) {
  return vencimentoK(data, periodo, 1);
}

/* ---------- Valores das parcelas ---------- */

// Divide um total em n parcelas que somam exatamente o total (centavos que sobram vão nas primeiras).
export function dividir(total, n) {
  const base = Math.floor(total / n);
  const resto = total - base * n;
  return Array.from({ length: n }, (_, k) => base + (k < resto ? 1 : 0));
}

// valor e valorParcela em centavos; taxa em %; n = número de parcelas.
export function calcularValores({ valor, taxa, n, modelo, valorParcela = null }) {
  const i = (Number(taxa) || 0) / 100;
  const m = modeloDe(modelo);
  if (valorParcela > 0 && m !== 'sac') return Array.from({ length: n }, () => valorParcela);
  if (m === 'price' && i > 0) {
    const pmt = Math.round((valor * i) / (1 - Math.pow(1 + i, -n)));
    return Array.from({ length: n }, () => pmt);
  }
  if (m === 'sac') {
    let saldo = valor;
    return dividir(valor, n).map((amort) => {
      const p = amort + Math.round(saldo * i);
      saldo -= amort;
      return p;
    });
  }
  if (m === 'total') return dividir(Math.round(valor * (1 + i)), n);
  return dividir(Math.round(valor * (1 + i * n)), n); // por parcela
}

/* ---------- Criação do empréstimo ---------- */

// Valida e monta um empréstimo. Valores em centavos; taxa e multa em %.
// Devolve { erros } ou { emprestimo }.
export function montarEmprestimo(form) {
  const erros = {};
  const tipo = TIPOS[form.tipo] ? form.tipo : 'parcelado';
  const sojuros = tipo === 'sojuros';
  const valor = Number(form.valor);
  const taxa = Number(form.taxa);
  const n = sojuros ? 0 : Number(form.n);
  const modelo = sojuros ? null : modeloDe(form.modelo);
  const periodo = form.periodo;
  const vp = form.valorParcela == null || form.valorParcela === '' ? null : Number(form.valorParcela);
  const atrasoTipo = ATRASO[form.atrasoTipo] ? form.atrasoTipo : 'pct';
  const atrasoValor = form.atrasoValor == null || form.atrasoValor === '' ? 0 : Number(form.atrasoValor);
  const semDomingo = periodo === 'diario' && !!form.pularDomingo;

  if (!form.clienteId) erros.clienteId = 'Escolha o cliente.';
  if (!Number.isFinite(valor) || valor <= 0) erros.valor = 'Informe um valor maior que zero.';
  if (!Number.isFinite(taxa) || taxa < 0) erros.taxa = 'Informe a taxa (pode ser 0).';
  else if (sojuros && taxa === 0) erros.taxa = 'No empréstimo só de juros, a taxa precisa ser maior que zero.';
  if (!PERIODOS[periodo]) erros.periodo = 'Escolha o intervalo.';
  if (!form.data) erros.data = 'Informe a data.';
  if (!sojuros) {
    if (!Number.isInteger(n) || n < 1 || n > 360) erros.n = 'Entre 1 e 360 parcelas.';
    if (!MODELOS[modelo]) erros.modelo = 'Escolha como cobrar os juros.';
    if (vp !== null && modelo !== 'sac') {
      if (!Number.isFinite(vp) || vp <= 0) erros.valorParcela = 'Informe um valor maior que zero ou deixe em branco.';
      else if (!erros.n && !erros.valor && vp * n < valor) erros.valorParcela = 'Com esse valor, as parcelas somam menos que o emprestado.';
    }
  }
  if (!Number.isFinite(atrasoValor) || atrasoValor < 0) erros.atrasoValor = 'Valor inválido.';

  let venc1 = form.venc1 || (form.data && PERIODOS[periodo] ? primeiroVencimentoPadrao(form.data, periodo) : '');
  if (form.venc1 && form.data && form.venc1 < form.data) erros.venc1 = 'O vencimento não pode ser antes do empréstimo.';
  if (Object.keys(erros).length) return { erros };

  if (semDomingo) venc1 = pularDomingo(venc1);
  let parcelas = [];
  if (!sojuros) {
    const datas = gerarVencimentos(venc1, n, periodo, { pularDomingo: semDomingo });
    const valores = calcularValores({ valor, taxa, n, modelo, valorParcela: vp });
    parcelas = datas.map((venc, k) => ({ n: k + 1, venc, valor: valores[k] }));
  }
  return {
    emprestimo: {
      clienteId: form.clienteId,
      tipo,
      data: form.data,
      valor,
      taxa,
      modelo,
      periodo,
      pularDomingo: semDomingo,
      valorParcela: !sojuros && modelo !== 'sac' && vp ? vp : null,
      venc1,
      atraso: { tipo: atrasoTipo, valor: atrasoValor },
      obs: String(form.obs || '').trim(),
      parcelas,
    },
  };
}

/* ---------- Atraso ---------- */

// Multa diária sobre o saldo de cada parcela vencida:
// porcentagem composta por dia, ou valor fixo em reais por dia.
export function encargos(saldo, venc, hoje, emp = {}) {
  const dias = diffDays(venc, hoje);
  if (saldo <= 0 || dias <= 0) return { dias: Math.max(0, dias), multa: 0, mora: 0, total: 0 };
  if (emp.atraso) {
    const v = Number(emp.atraso.valor) || 0;
    const mora = emp.atraso.tipo === 'fixo'
      ? Math.round(v * dias)
      : Math.round(saldo * (Math.pow(1 + v / 100, dias) - 1));
    return { dias, multa: 0, mora, total: mora };
  }
  // empréstimos da versão 0.1: multa única + juros de mora simples
  const multa = Math.round((saldo * (emp.multaPct || 0)) / 100);
  const mora = Math.round((saldo * (emp.moraDiaPct || 0) * dias) / 100);
  return { dias, multa, mora, total: multa + mora };
}

/* ---------- Só juros ---------- */

function pagamentosDo(emp, pagamentos) {
  return pagamentos.filter((p) => p.emprestimoId === emp.id);
}

// Quanto do valor emprestado já foi devolvido (até uma data, inclusive).
export function amortizado(emp, pagamentos, ate = null) {
  return soma(pagamentosDo(emp, pagamentos).filter((p) => !ate || p.data <= ate), (p) => p.amortizacao || 0);
}

// Um período de juros por vencimento até hoje, mais o próximo.
// Os juros de cada período são calculados sobre o valor emprestado em aberto no começo do período.
export function periodosSoJuros(emp, pagamentos, hoje) {
  const i = (Number(emp.taxa) || 0) / 100;
  const out = [];
  let inicio = emp.data;
  const it = serieVencimentos(emp.venc1, emp.periodo, emp.pularDomingo);
  for (let n = 1; n <= 2000; n++) {
    const venc = it.next().value;
    const base = emp.valor - amortizado(emp, pagamentos, inicio);
    if (base <= 0) break;
    out.push({ n, venc, valor: Math.round(base * i), base });
    if (venc > hoje) break;
    inicio = venc;
  }
  return out;
}

export function parcelasDe(emp, pagamentos, hoje) {
  return ehSoJuros(emp) ? periodosSoJuros(emp, pagamentos, hoje) : emp.parcelas;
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
  return parcelasDe(emp, pagamentos, hoje).map((parc) => {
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
  const sojuros = ehSoJuros(emp);
  const parcelas = situacaoParcelas(emp, pagamentos, hoje);
  const amort = sojuros ? amortizado(emp, pagamentos) : 0;
  const principal = sojuros ? Math.max(0, emp.valor - amort) : 0;
  const somaParcelas = soma(parcelas, (p) => p.valor);
  const pagoParcelas = soma(parcelas, (p) => p.pago);
  const total = somaParcelas + (sojuros ? emp.valor : 0);
  const pago = pagoParcelas + amort;
  const saldo = somaParcelas - pagoParcelas + principal;
  const atrasadas = parcelas.filter((p) => p.status === 'atrasada');
  const pagamentosEmp = pagamentosDo(emp, pagamentos);
  const proxima = parcelas.find((p) => p.saldo > 0) || null;
  return {
    sojuros,
    parcelas,
    total,
    pago,
    saldo,
    principal,
    amortizado: amort,
    juros: sojuros ? somaParcelas : total - emp.valor,
    jurosAbertos: sojuros ? somaParcelas - pagoParcelas : 0,
    atrasadas,
    encargosAbertos: soma(atrasadas, (p) => p.encargos.total),
    encargosPagos: soma(pagamentosEmp, (p) => p.multa),
    devidoHoje: soma(parcelas.filter((p) => p.status === 'atrasada' || p.status === 'hoje'), (p) => p.devido),
    pagas: parcelas.filter((p) => p.status === 'paga').length,
    proxima,
    status: saldo === 0 ? 'quitado' : atrasadas.length ? 'atrasado' : 'em-dia',
  };
}

function preencherParcelas(parcelas, valor, alocacao) {
  let resta = valor;
  for (const p of parcelas) {
    if (resta <= 0) break;
    const v = Math.min(resta, p.saldo);
    alocacao.push({ n: p.n, valor: v });
    resta -= v;
  }
  return resta;
}

// Distribui um pagamento nas parcelas em aberto, da mais antiga para a mais nova.
// Só juros: primeiro os juros já vencidos (até a data do pagamento), depois o valor emprestado,
// e só então os juros de períodos que ainda vão vencer.
export function alocarPagamento(emp, pagamentos, valor, hoje, data = hoje) {
  const abertas = situacaoParcelas(emp, pagamentos, hoje).filter((p) => p.saldo > 0);
  const alocacao = [];
  if (!ehSoJuros(emp)) {
    const sobra = preencherParcelas(abertas, valor, alocacao);
    return { alocacao, amortizacao: 0, sobra };
  }
  let resta = preencherParcelas(abertas.filter((p) => p.venc <= data), valor, alocacao);
  const amortizacao = Math.min(resta, Math.max(0, emp.valor - amortizado(emp, pagamentos)));
  resta -= amortizacao;
  if (resta > 0) {
    // com a devolução registrada, períodos futuros podem deixar de existir
    const hipotese = [...pagamentos, { emprestimoId: emp.id, data, valor: 0, alocacao: [...alocacao], amortizacao }];
    const futuras = situacaoParcelas(emp, hipotese, hoje).filter((p) => p.saldo > 0 && p.venc > data);
    resta = preencherParcelas(futuras, resta, alocacao);
  }
  return { alocacao, amortizacao, sobra: resta };
}

// Quanto o cliente precisa pagar, na data, para quitar tudo.
export function valorParaQuitar(emp, pagamentos, hoje, data = hoje) {
  const muito = Number.MAX_SAFE_INTEGER;
  return muito - alocarPagamento(emp, pagamentos, muito, hoje, data).sobra;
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
    capital += r.sojuros ? r.principal : emp.valor;
    aReceber += r.saldo;
    jurosPrevistos += r.sojuros ? r.jurosAbertos : r.juros;
    for (const p of r.parcelas) {
      if (p.saldo === 0) continue;
      const item = { emprestimo: emp, cliente: clientes.get(emp.clienteId), parcela: p };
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
