# Telefonia api4com

Cada pessoa conecta o próprio token em Configurações > Telefonia (api4com). O botão "Ligar" aparece
ao lado dos telefones para quem conectou. Ao fim da ligação, a api4com chama o CRM e uma atividade
do tipo ligação é registrada, já concluída.

## Ligações discadas no Webphone e recebidas

O webhook só avisa as ligações pedidas pela API. Para as demais, o serviço `worker` consulta
`GET /calls` a cada 2 minutos com o token de cada pessoa e registra o que falta, inclusive avisos de
webhook que se perderam. Só entram as ligações do ramal da pessoa, a partir do momento em que ela
conectou a conta. Ao reiniciar, o worker olha os últimos 7 dias; uma parada maior que isso perde as
ligações mais antigas.

O número é comparado com os telefones dos contatos. Com um único contato, a atividade é ligada a ele
e, se ele tiver um único negócio aberto, ao negócio. Sem contato ou com mais de um, a atividade fica
sem vínculo e o número aparece no assunto. Atividade sem negócio conta em Desempenho, mas fica de
fora quando se filtra por funil.

## O que cada pessoa precisa

1. Token de acesso próprio, criado no portal da api4com com validade "Nunca expira".
2. Extensão Webphone da api4com no Chrome, logada e com o status "Você está online".

Uma conta da api4com só pode estar conectada a um usuário por CRM. Conectar a mesma conta em dois
CRMs diferentes faz o webhook apontar só para o último.

## Servidor

Não há variável de ambiente nova. O webhook usa `BASE_URL` (precisa ser https e acessível pela
internet) e o token é cifrado com `TOKEN_ENCRYPTION_KEY`, como as credenciais de e-mail. A migração
`0099_telephony_api4com` roda pelo serviço `migrate`.

A api4com chama `POST <BASE_URL>/api/telephony/webhook/<usuario>/<segredo>` pela internet, sem login.
Diferente do webhook do WhatsApp, que chega pela rede interna do Docker, este passa pelo Traefik.

Teste depois de publicar:

    curl -i -X POST https://SEU-DOMINIO/api/telephony/webhook/00000000-0000-0000-0000-000000000000/aaaaaaaaaa

O esperado é `404` com o corpo `Not found` (resposta do próprio CRM). Se vier `302` ou `401`, há um
middleware de login na frente. Nesse caso, em `compose.traefik.yml`, adicione ao serviço `app` um
roteador só para esse caminho, sem o middleware, repetindo o host, o entrypoint, o certresolver e o
serviço do roteador atual:

    - "traefik.http.routers.crm-telefonia.rule=Host(`SEU-DOMINIO`) && PathPrefix(`/api/telephony/webhook/`)"
    - "traefik.http.routers.crm-telefonia.priority=200"
    - "traefik.http.routers.crm-telefonia.entrypoints=websecure"
    - "traefik.http.routers.crm-telefonia.tls.certresolver=letsencrypt"
    - "traefik.http.routers.crm-telefonia.service=NOME-DO-SERVICO-ATUAL"

Se a proteção estiver nas regras de acesso do Authelia e não no roteador, libere apenas
`^/api/telephony/webhook/` com `policy: bypass`.

O segredo faz parte da URL: se o Traefik grava log de acesso, trate esse log como sigiloso.
