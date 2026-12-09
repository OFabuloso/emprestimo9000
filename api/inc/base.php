<?php
// Base do servidor: configuração, banco, respostas JSON, sessão e proteções.
declare(strict_types=1);

const E9K_VERSAO = '0.7';
const LIMITE_APARELHOS = 3;
const LIMITE_FUNCIONARIOS = 5;
const SESSAO_DIAS = 60;
const COOKIE = 'e9k_sessao';

function config(): array
{
    static $c = null;
    if ($c !== null) return $c;
    $arquivo = getenv('E9K_CONFIG') ?: __DIR__ . '/config.php';
    $c = is_file($arquivo) ? (require $arquivo) : [];
    return $c;
}

function instalado(): bool
{
    return !empty(config()['db']);
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config()['db'] ?? null;
    if (!$c) responder(['erro' => 'nao_instalado', 'mensagem' => 'O servidor ainda não foi instalado.'], 503);
    $pdo = conectar($c);
    return $pdo;
}

function conectar(array $c): PDO
{
    $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['host'], (int)($c['porta'] ?? 3306), $c['nome']);
    $pdo = new PDO($dsn, $c['usuario'], $c['senha'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET time_zone = '+00:00'");
    return $pdo;
}

function agora(): string
{
    return gmdate('Y-m-d H:i:s');
}

// Data do banco (UTC) no formato ISO que todo navegador entende, inclusive o Safari.
function iso(?string $data): ?string
{
    return $data === null ? null : str_replace(' ', 'T', $data) . 'Z';
}

/* ---------- Respostas ---------- */

function responder(array $dados, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: same-origin');
    echo json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function erro(string $codigo, string $mensagem, int $status = 400, array $extra = []): never
{
    responder(['erro' => $codigo, 'mensagem' => $mensagem] + $extra, $status);
}

function entrada(): array
{
    static $dados = null;
    if ($dados !== null) return $dados;
    $bruto = file_get_contents('php://input') ?: '';
    if (strlen($bruto) > 8 * 1024 * 1024) erro('grande_demais', 'Envio grande demais.', 413);
    $dados = $bruto === '' ? [] : json_decode($bruto, true);
    if (!is_array($dados)) erro('json_invalido', 'Dados inválidos.');
    return $dados;
}

function texto(array $d, string $k, int $max = 200): string
{
    $v = $d[$k] ?? '';
    if (!is_string($v)) return '';
    $v = trim($v);
    return mb_substr($v, 0, $max);
}

function emailValido(string $e): bool
{
    return strlen($e) <= 190 && filter_var($e, FILTER_VALIDATE_EMAIL) !== false;
}

function normalizarEmail(string $e): string
{
    return mb_strtolower(trim($e));
}

function senhaValida(string $s): ?string
{
    if (mb_strlen($s) < 8) return 'Use uma senha com pelo menos 8 caracteres.';
    if (mb_strlen($s) > 200) return 'Senha longa demais.';
    return null;
}

function hashSenha(string $s): string
{
    return password_hash($s, PASSWORD_DEFAULT);
}

function tokenAleatorio(int $bytes = 32): string
{
    return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '=');
}

function codigoIndicacao(): string
{
    $letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I para não confundir
    $s = '';
    for ($i = 0; $i < 8; $i++) $s .= $letras[random_int(0, strlen($letras) - 1)];
    return $s;
}

function ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

/* ---------- Proteções ---------- */

// Pedidos que mudam algo precisam vir do próprio app: cabeçalho próprio (outro site não consegue
// mandar sem permissão do navegador) e, se houver Origin, do mesmo endereço.
function exigirOrigemPropria(): void
{
    if (($_SERVER['HTTP_X_E9K'] ?? '') !== '1') erro('origem', 'Pedido recusado.', 403);
    $origem = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origem !== '') {
        $host = parse_url($origem, PHP_URL_HOST) . (parse_url($origem, PHP_URL_PORT) ? ':' . parse_url($origem, PHP_URL_PORT) : '');
        if (strcasecmp($host, (string)($_SERVER['HTTP_HOST'] ?? '')) !== 0) erro('origem', 'Pedido recusado.', 403);
    }
}

