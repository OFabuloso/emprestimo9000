<?php
// Tabelas do banco. Rodam na instalação e são seguras para rodar de novo (IF NOT EXISTS).
declare(strict_types=1);

function criarTabelas(PDO $pdo): void
{
    $opcoes = 'ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
    $sql = [
        // um negócio: o dono, os funcionários e os dados dele
        "CREATE TABLE IF NOT EXISTS contas (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            nome VARCHAR(120) NOT NULL DEFAULT '',
            dono_id INT UNSIGNED NULL,
            ativa TINYINT(1) NOT NULL DEFAULT 1,
            seq BIGINT UNSIGNED NOT NULL DEFAULT 0,
            ultimo_n INT UNSIGNED NOT NULL DEFAULT 0,
            criado_em DATETIME NOT NULL
        ) $opcoes",
        "CREATE TABLE IF NOT EXISTS usuarios (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            conta_id INT UNSIGNED NOT NULL,
            email VARCHAR(190) NOT NULL,
            senha_hash VARCHAR(255) NOT NULL,
            nome VARCHAR(120) NOT NULL DEFAULT '',
            papel ENUM('dono','funcionario') NOT NULL DEFAULT 'dono',
            ativo TINYINT(1) NOT NULL DEFAULT 1,
            admin TINYINT(1) NOT NULL DEFAULT 0,
            codigo_indicacao VARCHAR(16) NULL,
            indicado_por INT UNSIGNED NULL,
            criado_em DATETIME NOT NULL,
            ultimo_acesso DATETIME NULL,
            UNIQUE KEY email (email),
            UNIQUE KEY codigo_indicacao (codigo_indicacao),
            KEY conta (conta_id)
        ) $opcoes",
        // um login aberto em um aparelho
        "CREATE TABLE IF NOT EXISTS sessoes (
            id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            usuario_id INT UNSIGNED NOT NULL,
            token_hash CHAR(64) NOT NULL,
            aparelho_id VARCHAR(64) NOT NULL,
            aparelho_nome VARCHAR(120) NOT NULL DEFAULT '',
            criado_em DATETIME NOT NULL,
            visto_em DATETIME NOT NULL,
            ip VARCHAR(45) NOT NULL DEFAULT '',
            encerrada_em DATETIME NULL,
            motivo VARCHAR(20) NULL,
            UNIQUE KEY token (token_hash),
            KEY usuario (usuario_id, encerrada_em)
        ) $opcoes",
        // clientes, empréstimos, pagamentos, lançamentos e ajustes, cada um como um documento JSON
        "CREATE TABLE IF NOT EXISTS registros (
            conta_id INT UNSIGNED NOT NULL,
            tipo VARCHAR(16) NOT NULL,
            id VARCHAR(64) NOT NULL,
            carteira_id INT UNSIGNED NULL,
            ref_id VARCHAR(64) NULL,
            dados MEDIUMTEXT NULL,
            excluido TINYINT(1) NOT NULL DEFAULT 0,
            seq BIGINT UNSIGNED NOT NULL,
            criado_por INT UNSIGNED NULL,
            atualizado_por INT UNSIGNED NULL,
            atualizado_em DATETIME NOT NULL,
            PRIMARY KEY (conta_id, tipo, id),
            KEY sinc (conta_id, seq),
            KEY carteira (conta_id, carteira_id),
            KEY ref (conta_id, tipo, ref_id)
        ) $opcoes",
        "CREATE TABLE IF NOT EXISTS tentativas (
            id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            chave VARCHAR(200) NOT NULL,
            em DATETIME NOT NULL,
            KEY chave (chave, em)
        ) $opcoes",
        "CREATE TABLE IF NOT EXISTS recuperacoes (
            token_hash CHAR(64) NOT NULL PRIMARY KEY,
            usuario_id INT UNSIGNED NOT NULL,
            expira_em DATETIME NOT NULL,
            usado TINYINT(1) NOT NULL DEFAULT 0
        ) $opcoes",
    ];
    foreach ($sql as $s) $pdo->exec($s);
}

// Cria um negócio novo com o dono. Devolve o id do usuário.
function criarContaComDono(PDO $pdo, string $negocio, string $nome, string $email, string $senha, ?int $indicadoPor, bool $admin = false): int
{
    $pdo->prepare('INSERT INTO contas (nome, criado_em) VALUES (?, ?)')->execute([$negocio, agora()]);
    $contaId = (int)$pdo->lastInsertId();
    for ($i = 0; $i < 5; $i++) {
        try {
            $pdo->prepare('INSERT INTO usuarios (conta_id, email, senha_hash, nome, papel, admin, codigo_indicacao, indicado_por, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
                ->execute([$contaId, $email, hashSenha($senha), $nome, 'dono', $admin ? 1 : 0, codigoIndicacao(), $indicadoPor, agora()]);
            break;
        } catch (PDOException $e) {
            if ($i === 4 || !str_contains($e->getMessage(), 'codigo_indicacao')) throw $e; // código repetido: tenta outro
        }
    }
    $usuarioId = (int)$pdo->lastInsertId();
    $pdo->prepare('UPDATE contas SET dono_id = ? WHERE id = ?')->execute([$usuarioId, $contaId]);
    return $usuarioId;
}
