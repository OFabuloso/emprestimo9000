import * as store from '../store.js';
import { APP } from '../marca.js';
import { esc, fmtDate, parseDecimal, parseMoney, decimalInput, moneyInput, today, plural } from '../format.js';
import { icon, campo, segmentado, lerForm, mostrarErros, toast, confirmar, baixarArquivo } from '../ui.js';
import { ATRASO } from '../calc.js';
import * as pwa from '../instalar.js';
import { CAMPOS_AJUDA } from '../mensagens.js';
import { gerarExemplo } from '../exemplo.js';


export function lerTema() {
  try { return localStorage.getItem(APP.temaKey) || 'auto'; } catch { return 'auto'; }
}

export function aplicarTema(tema = lerTema()) {
  const html = document.documentElement;
  if (tema === 'auto') html.removeAttribute('data-theme');
  else html.setAttribute('data-theme', tema);
  const escuro = tema === 'escuro' || (tema === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', escuro ? '#0f1218' : '#f4f5f7');
}

export function render({ d }) {
  const m = d.config.mensagens;
  const tema = lerTema();
  const temDados = d.clientes.length || d.emprestimos.length;
  const ultimo = d.ultimoBackup ? fmtDate(d.ultimoBackup.slice(0, 10)) : 'nunca';
  return {
    titulo: 'Ajustes',
    estatico: true,
    html: `
      <header class="page-head"><h1>Ajustes</h1></header>
      <form class="stack" data-form="ajustes" novalidate>
        <section class="card form-card">
          <h2>Seu negócio</h2>
          <div class="grid-2">
            ${campo({ name: 'nomeNegocio', label: 'Nome que aparece nas mensagens', value: d.config.nomeNegocio, attrs: 'autocomplete="off"' })}
            ${campo({ name: 'pix', label: 'Chave Pix para receber', value: d.config.pix, attrs: 'autocomplete="off"', ajuda: 'Vai junto nas cobranças.' })}
          </div>
        </section>
        <section class="card form-card">
          <h2>Multa por dia de atraso (padrão dos novos empréstimos)</h2>
          ${segmentado({ name: 'atrasoTipo', label: 'Como cobrar', value: d.config.atrasoTipo, opcoes: Object.entries(ATRASO).map(([k, v]) => [k, v.nome]) })}
          <div class="grid-2">
            ${campo({ name: 'atrasoValor', label: 'Multa por dia', value: d.config.atrasoTipo === 'fixo' ? moneyInput(d.config.atrasoValor) : decimalInput(d.config.atrasoValor), sufixo: d.config.atrasoTipo === 'fixo' ? 'R$ por dia' : '% ao dia', attrs: 'inputmode="decimal" autocomplete="off"' })}
          </div>
        </section>
        <section class="card form-card">
          <h2>Mensagens do WhatsApp</h2>
          <p class="help">Campos que você pode usar: ${esc(CAMPOS_AJUDA)}</p>
          ${campo({ name: 'msg_lembrete', label: 'Lembrete de vencimento', value: m.lembrete, type: 'textarea' })}
          ${campo({ name: 'msg_atraso', label: 'Cobrança de parcela atrasada', value: m.atraso, type: 'textarea' })}
          ${campo({ name: 'msg_recibo', label: 'Recibo de pagamento', value: m.recibo, type: 'textarea' })}
          <button type="button" class="btn btn-sm btn-ghost" data-acao="restaurar-mensagens">Restaurar mensagens padrão</button>
        </section>
        <div class="form-actions sticky-actions"><button type="submit" class="btn btn-primary">${icon('check')}<span>Salvar ajustes</span></button></div>
      </form>

      <section class="card form-card">
        <h2>Aparência</h2>
        <div class="chips" role="radiogroup" aria-label="Tema">
          ${[['auto', 'Automático'], ['claro', 'Claro'], ['escuro', 'Escuro']].map(([k, t]) => `<button type="button" role="radio" aria-checked="${tema === k}" class="chip${tema === k ? ' active' : ''}" data-acao="tema" data-tema="${k}">${t}</button>`).join('')}
        </div>
      </section>

      <section class="card form-card">
        <h2>Usar como app no celular</h2>
        ${pwa.secaoInstalar()}
      </section>

      <section class="card form-card">
        <h2>Backup</h2>
        <p>Os dados ficam <strong>só neste aparelho</strong>. Se o navegador for limpo ou o celular trocar, eles somem. Baixe um backup com frequência e guarde no Drive ou no e-mail.</p>
        <p class="muted">Último backup: ${esc(ultimo)} · ${plural(d.clientes.length, 'cliente', 'clientes')}, ${plural(d.emprestimos.length, 'empréstimo', 'empréstimos')}, ${plural(d.pagamentos.length, 'pagamento', 'pagamentos')}</p>
        <div class="btn-row">
          <button type="button" class="btn btn-primary" data-acao="exportar">${icon('download')}<span>Baixar backup</span></button>
          <label class="btn btn-secondary">${icon('upload')}<span>Restaurar backup</span><input type="file" accept="application/json,.json" data-importar hidden></label>
        </div>
      </section>

      <section class="card form-card">
        <h2>Dados</h2>
        <div class="btn-row">
          ${APP.demo ? '<button type="button" class="btn btn-secondary" data-acao="recomecar-demo">Recomeçar demonstração</button>' : ''}
          ${temDados || APP.demo ? '' : '<button type="button" class="btn btn-secondary" data-acao="carregar-exemplo">Carregar dados de exemplo</button>'}
          <button type="button" class="btn btn-ghost btn-danger-text" data-acao="apagar-tudo" ${temDados ? '' : 'disabled'}>${icon('trash')}<span>Apagar todos os dados</span></button>
        </div>
      </section>
      <p class="muted center small">${esc(APP.nome)} · versão 0.2</p>`,
    montar(root) {
      const form = root.querySelector('form[data-form="ajustes"]');
      form.addEventListener('change', (ev) => {
        if (ev.target.name !== 'atrasoTipo') return;
        form.querySelector('[data-campo="atrasoValor"] .affix').textContent = ev.target.value === 'fixo' ? 'R$ por dia' : '% ao dia';
      });
      root.querySelector('[data-importar]')?.addEventListener('change', async (ev) => {
        const file = ev.target.files?.[0];
        ev.target.value = '';
        if (!file) return;
        const ok = await confirmar({ titulo: 'Restaurar backup', texto: `Os dados atuais serão trocados pelos do arquivo "${file.name}". Continuar?`, ok: 'Restaurar', perigo: true });
        if (!ok) return;
        const erro = store.importarJSON(await file.text());
        if (erro) toast(erro, { tipo: 'erro' });
        else toast('Backup restaurado.');
      });
    },
  };
}

export const forms = {
  ajustes(form) {
    const v = lerForm(form);
    const atrasoTipo = v.atrasoTipo === 'fixo' ? 'fixo' : 'pct';
    const bruto = v.atrasoValor.trim();
    const atrasoValor = !bruto ? 0 : atrasoTipo === 'fixo' ? parseMoney(bruto) : parseDecimal(bruto);
    const erros = {};
    if (!Number.isFinite(atrasoValor) || atrasoValor < 0) erros.atrasoValor = 'Valor inválido.';
    if (Object.keys(erros).length) return mostrarErros(form, erros);
    mostrarErros(form, {});
    store.salvarConfig({
      nomeNegocio: v.nomeNegocio.trim(),
      pix: v.pix.trim(),
      atrasoTipo,
      atrasoValor,
      mensagens: { lembrete: v.msg_lembrete, atraso: v.msg_atraso, recibo: v.msg_recibo },
    });
    toast('Ajustes salvos.');
  },
};

export const acoes = {
  async exportar() {
    const json = store.exportarJSON();
    const nome = `${APP.nome.toLowerCase()}-backup-${today()}.json`;
    // no celular, o compartilhar manda direto para Drive, WhatsApp, e-mail ou Arquivos
    const arquivo = typeof File === 'function' ? new File([json], nome, { type: 'application/json' }) : null;
    if (pwa.ehCelular() && arquivo && navigator.canShare?.({ files: [arquivo] })) {
      try {
        await navigator.share({ files: [arquivo], title: `Backup ${APP.nome}` });
        toast('Backup enviado. Guarde o arquivo em um lugar seguro.');
        return;
      } catch (e) {
        if (e?.name === 'AbortError') return;
        /* sem compartilhar: baixa o arquivo */
      }
    }
    baixarArquivo(nome, json);
    toast('Backup baixado. Guarde o arquivo em um lugar seguro.');
  },
  tema({ tema }, el, ctx) {
    try { localStorage.setItem(APP.temaKey, tema); } catch { /* sem armazenamento */ }
    aplicarTema(tema);
    ctx.render(true);
  },
  async instalar(dados, el, ctx) {
    await pwa.instalar();
    ctx.render(true);
  },
  'dispensar-instalacao'(dados, el, ctx) {
    pwa.dispensar();
    ctx.render(true);
  },
  'restaurar-mensagens'() {
    const form = document.querySelector('form[data-form="ajustes"]');
    form.elements.msg_lembrete.value = store.MENSAGENS_PADRAO.lembrete;
    form.elements.msg_atraso.value = store.MENSAGENS_PADRAO.atraso;
    form.elements.msg_recibo.value = store.MENSAGENS_PADRAO.recibo;
    toast('Mensagens padrão de volta. Clique em Salvar ajustes para manter.');
  },
  async 'recomecar-demo'(dados, el, ctx) {
    const ok = await confirmar({ titulo: 'Recomeçar demonstração', texto: 'Voltar aos dados de exemplo do começo? O que você mudou na demonstração será apagado.', ok: 'Recomeçar' });
    if (!ok) return;
    store.substituir(gerarExemplo(ctx.hoje));
    toast('Demonstração recomeçada.');
    ctx.ir('#/painel');
  },
  'carregar-exemplo'(dados, el, ctx) {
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
    const ok = await confirmar({ titulo: 'Apagar todos os dados', texto: 'Todos os clientes, empréstimos e pagamentos deste aparelho serão apagados. Baixe um backup antes se quiser guardar. Continuar?', ok: 'Apagar tudo', perigo: true });
    if (!ok) return;
    store.apagarTudo();
    toast('Dados apagados.');
    ctx.ir('#/painel');
  },
};