// Limite de tentativas (login, cadastro, esqueci a senha).
function contarTentativas(string $chave, int $minutos): int
{
    $st = db()->prepare('SELECT COUNT(*) FROM tentativas WHERE chave = ? AND em > ?');
    $st->execute([$chave, gmdate('Y-m-d H:i:s', time() - $minutos * 60)]);
    return (int)$st->fetchColumn();
}

function registrarTentativa(string $chave): void
{
    db()->prepare('INSERT INTO tentativas (chave, em) VALUES (?, ?)')->execute([$chave, agora()]);
    if (random_int(1, 50) === 1) {
        db()->prepare('DELETE FROM tentativas WHERE em < ?')->execute([gmdate('Y-m-d H:i:s', time() - 86400)]);
    }
}

function limparTentativas(string $chave): void
{
    db()->prepare('DELETE FROM tentativas WHERE chave = ?')->execute([$chave]);
}

function barrarExcesso(array $limites): void
{
    foreach ($limites as [$chave, $max, $minutos]) {
        if (contarTentativas($chave, $minutos) >= $max) {
            erro('muitas_tentativas', "Muitas tentativas. Espere {$minutos} minutos e tente de novo.", 429);
        }
    }
}

/* ---------- Sessão ---------- */

function https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || ((int)($_SERVER['SERVER_PORT'] ?? 0) === 443);
}

