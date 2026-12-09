<?php
// Porta de entrada do servidor: api/index.php?acao=...
declare(strict_types=1);

require __DIR__ . '/inc/base.php';
require __DIR__ . '/inc/esquema.php';
require __DIR__ . '/inc/auth.php';
require __DIR__ . '/inc/dados.php';
require __DIR__ . '/inc/equipe.php';

set_exception_handler(function (Throwable $e): void {
    error_log('[emprestimo9000] ' . $e);
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
    echo json_encode(['erro' => 'servidor', 'mensagem' => 'Erro no servidor. Tente de novo em instantes.'], JSON_UNESCAPED_UNICODE);
});

$acao = is_string($_GET['acao'] ?? null) ? $_GET['acao'] : '';
$metodo = $_SERVER['REQUEST_METHOD'] ?? 'GET';

// o app usa isto para saber se tem servidor (no GitHub Pages não tem)
if ($acao === 'status') {
    responder(['app' => 'emprestimo9000', 'versao' => E9K_VERSAO, 'instalado' => instalado()]);
}
if (!instalado()) erro('nao_instalado', 'O servidor ainda não foi instalado. Abra api/instalar.php.', 503);

$rotas = [
    'GET' => [
        'eu' => 'acaoEu',
        'convite' => 'acaoConvite',
        'sync' => 'acaoBaixar',
        'aparelhos' => 'acaoAparelhos',
        'equipe' => 'acaoEquipe',
        'admin-contas' => 'acaoAdminContas',
    ],
    'POST' => [
        'entrar' => 'acaoEntrar',
        'sair' => 'acaoSair',
        'cadastrar' => 'acaoCadastrar',
        'senha' => 'acaoTrocarSenha',
        'desconectar' => 'acaoDesconectar',
        'esqueci' => 'acaoEsqueci',
        'redefinir' => 'acaoRedefinir',
        'sync' => 'acaoEnviar',
        'apagar-dados' => 'acaoApagarDados',
        'equipe-salvar' => 'acaoEquipeSalvar',
        'equipe-desconectar' => 'acaoEquipeDesconectar',
        'admin-conta' => 'acaoAdminConta',
        'admin-senha' => 'acaoAdminSenha',
    ],
];

$funcao = $rotas[$metodo][$acao] ?? null;
if (!$funcao) erro('rota', 'Ação desconhecida.', 404);
if ($metodo === 'POST') exigirOrigemPropria();
$funcao();
