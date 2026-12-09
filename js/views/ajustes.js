// Ajustes e backup: uma lista de opções (título, explicação e botões), em grupos.
import * as store from '../store.js';
import { APP } from '../marca.js';
import { esc, fmtDate, fmtNum, money, parseDecimal, parseMoney, decimalInput, moneyInput, diffDays, plural, dataLocal } from '../format.js';
import { icon, campo, segmentado, lerForm, mostrarErros, toast, confirmar, baixarArquivo, abrirModal, fecharModal, copiarTexto } from '../ui.js';
import { ATRASO } from '../calc.js';
import * as pwa from '../instalar.js';
import { VERSAO_ATUAL } from '../novidades.js';
import { gerarExemplo } from '../exemplo.js';
import { lerTema, escolherTema } from '../tema.js';
import { temPin, pinValido, definirPin, conferirPin, tirarPin } from '../pin.js';
import { planilhaDoApp } from '../xlsx.js';
import { linkIndicar, urlIndicacao } from '../nav.js';
import * as sessao from '../sessao.js';
import * as sync from '../sync.js';
import { chamar } from '../api.js';
import { quando } from './entrar.js';
import { validarBackup, normalizar } from '../store.js';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function linha({ ic, img = '', titulo, texto, acoes = '', perigo = false }) {
  return `
    <div class="ajuste${perigo ? ' ajuste-perigo' : ''}">
      ${img || `<span class="ajuste-ic" aria-hidden="true">${icon(ic)}</span>`}
      <div class="ajuste-texto"><strong>${titulo}</strong><small>${texto}</small></div>
      ${acoes ? `<div class="ajuste-acoes">${acoes}</div>` : ''}
    </div>`;
}

const grupo = (titulo, linhas) => `<section class="card ajustes-grupo"><h2>${titulo}</h2>${linhas.join('')}</section>`;
const botao = (acao, texto, { cls = 'btn-secondary', ic = '', attrs = '' } = {}) =>
  `<button type="button" class="btn btn-sm ${cls}" data-acao="${acao}" ${attrs}>${ic ? icon(ic) : ''}<span>${texto}</span></button>`;

export function multaTexto(config) {
  if (!config.atrasoValor) return 'Sem multa por atraso';
  return config.atrasoTipo === 'fixo' ? `${money(config.atrasoValor)} por dia de atraso` : `${fmtNum(config.atrasoValor)}% ao dia de atraso`;
}

function seloBackup(d, hoje) {
  if (APP.demo) return '<span class="selo">Demonstração</span>';
  if (!d.ultimoBackup) return '<span class="selo selo-aviso">Sem backup</span>';
  const dias = diffDays(d.ultimoBackup.slice(0, 10), hoje);
  if (dias > 7) return `<span class="selo selo-aviso">Backup há ${dias} dias</span>`;
  return `<span class="selo selo-ok">Backup em ${esc(fmtDate(d.ultimoBackup.slice(0, 10)))}</span>`;
}

function linhaInstalar() {
  const texto = 'Ícone na tela inicial, tela cheia e funciona sem internet. Sem loja de aplicativos.';
  if (pwa.instalado()) return linha({ ic: 'download', titulo: 'Instalar como aplicativo', texto: 'Você já está usando o app instalado neste aparelho.' });
  const acao = pwa.podeInstalar() ? botao('instalar', 'Instalar', { cls: 'btn-primary' }) : botao('como-instalar', 'Como instalar');
  return linha({ ic: 'download', titulo: 'Instalar como aplicativo', texto, acoes: acao });
}

