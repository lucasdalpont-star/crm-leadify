# Vários CRMs isolados no mesmo VPS (um por empresa)

Cada empresa ganha o próprio CRM (app + tempo real + tarefas, ~300 MB), com banco, bucket S3,
chave de acesso e login separados. Para economizar memória, todas dividem o **mesmo Postgres**,
o **mesmo Garage** e o **mesmo Authelia** do CRM Leadify atual (`/docker/warpdrive`), e uma
**Evolution API** dedicada cuida do WhatsApp de todas.

O CRM Leadify atual **não** é gerenciado por estes scripts e continua como está.

Todos os comandos abaixo rodam como root, dentro de `/docker/crm-leadify/deploy/empresas`.

## Pré-requisitos (uma vez)

1. **DNS curinga** na Cloudflare: registro tipo `A`, nome `*.crm`, apontando para o IP da VPS,
   **só DNS** (nuvem cinza, sem proxy). Isso cobre `<slug>.crm.leadifymkt.com` e
   `s3-<slug>.crm.leadifymkt.com`.
2. O CRM Leadify atual rodando em `/docker/warpdrive` (Postgres, Garage e Authelia no ar).
3. Este repositório em `/docker/crm-leadify`:
   `git clone https://github.com/lucasdalpont-star/crm-leadify /docker/crm-leadify`

## Primeiro uso (ordem)

```bash
cd /docker/crm-leadify/deploy/empresas
./bootstrap.sh                                   # uma vez: imagem, banco da Evolution, Evolution no ar
./nova-empresa.sh acme "Acme Ltda" maria@acme.com.br
./listar.sh
```

O `nova-empresa.sh` imprime o endereço, o login e a **senha inicial** (aparece só uma vez).
O primeiro acesso deve ser feito pelo admin informado (e-mail = `SEED_ADMIN_EMAIL`): quem entra
primeiro com esse e-mail vira administrador do CRM.

## Rotina

| O que fazer | Comando |
| --- | --- |
| Criar empresa | `./nova-empresa.sh <slug> "<Nome>" <email-admin>` (slug: a-z, 0-9 e `-`, 2 a 30) |
| Ver empresas, estado e memória | `./listar.sh` |
| Criar usuário | `./novo-usuario.sh <slug> <login> "<Nome>" <email>` (dica: login = e-mail) |
| Dar a uma pessoa acesso a mais de uma empresa | mesmo comando com `--permitir-varias-empresas` |
| Redefinir senha | `./redefinir-senha.sh <login>` |
| Remover usuário | `./remover-usuario.sh <login>` |
| Atualizar todas as empresas | `./atualizar-todas.sh` (`--sem-pull`, `--sem-build`) |
| Ver logs | `./logs.sh <slug> [app\|ws\|worker\|migrate\|s3]` |
| Backup do banco de uma empresa | `./backup-banco.sh <slug>` (vai para `/docker/empresas/_arquivo/`) |
| Remover empresa | `./remover-empresa.sh <slug>` (pede para digitar o slug; guarda dump antes) |

Depois de criar o usuário no Authelia, a pessoa também precisa ser **convidada dentro do CRM**
da empresa (Configurações > Usuários). Estar só no Authelia não basta.

## Voltar uma atualização ruim

`atualizar-todas.sh` guarda a imagem anterior como `crm-leadify:anterior`.

```bash
docker tag crm-leadify:anterior crm-leadify:latest
./atualizar-todas.sh --sem-build
```

(Migrações de banco só avançam; um rollback de código só é seguro se a versão nova não mudou o banco.)

## Como o isolamento funciona

- **Banco:** cada empresa tem papel e banco `crm_<slug>` (hífen vira `_`); só ele conecta nesse
  banco. O `bootstrap.sh` tira o `CONNECT` público dos bancos antigos.
- **Arquivos:** cada empresa tem um bucket `crm-<slug>` e uma chave S3 que só enxerga esse bucket.
- **Login:** cada empresa é um cliente OIDC (`crm-<slug>`) no Authelia e só aceita quem está no
  grupo `crm-<slug>` (`OIDC_ALLOWED_GROUPS`). Um usuário em dois grupos acessa as duas empresas.
- **WhatsApp:** instâncias na Evolution com prefixo `<slug>`; o CRM fala com ela por
  `http://evolution:8080` e a Evolution chama de volta `http://crm-<slug>-app:3000` (rede docker).
  Atenção: todos os CRMs usam a mesma chave global da Evolution.

## Onde ficam as coisas na VPS

- `/docker/empresas/<slug>/`: `.env` (segredos, modo 600), `compose.yml` (gerado), `empresa.info`
- `/docker/empresas/_arquivo/`: dumps e backups
- `/docker/evolution/`: Evolution (`.env` com a chave global, modo 600)
- Authelia: backups datados ao lado dos arquivos em `/docker/warpdrive/authelia/*.bak-<data>`

## Custo de memória (aproximado)

Cada empresa: app 512 MB + ws 192 MB + worker 256 MB + proxy S3 32 MB de **teto** (uso real
costuma ser bem menor, ~300 MB). Postgres, Garage e Authelia são divididos entre todas.
`./listar.sh` mostra o uso real.
