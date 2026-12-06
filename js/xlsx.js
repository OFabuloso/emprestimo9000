// Planilha .xlsx gerada no navegador, sem biblioteca: um zip (sem compressão) com o XML do Excel.
// Abre no Excel, no Google Planilhas, no Numbers e no LibreOffice.
import {
  resumoEmprestimo, movimentosCaixa, jurosDoPagamento, MODELOS, PERIODOS, modeloDe, ehSoJuros, taxaTexto,
} from './calc.js';
import { parts, fmtPhone } from './format.js';

const enc = new TextEncoder();

/* ---------- Zip ---------- */

const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABELA_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function dataDos(d = new Date()) {
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { hora, dia };
}

export function zip(arquivos) {
  const { hora, dia } = dataDos();
  const partes = [];
  const central = [];
  let offset = 0;
  for (const a of arquivos) {
    const nome = enc.encode(a.nome);
    const dados = typeof a.dados === 'string' ? enc.encode(a.dados) : a.dados;
    const crc = crc32(dados);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8
    local.setUint16(8, 0, true); // sem compressão
    local.setUint16(10, hora, true);
    local.setUint16(12, dia, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, dados.length, true);
    local.setUint32(22, dados.length, true);
    local.setUint16(26, nome.length, true);
    partes.push(new Uint8Array(local.buffer), nome, dados);

    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true);
    c.setUint16(4, 20, true);
    c.setUint16(6, 20, true);
    c.setUint16(8, 0x0800, true);
    c.setUint16(10, 0, true);
    c.setUint16(12, hora, true);
    c.setUint16(14, dia, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, dados.length, true);
    c.setUint32(24, dados.length, true);
    c.setUint16(28, nome.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nome);
    offset += 30 + nome.length + dados.length;
  }
  const tamCentral = central.reduce((t, p) => t + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true);
  fim.setUint32(16, offset, true);
  const tudo = [...partes, ...central, new Uint8Array(fim.buffer)];
  const out = new Uint8Array(tudo.reduce((t, p) => t + p.length, 0));
  let pos = 0;
  for (const p of tudo) { out.set(p, pos); pos += p.length; }
  return out;
}

/* ---------- Planilha ---------- */

const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// estilos (índices de cellXfs abaixo)
const ESTILO = { cabecalho: 1, dinheiro: 2, data: 3, pct: 4 };

const xmlEsc = (s) => String(s)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function coluna(i) {
  let s = '';
  let n = i + 1;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// dias desde 30/12/1899, como o Excel conta as datas
export function serialData(iso) {
  const { y, m, d } = parts(iso);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
}

function celula(ref, valor, tipo) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (tipo === 'data') return `<c r="${ref}" s="${ESTILO.data}"><v>${serialData(valor)}</v></c>`;
  if (tipo === 'dinheiro') return `<c r="${ref}" s="${ESTILO.dinheiro}"><v>${(Number(valor) || 0) / 100}</v></c>`;
  if (tipo === 'pct') return `<c r="${ref}" s="${ESTILO.pct}"><v>${Number(valor) || 0}</v></c>`;
  if (typeof valor === 'number' && Number.isFinite(valor)) return `<c r="${ref}"><v>${valor}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(valor)}</t></is></c>`;
}

function folha({ colunas, linhas }) {
  const ultima = coluna(colunas.length - 1);
  const cab = `<row r="1">${colunas.map((c, i) => `<c r="${coluna(i)}1" t="inlineStr" s="${ESTILO.cabecalho}"><is><t>${xmlEsc(c.titulo)}</t></is></c>`).join('')}</row>`;
  const corpo = linhas.map((l, r) => `<row r="${r + 2}">${l.map((v, i) => celula(`${coluna(i)}${r + 2}`, v, colunas[i].tipo)).join('')}</row>`).join('');
  const larguras = colunas.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.largura || 14}" customWidth="1"/>`).join('');
  return `${XML}<worksheet xmlns="${NS}" xmlns:r="${NS_R}">`
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
    + '<sheetFormatPr defaultRowHeight="15"/>'
    + `<cols>${larguras}</cols>`
    + `<sheetData>${cab}${corpo}</sheetData>`
    + (linhas.length ? `<autoFilter ref="A1:${ultima}${linhas.length + 1}"/>` : '')
    + '</worksheet>';
}

