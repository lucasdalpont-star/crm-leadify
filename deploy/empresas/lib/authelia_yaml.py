#!/usr/bin/env python3
"""Edita (por texto, sem PyYAML) o users_database.yml e a configuration.yml do Authelia.

Uso: authelia_yaml.py <comando> <arquivo> [argumentos]
Só mexe nas linhas pedidas. O backup do arquivo é feito pelo script bash que chama este.
Códigos de saída: 0 ok / sim, 1 não / não achou, 2 erro (mensagem no stderr).
"""
import re
import sys

USERS_HDR = re.compile(r"^users:\s*(#.*)?$")
USER_KEY = re.compile(r"""^  (['"]?)([^'":\s]+)\1:\s*(#.*)?$""")
TOP_LEVEL = re.compile(r"^\S")
CLIENTS_LINE = re.compile(r"^    clients:\s*(#.*)?$")
CLIENT_ITEM = re.compile(r"""^      - client_id:\s*(['"]?)([^'"\s]+)\1\s*(#.*)?$""")
NOME_OK = re.compile(r"^[\w .&,\-]{2,60}$")


def erro(msg):
    sys.stderr.write("erro: %s\n" % msg)
    sys.exit(2)


def ler(path):
    with open(path, encoding="utf-8") as f:
        return f.read().split("\n")


def gravar(path, linhas):
    # grava no mesmo arquivo (mantém dono e permissão)
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(linhas))


def aspas(valor):
    return "'" + valor.replace("'", "''") + "'"


def tira_aspas(v):
    v = v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
        return v[1:-1]
    return v


# ---------------------------------------------------------------- usuários

def secao_usuarios(linhas):
    ini = None
    for i, l in enumerate(linhas):
        if USERS_HDR.match(l):
            ini = i
            break
    if ini is None:
        erro("não achei a linha 'users:' no arquivo de usuários")
    fim = len(linhas)
    for i in range(ini + 1, len(linhas)):
        l = linhas[i]
        if l.strip() and not l.lstrip().startswith("#") and TOP_LEVEL.match(l):
            fim = i
            break
    return ini, fim


def blocos(linhas):
    """Devolve lista de (login, inicio, fim) para cada usuário. fim exclusivo, sem linhas em branco finais."""
    ini, fim = secao_usuarios(linhas)
    achados = []
    for i in range(ini + 1, fim):
        m = USER_KEY.match(linhas[i])
        if m:
            achados.append([m.group(2), i, None])
    for n, a in enumerate(achados):
        limite = achados[n + 1][1] if n + 1 < len(achados) else fim
        a[2] = limite
    out = []
    for login, i, f in achados:
        while f > i + 1 and not linhas[f - 1].strip():
            f -= 1
        out.append((login, i, f))
    return out


def acha(linhas, login):
    for b in blocos(linhas):
        if b[0] == login:
            return b
    return None


def grupos_do_bloco(linhas, i, f):
    """Devolve (lista_de_grupos, indice_inicio_da_chave, indice_fim_exclusivo) ou ([], None, None)."""
    for k in range(i + 1, f):
        m = re.match(r"^    groups:\s*(.*?)\s*(#.*)?$", linhas[k])
        if not m:
            continue
        resto = m.group(1)
        if resto.startswith("["):
            if not resto.endswith("]"):
                erro("lista de grupos em várias linhas não suportada (usuário perto da linha %d)" % (k + 1))
            itens = [tira_aspas(x) for x in resto[1:-1].split(",") if x.strip()]
            return itens, k, k + 1
        if resto == "":
            itens = []
            j = k + 1
            while j < f:
                mi = re.match(r"^\s+-\s+(.*?)\s*(#.*)?$", linhas[j])
                if not mi:
                    break
                itens.append(tira_aspas(mi.group(1)))
                j += 1
            return itens, k, j
        erro("formato de 'groups' não reconhecido na linha %d" % (k + 1))
    return [], None, None


