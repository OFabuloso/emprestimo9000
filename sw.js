// Service worker: guarda os arquivos do app para abrir sem internet.
// Ao mudar qualquer arquivo do app, aumente VERSAO para os aparelhos baixarem a nova versão.
const VERSAO = 'v10';
const CACHE = `emprestimo9000-${VERSAO}`;
const ARQUIVOS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/menu.css',
  'css/ajustes.css',
  'css/conta.css',
  'fonts/archivo.woff2',
  'fonts/newsreader.woff2',
  'js/app.js',
  'js/calc.js',
  'js/exemplo.js',
  'js/format.js',
  'js/instalar.js',
  'js/marca.js',
  'js/mensagens.js',
  'js/store.js',
  'js/tema.js',
  'js/ui.js',
  'js/views/ajustes.js',
  'js/views/clientes.js',
  'js/views/emprestimos.js',
  'js/views/painel.js',
  'js/nav.js',
  'js/views/admin.js',
  'js/views/equipe.js',
  'js/views/entrar.js',
  'js/sync.js',
  'js/sessao.js',
  'js/api.js',
  'js/views/legal.js',
  'js/xlsx.js',
  'js/pin.js',
  'js/novidades.js',
  'js/views/pagamentos.js',
  'js/views/caixa.js',
  'js/views/relatorios.js',
  'js/views/simulador.js',
  'js/views/mensagens.js',
  'js/views/ajuda.js',
  'icons/icon.svg',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('emprestimo9000-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// Arquivos do app: responde do cache e atualiza em segundo plano.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // o servidor (login e dados) vai sempre direto para a rede, nunca para o cache
  if (url.pathname.includes('/api/')) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const salvo = await cache.match(req, { ignoreSearch: true });
      const rede = fetch(req)
        .then((resp) => {
          if (resp.ok) cache.put(req, resp.clone());
          return resp;
        })
        .catch(() => null);
      if (salvo) {
        e.waitUntil(rede);
        return salvo;
      }
      const resp = await rede;
      if (resp) return resp;
      if (req.mode === 'navigate') return cache.match('index.html');
      return new Response('', { status: 504, statusText: 'Sem conexão' });
    }),
  );
});
