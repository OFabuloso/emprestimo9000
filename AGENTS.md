# AGENTS.md — MutuoApp (repositório `emprestimo9000`)

Guia para agentes de código (Claude, Codex, Copilot etc.) e para pessoas que vão mexer neste repositório.
Explica o que é o projeto, como ele está montado, as regras de trabalho e as armadilhas conhecidas.
Para o uso e a instalação, veja também o `README.md`.

---

## 1. O que é

App web para quem empresta dinheiro controlar clientes, empréstimos, parcelas, juros, atrasos, pagamentos, caixa e cobranças pelo WhatsApp.
É um **software de organização**: não empresta dinheiro, não intermedia crédito e não movimenta valores.

- **Público:** donos de pequenos negócios de empréstimo e seus cobradores, a maioria usando o **celular**. Os textos da interface são simples, diretos e em português do Brasil, sem jargão técnico.
- **Plataforma:** PWA (instala pelo navegador, abre sem internet), funciona no celular e no computador.
- **Nome:** **MutuoApp** a partir da versão 0.8. O protótipo se chamava **Emprestimo9000**.
  - As **chaves internas continuam com o nome antigo de propósito** e não devem ser renomeadas: `emprestimo9000:*` no `localStorage`, cookie `e9k_sessao`, cabeçalho `X-E9K`, resposta `app: "emprestimo9000"` da API, constante `E9K_VERSAO`, variáveis `E9K_*` e o nome do repositório. Renomear qualquer uma delas faz os usuários perderem dados ou sessões.
- **Referência de funcionalidades:** o app foi planejado a partir de uma engenharia reversa de `pro.kitsprontos.app`. **Não copie** código, textos, nome, logo nem cores de lá; use só como referência do que o produto precisa fazer.

### Duas formas de usar, com o mesmo código

| | Sem conta (modo local) | Com conta (modo servidor) |
|---|---|---|
| Onde roda | GitHub Pages, artefatos de demonstração, qualquer servidor estático | Hospedagem com PHP 8.1+ e MySQL/MariaDB (Hostinger) |
| Login | Não tem | E-mail e senha |
| Onde ficam os dados | Só no `localStorage` do aparelho | Banco MySQL, com cópia em cada aparelho |
| Funcionários, 3 aparelhos, indicação | Não | Sim |

O app decide sozinho ao abrir: pergunta `api/index.php?acao=status`. Se a resposta for JSON com `app: "emprestimo9000"` e `instalado: true`, entra no modo servidor; senão, modo local. Com `?demo` no endereço (ou `window.EMPRESTIMO9000_DEMO = true`), é sempre modo local com dados de exemplo.

---

## 2. Regras de trabalho

Leia antes de mudar qualquer coisa.

1. **Português do Brasil em tudo:** nomes de variáveis e funções, comentários, mensagens de commit, textos da interface e documentação. Siga os nomes já usados (`emprestimo`, `parcela`, `pagamento`, `lancamento`, `carteira`, `aparelho`...).
2. **Sem build e sem dependências no navegador.** JavaScript puro em módulos ES, CSS puro, fontes locais. Não adicione framework, bundler, TypeScript, npm de runtime nem CDN. O `package.json` só tem scripts.
3. **Outra sessão de agente também mexe neste repositório**, principalmente no visual (`css/app.css`, `js/tema.js`, ícones, nome e logo). Por isso:
   - antes de enviar, faça `git fetch` e `rebase` sobre o `main` atual;
   - nunca desfaça nem sobrescreva trabalho de outra sessão; em conflito, preserve as duas intenções;
   - para mudanças grandes, prefira um branch e um pull request.
4. **Peça confirmação ao dono do projeto** antes de qualquer coisa pública ou irreversível: publicar, apagar dados, mexer na hospedagem ou no domínio, comprar algo, mudar configurações do GitHub.
5. **Nunca commite segredos.** `api/inc/config.php` (senha do banco, gerado na instalação) está no `.gitignore` e precisa continuar fora do git.
6. **Dinheiro sempre em centavos (inteiros).** Nunca use número quebrado para dinheiro. Converta só na entrada (`parseMoney`) e na saída (`money`).
7. **Datas como texto ISO `AAAA-MM-DD`**, com contas em UTC (`addDays`, `addMonths`, `diffDays` em `js/format.js`). Datas e horas vindas do servidor chegam em UTC no formato ISO com `T` e `Z`; mostre com `dataLocal()`.
8. **Permissões são decididas no servidor.** A interface só esconde botões; toda regra de funcionário precisa existir também em `api/inc/dados.php` ou nas outras ações do servidor.
9. **Não quebre dados antigos.** `normalizar()` em `js/store.js` migra documentos de versões anteriores. Ao mudar o formato de um registro, mantenha a leitura do formato antigo.
10. **Depois de mudar arquivos servidos** (HTML, CSS, JS, ícones), aumente `VERSAO` em `sw.js` e inclua arquivos novos na lista `ARQUIVOS`. Senão os aparelhos continuam com a versão velha do cache.
11. **Versão nova para o usuário:** acrescente a entrada no começo de `NOVIDADES` e atualize `VERSAO_ATUAL` em `js/novidades.js`, `E9K_VERSAO` em `api/inc/base.php` (a API devolve em `status`) e o `README.md`.
12. **Teste antes de enviar** (seção 3) e confira no navegador as telas que mudou, no celular (390 px) e no computador, nos temas claro e escuro.

