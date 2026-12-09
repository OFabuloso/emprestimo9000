<?php
// Entrar, sair, cadastro por indicação, aparelhos conectados e senha.
declare(strict_types=1);

function equipeDaConta(array $u): array
{
    $st = db()->prepare('SELECT id, nome, email, papel, ativo FROM usuarios WHERE conta_id = ? ORDER BY papel = \'dono\' DESC, nome');
    $st->execute([$u['conta_id']]);
    $lista = [];
    foreach ($st->fetchAll() as $r) {
        $item = ['id' => (int)$r['id'], 'nome' => $r['nome'], 'papel' => $r['papel'], 'ativo' => (int)$r['ativo'] === 1];
        if ($u['papel'] === 'dono') $item['email'] = $r['email'];
        // funcionário só precisa saber o próprio nome e o do dono
        if ($u['papel'] === 'dono' || $r['papel'] === 'dono' || (int)$r['id'] === $u['id']) $lista[] = $item;
    }
    return $lista;
}

function infoSessao(array $u): array
{
    return [
        'usuario' => [
            'id' => $u['id'],
            'nome' => $u['nome'],
            'email' => $u['email'],
            'papel' => $u['papel'],
            'admin' => $u['admin'],
            'codigo' => $u['papel'] === 'dono' ? $u['codigo_indicacao'] : null,
        ],
        'conta' => ['id' => $u['conta_id'], 'nome' => $u['conta_nome'], 'dono' => $u['dono_id']],
        'equipe' => equipeDaConta($u),
        'aparelho' => $u['aparelho_id'],
        'limites' => ['aparelhos' => LIMITE_APARELHOS, 'funcionarios' => LIMITE_FUNCIONARIOS],
    ];
}

