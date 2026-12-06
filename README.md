# Emprestimo9000

App web para controlar empréstimos: clientes, parcelas, juros, atrasos e cobrança pelo WhatsApp.
Funciona no celular e no computador, pode ser instalado como app (PWA) e abre sem internet.

Nesta primeira versão os dados ficam **só no aparelho** (no `localStorage` do navegador). Não há servidor nem login.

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

## Estrutura

```
index.html              estrutura da página e menus
css/app.css             estilos; cores nas variáveis do começo do arquivo
css/menu.css            menu lateral e páginas do menu
css/ajustes.css         lista de Ajustes, tela do PIN e páginas de termos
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
- **Ícone:** `icons/icon.svg` e os PNGs em `icons/`.

Ao mudar qualquer arquivo depois de publicado, aumente `VERSAO` em `sw.js`. Assim os aparelhos baixam a versão nova.

## Como os dados são guardados

Tudo fica num único documento JSON com `config`, `clientes`, `emprestimos` (cada um com suas parcelas) e `pagamentos`.

- Os valores são guardados em centavos.
- As datas são guardadas no formato `AAAA-MM-DD`.
- Cada pagamento registra em quais parcelas foi aplicado (`alocacao`).

Como os dados ficam no navegador, limpar os dados do site ou trocar de aparelho apaga tudo. Faça backup com frequência.

## Próximas etapas

- Login, troca de senha e sincronização entre aparelhos (Cloudflare Workers + D1).
- Planos (acesso vitalício, PRO) e dados do negócio nos documentos.
- Contrato, nota promissória e recibo em PDF, com a logo.

## Aviso

O app só organiza registros. No Brasil, juros em empréstimos entre particulares têm limite legal (Lei de Usura): confira com um advogado antes de definir taxas e contratos.