---

## 3. Rodar e testar

```bash
npm test                 # testes unitários (node --test), Node 22+
npm start                # modo local em http://localhost:8080 (python3 -m http.server)
npm run test:servidor    # testes do servidor: PHP 8.1+ com pdo_mysql, MariaDB/MySQL local, Python com requests
```

- **Unitários** (`tests/*.test.js`, 50 testes): `calc.test.js` (juros, vencimentos, atraso, alocação de pagamentos, painel, caixa, relatórios), `format.test.js`, `store.test.js` (dados vindos do servidor, carteira) e `xlsx.test.js` (planilha).
- **Servidor** (`tests/servidor/teste_api.py`, 97 verificações): instalação, proteções, login, limite de 3 aparelhos, tentativas, cadastro por indicação, funcionários e permissões, sincronização, troca de carteira, exclusão, backup, senha, recuperação por e-mail e administrador.
  - O teste apaga e recria o banco `E9K_DB_NOME` (padrão `e9k_teste_api`) com o comando `mariadb`, sobe `php -S` na porta 8771 e usa um `config.php` temporário.
  - Variáveis: `E9K_DB_HOST`, `E9K_DB_NOME`, `E9K_DB_USUARIO`, `E9K_DB_SENHA`.
- **Modo servidor na sua máquina:** crie um banco vazio e rode `E9K_CONFIG=/caminho/config.php php -S 127.0.0.1:8080 -t .`. Depois abra `/api/instalar.php`, que grava o arquivo indicado em `E9K_CONFIG`. Com `E9K_SEM_EMAIL=1` o servidor não envia e-mail, e com `E9K_EMAIL_ARQUIVO=/caminho/email.txt` grava o último e-mail num arquivo.
- O `php -S` ignora os `.htaccess`; na hospedagem (Apache/LiteSpeed) eles valem.

---

## 4. Mapa do repositório

```
index.html              casca do app: menu lateral, barra do topo, abas do celular, <main id="view">, modal e avisos
manifest.webmanifest    dados do PWA (nome, ícones, atalhos, capturas de tela)
sw.js                   service worker: cache para abrir sem internet (VERSAO + ARQUIVOS)
.htaccess               hospedagem: esconde .git, tests/, package.json, README; sw.js sem cache

css/app.css             visual base e variáveis de tema claro/escuro (mantido sobretudo pela outra sessão)
css/menu.css            menu lateral, gaveta do celular e páginas do menu (caixa, relatórios, mensagens...)
css/ajustes.css         lista de Ajustes, tela do PIN, logo própria, Termos e Privacidade
css/conta.css           entrar/cadastro, escolha de aparelho, funcionários, carteiras, regras do funcionário

js/app.js               roteador, ACOES/FORMS, eventos delegados, início, conta (abrir/sair/perder sessão)
js/marca.js             APP: nome, modo demo, chaves de armazenamento, site, contato de suporte
js/format.js            dinheiro (centavos), números, datas ISO, escape de HTML, uid, plural
js/calc.js              regras de negócio puras: juros, parcelas, atraso, alocação, painel, caixa, relatórios
js/store.js             documento local (localStorage), normalizar/migrar, onChange, aplicarRemoto
js/sync.js              fila de alterações e sincronização com o servidor
js/sessao.js            modo (local/servidor), sessão guardada, aparelho, entrar/cadastrar/sair
js/api.js               chamadas ao servidor (fetch com cookie, cabeçalho X-E9K, ErroApi)
js/ui.js                ícones SVG, campos, modal, confirmar, avisos (toast), download, copiar
js/nav.js               menu lateral por papel, rodapé com status, logo do negócio, indicação
js/tema.js              tema automático/claro/escuro (da outra sessão)
js/pin.js               PIN para abrir o app (só no aparelho) e tela de bloqueio
js/instalar.js          instalar como app (Android: prompt; iPhone: instruções)
js/mensagens.js         textos de cobrança/recibo e links do WhatsApp
js/novidades.js         histórico de versões mostrado em Novidades (VERSAO_ATUAL)
js/exemplo.js           dados de exemplo (demonstração e "Carregar dados de exemplo")
js/xlsx.js              exportação .xlsx sem biblioteca (zip sem compressão + XML do Excel)
js/views/*.js           uma tela por arquivo (ver seção 5.2)

api/index.php           servidor: entrada única, api/index.php?acao=...
api/instalar.php        instalação (uma vez): tabelas, conta do administrador, config.php
api/inc/base.php        configuração, banco (PDO), respostas JSON, proteções, sessão, e-mail
api/inc/esquema.php     tabelas (CREATE TABLE IF NOT EXISTS) e criação de conta com dono
api/inc/auth.php        entrar, sair, eu, convite, cadastrar, aparelhos, senha, esqueci/redefinir
api/inc/dados.php       sincronização (baixar/enviar) e apagar dados da conta
api/inc/equipe.php      funcionários (dono) e contas (administrador)
api/inc/.htaccess       bloqueia a pasta inc/ ao navegador

tests/                  unitários (node --test) e tests/servidor/teste_api.py
icons/logo.svg          logo sozinho, fundo transparente (azul-escuro #161d28 e cobre #b56744), para documentos e PDFs
icons/icon.svg          ícone com fundo claro #f6f4f0; icon-maskable.svg é a versão do Android; os PNGs saem desses SVGs
fonts/, screenshots/    fontes Newsreader e Archivo (OFL) e capturas de tela do manifest
```

