// Telas sem login: entrar, cadastro por indicação, esqueci a senha e nova senha.
import { APP } from '../marca.js';
import { esc, dataLocal } from '../format.js';
import { icon, campo, lerForm, mostrarErros, abrirModal, fecharModal, toast } from '../ui.js';
import * as sessao from '../sessao.js';
import { chamar } from '../api.js';

function tela(titulo, subtitulo, corpo, rodape = '') {
  return `
    <div class="entrada">
      <div class="entrada-marca"><img src="icons/icon.svg" alt="" width="52" height="52"><span>${esc(APP.nome)}</span></div>
      <section class="card entrada-card">
        <h1>${titulo}</h1>
        ${subtitulo ? `<p class="muted">${subtitulo}</p>` : ''}
        ${corpo}
      </section>
      ${rodape ? `<p class="entrada-rodape muted">${rodape}</p>` : ''}
      <p class="entrada-rodape small"><a href="#/termos">Termos de Uso</a> · <a href="#/privacidade">Privacidade</a></p>
    </div>`;
}

const erroGeral = '<p class="form-erro" role="alert" hidden></p>';
const mostrarSenha = (id) => `<label class="check-linha"><input type="checkbox" data-mostrar-senha="${id}"> Mostrar senha</label>`;

function ocupado(form, sim, texto) {
  const b = form.querySelector('button[type=submit]');
  if (!b) return;
  if (sim) { b.dataset.texto = b.innerHTML; b.disabled = true; b.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${texto}</span>`; }
  else { b.disabled = false; if (b.dataset.texto) b.innerHTML = b.dataset.texto; }
}

function falha(form, e) {
  ocupado(form, false);
  if (e.campos) return mostrarErros(form, e.campos);
  const p = form.querySelector('.form-erro');
  if (p) { p.textContent = e.message; p.hidden = false; } else toast(e.message, { tipo: 'erro' });
}

function limparErro(form) {
  const p = form.querySelector('.form-erro');
  if (p) p.hidden = true;
}

function montarSenhas(root) {
  root.querySelectorAll('[data-mostrar-senha]').forEach((cb) => cb.addEventListener('change', () => {
    cb.dataset.mostrarSenha.split(',').forEach((n) => {
      const i = root.querySelector(`[name="${n}"]`);
      if (i) i.type = cb.checked ? 'text' : 'password';
    });
  }));
}

/* ---------- Entrar ---------- */

export function entrar({ query }) {
  const aviso = query.motivo ? `<p class="aviso-entrada" role="status">${icon('alert')}<span>${esc(query.motivo)}</span></p>` : '';
  return {
    titulo: 'Entrar',
    estatico: true,
    html: tela('Entrar', 'Use o e-mail e a senha da sua conta.', `
      ${aviso}
      <form data-form="entrar" novalidate>
        ${erroGeral}
        ${campo({ name: 'email', label: 'E-mail', type: 'email', attrs: 'autocomplete="username" inputmode="email" autofocus required' })}
        ${campo({ name: 'senha', label: 'Senha', type: 'password', attrs: 'autocomplete="current-password" required' })}
        <div class="linha-entre">${mostrarSenha('senha')}<a href="#/esqueci">Esqueci minha senha</a></div>
        <button type="submit" class="btn btn-primary btn-block">${icon('right')}<span>Entrar</span></button>
      </form>`,
      'Ainda não tem conta? O cadastro é só por indicação: peça o link a quem já usa o app.'),
    montar: montarSenhas,
  };
}

// Escolha do aparelho a desconectar quando já há 3 conectados.
function escolherAparelho(aparelhos, mensagem) {
  return new Promise((resolve) => {
    let escolhido = null;
    const itens = aparelhos.map((a, i) => `
      <label class="aparelho-opcao">
        <input type="radio" name="aparelho" value="${a.id}" ${i === aparelhos.length - 1 ? 'checked' : ''}>
        <span class="ajuste-ic" aria-hidden="true">${icon('device')}</span>
        <span class="aparelho-texto"><strong>${esc(a.nome)}</strong><small>Usado por último ${esc(quando(a.visto))} · conectado desde ${esc(dataLocal(a.desde))}</small></span>
      </label>`).join('');
    const dlg = abrirModal({
      titulo: 'Limite de aparelhos',
      corpo: `<p class="muted">${esc(mensagem)}</p><form id="form-aparelho" class="aparelhos-lista">${itens}</form>`,
      rodape: `<button type="button" class="btn btn-secondary" data-acao="fechar-modal">Cancelar</button>
        <button type="submit" form="form-aparelho" class="btn btn-primary">Desconectar e entrar</button>`,
    });
    dlg.querySelector('#form-aparelho').addEventListener('submit', (ev) => {
      ev.preventDefault();
      escolhido = Number(new FormData(ev.target).get('aparelho')) || null;
      fecharModal();
    });
    dlg.addEventListener('close', () => resolve(escolhido), { once: true });
  });
}

export function quando(iso) {
  const ms = Date.now() - new Date(iso).getTime();
  const min = Math.round(ms / 60000);
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dias = Math.round(h / 24);
  return dias === 1 ? 'ontem' : `há ${dias} dias`;
}

/* ---------- Cadastro ---------- */

export function cadastro({ query }) {
  const codigo = (query.convite || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return {
    titulo: 'Criar conta',
    estatico: true,
    html: tela('Criar conta', 'O cadastro é só por indicação.', `
      <p class="convite-info" data-convite-info>${codigo ? 'Conferindo o link de indicação…' : 'Abra o link de indicação que recebeu ou digite o código abaixo.'}</p>
      <form data-form="cadastro" novalidate>
        ${erroGeral}
        ${campo({ name: 'convite', label: 'Código de indicação', value: codigo, attrs: 'autocomplete="off" autocapitalize="characters" maxlength="16" required' })}
        ${campo({ name: 'nome', label: 'Seu nome', attrs: 'autocomplete="name" required' })}
        ${campo({ name: 'negocio', label: 'Nome do negócio (opcional)', attrs: 'autocomplete="organization"' })}
        ${campo({ name: 'email', label: 'E-mail', type: 'email', attrs: 'autocomplete="username" inputmode="email" required' })}
        ${campo({ name: 'senha', label: 'Senha (8 caracteres ou mais)', type: 'password', attrs: 'autocomplete="new-password" minlength="8" required' })}
        ${mostrarSenha('senha')}
        <p class="small muted">Ao criar a conta, você concorda com os <a href="#/termos">Termos de Uso</a> e a <a href="#/privacidade">Política de Privacidade</a>.</p>
        <button type="submit" class="btn btn-primary btn-block">${icon('check')}<span>Criar conta</span></button>
      </form>`,
      'Já tem conta? <a href="#/entrar">Entrar</a>'),
    async montar(root) {
      montarSenhas(root);
      if (!codigo) return;
      const info = root.querySelector('[data-convite-info]');
      try {
        const r = await chamar('convite', { params: { codigo } });
        info.innerHTML = `${icon('check')}<span>Indicado por <strong>${esc(r.nome)}</strong></span>`;
        info.classList.add('ok');
        root.querySelector('[name=nome]').focus();
      } catch (e) {
        info.textContent = e.message;
        info.classList.add('erro');
      }
    },
  };
}

/* ---------- Esqueci e nova senha ---------- */

export function esqueci() {
  return {
    titulo: 'Esqueci minha senha',
    estatico: true,
    html: tela('Esqueci minha senha', 'Mandamos um link para o seu e-mail para criar uma nova senha.', `
      <form data-form="esqueci" novalidate>
        ${erroGeral}
        ${campo({ name: 'email', label: 'E-mail da conta', type: 'email', attrs: 'autocomplete="username" inputmode="email" autofocus required' })}
        <button type="submit" class="btn btn-primary btn-block">${icon('mail')}<span>Enviar link</span></button>
      </form>`,
      'Funcionário? Peça ao dono da conta para trocar a sua senha. · <a href="#/entrar">Voltar</a>'),
  };
}

export function redefinir({ query }) {
  return {
    titulo: 'Nova senha',
    estatico: true,
    html: tela('Criar nova senha', 'Depois disso, todos os aparelhos precisam entrar de novo.', `
      <form data-form="redefinir" novalidate>
        ${erroGeral}
        <input type="hidden" name="token" value="${esc(query.token || '')}">
        ${campo({ name: 'senha', label: 'Nova senha (8 caracteres ou mais)', type: 'password', attrs: 'autocomplete="new-password" minlength="8" autofocus required' })}
        ${campo({ name: 'repetir', label: 'Repita a nova senha', type: 'password', attrs: 'autocomplete="new-password" required' })}
        ${mostrarSenha('senha,repetir')}
        <button type="submit" class="btn btn-primary btn-block">${icon('check')}<span>Salvar nova senha</span></button>
      </form>`,
      '<a href="#/entrar">Voltar para entrar</a>'),
    montar: montarSenhas,
  };
}

/* ---------- Formulários ---------- */

export const forms = {
  async entrar(form, ctx) {
    limparErro(form);
    const v = lerForm(form);
    const erros = {};
    if (!v.email.trim()) erros.email = 'Informe o e-mail.';
    if (!v.senha) erros.senha = 'Informe a senha.';
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    ocupado(form, true, 'Entrando…');
    try {
      await sessao.entrar(v.email, v.senha);
    } catch (e) {
      if (e.codigo !== 'limite_aparelhos') return falha(form, e);
      ocupado(form, false);
      const derrubar = await escolherAparelho(e.corpo.aparelhos || [], e.message);
      if (!derrubar) return;
      ocupado(form, true, 'Entrando…');
      try {
        await sessao.entrar(v.email, v.senha, derrubar);
      } catch (e2) {
        return falha(form, e2);
      }
    }
    await ctx.aposEntrar();
  },
  async cadastro(form, ctx) {
    limparErro(form);
    const v = lerForm(form);
    const erros = {};
    if (!v.convite.trim()) erros.convite = 'Informe o código de indicação.';
    if (!v.nome.trim()) erros.nome = 'Informe seu nome.';
    if (!v.email.trim()) erros.email = 'Informe o e-mail.';
    if (v.senha.length < 8) erros.senha = 'Use pelo menos 8 caracteres.';
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    ocupado(form, true, 'Criando…');
    try {
      await sessao.cadastrar({ convite: v.convite.trim().toUpperCase(), nome: v.nome, negocio: v.negocio, email: v.email, senha: v.senha });
    } catch (e) {
      return falha(form, e);
    }
    toast('Conta criada. Bem-vindo!');
    await ctx.aposEntrar();
  },
  async esqueci(form) {
    limparErro(form);
    const v = lerForm(form);
    if (!v.email.trim()) return mostrarErros(form, { email: 'Informe o e-mail.' });
    ocupado(form, true, 'Enviando…');
    try {
      const r = await chamar('esqueci', { dados: { email: v.email } });
      form.outerHTML = `<p class="msg-ok">${icon('check')}<span>${esc(r.mensagem)}</span></p><a class="btn btn-secondary btn-block" href="#/entrar">Voltar para entrar</a>`;
    } catch (e) {
      falha(form, e);
    }
  },
  async redefinir(form, ctx) {
    limparErro(form);
    const v = lerForm(form);
    if (v.senha.length < 8) return mostrarErros(form, { senha: 'Use pelo menos 8 caracteres.' });
    if (v.senha !== v.repetir) return mostrarErros(form, { repetir: 'As duas senhas não são iguais.' });
    ocupado(form, true, 'Salvando…');
    try {
      await chamar('redefinir', { dados: { token: v.token, senha: v.senha } });
    } catch (e) {
      return falha(form, e);
    }
    toast('Senha nova salva. Entre com ela.');
    ctx.ir('#/entrar');
  },
};
