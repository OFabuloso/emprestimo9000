// Ponto de entrada: rotas, eventos e registro do service worker.
import * as store from './store.js';
import { APP } from './marca.js';
import { today, normalize } from './format.js';
import { iniciarModal, fecharModal, toast, confirmar } from './ui.js';
import * as painel from './views/painel.js';
import * as clientes from './views/clientes.js';
import * as emprestimos from './views/emprestimos.js';
import * as ajustes from './views/ajustes.js';
import * as pagamentos from './views/pagamentos.js';
import * as caixa from './views/caixa.js';
import * as relatorios from './views/relatorios.js';
import * as simulador from './views/simulador.js';
import * as mensagensView from './views/mensagens.js';
import * as ajuda from './views/ajuda.js';
import * as legal from './views/legal.js';
import { renderMenu, iniciarMenu, fecharMenu } from './nav.js';
import { gerarExemplo } from './exemplo.js';
import { iniciarTema } from './tema.js';
import * as pwa from './instalar.js';
import { iniciarPin, tirarPin, desbloquear } from './pin.js';
import * as sessao from './sessao.js';
import * as sync from './sync.js';
import { aoPerderSessao, temServidor } from './api.js';
import * as entrada from './views/entrar.js';
import * as equipe from './views/equipe.js';
import * as admin from './views/admin.js';

const ROTAS = [
  [/^\/(painel)?$/, painel.render],
  [/^\/clientes$/, clientes.lista],
  [/^\/clientes\/([^/]+)$/, clientes.detalhe, ['id']],
  [/^\/emprestimos$/, emprestimos.lista],
  [/^\/emprestimos\/novo$/, emprestimos.formulario],
  [/^\/emprestimos\/([^/]+)\/editar$/, emprestimos.formulario, ['id']],
  [/^\/emprestimos\/([^/]+)$/, emprestimos.detalhe, ['id']],
  [/^\/ajustes$/, ajustes.render],
  [/^\/pagamentos$/, pagamentos.lista],
  [/^\/caixa$/, caixa.render],
  [/^\/relatorios$/, relatorios.render],
  [/^\/simulador$/, simulador.render],
  [/^\/mensagens$/, mensagensView.render],
  [/^\/duvidas$/, ajuda.duvidas],
  [/^\/sugestoes$/, ajuda.sugestoes],
  [/^\/suporte$/, ajuda.suporte],
  [/^\/novidades$/, ajuda.novidades],
  [/^\/termos$/, legal.termos, [], { aberta: true }],
  [/^\/privacidade$/, legal.privacidade, [], { aberta: true }],
  [/^\/equipe$/, equipe.render],
  [/^\/admin$/, admin.render],
  // sem login (só no modo com servidor)
  [/^\/entrar$/, entrada.entrar, [], { publica: true }],
  [/^\/cadastro$/, entrada.cadastro, [], { publica: true }],
  [/^\/esqueci$/, entrada.esqueci, [], { publica: true }],
  [/^\/redefinir$/, entrada.redefinir, [], { publica: true, aberta: true }],
];

// o que o funcionário não pode abrir nem fazer (o servidor também recusa)
const ROTAS_SO_DONO = [/^\/caixa$/, /^\/relatorios$/, /^\/emprestimos\/[^/]+\/editar$/, /^\/equipe$/];
const ACOES_SO_DONO = new Set([
  'excluir-pagamento', 'excluir-emprestimo', 'excluir-cliente', 'lanc-novo', 'lanc-editar', 'lanc-excluir', 'saldo-inicial',
  'restaurar-mensagens', 'relatorio-csv', 'relatorio-ano', 'exportar', 'exportar-excel', 'carregar-exemplo', 'apagar-exemplo',
  'recomecar-demo', 'apagar-tudo', 'editar-negocio', 'editar-multa', 'tirar-logo',
]);
const FORMS_SO_DONO = new Set(['negocio', 'multa', 'lancamento', 'saldo-inicial', 'mensagens-modelos']);
const SEM_SESSAO = 'emprestimo9000:sem-sessao';

const ACOES = {
  ...clientes.acoes,
  ...emprestimos.acoes,
  ...ajustes.acoes,
  ...pagamentos.acoes,
  ...caixa.acoes,
  ...relatorios.acoes,
  ...mensagensView.acoes,
  ...ajuda.acoes,
  ...equipe.acoes,
  ...admin.acoes,
  'fechar-modal': () => fecharModal(),
  recarregar: () => location.reload(),
};

const FORMS = {
  ...clientes.forms, ...emprestimos.forms, ...ajustes.forms, ...pagamentos.forms, ...caixa.forms,
  ...simulador.forms, ...mensagensView.forms, ...ajuda.forms, ...entrada.forms, ...equipe.forms,
};

const main = document.getElementById('view');
let rotaAtual = null;
let paginaEstatica = false;