---

## 5. Frontend

### 5.1 Início (`js/app.js` → `iniciar()`)

1. Aplica o tema, liga o menu e o modal.
2. `sessao.detectar(temServidor)` decide o modo:
   - demonstração → local;
   - sessão guardada ou servidor já visto neste aparelho → servidor (funciona sem internet);
   - senão pergunta `status`.
3. No modo servidor:
   - com sessão: `abrirConta()` troca a chave do `store` para `emprestimo9000:u<ID>:dados`, carrega, marca `body[data-papel]` e liga `sync.iniciar()`;
   - sem sessão: usa uma chave vazia (`emprestimo9000:sem-sessao`) e só deixa abrir as rotas públicas.
4. Demonstração vazia recebe `gerarExemplo()`.
5. `iniciarPin()` mostra a tela de bloqueio antes de qualquer dado, se houver PIN.
6. `render(true)`. Com sessão, `sessao.atualizar()` confere a sessão em segundo plano.

### 5.2 Rotas e telas

Roteamento por hash (`#/caminho?a=1`), na tabela `ROTAS` de `js/app.js`. Cada entrada é `[regex, função, nomesDosParâmetros, opções]`.

- `{ publica: true }`: só sem login (entrar, cadastro, esqueci).
- `{ aberta: true }`: com ou sem login (termos, privacidade, redefinir senha).
- `ROTAS_SO_DONO`: o funcionário é mandado para o painel (caixa, relatórios, editar empréstimo, equipe).

| Rota | Arquivo | Tela |
|---|---|---|
| `#/painel` | `views/painel.js` | resumo, cobrar hoje, avisos (instalar, backup, demo) |
| `#/clientes`, `#/clientes/:id` | `views/clientes.js` | lista com busca e filtro por carteira, detalhe, formulário |
| `#/emprestimos`, `/novo`, `/:id`, `/:id/editar` | `views/emprestimos.js` | lista, formulário com prévia, detalhe, pagamento |
| `#/pagamentos` | `views/pagamentos.js` | pagamentos por mês |
| `#/caixa` | `views/caixa.js` | entradas e saídas, saldo inicial, lançamentos avulsos |
| `#/relatorios` | `views/relatorios.js` | por ano e por cliente, CSV |
| `#/simulador` | `views/simulador.js` | simulação que vira empréstimo |
| `#/mensagens` | `views/mensagens.js` | cobranças do dia e modelos de mensagem |
| `#/equipe` | `views/equipe.js` | Funcionários e cobradores, números por carteira |
| `#/admin` | `views/admin.js` | contas por indicação (só administrador) |
| `#/ajustes` | `views/ajustes.js` | conta, PIN, negócio, logo, multa, aparência, indicar, instalar, Excel, backup |
| `#/duvidas`, `#/sugestoes`, `#/suporte`, `#/novidades` | `views/ajuda.js` | ajuda |
| `#/termos`, `#/privacidade` | `views/legal.js` | textos legais |
| `#/entrar`, `#/cadastro`, `#/esqueci`, `#/redefinir` | `views/entrar.js` | telas sem login |

