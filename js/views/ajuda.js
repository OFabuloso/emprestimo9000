// Dúvidas, Sugestões, Suporte e Novidades.
import { APP } from '../marca.js';
import { esc, fmtDate } from '../format.js';
import { icon, campo, segmentado, lerForm, mostrarErros, toast, copiarTexto } from '../ui.js';
import { linkWhatsApp } from '../calc.js';
import { NOVIDADES, VERSAO_ATUAL, marcarNovidadesVistas } from '../novidades.js';
import * as pwa from '../instalar.js';

/* ---------- Dúvidas ---------- */

const DUVIDAS = [
  ['Qual a diferença entre juros "No total" e "Por parcela"?',
    'No total, os juros entram uma vez: R$ 1.000 a 20% em 4x dá R$ 1.200, ou 4x de R$ 300. Por parcela, os juros são cobrados em cada parcela: R$ 1.000 a 20% em 4x dá R$ 1.800, ou 4x de R$ 450. O Simulador mostra os quatro jeitos lado a lado.'],
  ['E a Tabela Price e o "Decrescente"?',
    'Na Tabela Price as parcelas são iguais e os juros são compostos sobre o que falta pagar. No Decrescente, cada parcela devolve a mesma parte do valor emprestado mais os juros sobre o saldo, então as parcelas diminuem com o tempo.'],
  ['Como funciona o empréstimo "Só juros"?',
    'O cliente paga só os juros a cada vencimento e devolve o valor emprestado quando quiser. Se ele pagar mais do que os juros, a diferença abate o valor emprestado e os juros seguintes ficam menores. Quitar no meio de um período cobra aquele período inteiro.'],
  ['Como a multa por atraso é calculada?',
    'É uma multa por dia sobre cada parcela vencida. Em porcentagem, ela é composta: 1% ao dia por 10 dias sobre R$ 100 dá R$ 10,46. Em valor fixo, é o valor por dia vezes os dias de atraso. Na hora de registrar o pagamento você pode mudar ou zerar a multa.'],
  ['O cliente pagou só uma parte. Como registro?',
    'Em "Registrar pagamento", digite o valor que ele pagou. O app aplica da parcela mais antiga para a mais nova e mostra, antes de confirmar, quais parcelas ficam pagas e o que falta.'],
  ['Como quitar um empréstimo antes do prazo?',
    'Em "Registrar pagamento", use o botão "Quitar tudo". Ele já calcula o valor certo para a data do pagamento.'],
  ['Posso editar um empréstimo depois de criado?',
    'Pode, enquanto ele não tiver pagamentos. Depois do primeiro pagamento, exclua os pagamentos antes de mudar valores ou datas, para o histórico não ficar errado.'],
  ['As mensagens do WhatsApp são enviadas sozinhas?',
    'Não. O app abre o WhatsApp com a mensagem pronta e você só toca em enviar. Em Mensagens você vê todas as cobranças do dia e marca o que já enviou. Os textos dos modelos também ficam lá.'],
  ['Onde ficam os meus dados?',
    'Só neste aparelho, no navegador. Nada vai para servidor. Por isso, faça backup em Ajustes e backup e guarde o arquivo no Drive ou no e-mail. Limpar os dados do navegador ou trocar de aparelho apaga tudo se você não tiver backup.'],
  ['Como passo os dados para outro celular ou computador?',
    'No aparelho antigo, em Ajustes e backup, toque em "Baixar backup". No novo, abra o app e use "Restaurar backup" com esse arquivo.'],
  ['Como instalo o app no celular?',
    `${pwa.PASSOS_ANDROID.replace(/<[^>]+>/g, '')} No iPhone: no Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.`],
  ['O que é o saldo em caixa?',
    'É o dinheiro que deveria estar com você: o saldo inicial, mais tudo o que entrou (pagamentos e entradas avulsas), menos tudo o que saiu (empréstimos e saídas avulsas). Veja em Entradas e saídas.'],
  ['Os juros dos relatórios são exatos?',
    'No só juros, sim. No parcelado, cada pagamento é dividido entre valor emprestado e juros na mesma proporção do empréstimo inteiro, o que dá o total certo no fim do empréstimo.'],
];

export function duvidas() {
  return {
    titulo: 'Dúvidas',
    html: `
      <header class="page-head"><div><h1>Dúvidas</h1><p class="muted">Respostas rápidas sobre como o app funciona</p></div></header>
      <section class="card faq">
        ${DUVIDAS.map(([p, r]) => `<details><summary>${esc(p)}</summary><p>${esc(r)}</p></details>`).join('')}
      </section>
      <p class="muted small">Não achou? Fale com o <a href="#/suporte">Suporte</a>.</p>`,
  };
}

/* ---------- Suporte ---------- */

function contato() {
  const s = APP.suporte || {};
  const whats = String(s.whatsapp || '').replace(/\D/g, '');
  return { whats, email: String(s.email || '').trim(), horario: s.horario || '', ok: !!(whats || s.email) };
}

function diagnostico(d) {
  return [
    `${APP.nome} versão ${VERSAO_ATUAL}${APP.demo ? ' (demonstração)' : ''}`,
    `Instalado como app: ${pwa.instalado() ? 'sim' : 'não'}`,
    `Navegador: ${navigator.userAgent}`,
    `Dados: ${d.clientes.length} clientes, ${d.emprestimos.length} empréstimos, ${d.pagamentos.length} pagamentos`,
    `Último backup: ${d.ultimoBackup ? fmtDate(d.ultimoBackup.slice(0, 10)) : 'nunca'}`,
  ].join('\n');
}