const ESTILOS = `${XML}<styleSheet xmlns="${NS}">`
  + '<numFmts count="3"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy"/><numFmt numFmtId="166" formatCode="0.00&quot;%&quot;"/></numFmts>'
  + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF3F3F3"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="5">'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

// abas: [{ nome, colunas: [{ titulo, tipo?, largura? }], linhas: [[...]] }]
export function gerarXlsx(abas) {
  const nomeAba = (s) => String(s).replace(/[[\]:*?/\\]/g, ' ').slice(0, 31);
  const arquivos = [
    {
      nome: '[Content_Types].xml',
      dados: `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
        + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        + '<Default Extension="xml" ContentType="application/xml"/>'
        + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
        + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
        + '</Types>',
    },
    {
      nome: '_rels/.rels',
      dados: `${XML}<Relationships xmlns="${NS_PKG}"><Relationship Id="rId1" Type="${NS_R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    },
    {
      nome: 'xl/workbook.xml',
      dados: `${XML}<workbook xmlns="${NS}" xmlns:r="${NS_R}"><bookViews><workbookView/></bookViews><sheets>`
        + abas.map((a, i) => `<sheet name="${xmlEsc(nomeAba(a.nome))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
        + '</sheets></workbook>',
    },
    {
      nome: 'xl/_rels/workbook.xml.rels',
      dados: `${XML}<Relationships xmlns="${NS_PKG}">`
        + abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${NS_R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
        + `<Relationship Id="rId${abas.length + 1}" Type="${NS_R}/styles" Target="styles.xml"/></Relationships>`,
    },
    { nome: 'xl/styles.xml', dados: ESTILOS },
    ...abas.map((a, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, dados: folha(a) })),
  ];
  return zip(arquivos);
}

/* ---------- Os dados do app ---------- */

const SITUACAO = {
  paga: 'Paga', aberta: 'Aberta', parcial: 'Parcial', hoje: 'Vence hoje', atrasada: 'Atrasada',
  quitado: 'Quitado', atrasado: 'Em atraso', 'em-dia': 'Em dia',
};

export function abasDoApp(d, hoje) {
  const clientes = new Map(d.clientes.map((c) => [c.id, c]));
  const emps = new Map(d.emprestimos.map((e) => [e.id, e]));
  const nome = (e) => clientes.get(e?.clienteId)?.nome || 'Cliente removido';
  const resumos = new Map(d.emprestimos.map((e) => [e.id, resumoEmprestimo(e, d.pagamentos, hoje)]));
  const ordenados = [...d.emprestimos].sort((a, b) => a.n - b.n);

  const abaClientes = {
    nome: 'Clientes',
    colunas: [
      { titulo: 'Nome', largura: 26 }, { titulo: 'Telefone', largura: 16 }, { titulo: 'CPF', largura: 16 },
      { titulo: 'Endereço', largura: 30 }, { titulo: 'Observações', largura: 30 }, { titulo: 'Cliente desde', tipo: 'data', largura: 13 },
      { titulo: 'Empréstimos', largura: 12 }, { titulo: 'Em aberto', tipo: 'dinheiro', largura: 14 },
    ],
    linhas: [...d.clientes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')).map((c) => {
      const seus = d.emprestimos.filter((e) => e.clienteId === c.id);
      const aberto = seus.reduce((t, e) => t + resumos.get(e.id).saldo, 0);
      return [c.nome, c.tel ? fmtPhone(c.tel) : '', c.cpf, c.end, c.obs, c.criadoEm || null, seus.length, aberto];
    }),
  };

  const abaEmprestimos = {
    nome: 'Empréstimos',
    colunas: [
      { titulo: 'Nº', largura: 6 }, { titulo: 'Cliente', largura: 24 }, { titulo: 'Data', tipo: 'data', largura: 12 },
      { titulo: 'Valor', tipo: 'dinheiro', largura: 14 }, { titulo: 'Tipo', largura: 11 }, { titulo: 'Juros', largura: 18 },
      { titulo: 'Juros sobre', largura: 14 }, { titulo: 'Intervalo', largura: 11 }, { titulo: 'Parcelas', largura: 9 },
      { titulo: 'Total', tipo: 'dinheiro', largura: 14 }, { titulo: 'Recebido', tipo: 'dinheiro', largura: 14 },
      { titulo: 'Em aberto', tipo: 'dinheiro', largura: 14 }, { titulo: 'Situação', largura: 11 }, { titulo: 'Anotação', largura: 28 },
    ],
    linhas: ordenados.map((e) => {
      const r = resumos.get(e.id);
      return [
        e.n, nome(e), e.data, e.valor, ehSoJuros(e) ? 'Só juros' : 'Parcelado', taxaTexto(e),
        ehSoJuros(e) ? '' : MODELOS[modeloDe(e.modelo)]?.nome || '', PERIODOS[e.periodo]?.nome || '',
        ehSoJuros(e) ? '' : e.parcelas.length, r.total, r.pago, r.saldo, SITUACAO[r.status] || r.status, e.obs,
      ];
    }),
  };

  const abaParcelas = {
    nome: 'Parcelas',
    colunas: [
      { titulo: 'Empréstimo', largura: 11 }, { titulo: 'Cliente', largura: 24 }, { titulo: 'Parcela', largura: 10 },
      { titulo: 'Vencimento', tipo: 'data', largura: 12 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 14 },
      { titulo: 'Pago', tipo: 'dinheiro', largura: 14 }, { titulo: 'Falta', tipo: 'dinheiro', largura: 14 },
      { titulo: 'Multa hoje', tipo: 'dinheiro', largura: 13 }, { titulo: 'Situação', largura: 11 },
    ],
    linhas: ordenados.flatMap((e) => resumos.get(e.id).parcelas.map((p) => [
      e.n, nome(e), ehSoJuros(e) ? `Juros ${p.n}` : `${p.n}/${e.parcelas.length}`, p.venc, p.valor, p.pago, p.saldo,
      p.encargos.total || null, SITUACAO[p.status] || p.status,
    ])),
  };

  const abaPagamentos = {
    nome: 'Pagamentos',
    colunas: [
      { titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Cliente', largura: 24 }, { titulo: 'Empréstimo', largura: 11 },
      { titulo: 'Valor', tipo: 'dinheiro', largura: 14 }, { titulo: 'Multa', tipo: 'dinheiro', largura: 12 },
      { titulo: 'Total recebido', tipo: 'dinheiro', largura: 15 }, { titulo: 'Juros (estimado)', tipo: 'dinheiro', largura: 15 },
      { titulo: 'Emprestado devolvido', tipo: 'dinheiro', largura: 18 }, { titulo: 'Forma', largura: 13 }, { titulo: 'Observação', largura: 28 },
    ],
    linhas: [...d.pagamentos].sort((a, b) => a.data.localeCompare(b.data)).map((p) => {
      const e = emps.get(p.emprestimoId);
      return [p.data, nome(e), e?.n ?? '', p.valor, p.multa || null, p.valor + (p.multa || 0), jurosDoPagamento(e, p), p.amortizacao || null, p.forma, p.obs];
    }),
  };

  const ORIGEM = { emprestimo: 'Empréstimo', pagamento: 'Recebimento', lancamento: 'Avulso' };
  const abaCaixa = {
    nome: 'Caixa',
    colunas: [
      { titulo: 'Data', tipo: 'data', largura: 12 }, { titulo: 'Tipo', largura: 9 }, { titulo: 'Origem', largura: 13 },
      { titulo: 'Descrição', largura: 36 }, { titulo: 'Valor', tipo: 'dinheiro', largura: 14 },
    ],
    linhas: [
      ...(d.config.saldoInicial ? [[null, 'Entrada', 'Saldo inicial', 'Saldo inicial do caixa', d.config.saldoInicial]] : []),
      ...[...movimentosCaixa(d)].reverse().map((m) => [m.data, m.tipo === 'entrada' ? 'Entrada' : 'Saída', ORIGEM[m.origem], m.descricao, m.tipo === 'entrada' ? m.valor : -m.valor]),
    ],
  };

  return [abaClientes, abaEmprestimos, abaParcelas, abaPagamentos, abaCaixa];
}

export function planilhaDoApp(d, hoje) {
  return gerarXlsx(abasDoApp(d, hoje));
}
