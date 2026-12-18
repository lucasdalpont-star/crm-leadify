export const IDENTITY_SETTINGS_STRINGS = {
  flagEditor: {
    global: "Global",
    ownership: "Propriedade",
    save: "Salvar permissões",
    saving: "Salvando...",
  },
  teamEditor: {
    createTitle: "Criar uma equipe",
    createDescription: "Reúna usuários sob um gestor e mantenha a propriedade organizada.",
    nameLabel: "Nome da equipe",
    namePlaceholder: "Nome da nova equipe",
    create: "Criar",
    creating: "Criando...",
    manager: "Gestor",
    managerNone: "Sem gestor",
    members: "Membros",
    membersHelp: "Selecione os usuários que fazem parte desta equipe.",
    membersPlaceholder: "Buscar e adicionar membros",
  },
} as const;

export const IDENTITY_ERROR_MESSAGES = {
  generic: "Algo deu errado. Tente de novo.",
  session: "Sua sessão parece desatualizada. Atualize a página e tente de novo.",
  permission: "Você não tem permissão para fazer isso.",
  selfPromote: "Você não pode se conceder o papel de administrador.",
  lastAdmin: "Você não pode remover o último administrador ativo.",
  selfDeactivate: "Você não pode desativar a própria conta.",
  reactivateAdmin: "Somente um administrador pode reativar usuários.",
  selfPermissionSet: "Você não pode editar o próprio conjunto de permissões.",
  notFound: "Esse registro não existe mais.",
  invalidInput: "Alguns dos dados informados são inválidos.",
} as const;

type ErrorKey = keyof typeof IDENTITY_ERROR_MESSAGES;

const RAW_ERROR_TO_KEY: Record<string, ErrorKey> = {
  unauthorized: "permission",
  "permissions.manage required": "permission",
  "admin required to change admin role": "permission",
  "admin required to deactivate users": "permission",
  "admin required to assign an admin's permission set": "permission",
  "admin required to reactivate users": "reactivateAdmin",
  "missing csrf token": "session",
  "csrf token mismatch": "session",
  "origin mismatch": "session",
  "cross-site request rejected": "session",
  "cannot self-promote": "selfPromote",
  "cannot deactivate the last active admin": "lastAdmin",
  "cannot demote the last active admin": "lastAdmin",
  "cannot deactivate yourself": "selfDeactivate",
  "cannot edit your own permission set": "selfPermissionSet",
  "cannot reassign your own permission set": "selfPermissionSet",
  not_found: "notFound",
  "permission set not found": "notFound",
  "invalid input": "invalidInput",
};

export function identityErrorMessage(error: string): string {
  const key = RAW_ERROR_TO_KEY[error];
  return key === undefined ? IDENTITY_ERROR_MESSAGES.generic : IDENTITY_ERROR_MESSAGES[key];
}
