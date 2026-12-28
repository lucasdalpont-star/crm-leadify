import { ERROR_IDS } from "@/constants/errorIds";

export const TELEPHONY_STRINGS = {
  nav: "Telefonia (api4com)",
  title: "Telefonia (api4com)",
  description:
    "Conecte o seu token para ligar direto do CRM. As ligações do seu ramal, feitas ou recebidas, são registradas como atividade.",
  tokenLabel: "Token de acesso da api4com",
  tokenHint:
    "No portal da api4com, abra Tokens de acesso, crie um novo com validade Nunca expira e cole aqui.",
  connect: "Conectar",
  connecting: "Conectando...",
  replaceToken: "Trocar token",
  disconnect: "Desconectar",
  disconnecting: "Desconectando...",
  connectedAs: "Conectado como",
  extension: "Ramal",
  tokenInvalid: "A api4com recusou o seu token. Gere um novo e cole abaixo.",
  webphone:
    "Para ligar, deixe a extensão Webphone da api4com aberta no Chrome, com o status Você está online.",
  connected: "Telefonia conectada.",
  disconnected: "Telefonia desconectada.",
  call: "Ligar",
  callTo: "Ligar para",
  calling: "Chamando. Acompanhe no Webphone.",
  unconfirmed:
    "Não recebemos resposta. A ligação pode ter saído: confira o Webphone antes de tentar de novo.",
  genericError: "Não foi possível concluir. Tente de novo.",
} as const;

const ERRORS: ReadonlyMap<string, string> = new Map<string, string>([
  [ERROR_IDS.TEL_NOT_CONNECTED, "Conecte sua conta em Configurações > Telefonia (api4com)."],
  [ERROR_IDS.TEL_TOKEN_INVALID, "Token inválido ou vencido. Gere um novo na api4com e reconecte."],
  [
    ERROR_IDS.TEL_PLAN,
    "O plano ou a situação do seu usuário na api4com não permite ligar. Fale com o administrador da conta.",
  ],
  [
    ERROR_IDS.TEL_EXTENSION_NOT_FOUND,
    "Ramal não encontrado. Tente de novo; se repetir, reconecte a sua conta.",
  ],
  [ERROR_IDS.TEL_NUMBER_INVALID, "Número inválido. Confira o telefone, com DDD."],
  [
    ERROR_IDS.TEL_WEBPHONE_OFFLINE,
    "O Webphone não atendeu. Deixe a extensão da api4com aberta no Chrome e online.",
  ],
  [ERROR_IDS.TEL_RATE_LIMITED, "Limite de ligações por minuto atingido. Aguarde um minuto."],
  [
    ERROR_IDS.TEL_UNAVAILABLE,
    "A api4com está indisponível. Confira o Webphone e tente de novo em instantes.",
  ],
  [ERROR_IDS.TEL_NO_RESPONSE, TELEPHONY_STRINGS.unconfirmed],
  [
    ERROR_IDS.TEL_NO_EXTENSION,
    "Seu usuário na api4com ainda não tem ramal. Peça ao administrador e tente mais tarde.",
  ],
  [ERROR_IDS.TEL_ACCOUNT_IN_USE, "Esta conta da api4com já está conectada a outro usuário do CRM."],
  [ERROR_IDS.TEL_CALL_IN_PROGRESS, "Já há uma ligação sendo iniciada. Aguarde."],
  [ERROR_IDS.TEL_REQUEST_FAILED, "A api4com recusou o pedido. Confira o Webphone e tente de novo."],
  [ERROR_IDS.TEL_TOKEN_MALFORMED, "Cole o token completo, sem espaços."],
  [ERROR_IDS.DEAL_NOT_FOUND, "Negócio não encontrado ou sem acesso."],
  [ERROR_IDS.CONTACT_NOT_FOUND, "Contato não encontrado ou sem acesso."],
  [ERROR_IDS.PERM_DENIED, "Você não tem permissão para registrar atividades."],
  [ERROR_IDS.AUTH_SESSION_DEAD, "Sua sessão expirou. Entre de novo."],
  [ERROR_IDS.AUTH_CSRF, "Atualize a página e tente de novo."],
]);

export function telephonyErrorMessage(id: string): string {
  return ERRORS.get(id) ?? TELEPHONY_STRINGS.genericError;
}