def reescreve_grupos(linhas, login, novos):
    b = acha(linhas, login)
    _, i, f = b
    _, gi, gf = grupos_do_bloco(linhas, i, f)
    bloco_novo = ["    groups:"] + ["      - " + g for g in novos]
    if gi is None:
        linhas[f:f] = bloco_novo
    else:
        linhas[gi:gf] = bloco_novo


def campo(linhas, i, f, nome):
    for k in range(i + 1, f):
        m = re.match(r"^    %s:\s*(.*?)\s*$" % re.escape(nome), linhas[k])
        if m:
            return tira_aspas(m.group(1))
    return None


def cmd_user_exists(path, login):
    sys.exit(0 if acha(ler(path), login) else 1)


def cmd_email_exists(path, email):
    linhas = ler(path)
    for login, i, f in blocos(linhas):
        e = campo(linhas, i, f, "email")
        if e and e.lower() == email.lower():
            print(login)
            sys.exit(0)
    sys.exit(1)


def cmd_user_groups(path, login):
    linhas = ler(path)
    b = acha(linhas, login)
    if not b:
        sys.exit(1)
    for g in grupos_do_bloco(linhas, b[1], b[2])[0]:
        print(g)


def cmd_list_users(path):
    linhas = ler(path)
    for login, i, f in blocos(linhas):
        grupos = grupos_do_bloco(linhas, i, f)[0]
        print("%s\t%s" % (login, ",".join(grupos)))


def cmd_add_user(path, login, nome, email, digest, grupo):
    linhas = ler(path)
    if acha(linhas, login):
        erro("usuário já existe: " + login)
    _, fim = secao_usuarios(linhas)
    while fim > 0 and not linhas[fim - 1].strip():
        fim -= 1
    novo = [
        "  %s:" % login,
        "    disabled: false",
        "    displayname: %s" % aspas(nome),
        "    password: %s" % aspas(digest),
        "    email: %s" % aspas(email),
        "    groups:",
        "      - %s" % grupo,
    ]
    linhas[fim:fim] = novo
    if linhas and linhas[-1] != "":
        linhas.append("")
    gravar(path, linhas)


def cmd_add_group(path, login, grupo):
    linhas = ler(path)
    b = acha(linhas, login)
    if not b:
        erro("usuário não existe: " + login)
    atuais = grupos_do_bloco(linhas, b[1], b[2])[0]
    if grupo in atuais:
        return
    reescreve_grupos(linhas, login, atuais + [grupo])
    gravar(path, linhas)


def cmd_remove_user(path, login):
    linhas = ler(path)
    b = acha(linhas, login)
    if not b:
        erro("usuário não existe: " + login)
    del linhas[b[1]:b[2]]
    gravar(path, linhas)


def cmd_set_password(path, login, digest):
    linhas = ler(path)
    b = acha(linhas, login)
    if not b:
        erro("usuário não existe: " + login)
    for k in range(b[1] + 1, b[2]):
        if re.match(r"^    password:", linhas[k]):
            linhas[k] = "    password: %s" % aspas(digest)
            gravar(path, linhas)
            return
    erro("usuário sem linha 'password'")


def cmd_remove_group(path, grupo):
    """Tira o grupo de todos. Quem só tinha esse grupo é apagado. Imprime o que fez."""
    linhas = ler(path)
    feitos = []
    for login, _, _ in list(blocos(linhas)):
        b = acha(linhas, login)
        grupos = grupos_do_bloco(linhas, b[1], b[2])[0]
        if grupo not in grupos:
            continue
        restantes = [g for g in grupos if g != grupo]
        if not restantes:
            del linhas[b[1]:b[2]]
            feitos.append("removido\t" + login)
        else:
            reescreve_grupos(linhas, login, restantes)
            feitos.append("so-grupo\t" + login)
    if feitos:
        gravar(path, linhas)
    for x in feitos:
        print(x)


# ---------------------------------------------------------------- clientes OIDC