export function render({ d, hoje, render: redesenhar }) {
  const tema = lerTema();
  const temDados = d.clientes.length || d.emprestimos.length || d.pagamentos.length || (d.lancamentos || []).length;
  const ultimo = d.ultimoBackup ? fmtDate(d.ultimoBackup.slice(0, 10)) : 'nunca';
  const pin = temPin();
  const { config } = d;
  const contagem = `${plural(d.clientes.length, 'cliente', 'clientes')}, ${plural(d.emprestimos.length, 'empréstimo', 'empréstimos')}, ${plural(d.pagamentos.length, 'pagamento', 'pagamentos')}`;

  const contaLocal = () => grupo('Conta', [
    linha({
      ic: 'device',
      titulo: APP.demo ? 'Demonstração neste navegador' : 'Sem conta: tudo fica neste aparelho',
      texto: APP.demo
        ? 'Os dados de exemplo ficam só aqui e podem ser alterados à vontade. Seus dados de verdade ficam no app normal.'
        : 'Não precisa de cadastro nem senha, e nada sai do seu navegador. Por isso, faça backup: se o navegador for limpo ou o celular trocar, os dados somem.',
      acoes: seloBackup(d, hoje),
    }),
    linha({
      ic: 'lock',
      titulo: 'PIN para abrir o app',
      texto: pin
        ? 'Ligado. O PIN é pedido ao abrir o app e quando você volta depois de 1 minuto fora.'
        : 'Pede um PIN de 4 a 6 números ao abrir o app, para ninguém ver seus dados se pegar o celular.',
      acoes: pin ? botao('pin-trocar', 'Trocar') + botao('pin-tirar', 'Tirar', { cls: 'btn-ghost' }) : botao('pin-criar', 'Criar PIN'),
    }),
    linha({
      ic: 'file',
      titulo: 'Termos de Uso e Privacidade',
      texto: `O ${esc(APP.nome)} é um software de organização: não empresta dinheiro nem intermedia crédito.`,
      acoes: '<a class="btn btn-sm btn-secondary" href="#/termos">Termos</a><a class="btn btn-sm btn-secondary" href="#/privacidade">Privacidade</a>',
    }),
  ]);


  const u = sessao.usuario();
  const st = sync.estado;
  const linhaPin = linha({
    ic: 'lock',
    titulo: 'PIN para abrir o app',
    texto: pin
      ? 'Ligado neste aparelho. O PIN é pedido ao abrir o app e quando você volta depois de 1 minuto fora.'
      : 'Pede um PIN de 4 a 6 números ao abrir o app neste aparelho, para ninguém ver seus dados se pegar o celular.',
    acoes: pin ? botao('pin-trocar', 'Trocar') + botao('pin-tirar', 'Tirar', { cls: 'btn-ghost' }) : botao('pin-criar', 'Criar PIN'),
  });
  const contaServidor = () => grupo('Conta', [
    linha({
      ic: 'users',
      titulo: esc(u.nome),
      texto: `${esc(u.email)} · ${u.papel === 'dono' ? `dono de ${esc(sessao.dados().conta.nome || 'sua conta')}` : `funcionário de ${esc(sessao.nomeCarteira(sessao.dados().conta.dono))}`}${u.admin ? ' · administrador' : ''}`,
      acoes: botao('sair', 'Sair', { cls: 'btn-ghost', ic: 'logout' }),
    }),
    linha({ ic: 'key', titulo: 'Senha', texto: 'Trocar a senha tira a conta dos outros aparelhos.', acoes: botao('trocar-senha', 'Trocar senha') }),
    linha({
      ic: 'device',
      titulo: 'Aparelhos conectados',
      texto: `Sua conta pode ficar aberta em até ${sessao.dados().limites?.aparelhos || 3} aparelhos. Para entrar num 4º, você escolhe qual desconectar.`,
      acoes: botao('ver-aparelhos', 'Ver aparelhos'),
    }),
    linha({
      ic: 'sync',
      titulo: 'Sincronização',
      texto: st.situacao === 'ok'
        ? `Tudo salvo na sua conta${st.ultima ? ` (${esc(quando(st.ultima.toISOString()))})` : ''}. Sem internet, o app mostra o que já tinha e envia o que você lançar quando voltar.`
        : st.pendentes ? `${plural(st.pendentes, 'alteração esperando', 'alterações esperando')} para ser enviada${st.pendentes === 1 ? '' : 's'}.` : 'Conferindo com o servidor…',
      acoes: botao('sincronizar', 'Sincronizar agora'),
    }),
    ...(u.admin ? [linha({ ic: 'shield', titulo: 'Contas por indicação', texto: 'Veja quem criou conta, quem indicou, e bloqueie acessos.', acoes: '<a class="btn btn-sm btn-secondary" href="#/admin">Abrir</a>' })] : []),
    linhaPin,
    linha({
      ic: 'file',
      titulo: 'Termos de Uso e Privacidade',
      texto: `O ${esc(APP.nome)} é um software de organização: não empresta dinheiro nem intermedia crédito.`,
      acoes: '<a class="btn btn-sm btn-secondary" href="#/termos">Termos</a><a class="btn btn-sm btn-secondary" href="#/privacidade">Privacidade</a>',
    }),
  ]);
  const conta = sessao.logado() ? contaServidor() : contaLocal();
  const dono = sessao.ehDono();

  const logo = config.logo
    ? `<img class="ajuste-logo" src="${esc(config.logo)}" alt="Sua logo" width="40" height="40">`
    : '';
  const negocio = grupo('Seu negócio', [
    linha({
      ic: 'store',
      titulo: config.nomeNegocio ? esc(config.nomeNegocio) : 'Nome do negócio e Pix',
      texto: config.nomeNegocio || config.pix
        ? `Chave Pix: ${config.pix ? esc(config.pix) : 'não informada'}. Vão nas mensagens de cobrança.`
        : 'O nome e a chave Pix vão nas mensagens de cobrança.',
      acoes: botao('editar-negocio', config.nomeNegocio || config.pix ? 'Editar' : 'Preencher'),
    }),
    linha({
      ic: 'image',
      img: logo,
      titulo: 'Sua logo',
      texto: config.logo
        ? `Aparece no menu, no topo e na tela do PIN, ao lado de ${config.nomeNegocio ? `"${esc(config.nomeNegocio)}"` : 'o nome do app (preencha o nome do negócio para trocar)'}.`
        : 'Coloque a logo do seu negócio no menu, no topo e na tela do PIN.',
      acoes: `<label class="btn btn-sm btn-secondary">${icon('upload')}<span>${config.logo ? 'Trocar' : 'Enviar logo'}</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-logo hidden></label>${config.logo ? botao('tirar-logo', 'Tirar', { cls: 'btn-ghost' }) : ''}`,
    }),
    linha({
      ic: 'alert',
      titulo: 'Multa padrão por atraso',
      texto: `${esc(multaTexto(config))}. Vale para os novos empréstimos; dá para mudar em cada um.`,
      acoes: botao('editar-multa', 'Editar'),
    }),
    linha({
      ic: 'chat',
      titulo: 'Modelos de mensagem',
      texto: 'Textos de cobrança, lembrete e recibo que vão pelo WhatsApp.',
      acoes: '<a class="btn btn-sm btn-secondary" href="#/mensagens">Abrir</a>',
    }),
  ]);

  const app = grupo('App', [
    linha({
      ic: 'contrast',
      titulo: 'Aparência',
      texto: 'Automático segue o tema do aparelho.',
      acoes: `<div class="chips" role="radiogroup" aria-label="Tema">${[['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([k, t]) => `<button type="button" role="radio" aria-checked="${tema === k}" class="chip${tema === k ? ' active' : ''}" data-acao="tema" data-tema="${k}">${t}</button>`).join('')}</div>`,
    }),
    ...(sessao.logado() && !u.codigo ? [] : [linha({
      ic: 'share',
      titulo: 'Indicar para um amigo',
      texto: sessao.logado()
        ? `O cadastro é só por indicação: quem recebe o seu link consegue criar a conta. Seu código: <strong class="codigo">${esc(u.codigo)}</strong>`
        : `Mande o link do ${esc(APP.nome)} para quem também controla empréstimos.`,
      acoes: `<a class="btn btn-sm btn-secondary" href="${esc(linkIndicar())}" target="_blank" rel="noopener" data-indicar>${icon('whatsapp')}<span>Indicar</span></a>${sessao.logado() ? botao('copiar-indicacao', 'Copiar link', { cls: 'btn-ghost', ic: 'copy' }) : ''}`,
    })]),
    linhaInstalar(),
  ]);

  const backup = grupo('Backup e dados', [
    linha({
      ic: 'table',
      titulo: 'Exportar para Excel',
      texto: 'Planilha com todos os clientes, empréstimos, parcelas, pagamentos e caixa. Abre no Excel e no Google Planilhas.',
      acoes: botao('exportar-excel', 'Baixar planilha', { ic: 'download', attrs: temDados ? '' : 'disabled' }),
    }),
    linha({
      ic: 'shield',
      titulo: 'Fazer backup',
      texto: `Um arquivo com tudo (${contagem}) para guardar no Drive ou no e-mail. Último backup: ${esc(ultimo)}.`,
      acoes: botao('exportar', 'Fazer backup', { cls: 'btn-primary', ic: 'download' }),
    }),
    linha({
      ic: 'restore',
      titulo: 'Restaurar backup',
      texto: sessao.logado() ? 'Troca todos os dados da conta pelos de um arquivo de backup, em todos os aparelhos e para os funcionários. Serve também para trazer os dados da versão sem conta.' : 'Troca os dados deste aparelho pelos de um arquivo de backup.',
      acoes: `<label class="btn btn-sm btn-secondary">${icon('upload')}<span>Restaurar</span><input type="file" accept="application/json,.json" data-importar hidden></label>`,
    }),
    ...(sessao.logado() ? [] : [APP.demo
      ? linha({ ic: 'users', titulo: 'Recomeçar demonstração', texto: 'Volta aos dados de exemplo do começo.', acoes: botao('recomecar-demo', 'Recomeçar') })
      : linha({ ic: 'users', titulo: 'Carregar dados de exemplo', texto: 'Clientes e empréstimos de mentira para conhecer o app. Troca os dados atuais.', acoes: botao('carregar-exemplo', 'Carregar') })]),
    linha({
      ic: 'trash',
      titulo: 'Apagar tudo',
      texto: sessao.logado()
        ? 'Apaga clientes, empréstimos, pagamentos e lançamentos da conta, em todos os aparelhos. Não dá para desfazer.'
        : 'Apaga clientes, empréstimos, pagamentos e lançamentos deste aparelho. Não dá para desfazer.',
      acoes: botao('apagar-tudo', 'Apagar tudo', { cls: 'btn-ghost btn-danger-text', attrs: temDados ? '' : 'disabled' }),
      perigo: true,
    }),
  ]);

  return {
    titulo: sessao.logado() ? 'Conta e ajustes' : 'Ajustes e backup',
    estatico: true,
    html: `
      <header class="page-head"><div><h1>${sessao.logado() ? 'Conta e ajustes' : 'Ajustes e backup'}</h1><p class="muted">${dono ? 'Conta, seu negócio, aparência e seus dados' : 'Sua conta e este aparelho'}</p></div></header>
      ${conta}${dono ? negocio : ''}${app}${dono ? backup : ''}
      <p class="muted center small">${esc(APP.nome)} · versão ${VERSAO_ATUAL} · <a href="#/novidades">Novidades</a></p>`,
    montar(root) {
      root.querySelector('[data-importar]')?.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        ev.target.value = '';
        if (!file) return;
        const texto = await file.text();
        if (sessao.logado()) return restaurarNaConta(file.name, texto, redesenhar);
        const ok = await confirmar({ titulo: 'Restaurar backup', texto: `Os dados atuais serão trocados pelos do arquivo "${file.name}". Continuar?`, ok: 'Restaurar', perigo: true });
        if (!ok) return;
        const erro = store.importarJSON(texto);
        if (erro) toast(erro, { tipo: 'erro' });
        else toast('Backup restaurado.');
      });
      root.querySelector('[data-logo]')?.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        ev.target.value = '';
        if (!file) return;
        try {
          store.salvarConfig({ logo: await reduzirImagem(file, 256) });
          toast('Logo salva.');
        } catch {
          toast('Não deu para abrir essa imagem. Tente um PNG ou JPG.', { tipo: 'erro' });
        }
        redesenhar(true); // a página é estática: redesenha de propósito
      });
    },
  };
}