**Contrato de uma tela:** a função recebe `ctx` e devolve um objeto.

- `ctx` tem `{ d, hoje, ir, render, aposEntrar, sair, params, query }`. `d` é o documento atual do `store`; `hoje` é a data `AAAA-MM-DD`.
- O retorno é `{ titulo, html, estatico?, montar? }`:
  - `html` é texto HTML; escape tudo o que vem do usuário com `esc()`;
  - `montar(main)` roda depois de inserir o HTML (para ouvintes que não cabem na delegação);
  - `estatico: true` faz a página **não** ser redesenhada quando os dados mudam (formulários, Ajustes), para não apagar o que a pessoa digita. Depois de salvar algo numa página estática, chame `ctx.render(true)`.

### 5.3 Eventos delegados

Não há ouvintes por botão. Tudo passa por três ouvintes em `js/app.js`:

- **Cliques:** `data-acao="nome"` chama `ACOES[nome](dataset, elemento, ctx)`. Cada tela exporta `acoes`, e `app.js` junta todas num objeto só, então os nomes precisam ser únicos entre as telas.
- **Formulários:** `<form data-form="nome">` chama `FORMS[nome](form, ctx, evento)`. Cada tela exporta `forms`. Use `lerForm(form)` para ler e `mostrarErros(form, { campo: 'mensagem' })` para os erros.
- **Busca nas listas:** `data-filtro-lista`.

Para o funcionário, `ACOES_SO_DONO` e `FORMS_SO_DONO` bloqueiam ações com um aviso, e `css/conta.css` esconde os botões com `body[data-papel="funcionario"] ...`. Ao criar uma ação que o funcionário não pode fazer, coloque o nome nessas listas **e** a regra no servidor.

### 5.4 Interface (`js/ui.js`)

- **`icon(nome)`:** ícones SVG de traço, guardados num objeto. Acrescente novos lá, no mesmo estilo (viewBox 24, `stroke`, sem preenchimento).
- **`campo({ name, label, type, value, opcoes, sufixo, ajuda, attrs })`:** gera os campos de formulário. Com `opcoes`, vira `select`; o id do campo é `f-<name>`. Use também `segmentado()` para botões de escolha.
- **Janelas:**
  - `abrirModal({ titulo, corpo, rodape })` devolve o `<dialog>`;
  - `fecharModal()` fecha;
  - o botão Voltar do celular também fecha a janela;
  - `confirmar({ titulo, texto, ok, perigo })` devolve uma promessa com verdadeiro ou falso.
- **`toast(texto, { tipo, ms, link, acao })`:** mostra um aviso e devolve o elemento.
- **Também em `ui.js`:** `baixarArquivo()`, `copiarTexto()`, `vazio()`, `avatar()`, `badge()`, `progresso()`, `navMes()`.
- **Campos no celular:** os campos de digitar usam fonte de 16 px, senão o iPhone dá zoom.

### 5.5 Dados no aparelho (`js/store.js`)

Um único documento JSON por chave do `localStorage`:

```js
{
  config: { nomeNegocio, pix, atrasoTipo: 'pct'|'fixo', atrasoValor, saldoInicial, logo, mensagens: {...} },
  clientes:    [{ id, nome, tel, cpf, end, obs, carteira?, criadoEm, criadoPor? }],
  emprestimos: [{ id, n, clienteId, data, valor, tipo: 'parcelado'|'sojuros', modelo, taxa, periodo,
                  parcelas: [{ n, venc, valor }], atraso: { tipo, valor }, obs, ... }],
  pagamentos:  [{ id, emprestimoId, data, valor, multa, amortizacao, alocacao, forma, obs }],
  lancamentos: [{ id, data, tipo: 'entrada'|'saida', valor, descricao }],
  ultimoBackup, seq, exemplo?
}
```

- Valores em centavos e datas em `AAAA-MM-DD`.
- `carteira` é o id do funcionário que cuida do cliente; `null` quer dizer o dono.
- `config.logo` só aceita imagem PNG, JPEG ou WebP embutida (data URL de até 400 KB). Isso é validado em `normalizar()`, inclusive em backups importados.
- **Funções que mudam dados:** `salvarCliente`, `excluirCliente` (apaga em cascata), `salvarEmprestimo`, `excluirEmprestimo`, `registrarPagamento`, `excluirPagamento`, `salvarLancamento`, `excluirLancamento`, `salvarConfig`, `importarJSON`, `substituir` e `apagarTudo`.
- **Avisos de mudança:** `onChange(fn)` recebe `{ remoto, erro? }`. Mudanças que vieram do servidor (`aplicarRemoto`) chegam com `remoto: true` e não voltam para a fila de envio.
- **`usarChave(chave)`:** troca o documento do usuário logado.

