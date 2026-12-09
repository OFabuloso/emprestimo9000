// Funcionários e cobradores: cada um com o próprio login e a própria carteira de clientes.
import { esc, money, plural } from '../format.js';
import { icon, avatar, campo, lerForm, mostrarErros, abrirModal, fecharModal, toast, confirmar, vazio } from '../ui.js';
import { painel } from '../calc.js';
import * as sessao from '../sessao.js';
import { chamar } from '../api.js';
import { quando } from './entrar.js';

let lista = null; // última lista vinda do servidor
let limite = 5;
let carregando = null;

// Os dados de uma carteira (null = clientes do dono).
export function daCarteira(d, carteira) {
  const cli = new Set(d.clientes.filter((c) => (c.carteira ?? null) === carteira).map((c) => c.id));
  const emprestimos = d.emprestimos.filter((e) => cli.has(e.clienteId));
  const ids = new Set(emprestimos.map((e) => e.id));
  return { ...d, clientes: d.clientes.filter((c) => cli.has(c.id)), emprestimos, pagamentos: d.pagamentos.filter((p) => ids.has(p.emprestimoId)) };
}

export function numerosCarteira(d, carteira, hoje) {
  const sub = daCarteira(d, carteira);
  const p = painel(sub, hoje);
  return {
    clientes: sub.clientes.length,
    emprestado: sub.emprestimos.reduce((t, e) => t + (e.valor || 0), 0),
    recebido: sub.pagamentos.reduce((t, x) => t + (x.valor || 0) + (x.multa || 0), 0),
    aReceber: p.aReceber,
    emAtraso: p.emAtraso,
  };
}

function cartaoCarteira(titulo, sub, n, link) {
  return `
    <a class="carteira" href="${link}">
      <span class="carteira-topo"><strong>${esc(titulo)}</strong><small>${sub}</small></span>
      <span class="carteira-num"><small>Emprestado</small><b>${money(n.emprestado)}</b></span>
      <span class="carteira-num"><small>Recebido</small><b class="ok">${money(n.recebido)}</b></span>
      <span class="carteira-num"><small>Em atraso</small><b class="${n.emAtraso ? 'perigo' : ''}">${money(n.emAtraso)}</b></span>
    </a>`;
}

function linhaFuncionario(f, n) {
  const estado = f.ativo ? `${plural(f.aparelhos, 'aparelho conectado', 'aparelhos conectados')}${f.ultimoAcesso ? ` · entrou ${esc(quando(f.ultimoAcesso))}` : ' · ainda não entrou'}` : 'Desativado: não consegue entrar';
  return `
    <li class="row${f.ativo ? '' : ' row-apagada'}">
      <div class="row-main">
        ${avatar(f.nome)}
        <span class="row-text"><strong>${esc(f.nome)}</strong><small>${esc(f.email)} · ${estado}</small><small>${plural(n.clientes, 'cliente', 'clientes')} na carteira</small></span>
      </div>
      <span class="row-actions">
        <a class="btn btn-sm btn-ghost" href="#/clientes?carteira=${f.id}">Carteira</a>
        ${f.aparelhos ? `<button type="button" class="btn btn-sm btn-ghost" data-acao="equipe-desconectar" data-id="${f.id}" title="Tira o login de todos os aparelhos dele">Desconectar</button>` : ''}
        <button type="button" class="btn btn-sm btn-secondary" data-acao="equipe-editar" data-id="${f.id}">${icon('edit')}<span>Editar</span></button>
      </span>
    </li>`;
}

export function render({ d, hoje, render: redesenhar }) {
  if (!sessao.comServidor()) {
    return {
      titulo: 'Funcionários e cobradores',
      html: `<header class="page-head"><h1>Funcionários e cobradores</h1></header>
        ${vazio({ ic: 'users', titulo: 'Precisa de conta', texto: 'Funcionários com login próprio funcionam na versão com conta (no seu servidor). Nesta versão os dados ficam só neste aparelho.' })}`,
    };
  }
  if (!sessao.ehDono()) {
    return { titulo: 'Funcionários', html: vazio({ ic: 'users', titulo: 'Só o dono da conta vê esta página' }) };
  }
  if (!lista && !carregando) {
    carregando = carregar().catch((e) => toast(e.message, { tipo: 'erro' })).finally(() => { carregando = null; redesenhar(true); });
  }
  const ativos = (lista || []).filter((f) => f.ativo).length;
  const cheio = ativos >= limite;
  const btnNovo = `<button type="button" class="btn btn-primary" data-acao="equipe-novo" ${cheio || !lista ? 'disabled' : ''}>${icon('plus')}<span>Novo funcionário</span></button>`;
  const meus = numerosCarteira(d, null, hoje);
  const carteiras = [
    cartaoCarteira('Você', `${plural(meus.clientes, 'cliente', 'clientes')}`, meus, '#/clientes?carteira=dono'),
    ...(lista || []).filter((f) => f.ativo || d.clientes.some((c) => c.carteira === f.id)).map((f) => {
      const n = numerosCarteira(d, f.id, hoje);
      return cartaoCarteira(f.nome, plural(n.clientes, 'cliente', 'clientes'), n, `#/clientes?carteira=${f.id}`);
    }),
  ].join('');

  const corpoLista = !lista
    ? '<p class="muted pad">Carregando…</p>'
    : lista.length
      ? `<ul class="list">${lista.map((f) => linhaFuncionario(f, numerosCarteira(d, f.id, hoje))).join('')}</ul>`
      : `<div class="pad">${vazio({ ic: 'users', titulo: 'Nenhum funcionário ainda', texto: 'Cadastre quem cobra ou empresta por você. Cada um entra com o próprio e-mail e senha.', acoes: btnNovo })}</div>`;

  return {
    titulo: 'Funcionários e cobradores',
    estatico: true,
    html: `
      <header class="page-head"><div><h1>Funcionários e cobradores</h1><p class="muted">${lista ? `${ativos} de ${limite} vagas usadas` : ''}</p></div>${btnNovo}</header>
      <section class="card equipe-regras">
        <p>Cadastre até ${limite} funcionários ou cobradores, cada um com o próprio login.</p>
        <ul>
          <li>Cada um vê <strong>só os clientes da carteira dele</strong>: não vê o caixa, os relatórios nem os clientes dos outros.</li>
          <li>Ele cadastra cliente, lança empréstimo e registra pagamento. <strong>Não exclui nada</strong> e não altera o que já foi lançado.</li>
          <li>Você vê tudo, com a operação de cada um separada: emprestado, recebido e em atraso.</li>
          <li>Cada login funciona em até 3 aparelhos.</li>
        </ul>
      </section>
      <section class="card">
        <div class="card-head"><h2>Por carteira</h2></div>
        <div class="carteiras">${carteiras}</div>
      </section>
      <section class="card">
        <div class="card-head"><h2>Equipe</h2>${lista ? `<span class="count">${lista.length}</span>` : ''}</div>
        ${corpoLista}
      </section>
      ${cheio ? `<p class="muted small center">Para cadastrar outro, desative um funcionário (os clientes dele continuam na carteira e você pode passá-los para outro).</p>` : ''}`,
  };
}