// Reduz a imagem para caber em lado x lado e devolve como data URL (WebP, ou PNG se o navegador não fizer WebP).
export async function reduzirImagem(file, lado) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * escala));
    const h = Math.max(1, Math.round(img.naturalHeight * escala));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, w, h);
    const webp = canvas.toDataURL('image/webp', 0.9);
    return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}

// No celular, o compartilhar manda direto para Drive, WhatsApp, e-mail ou Arquivos; no computador, baixa.
async function entregar(nome, conteudo, tipo, titulo) {
  const arquivo = typeof File === 'function' ? new File([conteudo], nome, { type: tipo }) : null;
  if (pwa.ehCelular() && arquivo && navigator.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo], title: titulo });
      return 'compartilhado';
    } catch (e) {
      if (e?.name === 'AbortError') return null;
      /* sem compartilhar: baixa o arquivo */
    }
  }
  baixarArquivo(nome, conteudo, tipo);
  return 'baixado';
}

async function restaurarNaConta(nome, texto, redesenhar) {
  let d;
  try { d = JSON.parse(texto); } catch { return toast('O arquivo não é um backup válido.', { tipo: 'erro' }); }
  const erro = validarBackup(d);
  if (erro) return toast(erro, { tipo: 'erro' });
  d = normalizar(d);
  const ok = await confirmar({
    titulo: 'Restaurar backup na conta',
    texto: `Todos os dados da conta serão trocados pelos do arquivo "${nome}" (${plural(d.clientes.length, 'cliente', 'clientes')}, ${plural(d.emprestimos.length, 'empréstimo', 'empréstimos')}). Vale para todos os aparelhos e funcionários. Continuar?`,
    ok: 'Restaurar',
    perigo: true,
  });
  if (!ok) return;
  const aviso = toast('Enviando o backup para a conta…', { ms: 60000 });
  try {
    await sync.substituirConta(d, (feitos, total) => { if (aviso?.querySelector) aviso.querySelector('span')?.replaceChildren(`Enviando o backup para a conta… ${feitos} de ${total}`); });
    toast('Backup restaurado na conta.');
  } catch (e) {
    toast(`Não deu para restaurar: ${e.message}`, { tipo: 'erro', ms: 8000 });
  } finally {
    aviso?.remove?.();
    redesenhar(true);
  }
}

