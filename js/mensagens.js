// Monta as mensagens de WhatsApp a partir dos modelos em Ajustes.
import { preencher, linkWhatsApp } from './calc.js';
import { money, fmtDate } from './format.js';

export const CAMPOS_AJUDA = '{nome} {parcela} {valor} {vencimento} {dias} {pix} {emprestimo} {negocio} — no recibo também {data} e {saldo}';

const primeiroNome = (nome) => String(nome || '').trim().split(/\s+/)[0] || '';

function base(d, cliente, emp) {
  return {
    nome: primeiroNome(cliente?.nome),
    pix: d.config.pix ? `Chave Pix: ${d.config.pix}` : '',
    emprestimo: emp?.n ?? '',
    negocio: d.config.nomeNegocio || '',
  };
}

// Lembrete (parcela em dia) ou cobrança (parcela atrasada).
export function textoCobranca(d, cliente, emp, parcela) {
  const atrasada = parcela.status === 'atrasada';
  const modelo = atrasada ? d.config.mensagens.atraso : d.config.mensagens.lembrete;
  return preencher(modelo, {
    ...base(d, cliente, emp),
    parcela: emp.tipo === 'sojuros' ? `de juros nº ${parcela.n}` : `${parcela.n}/${emp.parcelas.length}`,
    valor: money(parcela.devido),
    vencimento: fmtDate(parcela.venc),
    dias: parcela.encargos?.dias ?? 0,
  });
}

export function linkCobranca(d, cliente, emp, parcela) {
  return linkWhatsApp(cliente?.tel, textoCobranca(d, cliente, emp, parcela));
}

export function linkRecibo(d, cliente, emp, pagamento, saldo) {
  const texto = preencher(d.config.mensagens.recibo, {
    ...base(d, cliente, emp),
    valor: money(pagamento.valor + (pagamento.multa || 0)),
    data: fmtDate(pagamento.data),
    saldo: money(saldo),
  });
  return linkWhatsApp(cliente?.tel, texto);
}

export function linkContato(cliente) {
  return linkWhatsApp(cliente?.tel, `Olá, ${primeiroNome(cliente?.nome)}!`);
}

/* ---------- Cobranças enviadas hoje ---------- */
// Guarda no aparelho quais cobranças já foram abertas no WhatsApp hoje, para a lista de Mensagens.

const chaveEnviados = (hoje) => `emprestimo9000:enviados:${hoje}`;

export function enviadosHoje(hoje) {
  try { return new Set(JSON.parse(localStorage.getItem(chaveEnviados(hoje)) || '[]')); } catch { return new Set(); }
}

export function marcarEnviado(hoje, chave) {
  try {
    const s = enviadosHoje(hoje);
    s.add(chave);
    localStorage.setItem(chaveEnviados(hoje), JSON.stringify([...s]));
    // limpa dias anteriores
    for (const k of Object.keys(localStorage)) {
      if (k.startsWith('emprestimo9000:enviados:') && k !== chaveEnviados(hoje)) localStorage.removeItem(k);
    }
  } catch { /* sem armazenamento */ }
}
