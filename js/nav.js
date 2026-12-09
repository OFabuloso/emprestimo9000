// Menu do app: barra lateral no computador e gaveta ("Mais") no celular.
// Uma lista só de itens alimenta os dois.
import { icon } from './ui.js';
import { painel } from './calc.js';
import { esc, fmtDate } from './format.js';
import { APP } from './marca.js';
import { enviadosHoje } from './mensagens.js';
import { temNovidade } from './novidades.js';
import * as sessao from './sessao.js';
import { estado as estadoSync } from './sync.js';

export const MENU = [
  { id: 'painel', nome: 'Painel', ic: 'home' },
  { id: 'emprestimos', nome: 'Empréstimos', ic: 'money' },
  { id: 'pagamentos', nome: 'Pagamentos', ic: 'receipt' },
  { id: 'caixa', nome: 'Entradas e saídas', ic: 'arrows', so: 'dono' },
  { id: 'relatorios', nome: 'Relatórios', ic: 'chart', so: 'dono' },
  { id: 'clientes', nome: 'Clientes', ic: 'users' },
  { id: 'equipe', nome: 'Funcionários', ic: 'cracha', so: 'dono-conta' },
  { id: 'simulador', nome: 'Simulador', ic: 'calculator' },
  { id: 'mensagens', nome: 'Mensagens', ic: 'chat' },
  { id: 'admin', nome: 'Contas', ic: 'shield', so: 'admin' },
  { separador: true },
  { id: 'duvidas', nome: 'Dúvidas', ic: 'help' },
  { id: 'sugestoes', nome: 'Sugestões', ic: 'bulb' },
  { id: 'suporte', nome: 'Suporte', ic: 'headset' },
];

const KEY_RECOLHIDO = 'emprestimo9000:menu-recolhido';

function contagens(d, hoje) {
  if (!d.emprestimos.length) return { cobrar: 0, pendentes: 0 };
  const p = painel(d, hoje);
  const enviados = enviadosHoje(hoje);
  const pendentes = p.cobrar.filter((i) => !enviados.has(`${i.emprestimo.id}:${i.parcela.n}`)).length;
  return { cobrar: p.cobrar.length, pendentes };
}

function item({ id, nome, ic }, badge = '') {
  return `<a href="#/${id}" data-nav="${id}" title="${esc(nome)}">${icon(ic)}<span class="nav-nome">${esc(nome)}</span>${badge}</a>`;
}

// quem pode ver cada item do menu
export function podeVer(so) {
  if (!so) return true;
  if (so === 'dono') return sessao.ehDono();
  if (so === 'dono-conta') return sessao.comServidor() && sessao.ehDono();
  if (so === 'admin') return sessao.ehAdmin();
  return false;
}

// Com conta, o link leva o código de indicação de quem indicou (o cadastro só funciona com ele).
export function urlIndicacao() {
  const codigo = sessao.usuario()?.codigo;
  if (sessao.comServidor() && codigo) return `${location.origin}${location.pathname}#/cadastro?convite=${codigo}`;
  return APP.site;
}