// Depois de criar a sessão, o usuário "atual" ainda não está no cookie desta requisição.
function infoDoUsuario(int $usuarioId, string $aparelhoId): array
{
    $st = db()->prepare('SELECT u.id, u.conta_id, u.email, u.nome, u.papel, u.admin, u.codigo_indicacao, c.nome AS conta_nome, c.dono_id
        FROM usuarios u JOIN contas c ON c.id = u.conta_id WHERE u.id = ?');
    $st->execute([$usuarioId]);
    $u = $st->fetch();
    $u['id'] = (int)$u['id'];
    $u['conta_id'] = (int)$u['conta_id'];
    $u['dono_id'] = (int)$u['dono_id'];
    $u['admin'] = (int)$u['admin'] === 1;
    $u['aparelho_id'] = $aparelhoId;
    return infoSessao($u);
}

function listaAparelhos(array $sessoes, ?int $atual = null): array
{
    return array_map(fn($s) => [
        'id' => (int)$s['id'],
        'nome' => $s['aparelho_nome'],
        'desde' => iso($s['criado_em']),
        'visto' => iso($s['visto_em']),
        'atual' => $atual !== null && (int)$s['id'] === $atual,
    ], $sessoes);
}

function acaoEntrar(): never
{
    $d = entrada();
    $email = normalizarEmail(texto($d, 'email', 190));
    $senha = is_string($d['senha'] ?? null) ? $d['senha'] : '';
    barrarExcesso([["login:$email", 8, 15], ['login-ip:' . ip(), 40, 15]]);

    $st = db()->prepare('SELECT u.id, u.senha_hash, u.ativo, c.ativa AS conta_ativa FROM usuarios u JOIN contas c ON c.id = u.conta_id WHERE u.email = ?');
    $st->execute([$email]);
    $u = $st->fetch();
    if (!$u || !password_verify($senha, $u['senha_hash'])) {
        if (!$u) password_verify($senha, '$2y$10$cu0fVyKiFOj6l5YAOHzPuesCyVFwl8x7G3ove6vapIupslHg8kMD2'); // gasta o mesmo tempo de quando o e-mail existe
        registrarTentativa("login:$email");
        registrarTentativa('login-ip:' . ip());
        erro('credenciais', 'E-mail ou senha incorretos.', 401);
    }
    if (!(int)$u['ativo'] || !(int)$u['conta_ativa']) erro('bloqueado', 'Este acesso está bloqueado. Fale com o dono da conta ou com quem te indicou.', 403);
    limparTentativas("login:$email");
    $id = (int)$u['id'];
    if (password_needs_rehash($u['senha_hash'], PASSWORD_DEFAULT)) {
        db()->prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?')->execute([hashSenha($senha), $id]);
    }

    $aparelho = is_array($d['aparelho'] ?? null) ? $d['aparelho'] : [];
    $aparelhoId = idAparelho($aparelho);
    // entrar de novo no mesmo aparelho não ocupa outra vaga
    encerrarSessoes('usuario_id = ? AND aparelho_id = ?', [$id, $aparelhoId], 'saiu');
    $abertas = sessoesAtivas($id);
    if (count($abertas) >= LIMITE_APARELHOS) {
        $derrubar = (int)($d['derrubar'] ?? 0);
        $alvo = array_filter($abertas, fn($s) => (int)$s['id'] === $derrubar);
        if (!$alvo) {
            responder([
                'erro' => 'limite_aparelhos',
                'mensagem' => 'Sua conta já está aberta em ' . LIMITE_APARELHOS . ' aparelhos. Escolha qual desconectar para entrar neste.',
                'aparelhos' => listaAparelhos($abertas),
            ], 409);
        }
        encerrarSessoes('id = ?', [$derrubar], 'outro_aparelho');
    }
    criarSessao($id, $aparelho);
    db()->prepare('UPDATE usuarios SET ultimo_acesso = ? WHERE id = ?')->execute([agora(), $id]);
    responder(infoDoUsuario($id, $aparelhoId));
}

function acaoSair(): never
{
    $u = usuarioAtual(false);
    if ($u) encerrarSessoes('id = ?', [$u['sessao_id']], 'saiu');
    gravarCookie('', time() - 3600);
    responder(['ok' => true]);
}

function acaoEu(): never
{
    responder(infoSessao(usuarioAtual()));
}

// Confere um código de indicação (para mostrar "indicado por ..." no cadastro).
function indicador(string $codigo): ?array
{
    if (!preg_match('/^[A-Z0-9]{6,16}$/', $codigo)) return null;
    $st = db()->prepare('SELECT u.id, u.nome FROM usuarios u JOIN contas c ON c.id = u.conta_id
        WHERE u.codigo_indicacao = ? AND u.papel = \'dono\' AND u.ativo = 1 AND c.ativa = 1');
    $st->execute([$codigo]);
    return $st->fetch() ?: null;
}

function acaoConvite(): never
{
    barrarExcesso([['convite-ip:' . ip(), 30, 15]]);
    $codigo = strtoupper(trim((string)($_GET['codigo'] ?? '')));
    $quem = indicador($codigo);
    if (!$quem) {
        registrarTentativa('convite-ip:' . ip());
        erro('convite_invalido', 'Este link de indicação não vale. Peça um novo a quem te indicou.', 404);
    }
    responder(['ok' => true, 'nome' => explode(' ', trim($quem['nome']))[0]]);
}

function acaoCadastrar(): never
{
    $d = entrada();
    barrarExcesso([['cadastro-ip:' . ip(), 10, 60]]);
    $quem = indicador(strtoupper(texto($d, 'convite', 16)));
    if (!$quem) {
        registrarTentativa('cadastro-ip:' . ip());
        erro('convite_invalido', 'O cadastro é só por indicação. Peça o link a quem já usa o app.', 403);
    }
    $nome = texto($d, 'nome', 120);
    $negocio = texto($d, 'negocio', 120);
    $email = normalizarEmail(texto($d, 'email', 190));
    $senha = is_string($d['senha'] ?? null) ? $d['senha'] : '';
    $erros = [];
    if ($nome === '') $erros['nome'] = 'Informe seu nome.';
    if (!emailValido($email)) $erros['email'] = 'E-mail inválido.';
    if ($e = senhaValida($senha)) $erros['senha'] = $e;
    if (!isset($erros['email'])) {
        $st = db()->prepare('SELECT 1 FROM usuarios WHERE email = ?');
        $st->execute([$email]);
        if ($st->fetchColumn()) $erros['email'] = 'Este e-mail já tem conta. Entre ou use "Esqueci minha senha".';
    }
    if ($erros) erro('campos', 'Confira os campos.', 422, ['campos' => $erros]);

    registrarTentativa('cadastro-ip:' . ip());
    $pdo = db();
    $pdo->beginTransaction();
    $id = criarContaComDono($pdo, $negocio !== '' ? $negocio : $nome, $nome, $email, $senha, (int)$quem['id']);
    $pdo->commit();
    $aparelho = is_array($d['aparelho'] ?? null) ? $d['aparelho'] : [];
    criarSessao($id, $aparelho);
    db()->prepare('UPDATE usuarios SET ultimo_acesso = ? WHERE id = ?')->execute([agora(), $id]);
    responder(infoDoUsuario($id, idAparelho($aparelho)));
}

function acaoAparelhos(): never
{
    $u = usuarioAtual();
    responder(['aparelhos' => listaAparelhos(sessoesAtivas($u['id']), $u['sessao_id']), 'limite' => LIMITE_APARELHOS]);
}

function acaoDesconectar(): never
{
    $u = usuarioAtual();
    $id = (int)(entrada()['id'] ?? 0);
    encerrarSessoes('id = ? AND usuario_id = ?', [$id, $u['id']], 'desconectado');
    responder(['aparelhos' => listaAparelhos(sessoesAtivas($u['id']), $u['sessao_id']), 'limite' => LIMITE_APARELHOS]);
}

function acaoTrocarSenha(): never
{
    $u = usuarioAtual();
    $d = entrada();
    $atual = is_string($d['atual'] ?? null) ? $d['atual'] : '';
    $nova = is_string($d['nova'] ?? null) ? $d['nova'] : '';
    barrarExcesso([['senha:' . $u['id'], 8, 15]]);
    $st = db()->prepare('SELECT senha_hash FROM usuarios WHERE id = ?');
    $st->execute([$u['id']]);
    if (!password_verify($atual, (string)$st->fetchColumn())) {
        registrarTentativa('senha:' . $u['id']);
        erro('campos', 'Confira os campos.', 422, ['campos' => ['atual' => 'Senha atual errada.']]);
    }
    if ($e = senhaValida($nova)) erro('campos', 'Confira os campos.', 422, ['campos' => ['nova' => $e]]);
    db()->prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?')->execute([hashSenha($nova), $u['id']]);
    // os outros aparelhos precisam entrar de novo com a senha nova
    encerrarSessoes('usuario_id = ? AND id <> ?', [$u['id'], $u['sessao_id']], 'senha');
    responder(['ok' => true]);
}

function acaoEsqueci(): never
{
    $d = entrada();
    $email = normalizarEmail(texto($d, 'email', 190));
    barrarExcesso([['esqueci-ip:' . ip(), 6, 60], ["esqueci:$email", 3, 60]]);
    registrarTentativa('esqueci-ip:' . ip());
    registrarTentativa("esqueci:$email");
    $st = db()->prepare('SELECT u.id, u.nome, u.papel FROM usuarios u JOIN contas c ON c.id = u.conta_id WHERE u.email = ? AND u.ativo = 1 AND c.ativa = 1');
    $st->execute([$email]);
    if ($u = $st->fetch()) {
        $token = tokenAleatorio();
        db()->prepare('INSERT INTO recuperacoes (token_hash, usuario_id, expira_em) VALUES (?, ?, ?)')
            ->execute([hash('sha256', $token), $u['id'], gmdate('Y-m-d H:i:s', time() + 3600)]);
        $link = enderecoSite() . '#/redefinir?token=' . $token;
        $nomeApp = config()['nome_app'] ?? 'Emprestimo9000';
        enviarEmail($email, "Criar nova senha no $nomeApp",
            "Olá, {$u['nome']}.\n\nPara criar uma nova senha, abra o link abaixo (vale por 1 hora):\n\n$link\n\nSe não foi você que pediu, ignore este e-mail: sua senha continua a mesma.\n");
    }
    // a resposta é sempre a mesma, para não revelar quais e-mails têm conta
    responder(['ok' => true, 'mensagem' => 'Se este e-mail tiver conta, você vai receber um link para criar uma nova senha. Confira também o spam.']);
}

function acaoRedefinir(): never
{
    $d = entrada();
    $token = texto($d, 'token', 100);
    $senha = is_string($d['senha'] ?? null) ? $d['senha'] : '';
    barrarExcesso([['redefinir-ip:' . ip(), 10, 60]]);
    $st = db()->prepare('SELECT usuario_id FROM recuperacoes WHERE token_hash = ? AND usado = 0 AND expira_em > ?');
    $st->execute([hash('sha256', $token), agora()]);
    $id = $st->fetchColumn();
    if (!$id) {
        registrarTentativa('redefinir-ip:' . ip());
        erro('link_invalido', 'Este link já foi usado ou venceu. Peça um novo em "Esqueci minha senha".', 400);
    }
    if ($e = senhaValida($senha)) erro('campos', 'Confira os campos.', 422, ['campos' => ['senha' => $e]]);
    db()->prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?')->execute([hashSenha($senha), $id]);
    db()->prepare('UPDATE recuperacoes SET usado = 1 WHERE usuario_id = ?')->execute([$id]);
    encerrarSessoes('usuario_id = ?', [$id], 'senha');
    responder(['ok' => true]);
}