### 5.6 Regras de negócio (`js/calc.js`)

Funções puras, sem tocar no DOM nem no armazenamento; são o que os testes cobrem.

- **Tipos de empréstimo:**
  - `parcelado`: parcelas com vencimento;
  - `sojuros`: o cliente paga só os juros por período, e o que pagar acima disso abate o valor emprestado. Os períodos são gerados na hora (`periodosSoJuros`).
- **Modelos de juros** (`MODELOS`):
  - `total`: os juros entram uma vez e o total é dividido nas parcelas;
  - `parcela`: juros sobre o valor emprestado em cada parcela. Na versão 0.1 se chamava `simples`; `modeloDe()` converte;
  - `price`: parcelas iguais, juros compostos sobre o saldo;
  - `sac`: amortização igual, parcelas decrescentes.
- **Períodos:** `diario`, `semanal`, `quinzenal`, `mensal`, `anual`.
- **Atraso:** `atraso: { tipo: 'pct', valor }` (porcentagem ao dia, composta) ou `{ tipo: 'fixo', valor }` (centavos por dia). Empréstimos antigos têm `multaPct` e `moraDiaPct`, que continuam sendo lidos.
- **Funções principais:**
  - `alocarPagamento()` distribui um pagamento: primeiro os juros e encargos, depois o valor emprestado;
  - `valorParaQuitar()`;
  - `resumoEmprestimo()` devolve status, saldo e parcelas com situação;
  - `painel()` faz os números do painel;
  - `movimentosCaixa()` e `resumoCaixa()` fazem o caixa;
  - `relatorioAno()` e `relatorioClientes()` fazem os relatórios.

### 5.7 Sincronização (`js/sync.js`)

Vale só no modo servidor.

- **Índice e fila:** o módulo mantém um índice `"tipo:id" → JSON` do documento local. A cada mudança local, compara documento e índice, e o que mudou vira uma operação na **fila**. A fila fica em `emprestimo9000:u<ID>:fila`, então sobrevive ao app fechado sem internet.
- **`sincronizar()`:**
  1. envia a fila em lotes de 400 (`POST sync`) e aplica as versões que o servidor ajustou (número do empréstimo, carteira, `criadoPor`);
  2. baixa o que mudou desde o cursor (`GET sync?desde=N`), guardado em `emprestimo9000:u<ID>:cursor`.
- **Proteção da fila:** registros que ainda estão na fila não são sobrescritos pelo que vem do servidor (`manter` em `aplicarRemoto`).
- **Recusas:** se o servidor recusar algo (`recusados`), o cursor volta a 0 e o app baixa tudo de novo, desfazendo o que foi recusado. Um aviso explica o motivo.
- **Quando roda:** ao abrir, 600 ms depois de cada mudança, a cada 30 s com a tela visível, quando a internet volta e quando o app volta para a frente.
- **Status:** o rodapé do menu mostra o estado (`sync.estado`: `ok`, `enviando`, `pendente`, `offline`, `erro`).
- **Outras funções:**
  - `enviarTudo(d)`: importação de backup, que mantém os números dos empréstimos;
  - `substituirConta(d)`: Restaurar backup;
  - `apagarConta()`: Apagar tudo;
  - `baixarTudoDeNovo()`.

### 5.8 Sessão e servidor no app (`js/sessao.js`, `js/api.js`)

- **`chamar(acao, { dados, params })`:**
  - faz `fetch` no mesmo endereço, com cookie e o cabeçalho `X-E9K: 1`;
  - com `dados`, é POST com JSON;
  - em erro, lança `ErroApi` com `status`, `codigo`, `campos` e `corpo`; sem rede, o `status` é 0.
- **Sessão perdida:** qualquer 401 fora das telas de entrada dispara `aoPerderSessao`. O `app.js` então limpa os dados do usuário no aparelho e manda para `#/entrar?motivo=...`.
- **O que fica guardado:** `sessao.js` guarda a resposta de `entrar`/`eu` (usuário, conta, equipe, limites) em `emprestimo9000:sessao` e o id do aparelho em `emprestimo9000:aparelho`. O nome do aparelho ("Chrome no Android") vem do user agent.
- **Papéis:** `ehDono()` (verdadeiro também no modo local), `ehFuncionario()`, `ehAdmin()`, `nomeCarteira(id)` e `funcionarios()`.