export function linkIndicar() {
  const texto = sessao.comServidor()
    ? `Use meu link de indicação para criar sua conta no ${APP.nome}, o app de controle de empréstimos com cobrança pelo WhatsApp: ${urlIndicacao()}`
    : `Conheça o ${APP.nome}: controle de empréstimos com cobrança pelo WhatsApp. Funciona no celular e no computador. ${APP.site}`;
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

const podeIndicar = () => !sessao.comServidor() || !!sessao.usuario()?.codigo;

function statusRodape(d) {
  if (!sessao.comServidor()) {
    const ultimo = d.ultimoBackup ? `Backup em ${fmtDate(d.ultimoBackup.slice(0, 10))}` : 'Ainda sem backup';
    return { classe: d.ultimoBackup ? '' : ' status-aviso', titulo: APP.demo ? 'Demonstração' : 'Salvo neste aparelho', sub: ultimo, dica: 'Os dados ficam salvos só neste aparelho' };
  }
  const nome = sessao.usuario()?.nome || '';
  const e = estadoSync;
  const pend = e.pendentes ? `${e.pendentes} ${e.pendentes === 1 ? 'alteração' : 'alterações'} para enviar` : '';
  if (e.situacao === 'offline') return { classe: ' status-aviso', titulo: 'Sem internet', sub: pend || 'Mostrando o que já estava salvo', dica: 'O que você lançar é enviado quando a internet voltar' };
  if (e.situacao === 'erro') return { classe: ' status-erro', titulo: 'Erro ao sincronizar', sub: pend || 'Tentando de novo', dica: e.erro?.message || '' };
  if (e.situacao === 'enviando' || e.situacao === 'pendente') return { classe: ' status-enviando', titulo: 'Sincronizando…', sub: pend || nome, dica: '' };
  return { classe: '', titulo: 'Sincronizado', sub: nome, dica: 'Seus dados estão salvos na sua conta' };
}

// Com uma logo enviada em Ajustes, o menu e o topo mostram a logo e o nome do negócio.
export function aplicarMarca(d) {
  const logo = d.config.logo;
  const nome = (logo && d.config.nomeNegocio) || APP.nome;
  document.querySelectorAll('.brand img').forEach((img) => {
    const src = logo || 'icons/icon.svg';
    if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    img.classList.toggle('logo-propria', !!logo);
  });
  document.querySelectorAll('[data-app-nome]').forEach((el) => { if (el.textContent !== nome) el.textContent = nome; });
}

export function renderMenu(d, hoje) {
  aplicarMarca(d);
  const nav = document.getElementById('side-nav');
  const pe = document.getElementById('side-foot');
  if (!nav || !pe) return;
  const c = contagens(d, hoje);
  const bolha = (n, tipo, rotulo) => (n ? `<span class="nav-badge nav-badge-${tipo}" aria-label="${n} ${rotulo}">${n > 99 ? '99+' : n}</span>` : '');
  nav.innerHTML = MENU.filter((m) => m.separador || podeVer(m.so)).map((m) => {
    if (m.separador) return '<hr class="nav-sep">';
    if (m.id === 'painel') return item(m, bolha(c.cobrar, 'danger', 'para cobrar hoje'));
    if (m.id === 'mensagens') return item(m, bolha(c.pendentes, 'brand', 'mensagens para enviar'));
    return item(m);
  }).join('');

  // no celular, "Mais" fica marcado nas páginas que não estão na barra de baixo
  const naBarra = ['painel', 'emprestimos', 'clientes', 'pagamentos'];
  document.querySelector('.tab-mais')?.classList.toggle('ativo', !naBarra.includes(document.body.dataset.secao));

  const st = statusRodape(d);
  pe.innerHTML = `
    <div class="side-status" title="${esc(st.dica)}">
      <span class="status-ponto${st.classe}" aria-hidden="true"></span>
      <span class="nav-nome"><strong>${esc(st.titulo)}</strong><small>${esc(st.sub)}</small></span>
    </div>
    <a href="#/novidades" data-nav="novidades" title="Novidades">${icon('sparkle')}<span class="nav-nome">Novidades</span>${temNovidade() ? '<span class="nav-badge nav-badge-novo">novo</span>' : ''}</a>
    ${podeIndicar() ? `<a href="${esc(linkIndicar())}" target="_blank" rel="noopener" data-indicar title="Indicar para um amigo">${icon('share')}<span class="nav-nome">Indicar para um amigo</span></a>` : ''}
    <a href="#/ajustes" data-nav="ajustes" title="${sessao.comServidor() ? 'Conta e ajustes' : 'Ajustes e backup'}">${icon('sliders')}<span class="nav-nome">${sessao.comServidor() ? 'Conta e ajustes' : 'Ajustes e backup'}</span></a>`;
}

/* ---------- Gaveta (celular) e menu recolhido (computador) ---------- */

export function abrirMenu() {
  if (document.body.classList.contains('menu-aberto')) return;
  document.body.classList.add('menu-aberto');
  document.querySelector('.menu-fundo')?.removeAttribute('hidden');
  // o gesto de voltar fecha a gaveta
  if (!history.state?.menu) history.pushState({ menu: true }, '');
  document.querySelector('#side-nav a')?.focus({ preventScroll: true });
}

export function fecharMenu({ porVoltar = false } = {}) {
  if (!document.body.classList.contains('menu-aberto')) return;
  document.body.classList.remove('menu-aberto');
  document.querySelector('.menu-fundo')?.setAttribute('hidden', '');
  if (!porVoltar && history.state?.menu) history.replaceState(null, '');
}

function aplicarRecolhido(sim) {
  document.body.classList.toggle('menu-recolhido', sim);
  const b = document.querySelector('[data-menu-recolher]');
  if (b) {
    b.setAttribute('aria-label', sim ? 'Abrir menu' : 'Recolher menu');
    b.title = sim ? 'Abrir menu' : 'Recolher menu';
  }
}

export function iniciarMenu() {
  try { aplicarRecolhido(localStorage.getItem(KEY_RECOLHIDO) === '1'); } catch { aplicarRecolhido(false); }

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-menu-abrir]')) { e.preventDefault(); abrirMenu(); return; }
    if (e.target.closest('[data-menu-fechar]')) { e.preventDefault(); fecharMenu(); return; }
    if (e.target.closest('[data-menu-recolher]')) {
      e.preventDefault();
      const sim = !document.body.classList.contains('menu-recolhido');
      aplicarRecolhido(sim);
      try { localStorage.setItem(KEY_RECOLHIDO, sim ? '1' : '0'); } catch { /* sem armazenamento */ }
      return;
    }
    // no celular, o compartilhar nativo é melhor que abrir o WhatsApp direto
    const indicar = e.target.closest('[data-indicar]');
    if (indicar && navigator.share && matchMedia('(pointer: coarse)').matches) {
      e.preventDefault();
      const texto = sessao.comServidor() ? `Use meu link de indicação para criar sua conta no ${APP.nome}.` : `Conheça o ${APP.nome}: controle de empréstimos com cobrança pelo WhatsApp.`;
      navigator.share({ title: APP.nome, text: texto, url: urlIndicacao() }).catch(() => {});
      return;
    }
    // escolher um item fecha a gaveta
    if (e.target.closest('.sidebar a')) fecharMenu();
  });
  window.addEventListener('popstate', () => fecharMenu({ porVoltar: true }));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharMenu();
  });
}
