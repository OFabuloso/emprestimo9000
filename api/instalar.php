<?php
// Instalação: abra este endereço uma vez, logo depois de enviar os arquivos para a hospedagem.
// Cria as tabelas, grava api/inc/config.php e cria a sua conta (dono e administrador).
// Depois de instalado, esta página não faz mais nada.
declare(strict_types=1);

require __DIR__ . '/inc/base.php';
require __DIR__ . '/inc/esquema.php';

header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
header('Content-Type: text/html; charset=utf-8');

$arquivoConfig = getenv('E9K_CONFIG') ?: __DIR__ . '/inc/config.php';
$h = fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
$v = fn($k, $padrao = '') => is_string($_POST[$k] ?? null) ? trim($_POST[$k]) : $padrao;
$siteAtual = (https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost')
    . rtrim(dirname(dirname($_SERVER['SCRIPT_NAME'] ?? '/api/instalar.php')), '/') . '/';

$erros = [];
$feito = false;

if (instalado()) {
    $feito = 'ja';
} elseif (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    $db = ['host' => $v('db_host', 'localhost'), 'porta' => (int)$v('db_porta', '3306'), 'nome' => $v('db_nome'), 'usuario' => $v('db_usuario'), 'senha' => is_string($_POST['db_senha'] ?? null) ? $_POST['db_senha'] : ''];
    $site = rtrim($v('site', $siteAtual), '/') . '/';
    $remetente = $v('remetente');
    $nome = mb_substr($v('nome'), 0, 120);
    $negocio = mb_substr($v('negocio'), 0, 120);
    $email = normalizarEmail($v('email'));
    $senha = is_string($_POST['senha'] ?? null) ? $_POST['senha'] : '';

    if ($db['nome'] === '' || $db['usuario'] === '') $erros[] = 'Preencha o nome do banco e o usuário do banco.';
    if (!filter_var($site, FILTER_VALIDATE_URL)) $erros[] = 'Endereço do site inválido.';
    if ($remetente !== '' && !emailValido($remetente)) $erros[] = 'E-mail remetente inválido.';
    if ($nome === '') $erros[] = 'Informe o seu nome.';
    if (!emailValido($email)) $erros[] = 'Seu e-mail é inválido.';
    if ($e = senhaValida($senha)) $erros[] = $e;

    if (!$erros) {
        try {
            $pdo = conectar($db);
            criarTabelas($pdo);
            $temUsuarios = (int)$pdo->query('SELECT COUNT(*) FROM usuarios')->fetchColumn() > 0;
            if ($temUsuarios) {
                // banco já usado: só regrava a configuração se for o administrador de antes
                $st = $pdo->prepare('SELECT senha_hash FROM usuarios WHERE email = ? AND admin = 1');
                $st->execute([$email]);
                if (!password_verify($senha, (string)$st->fetchColumn())) {
                    $erros[] = 'Este banco já tem contas. Para reinstalar, use o e-mail e a senha do administrador.';
                }
            } else {
                $pdo->beginTransaction();
                criarContaComDono($pdo, $negocio !== '' ? $negocio : $nome, $nome, $email, $senha, null, true);
                $pdo->commit();
            }
            if (!$erros) {
                $conteudo = "<?php\n// Gerado pela instalação em " . gmdate('Y-m-d H:i') . " UTC. Não envie este arquivo para o GitHub.\nreturn "
                    . var_export(['db' => $db, 'site' => $site, 'email_remetente' => $remetente, 'nome_app' => 'Emprestimo9000'], true) . ";\n";
                if (file_put_contents($arquivoConfig, $conteudo, LOCK_EX) === false) {
                    $erros[] = 'Não deu para gravar api/inc/config.php. Confira as permissões da pasta api/inc.';
                } else {
                    @chmod($arquivoConfig, 0600);
                    $feito = 'agora';
                }
            }
        } catch (PDOException $e) {
            $erros[] = 'Não deu para conectar no banco: confira o servidor, o nome do banco, o usuário e a senha. (' . $e->getCode() . ')';
        }
    }
}
?><!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Instalar Emprestimo9000</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; background: #f4f5f7; color: #1b2233; margin: 0; padding: 24px; }
  main { max-width: 560px; margin: 0 auto; background: #fff; border: 1px solid #e2e5eb; border-radius: 16px; padding: 28px; }
  h1 { font-size: 1.5rem; margin: 0 0 4px; } h2 { font-size: 1rem; margin: 24px 0 8px; }
  p { color: #555e70; margin: 0 0 12px; }
  label { display: block; font-weight: 600; font-size: .9rem; margin: 12px 0 4px; }
  input { width: 100%; box-sizing: border-box; font: inherit; padding: 10px 12px; border: 1px solid #cfd4dd; border-radius: 10px; }
  small { color: #6b7385; }
  button, .botao { display: inline-block; margin-top: 20px; font: inherit; font-weight: 600; padding: 12px 18px; border: 0; border-radius: 10px; background: #1b2a4a; color: #fff; text-decoration: none; cursor: pointer; }
  .erro { background: #fdecec; color: #9b1c1c; padding: 12px 14px; border-radius: 10px; margin: 12px 0; }
  .ok { background: #e8f6ee; color: #14532d; padding: 12px 14px; border-radius: 10px; margin: 12px 0; }
  .grade { display: grid; grid-template-columns: 2fr 1fr; gap: 0 12px; }
</style>
</head>
<body>
<main>
<?php if ($feito === 'ja'): ?>
  <h1>Já está instalado</h1>
  <p>O servidor do Emprestimo9000 já foi configurado. Esta página não faz mais nada.</p>
  <a class="botao" href="../">Abrir o app</a>
<?php elseif ($feito === 'agora'): ?>
  <h1>Pronto!</h1>
  <div class="ok">Instalação concluída. Sua conta de administrador foi criada.</div>
  <p>Entre no app com o e-mail e a senha que você acabou de cadastrar. O seu link de indicação fica em <strong>Ajustes</strong>.</p>
  <a class="botao" href="../">Abrir o app</a>
<?php else: ?>
  <h1>Instalar o Emprestimo9000</h1>
  <p>Preencha uma vez só. Os dados do banco estão no painel da Hostinger, em <strong>Bancos de dados → Gerenciamento</strong>.</p>
  <?php foreach ($erros as $e): ?><div class="erro"><?= $h($e) ?></div><?php endforeach; ?>
  <form method="post" autocomplete="off">
    <h2>Banco de dados (MySQL)</h2>
    <div class="grade">
      <div><label for="db_host">Servidor</label><input id="db_host" name="db_host" value="<?= $h($v('db_host', 'localhost')) ?>" required></div>
      <div><label for="db_porta">Porta</label><input id="db_porta" name="db_porta" value="<?= $h($v('db_porta', '3306')) ?>" inputmode="numeric"></div>
    </div>
    <label for="db_nome">Nome do banco</label><input id="db_nome" name="db_nome" value="<?= $h($v('db_nome')) ?>" placeholder="u123456789_emprestimo" required>
    <label for="db_usuario">Usuário do banco</label><input id="db_usuario" name="db_usuario" value="<?= $h($v('db_usuario')) ?>" placeholder="u123456789_app" required>
    <label for="db_senha">Senha do banco</label><input id="db_senha" name="db_senha" type="password" required>

    <h2>Site</h2>
    <label for="site">Endereço do app</label><input id="site" name="site" value="<?= $h($v('site', $siteAtual)) ?>" required>
    <label for="remetente">E-mail que envia "Esqueci minha senha"</label><input id="remetente" name="remetente" type="email" value="<?= $h($v('remetente')) ?>" placeholder="naoresponda@seudominio.com.br">
    <small>Crie esta caixa de e-mail na Hostinger (Emails). Pode deixar vazio e preencher depois em api/inc/config.php.</small>

    <h2>Sua conta (dono e administrador)</h2>
    <label for="nome">Seu nome</label><input id="nome" name="nome" value="<?= $h($v('nome')) ?>" required>
    <label for="negocio">Nome do negócio</label><input id="negocio" name="negocio" value="<?= $h($v('negocio')) ?>">
    <label for="email">Seu e-mail</label><input id="email" name="email" type="email" value="<?= $h($v('email')) ?>" required>
    <label for="senha">Sua senha (8 caracteres ou mais)</label><input id="senha" name="senha" type="password" minlength="8" required>
    <button type="submit">Instalar</button>
  </form>
<?php endif; ?>
</main>
</body>
</html>