### 5.9 PWA, PIN e outros

- **`sw.js`:**
  - guarda os arquivos de `ARQUIVOS` e responde do cache, atualizando por baixo;
  - **nunca** guarda nada de `/api/`;
  - com `VERSAO` nova, o app mostra o aviso "Nova versão".
- **PIN (`js/pin.js`):**
  - de 4 a 6 números, guardado como SHA-256 com sal em `emprestimo9000:dados:v1:pin`, só no aparelho, fora do backup;
  - bloqueia ao abrir e depois de 1 minuto fora do app;
  - 5 erros seguidos fazem esperar 30 s;
  - "Esqueci": no modo local apaga os dados do aparelho; com conta, sai da conta.
- **Exportar para Excel:** `js/xlsx.js` gera o .xlsx no próprio navegador (`abasDoApp` define as abas Clientes, Empréstimos, Parcelas, Pagamentos e Caixa).
- **Outras chaves do `localStorage`:** `emprestimo9000:tema`, `:menu-recolhido`, `:novidades-vistas`, `:instalar-dispensado`, `:enviados:<data>` (cobranças marcadas como enviadas no dia) e `:servidor` (este endereço tem servidor).

---

## 6. Servidor (`api/`)

PHP 8.1+ (usa `never`, `match`, `array_is_list`) com PDO MySQL. Sem framework e sem Composer. Todas as respostas são JSON com `Cache-Control: no-store`.

### 6.1 Ações (`api/index.php?acao=...`)

| Método | Ação | Quem | Faz |
|---|---|---|---|
| GET | `status` | todos | `{ app, versao, instalado }` (usado na detecção do modo) |
| POST | `entrar` | todos | e-mail, senha, aparelho, `derrubar?` → sessão; **409 `limite_aparelhos`** com a lista quando já há 3 |
| POST | `sair` | logado | encerra a sessão deste aparelho |
| GET | `eu` | logado | usuário, conta, equipe, aparelho, limites |
| GET | `convite` | todos | valida código de indicação → primeiro nome de quem indicou |
| POST | `cadastrar` | todos | só com código válido; cria conta nova com dono e já entra |
| GET/POST | `aparelhos` / `desconectar` | logado | lista e desconecta aparelhos do próprio login |
| POST | `senha` | logado | troca a senha e desconecta os outros aparelhos |
| POST | `esqueci` / `redefinir` | todos | link por e-mail válido por 1 hora e uso único; redefinir desconecta todos |
| GET/POST | `sync` | logado | baixar (`?desde=N`) e enviar alterações (seção 6.3) |
| POST | `apagar-dados` | dono | marca como excluídos todos os registros, menos os ajustes |
| GET / POST | `equipe` / `equipe-salvar` / `equipe-desconectar` | dono | funcionários: até 5 ativos, nome, e-mail, senha, ativo |
| GET / POST | `admin-contas` / `admin-conta` / `admin-senha` | admin | contas, bloquear ou desbloquear, senha provisória do dono |

### 6.2 Banco (`api/inc/esquema.php`)

- **`contas`:** um negócio. Guarda `dono_id`, `ativa`, `seq` (sequência de mudanças) e `ultimo_n` (último número de empréstimo).
- **`usuarios`:** `papel` (`dono` ou `funcionario`), `ativo`, `admin`, `codigo_indicacao` (8 letras e números, sem 0/O e 1/I), `indicado_por` e `senha_hash` (`password_hash`).
- **`sessoes`:** `token_hash` (SHA-256 do token do cookie), `aparelho_id`, `aparelho_nome`, `visto_em`, `encerrada_em` e `motivo` (`saiu`, `outro_aparelho`, `desconectado`, `senha`, `bloqueado`). O motivo vira a mensagem do 401.
- **`registros`:** chave `(conta_id, tipo, id)`. Guarda `dados` (o mesmo JSON do app), `carteira_id`, `ref_id` (o cliente do empréstimo ou o empréstimo do pagamento), `excluido`, `seq`, `criado_por` e `atualizado_por`.
  - Tipos: `config` (id fixo `config`), `cliente`, `emprestimo`, `pagamento`, `lancamento`.
- **`tentativas`:** limite de tentativas por chave e tempo.
- **`recuperacoes`:** tokens de nova senha.

### 6.3 Protocolo de sincronização

- **Baixar (`GET sync?desde=N`):**
  - o dono recebe `{ seq, completo: false, registros }` só com o que mudou (`seq > N`), incluindo exclusões com `dados: null`. Com `desde=0`, recebe tudo (`completo: true`);
  - o funcionário recebe **sempre a carteira inteira** (`completo: true`), mais os ajustes, ou `{ semMudancas: true }` se a sequência da conta não mudou. Assim some do aparelho dele o cliente que mudou de carteira.