function lerHash() {
  const bruto = decodeURI(location.hash.replace(/^#/, '')) || '/painel';
  const [path, qs = ''] = bruto.split('?');
  const query = Object.fromEntries(new URLSearchParams(qs));
  return { path, query };
}

function ctx() {
  return { d: store.get(), hoje: today(), ir, render, aposEntrar, sair };
}

function ir(hash) {
  if (location.hash === hash) render(true);
  else location.hash = hash;
}

// force=false vem de mudança nos dados: páginas de formulário não são redesenhadas
// para não apagar o que a pessoa está digitando.
function render(force = false) {
  const { path, query } = lerHash();
  const chave = location.hash;
  if (!force && chave === rotaAtual && paginaEstatica) return;

  let view = null;
  let params = {};
  let opcoes = {};
  for (const [re, fn, nomes = [], op = {}] of ROTAS) {
    const m = path.match(re);
    if (m) {
      view = fn;
      opcoes = op;
      nomes.forEach((n, i) => { params[n] = m.at(i + 1); });
      break;
    }
  }
  const semSessao = sessao.comServidor() && !sessao.logado();
  if (!view || (semSessao && !opcoes.publica && !opcoes.aberta) || (opcoes.publica && !semSessao && !opcoes.aberta)) {
    location.replace(semSessao ? '#/entrar' : '#/painel');
    return;
  }
  if (sessao.ehFuncionario() && ROTAS_SO_DONO.some((re) => re.test(path))) {
    toast('Esta parte é só para o dono da conta.');
    location.replace('#/painel');
    return;
  }
  document.body.classList.toggle('tela-entrada', semSessao);

  const v = view({ ...ctx(), params, query });
  const mudouRota = chave !== rotaAtual;
  const scroll = window.scrollY;
  main.innerHTML = v.html;
  if (mudouRota) {
    // entrada suave da tela nova (animação .entra no CSS); recomeça a cada troca de página
    main.classList.remove('entra');
    void main.offsetWidth;
    main.classList.add('entra');
  }
  document.title = `${v.titulo} · ${APP.nome}${APP.demo ? ' (demonstração)' : ''}`;

  const secao = path.split('/')[1] || 'painel';
  document.body.dataset.secao = secao;
  renderMenu(store.get(), today());
  document.body.dataset.estatico = v.estatico ? 'sim' : 'nao';
  document.querySelectorAll('[data-nav]').forEach((a) => {
    if (a.dataset.nav === secao) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });

  rotaAtual = chave;
  paginaEstatica = !!v.estatico;
  v.montar?.(main);

  if (mudouRota) {
    window.scrollTo(0, 0);
    main.querySelector('h1')?.focus({ preventScroll: true });
  } else {
    window.scrollTo(0, scroll);
  }
}

/* ---------- Eventos (delegados) ---------- */

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-acao]');
  if (!el || el.disabled) return;
  const fn = ACOES[el.dataset.acao];
  if (!fn) return;
  e.preventDefault();
  if (sessao.ehFuncionario() && ACOES_SO_DONO.has(el.dataset.acao)) {
    toast('Só o dono da conta pode fazer isso.');
    return;
  }
  fn({ ...el.dataset }, el, ctx());
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form[data-form]');
  if (!form) return;
  e.preventDefault();
  if (sessao.ehFuncionario() && FORMS_SO_DONO.has(form.dataset.form)) {
    toast('Só o dono da conta pode fazer isso.');
    return;
  }
  FORMS[form.dataset.form]?.(form, ctx(), e);
});

// Busca nas listas sem redesenhar a página.
document.addEventListener('input', (e) => {
  const campo = e.target.closest('[data-filtro-lista]');
  if (!campo) return;
  const termo = normalize(campo.value.trim());
  const linhas = main.querySelectorAll('.list > .row[data-busca]');
  let visiveis = 0;
  linhas.forEach((r) => {
    const ok = !termo || r.dataset.busca.includes(termo);
    r.hidden = !ok;
    if (ok) visiveis++;
  });
  const aviso = main.querySelector('.sem-resultado');
  if (aviso) aviso.hidden = visiveis > 0 || linhas.length === 0;
});

// Luz suave que acompanha o cursor sobre a nota do painel (só com mouse).
document.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const nota = e.target.closest?.('.kpi-brand');
  if (!nota) return;
  const r = nota.getBoundingClientRect();
  nota.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
  nota.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
}, { passive: true });

window.addEventListener('hashchange', () => {
  fecharModal();
  fecharMenu();
  render(true);
});

document.addEventListener('visibilitychange', () => {
  // ao voltar para o app num outro dia, atualiza atrasos e vencimentos
  if (document.visibilityState === 'visible' && !paginaEstatica) render(true);
});

let pediuPersistencia = false;
store.onChange(({ erro }) => {
  if (erro) toast(erro, { tipo: 'erro', ms: 8000 });
  if (!pediuPersistencia) {
    pediuPersistencia = true;
    store.pedirPersistencia();
  }
  render(false);
});

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwa.guardarPedido(e);
  if (!paginaEstatica || document.body.dataset.secao === 'ajustes') render(true);
});

window.addEventListener('appinstalled', () => {
  toast(`${APP.nome} instalado. Abra pelo ícone na tela inicial.`, { ms: 8000 });
  if (!paginaEstatica) render(true);
});