function gravarCookie(string $valor, int $expira): void
{
    setcookie(COOKIE, $valor, [
        'expires' => $expira,
        'path' => '/',
        'secure' => https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function nomeAparelho(array $ap): string
{
    $nome = is_string($ap['nome'] ?? null) ? trim($ap['nome']) : '';
    return mb_substr($nome !== '' ? $nome : 'Aparelho', 0, 120);
}

function idAparelho(array $ap): string
{
    $id = is_string($ap['id'] ?? null) ? $ap['id'] : '';
    return preg_match('/^[A-Za-z0-9_-]{8,64}$/', $id) ? $id : 'sem-id-' . bin2hex(random_bytes(6));
}

function criarSessao(int $usuarioId, array $aparelho): void
{
    $token = tokenAleatorio();
    db()->prepare('INSERT INTO sessoes (usuario_id, token_hash, aparelho_id, aparelho_nome, criado_em, visto_em, ip) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$usuarioId, hash('sha256', $token), idAparelho($aparelho), nomeAparelho($aparelho), agora(), agora(), ip()]);
    gravarCookie($token, time() + SESSAO_DIAS * 86400);
}

function encerrarSessoes(string $where, array $params, string $motivo): void
{
    db()->prepare("UPDATE sessoes SET encerrada_em = ?, motivo = ? WHERE encerrada_em IS NULL AND $where")
        ->execute(array_merge([agora(), $motivo], $params));
}

// Sessões abertas de um usuário (expiradas por tempo sem uso não contam).
function sessoesAtivas(int $usuarioId): array
{
    $st = db()->prepare('SELECT id, aparelho_id, aparelho_nome, criado_em, visto_em FROM sessoes WHERE usuario_id = ? AND encerrada_em IS NULL AND visto_em > ? ORDER BY visto_em DESC');
    $st->execute([$usuarioId, gmdate('Y-m-d H:i:s', time() - SESSAO_DIAS * 86400)]);
    return $st->fetchAll();
}

// Usuário da sessão atual. Sem sessão válida, responde 401 com o motivo.
function usuarioAtual(bool $obrigatorio = true): ?array
{
    static $u = false;
    if ($u !== false) return $u;
    $u = null;
    $token = $_COOKIE[COOKIE] ?? '';
    if (!is_string($token) || $token === '') {
        if ($obrigatorio) erro('sem_sessao', 'Entre com seu e-mail e senha.', 401);
        return null;
    }
    $st = db()->prepare('SELECT s.id AS sessao_id, s.encerrada_em, s.motivo, s.visto_em, s.aparelho_id,
            u.id, u.conta_id, u.email, u.nome, u.papel, u.ativo, u.admin, u.codigo_indicacao,
            c.ativa AS conta_ativa, c.nome AS conta_nome, c.dono_id
        FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id JOIN contas c ON c.id = u.conta_id
        WHERE s.token_hash = ?');
    $st->execute([hash('sha256', $token)]);
    $r = $st->fetch();
    $motivo = null;
    if (!$r) $motivo = ['sem_sessao', 'Entre com seu e-mail e senha.'];
    elseif ($r['encerrada_em'] !== null) {
        $motivo = match ($r['motivo']) {
            'outro_aparelho' => ['desconectado', 'Sua conta entrou em outro aparelho e este foi desconectado.'],
            'desconectado' => ['desconectado', 'Este aparelho foi desconectado da sua conta.'],
            'senha' => ['desconectado', 'A senha foi trocada. Entre de novo.'],
            'bloqueado' => ['bloqueado', 'Este acesso foi bloqueado.'],
            default => ['sem_sessao', 'Você saiu da conta. Entre de novo.'],
        };
    } elseif (strtotime($r['visto_em'] . ' UTC') < time() - SESSAO_DIAS * 86400) $motivo = ['expirada', 'Faz tempo que você não usa. Entre de novo.'];
    elseif (!(int)$r['ativo'] || !(int)$r['conta_ativa']) $motivo = ['bloqueado', 'Este acesso foi bloqueado.'];
    if ($motivo) {
        if ($obrigatorio) {
            gravarCookie('', time() - 3600);
            erro($motivo[0], $motivo[1], 401);
        }
        return null;
    }
    if (strtotime($r['visto_em'] . ' UTC') < time() - 300) {
        db()->prepare('UPDATE sessoes SET visto_em = ?, ip = ? WHERE id = ?')->execute([agora(), ip(), $r['sessao_id']]);
    }
    $r['id'] = (int)$r['id'];
    $r['conta_id'] = (int)$r['conta_id'];
    $r['sessao_id'] = (int)$r['sessao_id'];
    $r['dono_id'] = (int)$r['dono_id'];
    $r['admin'] = (int)$r['admin'] === 1;
    $u = $r;
    return $u;
}

function exigirDono(array $u): void
{
    if ($u['papel'] !== 'dono') erro('proibido', 'Só o dono da conta pode fazer isso.', 403);
}

function exigirAdmin(array $u): void
{
    if (!$u['admin']) erro('proibido', 'Só o administrador pode fazer isso.', 403);
}

/* ---------- E-mail ---------- */

function enviarEmail(string $para, string $assunto, string $texto): bool
{
    $de = config()['email_remetente'] ?? '';
    if ($de === '' || getenv('E9K_SEM_EMAIL')) {
        // em testes, guarda o último e-mail num arquivo em vez de enviar
        if ($arq = getenv('E9K_EMAIL_ARQUIVO')) file_put_contents($arq, "Para: $para\nAssunto: $assunto\n\n$texto");
        return false;
    }
    $nome = config()['nome_app'] ?? 'Emprestimo9000';
    $cab = [
        'From' => sprintf('=?UTF-8?B?%s?= <%s>', base64_encode($nome), $de),
        'Reply-To' => $de,
        'MIME-Version' => '1.0',
        'Content-Type' => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => '8bit',
    ];
    return mail($para, '=?UTF-8?B?' . base64_encode($assunto) . '?=', $texto, $cab, '-f' . $de);
}

function enderecoSite(): string
{
    $url = config()['site'] ?? '';
    if ($url === '') $url = (https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? 'localhost') . '/';
    return rtrim($url, '/') . '/';
}
