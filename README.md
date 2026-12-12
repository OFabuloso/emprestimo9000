# MutuoApp

App web para controlar empréstimos: clientes, parcelas, juros, atrasos e cobrança pelo WhatsApp.
Funciona no celular e no computador, pode ser instalado como app (PWA) e abre sem internet.

> O protótipo se chamava Emprestimo9000. As chaves internas continuam com o nome antigo de propósito (dados salvos no navegador `emprestimo9000:*`, cookie `e9k_sessao`, cabeçalho `X-E9K`, resposta `app: emprestimo9000` da API e o nome do repositório), para ninguém perder dados nem precisar reinstalar.

Há duas formas de usar, com o mesmo código:

- **Com conta (servidor próprio):** login com e-mail e senha, dados salvos num banco MySQL e sincronizados entre aparelhos, limite de 3 aparelhos por login, cadastro por indicação e funcionários com carteira própria. Precisa de uma hospedagem com PHP 8.1+ e MySQL/MariaDB, como a Hostinger. Veja [Instalar na Hostinger](#instalar-na-hostinger).
- **Sem conta:** quando não há servidor no endereço (GitHub Pages, demonstração), o app funciona como antes: os dados ficam só no aparelho, no `localStorage` do navegador, sem login.

O app descobre sozinho qual é o caso: pergunta `api/index.php?acao=status` ao abrir.

## O que já faz

- **Clientes:** cadastro com telefone, CPF, endereço e observações, e busca.
- **Empréstimos parcelados:**
  - juros no total, por parcela, Tabela Price ou decrescente (amortização constante);
  - parcelas diárias (com opção de pular domingos), semanais, quinzenais, mensais ou anuais;
  - valor da parcela opcional, para arredondar: os juros se ajustam ao total;
  - 1º vencimento opcional: em branco, vence um intervalo depois do empréstimo;
  - prévia do cálculo enquanto você preenche.
- **Empréstimos só de juros:** o cliente paga os juros a cada período e devolve o valor quando quiser. O que ele paga além dos juros abate o valor emprestado, e os juros seguintes diminuem.
- **Pagamentos:**
  - pagamentos parciais ou adiantados, distribuídos da parcela mais antiga para a mais nova;
  - multa por dia de atraso em porcentagem (composta) ou em valor fixo, calculada automaticamente.
- **Painel:** quanto falta receber, quanto está atrasado, o que entrou no mês e a lista de quem cobrar hoje e nos próximos 7 dias.
- **WhatsApp:** lembrete, cobrança e recibo montados a partir de modelos editáveis.
- **Backup:** exporta e restaura um arquivo JSON, e o painel lembra de fazer backup toda semana.
- **Exportar para Excel:** planilha `.xlsx` com abas de clientes, empréstimos, parcelas, pagamentos e caixa, gerada no próprio navegador.
- **PIN para abrir o app:** 4 a 6 números, pedido ao abrir e ao voltar depois de 1 minuto fora. Fica só no aparelho, guardado como resumo SHA-256. Cinco erros seguidos fazem esperar 30 segundos; quem esquece o PIN só volta a usar o app apagando os dados do aparelho.
- **Sua logo:** com uma logo enviada em Ajustes, o menu, o topo e a tela do PIN mostram a logo e o nome do negócio.
- **Termos de Uso e Política de Privacidade** (`#/termos` e `#/privacidade`): texto-base, peça para um advogado revisar.

Com conta (servidor):

- **Login com e-mail e senha.** A sessão fica num cookie protegido (HttpOnly, SameSite) e a senha é guardada só como resumo (`password_hash`). Errar a senha 8 vezes bloqueia novas tentativas por 15 minutos.
- **Até 3 aparelhos por login.** No 4º, o app mostra os aparelhos conectados (nome e último uso) e a pessoa escolhe qual desconectar. O aparelho desconectado volta para a tela de entrar, com o aviso, e apaga os dados guardados nele. Em **Conta e ajustes → Aparelhos conectados** dá para desconectar qualquer um.
- **Cadastro só por indicação.** Cada dono tem um código e um link (`#/cadastro?convite=CÓDIGO`) em **Conta e ajustes → Indicar para um amigo**. Sem um código válido, não cria conta.
- **Funcionários e cobradores** (menu **Funcionários**): até 5 ativos, cada um com e-mail e senha. Cada cliente tem uma carteira (o dono ou um funcionário). O funcionário vê só a carteira dele, sem caixa, relatórios ou ajustes do negócio; cadastra cliente, lança empréstimo e registra pagamento, mas não exclui nem altera o que já foi lançado. O servidor confere tudo isso, não só a tela. O dono vê tudo, com emprestado, recebido e em atraso por carteira, e filtra os clientes por carteira.
- **Sincronização e uso sem internet.** Cada alteração entra numa fila no aparelho e é enviada assim que houver conexão; depois o app baixa o que mudou desde a última vez. O número do empréstimo é dado pelo servidor, para não repetir entre aparelhos.
- **Esqueci minha senha** por e-mail (link válido por 1 hora). O dono troca a senha dos funcionários, e o administrador pode criar uma senha provisória para um dono.
- **Administrador** (a conta criada na instalação, menu **Contas**): vê as contas criadas, quem indicou quem, e bloqueia ou desbloqueia contas.
- **Backup na conta:** **Restaurar backup** troca os dados da conta pelos de um arquivo, o jeito de trazer os dados da versão sem conta.
- **Tema:** claro, escuro ou automático.
- **Menu completo** (barra lateral no computador, que pode ser recolhida; gaveta em "Mais" no celular):
  - **Pagamentos:** tudo o que foi recebido, mês a mês, com juros e multas do mês e recibo pelo WhatsApp;
  - **Entradas e saídas:** o caixa, com empréstimos, recebimentos, lançamentos avulsos, saldo inicial e saldo de cada mês;
  - **Relatórios:** emprestado, recebido, juros e multas por mês, situação por cliente e exportação para planilha (CSV);
  - **Simulador:** calcula sem cliente, compara os quatro jeitos de cobrar juros, copia ou manda pelo WhatsApp e vira empréstimo com um toque;
  - **Mensagens:** as cobranças de atrasados, de hoje e dos próximos 3 dias num lugar só, marcando o que já foi enviado, e os modelos das mensagens;
  - **Dúvidas, Sugestões, Suporte e Novidades.** O contato de suporte se configura em `js/marca.js`.

## Rodar no computador

O app usa módulos JavaScript, então precisa ser aberto por um servidor (abrir o `index.html` direto não funciona).

```bash
python3 -m http.server 8080
# abra http://localhost:8080
```

Para conhecer o app sem cadastrar nada, clique em **Ver com dados de exemplo** na tela inicial.

### Demonstração

Abra o app com `?demo` no endereço (`http://localhost:8080/?demo`, ou `https://<seu-usuario>.github.io/emprestimo9000/?demo`). Ele abre já preenchido com 9 clientes e 10 empréstimos fictícios, com datas calculadas a partir de hoje. Os dados da demonstração ficam separados dos dados reais, e o botão **Recomeçar demonstração** volta tudo ao começo.

## Publicar de graça no GitHub Pages

1. No repositório, vá em **Settings → Pages**.
2. Em **Source**, escolha **Deploy from a branch**, branch `main`, pasta `/ (root)`.
3. Em um ou dois minutos o app fica em `https://<seu-usuario>.github.io/emprestimo9000/`.

## Instalar na Hostinger

Funciona em qualquer plano de hospedagem de sites da Hostinger (PHP + MySQL). Os nomes dos menus do painel (hPanel) podem variar um pouco.

1. **PHP 8.1 ou mais novo:** no painel do site, **Avançado → Configuração do PHP**. Escolha 8.2 ou 8.3.
2. **Banco de dados:** **Bancos de dados → Gerenciamento**. Crie um banco MySQL com nome, usuário e uma senha forte. Anote os três.
3. **Enviar os arquivos para `public_html`**, de um destes jeitos:
   - **Git (recomendado, atualiza fácil):** **Avançado → GIT**. Repositório `https://github.com/OFabuloso/emprestimo9000.git`, branch `main`, diretório vazio. A pasta `public_html` precisa estar vazia (apague o `default.php`). Depois, cada atualização é um clique em **Implantar**.
   - **Arquivo ZIP:** baixe o ZIP do repositório no GitHub, envie pelo **Gerenciador de Arquivos** e extraia o conteúdo direto em `public_html`.
4. **HTTPS:** em **Segurança → SSL**, confira que o certificado está ativo e ligue **Forçar HTTPS**.
5. **Instalar:** abra `https://seudominio.com.br/api/instalar.php`, preencha os dados do banco e crie a sua conta (dono e administrador). A instalação cria as tabelas e grava `api/inc/config.php`, que nunca vai para o GitHub. Depois disso, a página de instalação não faz mais nada. Faça este passo logo depois de enviar os arquivos.
6. **E-mail para "Esqueci minha senha" (opcional):** em **E-mails**, crie uma caixa como `naoresponda@seudominio.com.br` e informe na instalação (ou depois, em `email_remetente` no `api/inc/config.php`).
7. Abra o site, entre, e mande o seu link de indicação (em **Conta e ajustes**) para quem vai usar.

Para trazer dados da versão sem conta: nela, **Fazer backup**; na versão com conta, **Conta e ajustes → Restaurar backup**.

## Usar como app no celular

Com o site publicado, ele vira um app no celular direto pelo navegador, sem loja de aplicativos:

- **Android (Chrome):** o próprio app mostra um aviso **Instalar**. Se não aparecer, use o menu ⋮ → **Instalar app**.
- **iPhone (Safari):** toque em **Compartilhar** → **Adicionar à Tela de Início**. O app mostra essas instruções no painel.

Instalado, ele abre pelo ícone, em tela cheia, funciona sem internet e avisa quando há uma versão nova. O gesto de voltar fecha a janela aberta, e o backup no celular sai pelo **Compartilhar** (Drive, WhatsApp, e-mail ou Arquivos).

## Testes

```bash
npm test
```

Os testes cobrem os cálculos: juros, vencimentos, atraso, distribuição de pagamentos, painel e leitura de valores digitados. Não há dependências para instalar, só o Node 22 ou mais novo.

Testes do servidor (login, 3 aparelhos, indicação, funcionários, permissões, sincronização, senha e administrador), com PHP 8.1+, `pdo_mysql`, um MariaDB/MySQL local e o pacote Python `requests`:

```bash
npm run test:servidor   # variáveis: E9K_DB_HOST, E9K_DB_NOME, E9K_DB_USUARIO, E9K_DB_SENHA
```

## Estrutura

```
index.html              estrutura da página e menus
css/app.css             estilos; cores nas variáveis do começo do arquivo
css/menu.css            menu lateral e páginas do menu
css/ajustes.css         lista de Ajustes, tela do PIN e páginas de termos
css/conta.css           telas de entrar e cadastro, aparelhos, funcionários e carteiras
fonts/                  fontes Archivo e Newsreader (licença OFL), embutidas para funcionar offline
js/app.js               rotas, eventos e registro do service worker
js/calc.js              regras de negócio (sem tela, testáveis)
js/format.js            dinheiro, datas e textos
js/store.js             leitura e gravação dos dados, backup
js/mensagens.js         textos do WhatsApp
js/ui.js                ícones, modal, avisos e campos
js/nav.js               menu lateral e gaveta, com a logo do negócio
js/pin.js               PIN e tela de bloqueio
js/xlsx.js              planilha .xlsx sem biblioteca (zip + XML do Excel)
js/api.js               chamadas ao servidor
js/sessao.js            modo (com ou sem conta), login, aparelho
js/sync.js              fila de alterações e sincronização com o servidor
api/index.php           servidor: entrada única (api/index.php?acao=...)
api/inc/                servidor: banco, sessão, login, dados, equipe (pasta bloqueada ao navegador)
api/instalar.php        instalação na hospedagem (uma vez)
js/views/*.js           telas: painel, clientes, empréstimos, ajustes, termos...
js/exemplo.js           dados de exemplo
js/marca.js             nome do app
sw.js                   cache para funcionar sem internet
manifest.webmanifest    dados do app instalável
tests/                  testes com node --test
```

## Personalizar

- **Nome:** `js/marca.js`, `index.html` (título) e `manifest.webmanifest`.
- **Cores:** variáveis no começo de `css/app.css`, para tema claro e escuro. A cor da marca (`--brand`) vale só para botões e navegação, o latão (`--accent`) só para fios decorativos; verde, vermelho e amarelo ficam para pago, atrasado e vence hoje.
- **Fontes:** `fonts/newsreader.woff2` (títulos e valores, variável `--serif`) e `fonts/archivo.woff2` (o resto, `--font`).
- **Logo e ícone:** `icons/logo.svg` é o logo sozinho, com fundo transparente (azul-escuro `#161d28` e cobre `#b56744`), para documentos e PDFs. `icons/icon.svg` é o ícone com o fundo claro `#f6f4f0`, e `icons/icon-maskable.svg` a versão para Android, com o logo menor para caber na zona segura. Os PNGs em `icons/` saem desses SVGs (o `icon-180.png`, do iPhone, sem cantos arredondados).

Ao mudar qualquer arquivo depois de publicado, aumente `VERSAO` em `sw.js`. Assim os aparelhos baixam a versão nova.

## Como os dados são guardados

No aparelho, tudo fica num único documento JSON com `config`, `clientes`, `emprestimos` (cada um com suas parcelas), `pagamentos` e `lancamentos`. No servidor, cada um desses registros é uma linha da tabela `registros`, com o mesmo JSON, a carteira e um número de sequência da conta, que o app usa para baixar só o que mudou.

- Os valores são guardados em centavos.
- As datas são guardadas no formato `AAAA-MM-DD`.
- Cada pagamento registra em quais parcelas foi aplicado (`alocacao`).

Sem conta, como os dados ficam no navegador, limpar os dados do site ou trocar de aparelho apaga tudo. Faça backup com frequência. Com conta, o aparelho guarda só uma cópia, e os dados ficam no banco da hospedagem (que a Hostinger também copia).

## Próximas etapas

- Planos (acesso vitalício, PRO) e dados do negócio nos documentos.
- Contrato, nota promissória e recibo em PDF, com a logo.

## Aviso

O app só organiza registros. No Brasil, juros em empréstimos entre particulares têm limite legal (Lei de Usura): confira com um advogado antes de definir taxas e contratos.