/* ---------- Conta (modo com servidor) ---------- */

// Abre os dados do usuário logado neste aparelho e liga a sincronização.
function abrirConta() {
  store.usarChave(sessao.chaveDados());
  store.carregar();
  document.body.dataset.papel = sessao.usuario().papel;
  sync.iniciar();
}

function fecharConta() {
  sync.parar();
  store.usarChave(SEM_SESSAO);
  delete document.body.dataset.papel;
  equipe.limparCache();
}

async function aposEntrar() {
  abrirConta();
  location.hash = '#/painel';
  render(true);
  try {
    await sync.sincronizar();
  } catch {
    /* sem internet: tenta de novo sozinho */
  }
}

async function sair({ confirmarPendentes = true } = {}) {
  const n = sync.pendentes();
  if (confirmarPendentes && n) {
    const ok = await confirmar({
      titulo: 'Sair da conta',
      texto: `Há ${n} ${n === 1 ? 'alteração' : 'alterações'} ainda não enviada${n === 1 ? '' : 's'} (falta internet). Se sair agora, ela${n === 1 ? '' : 's'} se perde${n === 1 ? '' : 'm'}. Sair mesmo assim?`,
      ok: 'Sair',
      perigo: true,
    });
    if (!ok) return;
  }
  fecharConta();
  await sessao.sair();
  location.hash = '#/entrar';
  render(true);
}

// o servidor encerrou esta sessão (outro aparelho, senha trocada, bloqueio): limpa os dados daqui
let perdendo = false;
aoPerderSessao((erro) => {
  if (perdendo || !sessao.logado()) return;
  perdendo = true;
  fecharConta();
  sessao.limpar();
  fecharModal();
  location.hash = `#/entrar?motivo=${encodeURIComponent(erro.message)}`;
  render(true);
  perdendo = false;
});

let avisouRecusa = false;
sync.aoMudar((e) => {
  renderMenu(store.get(), today());
  if (e.recusados?.length && !avisouRecusa) {
    avisouRecusa = true;
    toast(`O servidor não aceitou ${e.recusados.length === 1 ? 'uma alteração' : `${e.recusados.length} alterações`}: ${e.recusados[0].motivo}`, { tipo: 'erro', ms: 8000 });
    e.recusados = null;
    setTimeout(() => { avisouRecusa = false; }, 10000);
  }
});

/* ---------- Início ---------- */

// PIN: a tela de bloqueio entra antes de qualquer dado aparecer
async function esqueciPin() {
  const comConta = sessao.logado();
  const ok = await confirmar({
    titulo: 'Esqueceu o PIN?',
    texto: comConta
      ? 'Sem o PIN, a saída é tirar o PIN e sair da conta neste aparelho. Seus dados continuam salvos na conta: é só entrar de novo com e-mail e senha. Continuar?'
      : 'Sem o PIN não dá para abrir os dados. A saída é apagar tudo deste aparelho e tirar o PIN. Se você tiver um arquivo de backup, depois é só restaurar em Ajustes. Apagar e continuar?',
    ok: comConta ? 'Tirar PIN e sair' : 'Apagar tudo',
    perigo: true,
  });
  if (!ok) return;
  tirarPin();
  desbloquear();
  if (comConta) {
    await sair({ confirmarPendentes: false });
    toast('PIN removido. Entre de novo com seu e-mail e senha.');
    return;
  }
  store.apagarTudo();
  toast('Dados apagados e PIN removido.');
  ir('#/painel');
}

async function iniciar() {
  document.querySelectorAll('[data-app-nome]').forEach((el) => { el.textContent = APP.nome; });
  iniciarTema();
  iniciarMenu();
  iniciarModal();

  const modo = await sessao.detectar(temServidor);
  document.body.dataset.modo = modo;
  if (modo === 'servidor') {
    if (sessao.logado()) abrirConta();
    else store.usarChave(SEM_SESSAO);
  }
  const inicial = store.carregar();
  if (APP.demo) {
    // a demonstração sempre abre com dados de exemplo
    if (!inicial.clientes.length && !inicial.emprestimos.length) store.substituir(gerarExemplo(today()));
    document.querySelectorAll('.brand').forEach((el) => el.insertAdjacentHTML('beforeend', '<span class="tag-demo">Demo</span>'));
  }
  iniciarPin(() => {
    const { config } = store.get();
    return { logo: config.logo || 'icons/icon.svg', nome: (config.logo && config.nomeNegocio) || APP.nome, aoEsquecer: esqueciPin };
  });
  render(true);
  // confere a sessão e atualiza a equipe (se a sessão caiu, aoPerderSessao leva para a tela de entrar)
  if (sessao.logado()) sessao.atualizar().then(() => render(false)).catch(() => {});
}

iniciar();

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // havia versão antiga controlando a página: avisa que a nova chegou
  const tinhaVersao = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (tinhaVersao) toast('Nova versão do app pronta.', { acao: { texto: 'Atualizar', nome: 'recarregar' }, ms: 15000 });
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => { /* app segue funcionando sem cache offline */ });
  });
}
