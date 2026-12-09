<?php
// Sincronização dos dados (clientes, empréstimos, pagamentos, lançamentos e ajustes).
// Cada registro é o mesmo objeto JSON que o app usa, guardado inteiro em `registros.dados`.
// Toda mudança ganha um número de sequência da conta; o app pede "o que mudou desde o número X".
declare(strict_types=1);

const TIPOS = ['config' => 0, 'cliente' => 1, 'emprestimo' => 2, 'pagamento' => 3, 'lancamento' => 4];
const VISIVEIS_FUNCIONARIO = ['cliente', 'emprestimo', 'pagamento'];

function acaoBaixar(): never
{
    $u = usuarioAtual();
    $desde = max(0, (int)($_GET['desde'] ?? 0));
    $pdo = db();
    $pdo->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    $st = $pdo->prepare('SELECT seq FROM contas WHERE id = ?');
    $st->execute([$u['conta_id']]);
    $seq = (int)$st->fetchColumn();
    $funcionario = $u['papel'] === 'funcionario';

    if ($funcionario) {
        // o funcionário sempre recebe a carteira inteira: assim some o que saiu da carteira dele
        if ($desde > 0 && $desde === $seq) {
            $pdo->exec('COMMIT');
            responder(['seq' => $seq, 'semMudancas' => true]);
        }
        $st = $pdo->prepare("SELECT tipo, id, dados, 0 AS excluido FROM registros WHERE conta_id = ? AND excluido = 0
            AND (tipo = 'config' OR (tipo IN ('cliente','emprestimo','pagamento') AND carteira_id = ?))");
        $st->execute([$u['conta_id'], $u['id']]);
        $completo = true;
    } elseif ($desde === 0) {
        $st = $pdo->prepare('SELECT tipo, id, dados, 0 AS excluido FROM registros WHERE conta_id = ? AND excluido = 0');
        $st->execute([$u['conta_id']]);
        $completo = true;
    } else {
        $st = $pdo->prepare('SELECT tipo, id, dados, excluido FROM registros WHERE conta_id = ? AND seq > ? ORDER BY seq');
        $st->execute([$u['conta_id'], $desde]);
        $completo = false;
    }
    // monta o JSON direto do texto guardado (já é JSON), sem decodificar e codificar de novo
    $partes = [];
    while ($r = $st->fetch()) {
        $partes[] = '{"tipo":' . json_encode($r['tipo']) . ',"id":' . json_encode($r['id'])
            . ',"dados":' . ((int)$r['excluido'] || $r['dados'] === null ? 'null' : $r['dados']) . '}';
    }
    $pdo->exec('COMMIT');
    http_response_code(200);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo '{"seq":' . $seq . ',"completo":' . ($completo ? 'true' : 'false') . ',"registros":[' . implode(',', $partes) . ']}';
    exit;
}

function recusar(array &$recusados, string $tipo, string $id, string $motivo): void
{
    $recusados[] = ['tipo' => $tipo, 'id' => $id, 'motivo' => $motivo];
}

function acaoEnviar(): never
{
    $u = usuarioAtual();
    $d = entrada();
    $ops = $d['ops'] ?? null;
    if (!is_array($ops) || !array_is_list($ops) || count($ops) > 1000) erro('ops', 'Lista de alterações inválida.');
    $funcionario = $u['papel'] === 'funcionario';
    $importar = !$funcionario && !empty($d['importar']);
    $eu = $u['id'];
    $conta = $u['conta_id'];

    // ordem: ajustes, clientes, empréstimos, pagamentos, lançamentos; exclusões depois, ao contrário
    $validas = [];
    foreach ($ops as $i => $op) {
        if (!is_array($op)) continue;
        $tipo = $op['tipo'] ?? '';
        $id = $op['id'] ?? '';
        if (!is_string($tipo) || !isset(TIPOS[$tipo]) || !is_string($id) || !preg_match('/^[A-Za-z0-9_-]{1,64}$/', $id)) continue;
        if ($tipo === 'config' && $id !== 'config') continue;
        $dados = $op['dados'] ?? null;
        $validas[] = ['i' => $i, 'tipo' => $tipo, 'id' => $id, 'dados' => $dados, 'ordem' => $dados === null ? 10 - TIPOS[$tipo] : TIPOS[$tipo]];
    }
    usort($validas, fn($a, $b) => [$a['ordem'], $a['i']] <=> [$b['ordem'], $b['i']]);

    $pdo = db();
    $pdo->beginTransaction();
    $st = $pdo->prepare('SELECT seq, ultimo_n FROM contas WHERE id = ? FOR UPDATE');
    $st->execute([$conta]);
    $c = $st->fetch();
    $seq = (int)$c['seq'];
    $ultimoN = (int)$c['ultimo_n'];

    $st = $pdo->prepare("SELECT id FROM usuarios WHERE conta_id = ? AND papel = 'funcionario'");
    $st->execute([$conta]);
    $funcionarios = array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));

    $buscar = $pdo->prepare('SELECT carteira_id, dados, excluido, criado_por FROM registros WHERE conta_id = ? AND tipo = ? AND id = ? FOR UPDATE');
    $gravar = $pdo->prepare('INSERT INTO registros (conta_id, tipo, id, carteira_id, ref_id, dados, excluido, seq, criado_por, atualizado_por, atualizado_em)
        VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE carteira_id = VALUES(carteira_id), ref_id = VALUES(ref_id), dados = VALUES(dados), excluido = 0,
            seq = VALUES(seq), atualizado_por = VALUES(atualizado_por), atualizado_em = VALUES(atualizado_em)');
    $excluir = $pdo->prepare('UPDATE registros SET dados = NULL, excluido = 1, seq = ?, atualizado_por = ?, atualizado_em = ? WHERE conta_id = ? AND tipo = ? AND id = ?');

    $aplicados = [];
    $recusados = [];
    foreach ($validas as $op) {
        ['tipo' => $tipo, 'id' => $id, 'dados' => $dados] = $op;
        $buscar->execute([$conta, $tipo, $id]);
        $atual = $buscar->fetch() ?: null;
        $existe = $atual && !(int)$atual['excluido'];

        if ($dados === null) {
            if ($funcionario) { recusar($recusados, $tipo, $id, 'Funcionário não exclui.'); continue; }
            if ($existe) {
                $excluir->execute([++$seq, $eu, agora(), $conta, $tipo, $id]);
            }
            $aplicados[] = ['tipo' => $tipo, 'id' => $id, 'dados' => null];
            continue;
        }
        if (!is_array($dados) || ($dados !== [] && array_is_list($dados))) { recusar($recusados, $tipo, $id, 'Dados inválidos.'); continue; }
        $dados['id'] = $id;
        $antigos = $existe ? (json_decode((string)$atual['dados'], true) ?: []) : [];
        $carteira = null;
        $ref = null;

        switch ($tipo) {
            case 'config':
            case 'lancamento':
                if ($funcionario) { recusar($recusados, $tipo, $id, 'Funcionário não mexe no caixa nem nos ajustes.'); continue 2; }
                break;

            case 'cliente':
                if ($funcionario) {
                    if ($atual && ((int)$atual['excluido'] || (int)$atual['carteira_id'] !== $eu)) { recusar($recusados, $tipo, $id, 'Cliente de outra carteira.'); continue 2; }
                    $carteira = $eu;
                } else {
                    $pedida = $dados['carteira'] ?? null;
                    $carteira = is_numeric($pedida) && in_array((int)$pedida, $funcionarios, true) ? (int)$pedida : null;
                }
                $dados['carteira'] = $carteira;
                // cliente mudou de carteira: os empréstimos e pagamentos dele vão junto
                $antes = $existe && $atual['carteira_id'] !== null ? (int)$atual['carteira_id'] : null;
                if ($existe && $antes !== $carteira) {
                    $pdo->prepare("UPDATE registros SET carteira_id = ? WHERE conta_id = ? AND tipo = 'emprestimo' AND ref_id = ?")->execute([$carteira, $conta, $id]);
                    $pdo->prepare("UPDATE registros p JOIN registros e ON e.conta_id = p.conta_id AND e.tipo = 'emprestimo' AND e.id = p.ref_id
                        SET p.carteira_id = ? WHERE p.conta_id = ? AND p.tipo = 'pagamento' AND e.ref_id = ?")->execute([$carteira, $conta, $id]);
                }
                break;

            case 'emprestimo':
                $clienteId = is_string($dados['clienteId'] ?? null) ? $dados['clienteId'] : '';
                $buscar->execute([$conta, 'cliente', $clienteId]);
                $cli = $buscar->fetch();
                if (!$cli || (int)$cli['excluido']) { recusar($recusados, $tipo, $id, 'Cliente não encontrado.'); continue 2; }
                if ($funcionario) {
                    if ($atual) { recusar($recusados, $tipo, $id, 'Funcionário não altera empréstimo já lançado.'); continue 2; }
                    if ((int)$cli['carteira_id'] !== $eu) { recusar($recusados, $tipo, $id, 'Cliente de outra carteira.'); continue 2; }
                }
                $carteira = $cli['carteira_id'] !== null ? (int)$cli['carteira_id'] : null;
                $ref = $clienteId;
                if ($existe) {
                    $dados['n'] = $antigos['n'] ?? ++$ultimoN; // o número não muda
                } elseif ($importar && is_int($dados['n'] ?? null) && $dados['n'] > 0) {
                    $ultimoN = max($ultimoN, $dados['n']); // backup: mantém os números
                } else {
                    $dados['n'] = ++$ultimoN; // número novo é dado pelo servidor, sem repetir entre aparelhos
                }
                break;

            case 'pagamento':
                $empId = is_string($dados['emprestimoId'] ?? null) ? $dados['emprestimoId'] : '';
                $buscar->execute([$conta, 'emprestimo', $empId]);
                $emp = $buscar->fetch();
                if (!$emp || (int)$emp['excluido']) { recusar($recusados, $tipo, $id, 'Empréstimo não encontrado.'); continue 2; }
                if ($funcionario) {
                    if ($atual) { recusar($recusados, $tipo, $id, 'Funcionário não altera pagamento já registrado.'); continue 2; }
                    if ((int)$emp['carteira_id'] !== $eu) { recusar($recusados, $tipo, $id, 'Empréstimo de outra carteira.'); continue 2; }
                }
                $carteira = $emp['carteira_id'] !== null ? (int)$emp['carteira_id'] : null;
                $ref = $empId;
                break;
        }

        if ($existe && isset($antigos['criadoPor'])) $dados['criadoPor'] = $antigos['criadoPor'];
        elseif (!$existe && !$importar) $dados['criadoPor'] = $eu;
        $json = json_encode($dados, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if ($json === false || strlen($json) > ($tipo === 'config' ? 1_000_000 : 256_000)) { recusar($recusados, $tipo, $id, 'Registro grande demais.'); continue; }
        $gravar->execute([$conta, $tipo, $id, $carteira, $ref, $json, ++$seq, $existe ? ($atual['criado_por'] ?? $eu) : $eu, $eu, agora()]);
        $aplicados[] = ['tipo' => $tipo, 'id' => $id, 'dados' => $dados];
    }

    $pdo->prepare('UPDATE contas SET seq = ?, ultimo_n = ? WHERE id = ?')->execute([$seq, $ultimoN, $conta]);
    $pdo->commit();
    responder(['seq' => $seq, 'aplicados' => $aplicados, 'recusados' => $recusados]);
}

// Apaga clientes, empréstimos, pagamentos e lançamentos da conta (os ajustes ficam). Só o dono.
function acaoApagarDados(): never
{
    $u = usuarioAtual();
    exigirDono($u);
    $pdo = db();
    $pdo->beginTransaction();
    $st = $pdo->prepare('SELECT seq FROM contas WHERE id = ? FOR UPDATE');
    $st->execute([$u['conta_id']]);
    $seq = (int)$st->fetchColumn() + 1;
    $pdo->prepare("UPDATE registros SET dados = NULL, excluido = 1, seq = ?, atualizado_por = ?, atualizado_em = ? WHERE conta_id = ? AND tipo <> 'config' AND excluido = 0")
        ->execute([$seq, $u['id'], agora(), $u['conta_id']]);
    $pdo->prepare('UPDATE contas SET seq = ?, ultimo_n = 0 WHERE id = ?')->execute([$seq, $u['conta_id']]);
    $pdo->commit();
    responder(['ok' => true, 'seq' => $seq]);
}
