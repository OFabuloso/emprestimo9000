// Administrador: contas criadas por indicação, com bloqueio e senha provisória.
import { esc, plural, dataLocal } from '../format.js';
import { icon, avatar, toast, confirmar, abrirModal, vazio, copiarTexto } from '../ui.js';
import * as sessao from '../sessao.js';
import { chamar } from '../api.js';
import { quando } from './entrar.js';

let contas = null;
let carregando = null;

export function render({ render: redesenhar }) {
  if (!sessao.ehAdmin()) return { titulo: 'Contas', html: vazio({ ic: 'shield', titulo: 'Só o administrador vê esta página' }) };
  if (!contas && !carregando) {
    carregando = chamar('admin-contas').then((r) => { contas = r.contas; })
      .catch((e) => toast(e.message, { tipo: 'erro' }))
      .finally(() => { carregando = null; redesenhar(true); });
  }
  const linhas = (contas || []).map((c) => `
    <li class="row${c.ativa ? '' : ' row-apagada'}">
      <div class="row-main">
        ${avatar(c.dono)}
        <span class="row-text">
          <strong>${esc(c.nome)}${c.sua ? ' <span class="selo">Sua conta</span>' : ''}${c.ativa ? '' : ' <span class="selo selo-aviso">Bloqueada</span>'}</strong>
          <small>${esc(c.dono)} · ${esc(c.email)}</small>
          <small>${c.indicadoPor ? `Indicado por ${esc(c.indicadoPor)}` : 'Conta inicial'} · desde ${esc(dataLocal(c.desde))} · ${c.ultimoAcesso ? `entrou ${esc(quando(c.ultimoAcesso))}` : 'nunca entrou'}</small>
          <small>${plural(c.clientes, 'cliente', 'clientes')} · ${plural(c.funcionarios, 'funcionário', 'funcionários')} · ${plural(c.aparelhos, 'aparelho conectado', 'aparelhos conectados')}</small>
        </span>
      </div>
      ${c.sua ? '' : `<span class="row-actions">
        <button type="button" class="btn btn-sm btn-ghost" data-acao="admin-senha" data-id="${c.id}">Senha provisória</button>
        <button type="button" class="btn btn-sm ${c.ativa ? 'btn-ghost btn-danger-text' : 'btn-secondary'}" data-acao="admin-bloquear" data-id="${c.id}" data-ativa="${c.ativa ? '0' : '1'}">${c.ativa ? 'Bloquear' : 'Desbloquear'}</button>
      </span>`}
    </li>`).join('');
  return {
    titulo: 'Contas',
    estatico: true,
    html: `
      <header class="page-head"><div><h1>Contas</h1><p class="muted">${contas ? plural(contas.length, 'conta criada', 'contas criadas') : 'Carregando…'} · cadastro só por indicação</p></div>
        <button type="button" class="btn btn-secondary" data-acao="admin-atualizar">${icon('restore')}<span>Atualizar</span></button></header>
      <section class="card">${contas ? `<ul class="list">${linhas}</ul>` : '<p class="muted pad">Carregando…</p>'}</section>
      <p class="muted small center">Bloquear tira o dono e os funcionários da conta de todos os aparelhos e invalida o link de indicação dela.</p>`,
  };
}

export const acoes = {
  'admin-atualizar'(dados, el, ctx) {
    contas = null;
    ctx.render(true);
  },
  async 'admin-bloquear'({ id, ativa }, el, ctx) {
    const c = contas?.find((x) => x.id === Number(id));
    if (!c) return;
    const bloquear = ativa === '0';
    const ok = await confirmar({
      titulo: bloquear ? 'Bloquear conta' : 'Desbloquear conta',
      texto: bloquear ? `${c.nome} (${c.dono}) e os funcionários dela saem de todos os aparelhos e não conseguem entrar. Bloquear?` : `Liberar o acesso de ${c.nome} de novo?`,
      ok: bloquear ? 'Bloquear' : 'Desbloquear',
      perigo: bloquear,
    });
    if (!ok) return;
    try {
      await chamar('admin-conta', { dados: { id: c.id, ativa: !bloquear } });
      c.ativa = !bloquear;
      toast(bloquear ? 'Conta bloqueada.' : 'Conta desbloqueada.');
      ctx.render(true);
    } catch (e) {
      toast(e.message, { tipo: 'erro' });
    }
  },
  async 'admin-senha'({ id }) {
    const c = contas?.find((x) => x.id === Number(id));
    if (!c) return;
    const ok = await confirmar({ titulo: 'Senha provisória', texto: `Criar uma senha nova para ${c.dono} (${c.email})? A senha atual deixa de valer e os aparelhos dele saem da conta.`, ok: 'Criar senha' });
    if (!ok) return;
    try {
      const { senha } = await chamar('admin-senha', { dados: { id: c.id } });
      abrirModal({
        titulo: 'Senha provisória criada',
        corpo: `<p>Passe esta senha para <strong>${esc(c.dono)}</strong>. Ela aparece só agora.</p>
          <p class="senha-mostrada">${esc(senha)}</p>
          <p class="muted small">Peça para trocar em Ajustes → Trocar senha depois de entrar.</p>`,
        rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Fechar</button>
          <button type="button" class="btn btn-primary" data-acao="copiar-senha" data-senha="${esc(senha)}">${icon('copy')}<span>Copiar</span></button>`,
      });
    } catch (e) {
      toast(e.message, { tipo: 'erro' });
    }
  },
  async 'copiar-senha'({ senha }) {
    if (await copiarTexto(senha)) toast('Senha copiada.');
  },
};