export function suporte({ d }) {
  const c = contato();
  const msg = `Olá! Preciso de ajuda com o ${APP.nome}.`;
  const canais = c.ok ? `
    <div class="btn-row">
      ${c.whats ? `<a class="btn btn-whats" href="${esc(linkWhatsApp(c.whats, msg))}" target="_blank" rel="noopener">${icon('whatsapp')}<span>Chamar no WhatsApp</span></a>` : ''}
      ${c.email ? `<a class="btn btn-secondary" href="mailto:${esc(c.email)}?subject=${encodeURIComponent(`Suporte ${APP.nome}`)}">${icon('mail')}<span>${esc(c.email)}</span></a>` : ''}
    </div>
    ${c.horario ? `<p class="muted small">Atendimento: ${esc(c.horario)}</p>` : ''}`
    : '<p class="muted">O contato do suporte ainda não foi configurado.</p>';
  return {
    titulo: 'Suporte',
    html: `
      <header class="page-head"><div><h1>Suporte</h1><p class="muted">Fale com quem cuida do app</p></div></header>
      <section class="card form-card">
        <h2>Contato</h2>
        ${canais}
      </section>
      <section class="card form-card">
        <h2>Antes de chamar</h2>
        <p>Muitas respostas já estão em <a href="#/duvidas">Dúvidas</a>. Se for um problema, mande junto as informações abaixo: elas ajudam a entender o que aconteceu e não incluem dados dos seus clientes.</p>
        <pre class="diag">${esc(diagnostico(d))}</pre>
        <button type="button" class="btn btn-secondary" data-acao="copiar-diagnostico">${icon('copy')}<span>Copiar informações</span></button>
      </section>`,
  };
}

/* ---------- Sugestões ---------- */

export function sugestoes() {
  const c = contato();
  return {
    titulo: 'Sugestões',
    estatico: true,
    html: `
      <header class="page-head"><div><h1>Sugestões</h1><p class="muted">Ideias para o app, problemas que você encontrou ou um elogio</p></div></header>
      <form class="card form-card" data-form="sugestao" id="form-sugestao" novalidate>
        ${segmentado({ name: 'tipo', label: 'Sobre o quê?', value: 'Ideia', opcoes: [['Ideia', 'Ideia'], ['Problema', 'Problema'], ['Elogio', 'Elogio']] })}
        ${campo({ name: 'texto', label: 'Conte para a gente', type: 'textarea', attrs: 'rows="5" placeholder="Ex.: seria bom poder anexar a foto do documento do cliente."' })}
        <div class="form-actions">
          ${c.whats ? `<button type="submit" class="btn btn-whats" name="canal" value="whats">${icon('whatsapp')}<span>Enviar pelo WhatsApp</span></button>` : ''}
          ${c.email ? `<button type="submit" class="btn btn-secondary" name="canal" value="email">${icon('mail')}<span>Enviar por e-mail</span></button>` : ''}
          ${c.ok ? '' : `<button type="submit" class="btn btn-primary" name="canal" value="copiar">${icon('copy')}<span>Copiar texto</span></button>`}
        </div>
        ${c.ok ? '' : '<p class="muted small">O contato do suporte ainda não foi configurado: copie o texto e mande para quem te passou o app.</p>'}
      </form>`,
  };
}

/* ---------- Novidades ---------- */

export function novidades() {
  marcarNovidadesVistas();
  return {
    titulo: 'Novidades',
    html: `
      <header class="page-head"><div><h1>Novidades</h1><p class="muted">Versão ${esc(VERSAO_ATUAL)}</p></div></header>
      ${NOVIDADES.map((n, i) => `
        <section class="card form-card novidade">
          <div class="novidade-head"><h2>${esc(n.titulo)}</h2><span class="muted small">versão ${esc(n.versao)} · ${fmtDate(n.data)}</span>${i === 0 ? '<span class="nav-badge nav-badge-novo">atual</span>' : ''}</div>
          <ul>${n.itens.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </section>`).join('')}`,
  };
}

/* ---------- Ações ---------- */

export const forms = {
  sugestao(form, ctx, ev) {
    const v = lerForm(form);
    const texto = v.texto.trim();
    if (!texto) return mostrarErros(form, { texto: 'Escreva a sua sugestão.' });
    mostrarErros(form, {});
    const canal = ev?.submitter?.value || 'copiar';
    const corpo = `[${v.tipo}] ${APP.nome} ${VERSAO_ATUAL}\n\n${texto}`;
    const c = contato();
    if (canal === 'whats' && c.whats) {
      window.open(linkWhatsApp(c.whats, corpo), '_blank', 'noopener');
    } else if (canal === 'email' && c.email) {
      location.href = `mailto:${c.email}?subject=${encodeURIComponent(`${v.tipo} - ${APP.nome}`)}&body=${encodeURIComponent(corpo)}`;
    } else {
      copiarTexto(corpo).then((ok) => toast(ok ? 'Texto copiado.' : 'Não foi possível copiar.'));
      return;
    }
    toast('Obrigado! Sua mensagem está pronta para enviar.');
  },
};

export const acoes = {
  async 'copiar-diagnostico'(dados, el, ctx) {
    toast((await copiarTexto(diagnostico(ctx.d))) ? 'Informações copiadas.' : 'Não foi possível copiar.');
  },
};
