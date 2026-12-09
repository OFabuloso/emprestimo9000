// Chamadas ao servidor (api/index.php?acao=...). Mesmo endereço do app: o login vai num cookie protegido.
const BASE = 'api/index.php?acao=';

export class ErroApi extends Error {
  constructor(status, corpo = {}) {
    super(corpo.mensagem || 'Erro ao falar com o servidor.');
    this.status = status;
    this.codigo = corpo.erro || 'erro';
    this.campos = corpo.campos || null;
    this.corpo = corpo;
  }
  get semInternet() {
    return this.status === 0;
  }
}

const ouvintesSessao = new Set();
// chamado quando o servidor diz que a sessão acabou (outro aparelho, senha trocada, bloqueio)
export function aoPerderSessao(fn) {
  ouvintesSessao.add(fn);
}

const ACOES_DE_ENTRADA = new Set(['entrar', 'cadastrar', 'esqueci', 'redefinir', 'convite', 'status']);

export async function chamar(acao, { dados, params, metodo = dados ? 'POST' : 'GET', tempo = 20000 } = {}) {
  const url = BASE + encodeURIComponent(acao) + (params ? `&${new URLSearchParams(params)}` : '');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), tempo);
  let r;
  try {
    r = await fetch(url, {
      method: metodo,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: metodo === 'POST' ? { 'Content-Type': 'application/json', 'X-E9K': '1' } : { 'X-E9K': '1' },
      body: metodo === 'POST' ? JSON.stringify(dados || {}) : undefined,
      signal: ctrl.signal,
    });
  } catch {
    throw new ErroApi(0, { erro: 'sem_internet', mensagem: 'Sem conexão com o servidor. Confira a internet.' });
  } finally {
    clearTimeout(t);
  }
  let corpo;
  try {
    corpo = await r.json();
  } catch {
    corpo = { erro: 'resposta', mensagem: 'O servidor respondeu algo inesperado.' };
    if (r.ok) throw new ErroApi(r.status, corpo);
  }
  if (!r.ok) {
    const erro = new ErroApi(r.status, corpo);
    if (r.status === 401 && !ACOES_DE_ENTRADA.has(acao)) ouvintesSessao.forEach((fn) => fn(erro));
    throw erro;
  }
  return corpo;
}

// Existe servidor do Emprestimo9000 neste endereço? (No GitHub Pages e nas demonstrações, não.)
export async function temServidor() {
  try {
    const r = await chamar('status', { tempo: 5000 });
    return r?.app === 'emprestimo9000' && r.instalado === true;
  } catch {
    return false;
  }
}
