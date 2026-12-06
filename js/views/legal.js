// Termos de Uso e Política de Privacidade.
// Texto-base escrito para este app: peça para um advogado revisar antes de oferecer o app a outras pessoas.
import { APP } from '../marca.js';
import { esc } from '../format.js';

const ATUALIZADO = '6 de dezembro de 2026';

function contatoTexto() {
  const { whatsapp, email } = APP.suporte || {};
  if (email) return `pelo e-mail <a href="mailto:${esc(email)}">${esc(email)}</a>`;
  if (whatsapp) return 'pelo WhatsApp indicado em <a href="#/suporte">Suporte</a>';
  return 'pelos canais da página <a href="#/suporte">Suporte</a>';
}

function pagina(titulo, subtitulo, secoes, outra) {
  return {
    titulo,
    html: `
      <header class="page-head"><div><h1>${titulo}</h1><p class="muted">${subtitulo} · atualizado em ${ATUALIZADO}</p></div></header>
      <article class="card form-card legal">
        ${secoes.map(([h, corpo]) => `<section><h2>${h}</h2>${corpo}</section>`).join('')}
      </article>
      <p class="muted small center"><a href="${outra[0]}">${outra[1]}</a> · <a href="#/ajustes">Voltar para Ajustes</a></p>`,
  };
}

export function termos() {
  const n = esc(APP.nome);
  return pagina('Termos de Uso', 'Regras para usar o app', [
    ['1. O que é o app', `
      <p>O ${n} é um <strong>software de organização</strong>: serve para anotar clientes, empréstimos, parcelas, pagamentos e entradas e saídas, fazer contas de juros e preparar mensagens de cobrança.</p>
      <p>O ${n} <strong>não empresta dinheiro, não intermedia crédito, não recebe nem transfere valores e não cobra ninguém</strong> em seu nome. Ele não participa das operações que você registra.</p>`],
    ['2. Sua responsabilidade', `
      <p>As operações anotadas no app são suas. Cabe a você:</p>
      <ul>
        <li>cumprir as leis que valem para a sua atividade, inclusive os <strong>limites legais de juros</strong> e as regras sobre quem pode emprestar dinheiro com cobrança de juros;</li>
        <li>cobrar de forma respeitosa, sem ameaça, constrangimento ou exposição do cliente;</li>
        <li>conferir os valores antes de combinar qualquer coisa: as contas do app ajudam, mas não substituem a sua conferência;</li>
        <li>tratar os dados dos seus clientes como manda a lei (veja a <a href="#/privacidade">Política de Privacidade</a>).</li>
      </ul>`],
    ['3. Seus dados e backups', `
      <p>Não há conta nem servidor: tudo fica salvo no navegador deste aparelho. Se o navegador for limpo, o aparelho for trocado ou perdido, os dados somem. <strong>Fazer backup é responsabilidade sua</strong>, pelo botão em Ajustes.</p>
      <p>O PIN de abertura protege contra quem pegar o aparelho, mas não substitui a senha de bloqueio do próprio celular. Quem esquece o PIN só consegue voltar a usar o app apagando os dados deste aparelho.</p>`],
    ['4. Mensagens pelo WhatsApp', `
      <p>O app só abre o WhatsApp com o texto pronto. Quem decide enviar é você, e o envio segue as regras do WhatsApp.</p>`],
    ['5. Sem garantias', `
      <p>O app é oferecido como está, sem garantia de que vai funcionar sem falhas em todos os aparelhos. Não nos responsabilizamos por perda de dados, por valores combinados com base nas contas do app nem pelas operações que você faz.</p>`],
    ['6. Mudanças', `
      <p>Estes termos podem mudar. A data de atualização fica no topo desta página e as mudanças importantes aparecem em <a href="#/novidades">Novidades</a>. Dúvidas: ${contatoTexto()}.</p>`],
  ], ['#/privacidade', 'Política de Privacidade']);
}

export function privacidade() {
  const n = esc(APP.nome);
  return pagina('Política de Privacidade', 'Como os dados são tratados', [
    ['Resumo', `
      <p><strong>Os dados que você digita ficam só neste aparelho.</strong> O ${n} não tem servidor de dados, não pede cadastro e não vê nada do que você anota.</p>`],
    ['Quais dados o app guarda', `
      <ul>
        <li>os dados dos seus clientes que você digitar: nome, telefone, CPF, endereço e observações;</li>
        <li>empréstimos, parcelas, pagamentos, entradas e saídas;</li>
        <li>seus ajustes: nome do negócio, chave Pix, logo, modelos de mensagem e o resumo do PIN (o PIN em si não é guardado).</li>
      </ul>`],
    ['Onde ficam', `
      <p>No armazenamento do navegador deste aparelho. Nada disso é enviado para nós. Os dados só saem do aparelho quando <strong>você</strong> faz isso: ao baixar um backup ou uma planilha, ou ao mandar uma mensagem pelo WhatsApp. A partir daí valem as regras de onde você guardou ou enviou.</p>`],
    ['Rastreamento', `
      <p>O app não usa cookies de publicidade nem ferramentas de análise de uso. O site é hospedado no GitHub Pages, que pode registrar dados técnicos de acesso, como o endereço IP, conforme a política de privacidade do GitHub.</p>`],
    ['Os dados dos seus clientes (LGPD)', `
      <p>Pela Lei Geral de Proteção de Dados, quem decide sobre os dados dos clientes é você. Por isso:</p>
      <ul>
        <li>anote só o que precisa para controlar os empréstimos;</li>
        <li>avise seus clientes que guarda esses dados e para quê;</li>
        <li>proteja o aparelho, os backups e as planilhas, que têm dados pessoais;</li>
        <li>apague os dados de quem não é mais cliente quando não precisar mais deles.</li>
      </ul>`],
    ['Apagar tudo', `
      <p>Em Ajustes, <strong>Apagar tudo</strong> remove todos os dados deste aparelho. Backups e planilhas que você baixou continuam onde você os guardou.</p>`],
    ['Contato', `<p>Dúvidas sobre privacidade: ${contatoTexto()}.</p>`],
  ], ['#/termos', 'Termos de Uso']);
}