function abrirAparelhos(lista, limite) {
  const itens = lista.map((a) => `
    <li class="row">
      <div class="row-main"><span class="ajuste-ic" aria-hidden="true">${icon('device')}</span>
        <span class="row-text"><strong>${esc(a.nome)}${a.atual ? ' <span class="selo selo-ok">Este aparelho</span>' : ''}</strong><small>Usado por último ${esc(quando(a.visto))} · desde ${esc(dataLocal(a.desde))}</small></span></div>
      ${a.atual ? '' : `<span class="row-actions"><button type="button" class="btn btn-sm btn-ghost btn-danger-text" data-acao="desconectar-aparelho" data-id="${a.id}">Desconectar</button></span>`}
    </li>`).join('');
  abrirModal({
    titulo: 'Aparelhos conectados',
    corpo: `<p class="muted">${lista.length} de ${limite} aparelhos. Desconecte os que você não usa mais (ou se perdeu um celular).</p><ul class="list">${itens}</ul>`,
    rodape: '<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Fechar</button>',
  });
}

/* ---------- Janelas ---------- */

const rodapeSalvar = (form, texto = 'Salvar') => `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
  <button type="submit" form="${form}" class="btn btn-primary">${icon('check')}<span>${texto}</span></button>`;

const campoPin = (name, label, extra = '') => campo({
  name, label, type: 'password',
  attrs: `inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" ${extra}`,
});