async function carregar() {
  const r = await chamar('equipe');
  lista = r.funcionarios;
  limite = r.limite;
  await sessao.atualizar().catch(() => {}); // nomes da equipe para as carteiras
}

export function limparCache() {
  lista = null;
}

function abrirForm(f = null) {
  abrirModal({
    titulo: f ? `Editar ${f.nome}` : 'Novo funcionário',
    corpo: `
      <form data-form="funcionario" id="form-funcionario" novalidate>
        <input type="hidden" name="id" value="${f?.id || ''}">
        ${campo({ name: 'nome', label: 'Nome', value: f?.nome, attrs: 'autocomplete="off" autofocus required' })}
        ${campo({ name: 'email', label: 'E-mail (é o login dele)', type: 'email', value: f?.email, attrs: 'autocomplete="off" inputmode="email" required' })}
        ${campo({ name: 'senha', label: f ? 'Nova senha (deixe vazio para manter)' : 'Senha inicial (8 caracteres ou mais)', type: 'text', attrs: `autocomplete="off" minlength="8" ${f ? '' : 'required'}`, ajuda: f ? 'Trocar a senha desconecta os aparelhos dele.' : 'Passe a senha para ele. Depois ele pode trocar em Ajustes.' })}
        ${f ? `<label class="check-linha"><input type="checkbox" name="ativo" ${f.ativo ? 'checked' : ''}> Ativo (pode entrar no app)</label>` : ''}
      </form>`,
    rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
      ${f ? '' : '<button type="button" class="btn btn-ghost" data-acao="gerar-senha">Gerar senha</button>'}
      <button type="submit" form="form-funcionario" class="btn btn-primary">${icon('check')}<span>Salvar</span></button>`,
  });
}

export const forms = {
  async funcionario(form, ctx) {
    const v = lerForm(form);
    const id = Number(v.id) || 0;
    const ativo = id ? !!form.querySelector('[name=ativo]')?.checked : true;
    const atual = lista?.find((f) => f.id === id);
    if (atual?.ativo && !ativo) {
      const ok = await confirmar({ titulo: 'Desativar funcionário', texto: `${atual.nome} sai de todos os aparelhos e não consegue mais entrar. Os clientes dele continuam com você. Desativar?`, ok: 'Desativar', perigo: true });
      if (!ok) return;
    }
    try {
      const r = await chamar('equipe-salvar', { dados: { id, nome: v.nome, email: v.email, senha: v.senha, ativo } });
      lista = r.funcionarios;
      fecharModal();
      toast(id ? 'Funcionário atualizado.' : `${v.nome} cadastrado. Passe o e-mail e a senha para ele entrar.`, { ms: 7000 });
      await sessao.atualizar().catch(() => {});
      ctx.render(true);
    } catch (e) {
      if (e.campos) return mostrarErros(form, e.campos);
      toast(e.message, { tipo: 'erro' });
    }
  },
};

export const acoes = {
  'equipe-novo': () => abrirForm(),
  'equipe-editar': ({ id }) => abrirForm(lista?.find((f) => f.id === Number(id))),
  'gerar-senha'() {
    const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
    const b = crypto.getRandomValues(new Uint8Array(10));
    const senha = [...b].map((x) => letras[x % letras.length]).join('');
    const campoSenha = document.querySelector('#form-funcionario [name=senha]');
    if (campoSenha) { campoSenha.value = senha; campoSenha.focus(); campoSenha.select(); }
  },
  async 'equipe-desconectar'({ id }, el, ctx) {
    const f = lista?.find((x) => x.id === Number(id));
    if (!f) return;
    const ok = await confirmar({ titulo: 'Desconectar aparelhos', texto: `Tirar o login de ${f.nome} de todos os aparelhos? Ele vai precisar entrar de novo com a senha.`, ok: 'Desconectar' });
    if (!ok) return;
    try {
      lista = (await chamar('equipe-desconectar', { dados: { id: f.id } })).funcionarios;
      toast('Aparelhos desconectados.');
      ctx.render(true);
    } catch (e) {
      toast(e.message, { tipo: 'erro' });
    }
  },
};