- **Enviar (`POST sync`):**
  - o corpo é `{ ops: [{ tipo, id, dados|null }], importar? }`, com no máximo 1000 operações; `dados: null` quer dizer excluir;
  - o servidor ordena as operações (ajustes, clientes, empréstimos, pagamentos, lançamentos; exclusões na ordem inversa) e trava a linha da conta (`FOR UPDATE`), o que garante sequência na ordem em que as mudanças foram gravadas;
  - responde `{ seq, aplicados: [{ tipo, id, dados }], recusados: [{ tipo, id, motivo }] }`.
- **Campos que o servidor decide:**
  - o `n` de empréstimo novo, sem repetir entre aparelhos; com `importar` (só o dono), mantém o `n` do backup; editar nunca muda o `n`;
  - a `carteira` do cliente: o funcionário sempre fica com a dele; o dono só pode escolher entre os funcionários da conta;
  - `carteira_id` de empréstimos e pagamentos, que vem do cliente. Quando o dono muda a carteira do cliente, ela muda em cascata;
  - `criadoPor`.
- **Limites:** 256 KB por registro e 1 MB para `config` (por causa da logo).

### 6.4 Regras do funcionário (conferidas no servidor)

- Vê só clientes, empréstimos e pagamentos da carteira dele, mais os ajustes. Não vê lançamentos (caixa).
- Pode criar cliente (fica na carteira dele) e editar os dados de cliente da própria carteira.
- Pode criar empréstimo e pagamento para a própria carteira.
- **Não pode:** excluir nada, alterar empréstimo ou pagamento já lançado, mexer em ajustes ou lançamentos, ver a equipe, apagar a conta.
- Tem limite de 3 aparelhos como qualquer login. Desativar o funcionário ou trocar a senha dele derruba as sessões.

### 6.5 Proteções

- **Pedidos POST:**
  - todo POST exige o cabeçalho `X-E9K: 1` e, se o navegador mandar `Origin`, que seja o mesmo endereço (`exigirOrigemPropria`);
  - o cookie `e9k_sessao` é `HttpOnly` e `SameSite=Lax`, e fica `Secure` com HTTPS;
  - a sessão vale enquanto houver uso em 60 dias.
- **Limites de tentativas** (`barrarExcesso`):

  | O quê | Limite |
  |---|---|
  | login | 8 em 15 min por e-mail; 40 em 15 min por IP |
  | convite | 30 em 15 min por IP |
  | cadastro | 10 em 60 min por IP |
  | troca de senha | 8 em 15 min por usuário |
  | esqueci | 6 em 60 min por IP; 3 em 60 min por e-mail |
  | redefinir | 10 em 60 min por IP |

- **Respostas sem pistas:**
  - login errado responde sempre "E-mail ou senha incorretos", com tempo parecido mesmo quando o e-mail não existe;
  - "esqueci" responde igual exista o e-mail ou não.
- **Banco:**
  - todas as consultas usam parâmetros (PDO com `ATTR_EMULATE_PREPARES` desligado);
  - os dados dos registros são guardados como JSON produzido pelo próprio servidor.
- **Instalação:** `api/instalar.php` só funciona enquanto não existe `config.php`. Se o banco já tiver contas, só regrava a configuração com o e-mail e a senha do administrador.
- **Pasta `inc`:** `api/inc/.htaccess` nega acesso a tudo dentro dela.

---

## 7. Publicação

- **GitHub Pages (modo local):** branch `main`, pasta raiz, em `https://ofabuloso.github.io/emprestimo9000/` (com `?demo` para a demonstração). O GitHub Pages serve os arquivos PHP como texto; não há segredo neles.
- **Hostinger (modo servidor):** o MutuoApp vai ter **domínio próprio** (pretendido: `mutuoapp.com.br`), como um site separado dentro do plano Unlimited do dono, com pasta, banco, SSL e e-mail próprios. Nunca use subdomínio nem subpasta do outro site do dono. O passo a passo está no `README.md`, em "Instalar na Hostinger".
- **Artefatos de teste e demonstração no Claude:** publicados com os arquivos do frontend, no modo local. A demonstração usa um `index.html` com `window.EMPRESTIMO9000_DEMO = true`.
- **Commits:** mensagens em português, explicando o que mudou para o usuário e o porquê. Siga as regras de atribuição da ferramenta que estiver usando.

---

## 8. Receitas

**Nova tela**