function abrirPin(modo) {
  const titulos = { criar: 'Criar PIN', trocar: 'Trocar PIN', tirar: 'Tirar PIN' };
  const atual = modo === 'criar' ? '' : campoPin('atual', 'PIN atual', 'autofocus');
  const novo = modo === 'tirar' ? '' : `
    <div class="grid-2">
      ${campoPin('novo', 'Novo PIN (4 a 6 números)', modo === 'criar' ? 'autofocus' : '')}
      ${campoPin('repetir', 'Repita o PIN')}
    </div>`;
  const texto = {
    criar: '<p class="muted">O PIN fica guardado só neste aparelho e não vai no backup. Se esquecer, o único jeito de voltar a usar o app é apagar os dados deste aparelho: tenha um backup em dia.</p>',
    trocar: '',
    tirar: '<p class="muted">O app vai abrir sem pedir PIN.</p>',
  }[modo];
  abrirModal({
    titulo: titulos[modo],
    corpo: `${texto}<form data-form="pin" id="form-pin" novalidate><input type="hidden" name="modo" value="${modo}">${atual}${novo}</form>`,
    rodape: rodapeSalvar('form-pin', modo === 'tirar' ? 'Tirar PIN' : 'Salvar PIN'),
  });
}

/* ---------- Formulários ---------- */

