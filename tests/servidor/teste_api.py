"""Testes do servidor (PHP + MySQL/MariaDB).

Uso: python3 tests/servidor/teste_api.py
Precisa de PHP 8.1+ com pdo_mysql e de um MariaDB/MySQL local com um banco vazio.
Variáveis: E9K_DB_HOST, E9K_DB_NOME, E9K_DB_USUARIO, E9K_DB_SENHA (padrões para o ambiente de teste).
"""
import os, re, subprocess, sys, tempfile, time, json
import requests

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORTA = 8771
BASE = f'http://127.0.0.1:{PORTA}/'
API = BASE + 'api/index.php?acao='
DB = dict(host=os.environ.get('E9K_DB_HOST', 'localhost'), nome=os.environ.get('E9K_DB_NOME', 'e9k_teste_api'),
          usuario=os.environ.get('E9K_DB_USUARIO', 'e9k'), senha=os.environ.get('E9K_DB_SENHA', 'senha-local-teste'))
tmp = tempfile.mkdtemp(prefix='e9k-')
CONFIG = os.path.join(tmp, 'config.php')
EMAIL = os.path.join(tmp, 'email.txt')
falhas = []
total = 0

def ok(cond, msg):
    global total
    total += 1
    if not cond:
        falhas.append(msg)
        print('  FALHOU:', msg)

class Aparelho:
    def __init__(self, nome):
        self.id = 'ap-' + nome.lower().replace(' ', '-') + '-' + os.urandom(4).hex()
        self.nome = nome
        self.s = requests.Session()
        self.s.headers['X-E9K'] = '1'
    def get(self, acao, **params):
        return self.s.get(API + acao, params=params, timeout=10)
    def post(self, acao, dados=None, **kw):
        return self.s.post(API + acao, json=dados or {}, timeout=10, **kw)
    def entrar(self, email, senha, derrubar=None):
        d = {'email': email, 'senha': senha, 'aparelho': {'id': self.id, 'nome': self.nome}}
        if derrubar: d['derrubar'] = derrubar
        return self.post('entrar', d)
    def enviar(self, ops, **extra):
        return self.post('sync', {'ops': ops, **extra})
    def baixar(self, desde=0):
        return self.get('sync', desde=desde)

def reg(r):
    return {(x['tipo'], x['id']): x['dados'] for x in r.json()['registros']}