1. Crie `js/views/nome.js` exportando `render(ctx)` (e `acoes`/`forms`, se houver).
2. Em `js/app.js`, importe, acrescente a rota em `ROTAS` e espalhe `...nome.acoes` em `ACOES` e `...nome.forms` em `FORMS`.
3. Se for do menu, acrescente o item em `MENU` (`js/nav.js`), com `so: 'dono' | 'dono-conta' | 'admin'` quando precisar.
4. Coloque o arquivo em `ARQUIVOS` e aumente `VERSAO` em `sw.js`.

**Nova ação no servidor**

1. Escreva a função `acaoNome(): never` em `api/inc/*.php`. Use `usuarioAtual()`, `exigirDono()`/`exigirAdmin()` e `entrada()`, e termine com `responder()` ou `erro()`.
2. Registre em `$rotas` em `api/index.php`.
3. Chame do app com `chamar('nome', { dados })`.
4. Escreva verificações em `tests/servidor/teste_api.py`.

**Novo campo num registro**

1. Inclua no formulário e na função de salvar do `store`.
2. Dê um valor padrão em `normalizar()` para os documentos antigos.
3. O servidor guarda o JSON inteiro e não precisa mudar, a não ser que o campo tenha regra de permissão ou seja decidido por ele.

**Nova regra de permissão**

1. Coloque a regra no servidor (`dados.php`).
2. Na interface, acrescente em `ROTAS_SO_DONO`, `ACOES_SO_DONO` ou `FORMS_SO_DONO` (`js/app.js`) e no CSS de `css/conta.css`.
3. Escreva o teste do servidor.

**Nova versão**

1. Acrescente a entrada em `NOVIDADES` e atualize `VERSAO_ATUAL`.
2. Atualize `E9K_VERSAO` e o `README.md`.
3. Aumente `VERSAO` em `sw.js`.
4. Rode `npm test` e `npm run test:servidor`.

---

## 9. Armadilhas conhecidas

- **Página estática não redesenha sozinha:** depois de salvar algo em Ajustes, Equipe ou num formulário, chame `ctx.render(true)`.
- **O service worker e `/api/`:** se o `sw.js` passar a guardar respostas de `/api/`, o app mostra dados velhos. O desvio está no começo do `fetch` do `sw.js`.
- **Datas do servidor no Safari:** o Safari do iPhone não entende `"2026-12-09 01:14:17Z"`. O servidor manda com `T` (`iso()` em `base.php`); mantenha assim.
- **Número do empréstimo:** quem dá o `n` é o servidor. O número local (`proximoNumero`) é provisório até a sincronização.
- **Funcionário sem internet:** pode criar registros sem internet, mas um aparelho **desconectado** (4º aparelho, senha trocada, bloqueio) apaga os dados locais, inclusive a fila que ainda não foi enviada. É de propósito: o aparelho pode ter sido perdido.
- **Sair sem internet:** quem sai da conta sem internet continua ocupando uma vaga no servidor até desconectar por **Aparelhos conectados**.
- **Nomes únicos em `ACOES` e `FORMS`:** todos os nomes de todas as telas viram um objeto só; um nome repetido sobrescreve o outro.
- **`api/inc/config.php`:** não o crie à mão no repositório. Os testes usam `E9K_CONFIG` apontando para uma pasta temporária.
- **`php -S` não lê `.htaccess`:** proteções de pasta só valem na hospedagem.
- **Detecção do servidor:** no GitHub Pages, `api/index.php` volta como texto do PHP com status 200. Isso não é JSON, então o app fica no modo local. Não mude a detecção para olhar só o status HTTP.

---

## 10. Estado atual e pendências

- **Versões:**
  - versão 0.7: conta, 3 aparelhos, indicação, funcionários, sem internet;
  - versão 0.8 (atual, em `main`): nome MutuoApp e logo novo.
- **Pendências do dono:**
  - registrar o domínio (conferir `mutuoapp.com.br` no Registro.br e a marca no INPI);
  - instalar na Hostinger;
  - informar WhatsApp e e-mail de suporte (`APP.suporte` em `js/marca.js`);
  - trocar `APP.site` pelo domínio novo;
  - pedir revisão dos Termos e da Privacidade a um advogado.
- **Ideias combinadas para depois:**
  - planos pagos (acesso vitalício, PRO);
  - contrato, nota promissória e recibo em PDF com a logo (`icons/logo.svg`);
  - trocar a cor de destaque (latão `--accent`) pelo cobre do logo.
- **Fora de escopo por enquanto:** pagamentos dentro do app e envio automático de mensagens (o app só abre o WhatsApp com o texto; quem envia é a pessoa).