export const forms = {
  async 'senha-conta'(form) {
    const v = lerForm(form);
    if (v.nova.length < 8) return mostrarErros(form, { nova: 'Use pelo menos 8 caracteres.' });
    if (v.nova !== v.repetir) return mostrarErros(form, { repetir: 'As duas senhas não são iguais.' });
    try {
      await chamar('senha', { dados: { atual: v.atual, nova: v.nova } });
      fecharModal();
      toast('Senha trocada. Os outros aparelhos vão pedir a senha nova.');
    } catch (e) {
      if (e.campos) return mostrarErros(form, e.campos);
      toast(e.message, { tipo: 'erro' });
    }
  },
  negocio(form, ctx) {
    const v = lerForm(form);
    store.salvarConfig({ nomeNegocio: v.nomeNegocio.trim(), pix: v.pix.trim() });
    fecharModal();
    toast('Dados do negócio salvos.');
    ctx.render(true);
  },
  multa(form, ctx) {
    const v = lerForm(form);
    const atrasoTipo = v.atrasoTipo === 'fixo' ? 'fixo' : 'pct';
    const bruto = v.atrasoValor.trim();
    const atrasoValor = !bruto ? 0 : atrasoTipo === 'fixo' ? parseMoney(bruto) : parseDecimal(bruto);
    if (!Number.isFinite(atrasoValor) || atrasoValor < 0) return mostrarErros(form, { atrasoValor: 'Valor inválido.' });
    store.salvarConfig({ atrasoTipo, atrasoValor });
    fecharModal();
    toast('Multa padrão salva.');
    ctx.render(true);
  },
  async pin(form, ctx) {
    const v = lerForm(form);
    const erros = {};
    if (v.modo !== 'criar' && !(await conferirPin(v.atual || ''))) erros.atual = 'PIN atual errado.';
    if (v.modo !== 'tirar') {
      if (!pinValido(v.novo || '')) erros.novo = 'Use de 4 a 6 números.';
      else if (v.novo !== v.repetir) erros.repetir = 'Os dois PINs não são iguais.';
    }
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    if (v.modo === 'tirar') tirarPin();
    else await definirPin(v.novo);
    fecharModal();
    toast({ criar: 'PIN criado. Ele vai ser pedido ao abrir o app.', trocar: 'PIN trocado.', tirar: 'PIN tirado.' }[v.modo]);
    ctx.render(true);
  },
};

/* ---------- Ações ---------- */

