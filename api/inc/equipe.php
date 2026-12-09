<?php
// Funcionários e cobradores (só o dono) e a tela de contas do administrador.
declare(strict_types=1);

function listaEquipe(int $contaId): array
{
    $st = db()->prepare("SELECT u.id, u.nome, u.email, u.ativo, u.criado_em, u.ultimo_acesso,
            (SELECT COUNT(*) FROM sessoes s WHERE s.usuario_id = u.id AND s.encerrada_em IS NULL AND s.visto_em > ?) AS aparelhos
        FROM usuarios u WHERE u.conta_id = ? AND u.papel = 'funcionario' ORDER BY u.ativo DESC, u.nome");
    $st->execute([gmdate('Y-m-d H:i:s', time() - SESSAO_DIAS * 86400), $contaId]);
    return array_map(fn($r) => [
        'id' => (int)$r['id'],
        'nome' => $r['nome'],
        'email' => $r['email'],
        'ativo' => (int)$r['ativo'] === 1,
        'desde' => iso($r['criado_em']),
        'ultimoAcesso' => iso($r['ultimo_acesso']),
        'aparelhos' => (int)$r['aparelhos'],
    ], $st->fetchAll());
}

function respostaEquipe(int $contaId): never
{
    responder(['funcionarios' => listaEquipe($contaId), 'limite' => LIMITE_FUNCIONARIOS]);
}

function acaoEquipe(): never
{
    $u = usuarioAtual();
    exigirDono($u);
    respostaEquipe($u['conta_id']);
}

function contarAtivos(int $contaId, int $fora = 0): int
{
    $st = db()->prepare("SELECT COUNT(*) FROM usuarios WHERE conta_id = ? AND papel = 'funcionario' AND ativo = 1 AND id <> ?");
    $st->execute([$contaId, $fora]);
    return (int)$st->fetchColumn();
}

function acaoEquipeSalvar(): never
{
    $u = usuarioAtual();
    exigirDono($u);
    $d = entrada();
    $id = (int)($d['id'] ?? 0);
    $nome = texto($d, 'nome', 120);
    $email = normalizarEmail(texto($d, 'email', 190));
    $senha = is_string($d['senha'] ?? null) ? $d['senha'] : '';
    $ativo = array_key_exists('ativo', $d) ? (bool)$d['ativo'] : true;

    $erros = [];
    if ($nome === '') $erros['nome'] = 'Informe o nome.';
    if (!emailValido($email)) $erros['email'] = 'E-mail inválido.';
    if (!$id || $senha !== '') {
        if ($e = senhaValida($senha)) $erros['senha'] = $e;
    }
    $st = db()->prepare('SELECT id FROM usuarios WHERE email = ? AND id <> ?');
    $st->execute([$email, $id]);
    if (!isset($erros['email']) && $st->fetchColumn()) $erros['email'] = 'Este e-mail já é usado por outra pessoa.';
    if ($erros) erro('campos', 'Confira os campos.', 422, ['campos' => $erros]);

    if ($ativo && contarAtivos($u['conta_id'], $id) >= LIMITE_FUNCIONARIOS) {
        erro('limite_funcionarios', 'Você já tem ' . LIMITE_FUNCIONARIOS . ' funcionários ativos. Desative um para liberar a vaga.', 409);
    }

    if (!$id) {
        db()->prepare("INSERT INTO usuarios (conta_id, email, senha_hash, nome, papel, ativo, criado_em) VALUES (?, ?, ?, ?, 'funcionario', ?, ?)")
            ->execute([$u['conta_id'], $email, hashSenha($senha), $nome, $ativo ? 1 : 0, agora()]);
        respostaEquipe($u['conta_id']);
    }

    $st = db()->prepare("SELECT ativo FROM usuarios WHERE id = ? AND conta_id = ? AND papel = 'funcionario'");
    $st->execute([$id, $u['conta_id']]);
    $antes = $st->fetchColumn();
    if ($antes === false) erro('nao_encontrado', 'Funcionário não encontrado.', 404);
    db()->prepare('UPDATE usuarios SET nome = ?, email = ?, ativo = ? WHERE id = ?')->execute([$nome, $email, $ativo ? 1 : 0, $id]);
    if ($senha !== '') {
        db()->prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?')->execute([hashSenha($senha), $id]);
        encerrarSessoes('usuario_id = ?', [$id], 'senha');
    }
    if (!$ativo) encerrarSessoes('usuario_id = ?', [$id], 'bloqueado');
    respostaEquipe($u['conta_id']);
}

function acaoEquipeDesconectar(): never
{
    $u = usuarioAtual();
    exigirDono($u);
    $id = (int)(entrada()['id'] ?? 0);
    $st = db()->prepare("SELECT 1 FROM usuarios WHERE id = ? AND conta_id = ? AND papel = 'funcionario'");
    $st->execute([$id, $u['conta_id']]);
    if (!$st->fetchColumn()) erro('nao_encontrado', 'Funcionário não encontrado.', 404);
    encerrarSessoes('usuario_id = ?', [$id], 'desconectado');
    respostaEquipe($u['conta_id']);
}

/* ---------- Administrador: contas criadas por indicação ---------- */

function acaoAdminContas(): never
{
    $u = usuarioAtual();
    exigirAdmin($u);
    $limite = gmdate('Y-m-d H:i:s', time() - SESSAO_DIAS * 86400);
    $st = db()->prepare("SELECT c.id, c.nome, c.ativa, c.criado_em, d.id AS dono_id, d.nome AS dono, d.email, d.ultimo_acesso, d.codigo_indicacao,
            i.nome AS indicado_por,
            (SELECT COUNT(*) FROM usuarios f WHERE f.conta_id = c.id AND f.papel = 'funcionario' AND f.ativo = 1) AS funcionarios,
            (SELECT COUNT(*) FROM registros r WHERE r.conta_id = c.id AND r.tipo = 'cliente' AND r.excluido = 0) AS clientes,
            (SELECT COUNT(*) FROM sessoes s JOIN usuarios su ON su.id = s.usuario_id WHERE su.conta_id = c.id AND s.encerrada_em IS NULL AND s.visto_em > ?) AS aparelhos
        FROM contas c JOIN usuarios d ON d.id = c.dono_id LEFT JOIN usuarios i ON i.id = d.indicado_por
        ORDER BY c.criado_em DESC");
    $st->execute([$limite]);
    responder(['contas' => array_map(fn($r) => [
        'id' => (int)$r['id'],
        'nome' => $r['nome'],
        'ativa' => (int)$r['ativa'] === 1,
        'desde' => iso($r['criado_em']),
        'dono' => $r['dono'],
        'email' => $r['email'],
        'ultimoAcesso' => iso($r['ultimo_acesso']),
        'indicadoPor' => $r['indicado_por'],
        'codigo' => $r['codigo_indicacao'],
        'funcionarios' => (int)$r['funcionarios'],
        'clientes' => (int)$r['clientes'],
        'aparelhos' => (int)$r['aparelhos'],
        'sua' => (int)$r['id'] === $u['conta_id'],
    ], $st->fetchAll())]);
}

function acaoAdminConta(): never
{
    $u = usuarioAtual();
    exigirAdmin($u);
    $d = entrada();
    $id = (int)($d['id'] ?? 0);
    $ativa = !empty($d['ativa']);
    if ($id === $u['conta_id']) erro('proibido', 'Você não pode bloquear a sua própria conta.', 403);
    db()->prepare('UPDATE contas SET ativa = ? WHERE id = ?')->execute([$ativa ? 1 : 0, $id]);
    if (!$ativa) {
        db()->prepare("UPDATE sessoes s JOIN usuarios su ON su.id = s.usuario_id SET s.encerrada_em = ?, s.motivo = 'bloqueado'
            WHERE su.conta_id = ? AND s.encerrada_em IS NULL")->execute([agora(), $id]);
    }
    responder(['ok' => true]);
}

// Senha provisória para o dono de uma conta que não consegue receber o e-mail de nova senha.
function acaoAdminSenha(): never
{
    $u = usuarioAtual();
    exigirAdmin($u);
    $id = (int)(entrada()['id'] ?? 0);
    $st = db()->prepare('SELECT dono_id FROM contas WHERE id = ?');
    $st->execute([$id]);
    $dono = (int)$st->fetchColumn();
    if (!$dono) erro('nao_encontrado', 'Conta não encontrada.', 404);
    $senha = substr(strtr(tokenAleatorio(9), '-_', 'xy'), 0, 10);
    db()->prepare('UPDATE usuarios SET senha_hash = ? WHERE id = ?')->execute([hashSenha($senha), $dono]);
    encerrarSessoes('usuario_id = ?', [$dono], 'senha');
    responder(['senha' => $senha]);
}