# ---------- preparar ----------
subprocess.run(['mariadb', '-e', f"DROP DATABASE IF EXISTS {DB['nome']}; CREATE DATABASE {DB['nome']} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"], check=True)
env = dict(os.environ, E9K_CONFIG=CONFIG, E9K_SEM_EMAIL='1', E9K_EMAIL_ARQUIVO=EMAIL)
srv = subprocess.Popen(['php', '-S', f'127.0.0.1:{PORTA}', '-t', RAIZ], env=env, stdout=subprocess.DEVNULL, stderr=open(os.path.join(tmp, 'php.log'), 'w'))
time.sleep(0.8)
try:
    print('instalação')
    r = requests.get(API + 'status'); ok(r.json() == {'app': 'emprestimo9000', 'versao': '0.8', 'instalado': False}, f'status antes: {r.text}')
    r = requests.get(API + 'eu'); ok(r.status_code == 503, 'sem instalar responde 503')
    form = dict(db_host=DB['host'], db_porta='3306', db_nome=DB['nome'], db_usuario=DB['usuario'], db_senha='errada', site=BASE,
                remetente='', nome='Ana Admin', negocio='Crédito Ana', email='Ana@Teste.com', senha='senha-da-ana')
    r = requests.post(BASE + 'api/instalar.php', data=form); ok('Não deu para conectar' in r.text, 'senha do banco errada é avisada')
    form['db_senha'] = DB['senha']
    r = requests.post(BASE + 'api/instalar.php', data=form); ok('Pronto!' in r.text, 'instalou')
    ok(os.path.exists(CONFIG), 'gravou config')
    r = requests.post(BASE + 'api/instalar.php', data=form); ok('Já está instalado' in r.text, 'instalador trava depois')
    ok(requests.get(API + 'status').json()['instalado'] is True, 'status instalado')

    print('proteções')
    r = requests.post(API + 'entrar', json={'email': 'ana@teste.com', 'senha': 'senha-da-ana'}); ok(r.status_code == 403, 'POST sem cabeçalho próprio é recusado')
    r = requests.post(API + 'entrar', json={}, headers={'X-E9K': '1', 'Origin': 'https://site-malicioso.com'}); ok(r.status_code == 403, 'Origin de outro site é recusado')
    r = requests.get(API + 'eu'); ok(r.status_code == 401 and r.json()['erro'] == 'sem_sessao', 'sem sessão: 401')
    r = requests.get(API + 'nada'); ok(r.status_code == 404, 'rota desconhecida')

    print('login e 3 aparelhos')
    A, B, C, D = (Aparelho(n) for n in ('Chrome no Android', 'Safari no iPhone', 'Chrome no Windows', 'Edge no Windows'))
    r = A.entrar('ana@teste.com', 'errada'); ok(r.status_code == 401 and r.json()['erro'] == 'credenciais', 'senha errada')
    r = A.entrar('ANA@teste.com ', 'senha-da-ana'); ok(r.status_code == 200, f'login A {r.text[:200]}')
    eu = r.json(); ok(eu['usuario']['papel'] == 'dono' and eu['usuario']['admin'] is True and len(eu['usuario']['codigo']) == 8, 'dono admin com código')
    ok('HttpOnly' in r.headers.get('Set-Cookie', '') and 'SameSite=Lax' in r.headers.get('Set-Cookie', ''), 'cookie HttpOnly e SameSite')
    codigo_ana = eu['usuario']['codigo']
    ok(B.entrar('ana@teste.com', 'senha-da-ana').status_code == 200, 'login B')
    ok(C.entrar('ana@teste.com', 'senha-da-ana').status_code == 200, 'login C')
    ok(C.entrar('ana@teste.com', 'senha-da-ana').status_code == 200, 'entrar de novo no mesmo aparelho não ocupa vaga')
    r = D.entrar('ana@teste.com', 'senha-da-ana'); ok(r.status_code == 409 and r.json()['erro'] == 'limite_aparelhos', '4º aparelho pede escolha')
    aps = r.json().get('aparelhos', [])
    ok(len(aps) == 3 and {a['nome'] for a in aps} == {'Chrome no Android', 'Safari no iPhone', 'Chrome no Windows'}, f'lista os 3 aparelhos: {aps}')
    r = D.entrar('ana@teste.com', 'senha-da-ana', derrubar=999999); ok(r.status_code == 409, 'derrubar aparelho que não está na lista não vale')
    alvo = next(a['id'] for a in aps if a['nome'] == 'Chrome no Android')
    r = D.entrar('ana@teste.com', 'senha-da-ana', derrubar=alvo); ok(r.status_code == 200, 'entra derrubando A')
    r = A.get('eu'); ok(r.status_code == 401 and r.json()['erro'] == 'desconectado' and 'outro aparelho' in r.json()['mensagem'], f'A foi desconectado: {r.text}')
    ok(B.get('eu').status_code == 200, 'B continua')
    r = D.get('aparelhos'); ok(len(r.json()['aparelhos']) == 3 and sum(a['atual'] for a in r.json()['aparelhos']) == 1, 'lista de aparelhos marca o atual')
    c_id = next(a['id'] for a in r.json()['aparelhos'] if a['nome'] == 'Chrome no Windows')
    r = D.post('desconectar', {'id': c_id}); ok(len(r.json()['aparelhos']) == 2, 'desconectar um aparelho pela conta')
    ok(C.get('eu').status_code == 401, 'C saiu')
    ok(C.entrar('ana@teste.com', 'senha-da-ana').status_code == 200, 'vaga liberada: C entra sem escolher')
    r = C.post('sair'); ok(r.json() == {'ok': True}, 'sair')
    ok(C.get('eu').status_code == 401, 'depois de sair, 401')

    print('limite de tentativas')
    X = Aparelho('Teste força bruta')
    for i in range(8): X.entrar('ana@teste.com', f'chute-{i}')
    r = X.entrar('ana@teste.com', 'senha-da-ana'); ok(r.status_code == 429, '9ª tentativa bloqueada por 15 min')
    subprocess.run(['mariadb', DB['nome'], '-e', "DELETE FROM tentativas"], check=True)

    print('cadastro por indicação')
    N = Aparelho('Novo usuário')
    r = N.get('convite', codigo='XXXXXXXX'); ok(r.status_code == 404, 'convite inválido')
    r = N.get('convite', codigo=codigo_ana); ok(r.json() == {'ok': True, 'nome': 'Ana'}, 'convite mostra quem indicou')
    r = N.post('cadastrar', {'convite': 'ZZZZZZZZ', 'nome': 'Bruno', 'email': 'bruno@teste.com', 'senha': 'senha-do-bruno'}); ok(r.status_code == 403, 'sem convite não cadastra')
    r = N.post('cadastrar', {'convite': codigo_ana, 'nome': 'Bruno', 'email': 'ana@teste.com', 'senha': 'curta'})
    ok(r.status_code == 422 and set(r.json()['campos']) == {'email', 'senha'}, f'campos: e-mail repetido e senha curta {r.text}')
    r = N.post('cadastrar', {'convite': codigo_ana.lower(), 'nome': 'Bruno Lima', 'negocio': 'Lima Créditos', 'email': 'bruno@teste.com', 'senha': 'senha-do-bruno', 'aparelho': {'id': N.id, 'nome': N.nome}})
    ok(r.status_code == 200 and r.json()['usuario']['papel'] == 'dono' and r.json()['conta']['nome'] == 'Lima Créditos' and r.json()['usuario']['admin'] is False, f'cadastrou {r.text[:200]}')
    ok(N.get('eu').status_code == 200, 'cadastro já entra')

    print('funcionários')
    r = B.get('equipe'); ok(r.json() == {'funcionarios': [], 'limite': 5}, 'equipe vazia')
    r = B.post('equipe-salvar', {'nome': 'Fábio', 'email': 'fabio@teste.com', 'senha': '123'}); ok(r.status_code == 422, 'senha curta do funcionário')
    r = B.post('equipe-salvar', {'nome': 'Fábio Cobrador', 'email': 'fabio@teste.com', 'senha': 'senha-do-fabio'}); ok(r.status_code == 200, 'cria funcionário 1')
    F1_id = r.json()['funcionarios'][0]['id']
    r = B.post('equipe-salvar', {'nome': 'Gil', 'email': 'gil@teste.com', 'senha': 'senha-do-gil'}); F2_id = next(f['id'] for f in r.json()['funcionarios'] if f['nome'] == 'Gil')
    for n in range(3): B.post('equipe-salvar', {'nome': f'Extra {n}', 'email': f'extra{n}@teste.com', 'senha': 'senha-extra-123'})
    r = B.post('equipe-salvar', {'nome': 'Sexto', 'email': 'sexto@teste.com', 'senha': 'senha-sexto-123'}); ok(r.status_code == 409 and r.json()['erro'] == 'limite_funcionarios', 'no máximo 5 funcionários ativos')
    r = N.post('equipe-salvar', {'nome': 'Intruso', 'email': 'fabio@teste.com', 'senha': 'senha-intruso'}); ok(r.status_code == 422, 'e-mail já usado em outra conta')
    F1, F2, F1b = Aparelho('Celular do Fábio'), Aparelho('Celular do Gil'), Aparelho('Tablet do Fábio')
    r = F1.entrar('fabio@teste.com', 'senha-do-fabio'); ok(r.status_code == 200 and r.json()['usuario']['papel'] == 'funcionario' and r.json()['usuario']['codigo'] is None, 'funcionário entra, sem código de indicação')
    ok({e['nome'] for e in r.json()['equipe']} == {'Ana Admin', 'Fábio Cobrador'}, f'funcionário só vê o dono e ele mesmo na equipe: {r.json()["equipe"]}')
    F2.entrar('gil@teste.com', 'senha-do-gil'); F1b.entrar('fabio@teste.com', 'senha-do-fabio')
    ok(F1.get('equipe').status_code == 403, 'funcionário não vê a equipe')
    ok(F1.get('admin-contas').status_code == 403, 'funcionário não é admin')

    print('sincronização: dono')
    ops = [
        {'tipo': 'config', 'id': 'config', 'dados': {'nomeNegocio': 'Crédito Ana', 'pix': 'ana@pix'}},
        {'tipo': 'emprestimo', 'id': 'e1', 'dados': {'clienteId': 'c1', 'valor': 100000, 'n': 7, 'parcelas': []}},  # depois do cliente (ordem)
        {'tipo': 'cliente', 'id': 'c1', 'dados': {'nome': 'Cliente do Fábio', 'carteira': F1_id}},
        {'tipo': 'cliente', 'id': 'c2', 'dados': {'nome': 'Cliente da Ana', 'carteira': 424242}},  # carteira inválida vira null
        {'tipo': 'emprestimo', 'id': 'e2', 'dados': {'clienteId': 'c2', 'valor': 50000, 'parcelas': []}},
        {'tipo': 'pagamento', 'id': 'p1', 'dados': {'emprestimoId': 'e1', 'valor': 10000}},
        {'tipo': 'lancamento', 'id': 'l1', 'dados': {'tipo': 'saida', 'valor': 2000}},
        {'tipo': 'emprestimo', 'id': 'e9', 'dados': {'clienteId': 'nao-existe'}},
        {'tipo': 'cliente', 'id': 'id com espaço', 'dados': {'nome': 'x'}},
    ]
    r = B.enviar(ops); j = r.json()
    ok(r.status_code == 200 and len(j['aplicados']) == 7 and [x['id'] for x in j['recusados']] == ['e9'], f'aplica 7, recusa e9 (o id inválido é ignorado): {j.get("recusados")}')
    ap = {x['id']: x['dados'] for x in j['aplicados']}
    ok(ap['e1']['n'] == 1 and ap['e2']['n'] == 2, f'números de empréstimo dados pelo servidor: {ap["e1"]["n"]}, {ap["e2"]["n"]}')
    ok(ap['c1']['carteira'] == F1_id and ap['c2']['carteira'] is None, 'carteira validada')
    ok(ap['c1']['criadoPor'] == eu['usuario']['id'], 'criadoPor')
    r = D.baixar(0); dd = reg(r); ok(r.json()['completo'] is True and len(dd) == 7, f'outro aparelho do dono baixa tudo: {len(dd)}')
    cursor_dono = r.json()['seq']
    ok(B.baixar(cursor_dono).json()['registros'] == [], 'nada novo desde o cursor')
    ok(N.baixar(0).json()['registros'] == [], 'outra conta não vê nada da Ana')

    print('sincronização: funcionário')
    r = F1.baixar(0); fd = reg(r)
    ok(set(fd) == {('config', 'config'), ('cliente', 'c1'), ('emprestimo', 'e1'), ('pagamento', 'p1')}, f'Fábio vê só a carteira dele + ajustes: {sorted(fd)}')
    seq_f = r.json()['seq']
    ok(F1.baixar(seq_f).json() == {'seq': seq_f, 'semMudancas': True}, 'sem mudanças')
    ok(reg(F2.baixar(0)).keys() == {('config', 'config')}, 'Gil não vê nada da carteira do Fábio')
    r = F1.enviar([
        {'tipo': 'cliente', 'id': 'c3', 'dados': {'nome': 'Novo do Fábio', 'carteira': None}},
        {'tipo': 'emprestimo', 'id': 'e3', 'dados': {'clienteId': 'c3', 'valor': 30000, 'parcelas': []}},
        {'tipo': 'pagamento', 'id': 'p3', 'dados': {'emprestimoId': 'e3', 'valor': 5000}},
        {'tipo': 'cliente', 'id': 'c1', 'dados': {'nome': 'Cliente do Fábio', 'tel': '11999990000', 'carteira': F2_id}},
    ])
    j = r.json(); ap = {x['id']: x['dados'] for x in j['aplicados']}
    ok(j['recusados'] == [] and set(ap) == {'c3', 'e3', 'p3', 'c1'}, f'funcionário cadastra cliente, lança e registra: {j}')
    ok(ap['c3']['carteira'] == F1_id and ap['c1']['carteira'] == F1_id, 'cliente do funcionário fica na carteira dele (não muda de carteira)')
    ok(ap['e3']['n'] == 3, 'número seguinte')
    r = F1.enviar([
        {'tipo': 'emprestimo', 'id': 'e1', 'dados': {'clienteId': 'c1', 'valor': 1}},
        {'tipo': 'pagamento', 'id': 'p1', 'dados': {'emprestimoId': 'e1', 'valor': 999999}},
        {'tipo': 'cliente', 'id': 'c1', 'dados': None},
        {'tipo': 'cliente', 'id': 'c2', 'dados': {'nome': 'pegando cliente da Ana'}},
        {'tipo': 'emprestimo', 'id': 'e4', 'dados': {'clienteId': 'c2', 'valor': 1}},
        {'tipo': 'pagamento', 'id': 'p4', 'dados': {'emprestimoId': 'e2', 'valor': 1}},
        {'tipo': 'lancamento', 'id': 'l2', 'dados': {'valor': 1}},
        {'tipo': 'config', 'id': 'config', 'dados': {'pix': 'golpe'}},
    ])
    rec = {x['id']: x['motivo'] for x in r.json()['recusados']}
    ok(r.json()['aplicados'] == [] and set(rec) == {'e1', 'p1', 'c1', 'c2', 'e4', 'p4', 'l2', 'config'}, f'funcionário: tudo isso é recusado: {rec}')
    ok(reg(B.baixar(0))[('config', 'config')]['pix'] == 'ana@pix', 'Pix continua o da Ana')

    print('troca de carteira e exclusão')
    r = B.enviar([{'tipo': 'cliente', 'id': 'c1', 'dados': {'nome': 'Cliente do Fábio', 'carteira': F2_id}}])
    ok(r.json()['aplicados'][0]['dados']['carteira'] == F2_id, 'dono muda cliente para a carteira do Gil')
    ok(set(reg(F1.baixar(seq_f))) == {('config', 'config'), ('cliente', 'c3'), ('emprestimo', 'e3'), ('pagamento', 'p3')}, 'Fábio perde c1 e o que é dele')
    ok({('cliente', 'c1'), ('emprestimo', 'e1'), ('pagamento', 'p1')} <= set(reg(F2.baixar(0))), 'Gil recebe c1 com empréstimo e pagamento')
    r = B.enviar([{'tipo': 'pagamento', 'id': 'p1', 'dados': None}, {'tipo': 'emprestimo', 'id': 'e2', 'dados': None}])
    ok(len(r.json()['aplicados']) == 2, 'dono exclui')
    inc = B.baixar(cursor_dono).json()
    mud = {(x['tipo'], x['id']): x['dados'] for x in inc['registros']}
    ok(inc['completo'] is False and mud.get(('pagamento', 'p1'), 1) is None and mud.get(('emprestimo', 'e2'), 1) is None and ('cliente', 'c3') in mud, f'incremental traz exclusões e novidades: {sorted(mud)}')
    ok(('pagamento', 'p1') not in reg(B.baixar(0)), 'excluído some do download completo')

    print('backup (importar mantém números)')
    r = N.enviar([{'tipo': 'cliente', 'id': 'k1', 'dados': {'nome': 'K'}}, {'tipo': 'emprestimo', 'id': 'k-e', 'dados': {'clienteId': 'k1', 'n': 50}}], importar=True)
    ok(r.json()['aplicados'][1]['dados']['n'] == 50, 'importar mantém o número 50')
    r = N.enviar([{'tipo': 'emprestimo', 'id': 'k-e2', 'dados': {'clienteId': 'k1', 'n': 50}}])
    ok(r.json()['aplicados'][0]['dados']['n'] == 51, 'o próximo é 51')
    r = N.enviar([{'tipo': 'emprestimo', 'id': 'k-e', 'dados': {'clienteId': 'k1', 'n': 999}}])
    ok(r.json()['aplicados'][0]['dados']['n'] == 50, 'editar não muda o número')
    ok(F1.post('apagar-dados').status_code == 403, 'funcionário não apaga a conta')
    N.post('apagar-dados'); ok(N.baixar(0).json()['registros'] == [], 'apagar dados da conta')

    print('desativar funcionário, senha e recuperação')
    B.post('equipe-salvar', {'id': F1_id, 'nome': 'Fábio Cobrador', 'email': 'fabio@teste.com', 'ativo': False})
    r = F1.get('eu'); ok(r.status_code == 401 and r.json()['erro'] == 'bloqueado', 'funcionário desativado sai na hora')
    ok(F1.entrar('fabio@teste.com', 'senha-do-fabio').status_code == 403, 'desativado não entra')
    r = B.post('equipe-salvar', {'nome': 'Sexto', 'email': 'sexto@teste.com', 'senha': 'senha-sexto-123'}); ok(r.status_code == 200, 'vaga do desativado fica livre')
    r = B.post('equipe-salvar', {'id': F1_id, 'nome': 'Fábio Cobrador', 'email': 'fabio@teste.com', 'ativo': True}); ok(r.status_code == 409, 'reativar respeita o limite de 5')
    r = B.post('equipe-salvar', {'id': F2_id, 'nome': 'Gil', 'email': 'gil@teste.com', 'senha': 'nova-senha-gil'})
    ok(F2.get('eu').status_code == 401, 'dono troca a senha do funcionário: ele sai')
    ok(F2.entrar('gil@teste.com', 'nova-senha-gil').status_code == 200, 'entra com a senha nova')
    r = D.post('senha', {'atual': 'errada', 'nova': 'nova-senha-ana'}); ok(r.status_code == 422, 'senha atual errada')
    r = D.post('senha', {'atual': 'senha-da-ana', 'nova': 'nova-senha-ana'}); ok(r.status_code == 200, 'troca de senha')
    ok(D.get('eu').status_code == 200 and B.get('eu').status_code == 401, 'troca de senha mantém este aparelho e tira os outros')
    r = B.post('esqueci', {'email': 'ninguem@teste.com'}); ok(r.status_code == 200 and not os.path.exists(EMAIL), 'esqueci: e-mail sem conta dá a mesma resposta')
    r = B.post('esqueci', {'email': 'ana@teste.com'}); ok(r.status_code == 200 and os.path.exists(EMAIL), 'esqueci manda e-mail')
    texto = open(EMAIL).read(); token = re.search(r'#/redefinir\?token=([A-Za-z0-9_-]+)', texto)
    ok(token and texto.startswith('Para: ana@teste.com') and BASE in texto, 'link de nova senha no e-mail')
    ok(B.post('redefinir', {'token': 'falso', 'senha': 'qualquer-senha'}).status_code == 400, 'token falso')
    ok(B.post('redefinir', {'token': token.group(1), 'senha': 'senha-redefinida'}).status_code == 200, 'redefine')
    ok(B.post('redefinir', {'token': token.group(1), 'senha': 'outra-senha-123'}).status_code == 400, 'link só vale uma vez')
    ok(D.get('eu').status_code == 401, 'redefinir tira todos os aparelhos')
    ok(B.entrar('ana@teste.com', 'senha-redefinida').status_code == 200, 'entra com a senha redefinida')

    print('administrador')
    r = B.get('admin-contas'); contas = r.json()['contas']
    ok(len(contas) == 2 and next(c for c in contas if c['nome'] == 'Lima Créditos')['indicadoPor'] == 'Ana Admin', 'admin vê contas e quem indicou')
    lima = next(c['id'] for c in contas if c['nome'] == 'Lima Créditos')
    ok(B.post('admin-conta', {'id': next(c['id'] for c in contas if c['sua']), 'ativa': False}).status_code == 403, 'não bloqueia a própria conta')
    ok(N.get('admin-contas').status_code == 403, 'dono comum não é admin')
    B.post('admin-conta', {'id': lima, 'ativa': False})
    r = N.get('eu'); ok(r.status_code == 401 and r.json()['erro'] == 'bloqueado', 'conta bloqueada sai')
    ok(N.entrar('bruno@teste.com', 'senha-do-bruno').status_code == 403, 'conta bloqueada não entra')
    r = N.get('convite', codigo=next(c['codigo'] for c in contas if c['id'] == lima)); ok(r.status_code == 404, 'código de conta bloqueada não vale')
    B.post('admin-conta', {'id': lima, 'ativa': True})
    r = B.post('admin-senha', {'id': lima}); nova = r.json()['senha']
    ok(len(nova) == 10 and N.entrar('bruno@teste.com', nova).status_code == 200, 'senha provisória do admin funciona')

    log = open(os.path.join(tmp, 'php.log')).read()
    ok('Fatal' not in log and 'Warning' not in log and '[emprestimo9000]' not in log, 'sem erros no log do PHP: ' + log[-600:])
finally:
    srv.terminate()

print(f'\n{total - len(falhas)}/{total} verificações ok')
sys.exit(1 if falhas else 0)