export const acoes = {
  sair: (dados, el, ctx) => ctx.sair(),
  'trocar-senha'() {
    abrirModal({
      titulo: 'Trocar senha',
      corpo: `<form data-form="senha-conta" id="form-senha-conta" novalidate>
        ${campo({ name: 'atual', label: 'Senha atual', type: 'password', attrs: 'autocomplete="current-password" autofocus' })}
        ${campo({ name: 'nova', label: 'Nova senha (8 caracteres ou mais)', type: 'password', attrs: 'autocomplete="new-password"' })}
        ${campo({ name: 'repetir', label: 'Repita a nova senha', type: 'password', attrs: 'autocomplete="new-password"' })}
      </form>`,
      rodape: rodapeSalvar('form-senha-conta', 'Trocar senha'),
    });
  },
  async 'ver-aparelhos'() {
    try {
      const r = await chamar('aparelhos');
      abrirAparelhos(r.aparelhos, r.limite);
    } catch (e) {
      toast(e.message, { tipo: 'erro' });
    }
  },
  async 'desconectar-aparelho'({ id }) {
    const ok = await confirmar({ titulo: 'Desconectar aparelho', texto: 'Esse aparelho sai da conta e apaga os dados guardados nele na próxima vez que abrir o app. Desconectar?', ok: 'Desconectar', perigo: true });
    if (!ok) return;
    try {
      const r = await chamar('desconectar', { dados: { id: Number(id) } });
      abrirAparelhos(r.aparelhos, r.limite);
      toast('Aparelho desconectado.');
    } catch (e) {
      toast(e.message, { tipo: 'erro' });
    }
  },
  async sincronizar(dados, el, ctx) {
    try {
      await sync.sincronizar();
      toast('Tudo sincronizado.');
    } catch (e) {
      toast(e.message, { tipo: 'erro' });
    }
    ctx.render(true);
  },
  async 'copiar-indicacao'() {
    if (await copiarTexto(urlIndicacao())) toast('Link de indicação copiado.');
  },
  async exportar(dados, el, ctx) {
    const json = store.exportarJSON();
    const r = await entregar(`${APP.nome.toLowerCase()}-backup-${ctx.hoje}.json`, json, 'application/json', `Backup ${APP.nome}`);
    if (r === 'compartilhado') toast('Backup enviado. Guarde o arquivo em um lugar seguro.');
    else if (r === 'baixado') toast('Backup baixado. Guarde o arquivo em um lugar seguro.');
    ctx.render(true);
  },
  async 'exportar-excel'(dados, el, ctx) {
    const bytes = planilhaDoApp(ctx.d, ctx.hoje);
    const r = await entregar(`${APP.nome.toLowerCase()}-planilha-${ctx.hoje}.xlsx`, bytes, XLSX, `Planilha ${APP.nome}`);
    if (r) toast(r === 'compartilhado' ? 'Planilha enviada.' : 'Planilha baixada. Abre no Excel ou no Google Planilhas.');
  },
  'editar-negocio'(dados, el, ctx) {
    const c = ctx.d.config;
    abrirModal({
      titulo: 'Seu negócio',
      corpo: `<form data-form="negocio" id="form-negocio" novalidate>
        ${campo({ name: 'nomeNegocio', label: 'Nome que aparece nas mensagens', value: c.nomeNegocio, attrs: 'autocomplete="off" autofocus', ajuda: 'Com uma logo enviada, aparece também no menu.' })}
        ${campo({ name: 'pix', label: 'Chave Pix para receber', value: c.pix, attrs: 'autocomplete="off"', ajuda: 'Vai junto nas cobranças.' })}
      </form>`,
      rodape: rodapeSalvar('form-negocio'),
    });
  },
  'editar-multa'(dados, el, ctx) {
    const c = ctx.d.config;
    const sufixo = (t) => (t === 'fixo' ? 'R$ por dia' : '% ao dia');
    const dlg = abrirModal({
      titulo: 'Multa padrão por atraso',
      corpo: `<p class="muted">Sugerida em cada empréstimo novo. Os empréstimos que já existem continuam com a multa deles.</p>
        <form data-form="multa" id="form-multa" novalidate>
          ${segmentado({ name: 'atrasoTipo', label: 'Como cobrar', value: c.atrasoTipo, opcoes: Object.entries(ATRASO).map(([k, v]) => [k, v.nome]) })}
          ${campo({ name: 'atrasoValor', label: 'Multa por dia (deixe vazio para não cobrar)', value: c.atrasoTipo === 'fixo' ? moneyInput(c.atrasoValor) : decimalInput(c.atrasoValor), sufixo: sufixo(c.atrasoTipo), attrs: 'inputmode="decimal" autocomplete="off"' })}
        </form>`,
      rodape: rodapeSalvar('form-multa'),
    });
    const form = dlg.querySelector('form');
    form.addEventListener('change', (ev) => {
      if (ev.target.name !== 'atrasoTipo') return;
      form.querySelector('[data-campo="atrasoValor"] .affix').textContent = sufixo(ev.target.value);
    });
  },
  'pin-criar': () => abrirPin('criar'),
  'pin-trocar': () => abrirPin('trocar'),
  'pin-tirar': () => abrirPin('tirar'),
  'tirar-logo'(dados, el, ctx) {
    store.salvarConfig({ logo: '' });
    toast('Logo tirada.');
    ctx.render(true);
  },
  'como-instalar'() {
    abrirModal({ titulo: 'Instalar como aplicativo', corpo: pwa.secaoInstalar() });
  },
  tema({ tema }) {
    escolherTema(tema);
  },
  async instalar(dados, el, ctx) {
    fecharModal();
    await pwa.instalar();
    ctx.render(true);
  },
  'dispensar-instalacao'(dados, el, ctx) {
    pwa.dispensar();
    ctx.render(true);
  },
  async 'recomecar-demo'(dados, el, ctx) {
    const ok = await confirmar({ titulo: 'Recomeçar demonstração', texto: 'Voltar aos dados de exemplo do começo? O que você mudou na demonstração será apagado.', ok: 'Recomeçar' });
    if (!ok) return;
    store.substituir(gerarExemplo(ctx.hoje));
    toast('Demonstração recomeçada.');
    ctx.ir('#/painel');
  },
  async 'carregar-exemplo'(dados, el, ctx) {
    const d = ctx.d;
    if (d.clientes.length || d.emprestimos.length || d.pagamentos.length) {
      const ok = await confirmar({ titulo: 'Carregar dados de exemplo', texto: 'Os dados atuais deste aparelho serão trocados pelos de exemplo. Faça um backup antes se quiser guardar. Continuar?', ok: 'Trocar pelos de exemplo', perigo: true });
      if (!ok) return;
    }
    store.substituir(gerarExemplo(ctx.hoje));
    toast('Dados de exemplo carregados.');
    ctx.ir('#/painel');
  },
  async 'apagar-exemplo'(dados, el, ctx) {
    const ok = await confirmar({ titulo: 'Apagar exemplo', texto: 'Apagar os dados de exemplo e começar do zero?', ok: 'Apagar', perigo: true });
    if (!ok) return;
    store.apagarTudo();
    ctx.ir('#/painel');
  },
  async 'apagar-tudo'(dados, el, ctx) {
    const naConta = sessao.logado();
    const ok = await confirmar({
      titulo: 'Apagar tudo',
      texto: naConta
        ? 'Todos os clientes, empréstimos, pagamentos e lançamentos da conta serão apagados, em todos os aparelhos e para os funcionários. Baixe um backup antes se quiser guardar. Continuar?'
        : 'Todos os clientes, empréstimos, pagamentos e lançamentos deste aparelho serão apagados. Baixe um backup antes se quiser guardar. Continuar?',
      ok: 'Apagar tudo',
      perigo: true,
    });
    if (!ok) return;
    if (naConta) {
      try {
        await sync.apagarConta();
      } catch (e) {
        return toast(`Não deu para apagar: ${e.message}`, { tipo: 'erro' });
      }
      toast('Dados da conta apagados.');
      return ctx.ir('#/painel');
    }
    store.apagarTudo();
    toast('Dados apagados.');
    ctx.ir('#/painel');
  },
};