def cmd_client_exists(path, client_id):
    for l in ler(path):
        m = CLIENT_ITEM.match(l)
        if m and m.group(2) == client_id:
            sys.exit(0)
    sys.exit(1)


def cmd_add_client(path, client_id, nome, digest, redirect):
    if not NOME_OK.match(nome):
        erro("nome com caracteres não permitidos")
    linhas = ler(path)
    for l in linhas:
        m = CLIENT_ITEM.match(l)
        if m and m.group(2) == client_id:
            erro("cliente OIDC já existe: " + client_id)
    pos = [i for i, l in enumerate(linhas) if CLIENTS_LINE.match(l)]
    if len(pos) != 1:
        erro("esperava exatamente 1 linha '    clients:' na configuração, achei %d" % len(pos))
    bloco = [
        "      - client_id: %s" % client_id,
        "        client_name: %s" % aspas("CRM " + nome),
        "        client_secret: %s" % aspas(digest),
        "        public: false",
        "        authorization_policy: one_factor",
        "        consent_mode: implicit",
        "        require_pkce: true",
        "        claims_policy: warpdrive",
        "        token_endpoint_auth_method: client_secret_basic",
        "        redirect_uris:",
        "          - %s" % redirect,
        "        scopes:",
        "          - openid",
        "          - email",
        "          - profile",
        "          - groups",
    ]
    linhas[pos[0] + 1:pos[0] + 1] = bloco
    gravar(path, linhas)


def cmd_remove_client(path, client_id):
    linhas = ler(path)
    ini = None
    for i, l in enumerate(linhas):
        m = CLIENT_ITEM.match(l)
        if m and m.group(2) == client_id:
            ini = i
            break
    if ini is None:
        sys.exit(1)
    fim = len(linhas)
    for j in range(ini + 1, len(linhas)):
        l = linhas[j]
        if not l.strip():
            continue
        indent = len(l) - len(l.lstrip(" "))
        if indent < 6 or (indent == 6 and l.lstrip().startswith("- ")):
            fim = j
            break
    while fim > ini + 1 and not linhas[fim - 1].strip():
        fim -= 1
    del linhas[ini:fim]
    gravar(path, linhas)


def cmd_valida_nome(nome):
    sys.exit(0 if NOME_OK.match(nome) else 1)


def cmd_evolution_nomes(arquivo_json):
    """Lê o JSON de fetchInstances (v2 ou antigo) e imprime os nomes das instâncias."""
    import json
    with open(arquivo_json, encoding="utf-8") as f:
        dados = json.load(f)
    if isinstance(dados, dict):
        dados = dados.get("response") or dados.get("instances") or []
    for item in dados:
        if not isinstance(item, dict):
            continue
        nome = item.get("name") or item.get("instanceName")
        if not nome and isinstance(item.get("instance"), dict):
            nome = item["instance"].get("instanceName") or item["instance"].get("name")
        if nome:
            print(nome)


COMANDOS = {
    "user-exists": (cmd_user_exists, 2),
    "email-exists": (cmd_email_exists, 2),
    "user-groups": (cmd_user_groups, 2),
    "list-users": (cmd_list_users, 1),
    "add-user": (cmd_add_user, 6),
    "add-group": (cmd_add_group, 3),
    "remove-user": (cmd_remove_user, 2),
    "set-password": (cmd_set_password, 3),
    "remove-group": (cmd_remove_group, 2),
    "client-exists": (cmd_client_exists, 2),
    "add-client": (cmd_add_client, 5),
    "remove-client": (cmd_remove_client, 2),
    "valida-nome": (cmd_valida_nome, 1),
    "evolution-nomes": (cmd_evolution_nomes, 1),
}

if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in COMANDOS:
        erro("comando desconhecido; use um de: " + ", ".join(sorted(COMANDOS)))
    func, n = COMANDOS[sys.argv[1]]
    args = sys.argv[2:]
    if len(args) != n:
        erro("%s espera %d argumento(s)" % (sys.argv[1], n))
    func(*args)
