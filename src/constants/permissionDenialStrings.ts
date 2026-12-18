import type { DenialReason } from "./denialReasons";
import type { PermissionFlagKey } from "./permissionFlags";

export const DENIED_TITLE = "Você não tem permissão";

export const DENIED_GENERIC_BODY = "Você não tem permissão para fazer isso.";

export const ASK_ADMIN_TO_CHANGE_SET =
  "Fale com o administrador da sua organização, que pode alterar o seu conjunto de permissões.";

export const FLAG_PHRASES: Record<PermissionFlagKey, string> = {
  "deal.create": "criar negócios",
  "contact.create": "criar pessoas e organizações",
  "activity.create": "criar atividades",
  "bulk.edit": "editar registros em massa",
  "data.import": "importar dados",
  "data.export": "exportar dados",
  "filter.share": "compartilhar filtros e modelos com a equipe",
  "stats.viewOthers": "ver as estatísticas de outros usuários",
  "pipeline.manage": "gerenciar funis e etapas",
  "metadata.manage": "gerenciar campos personalizados",
  "goals.manage": "gerenciar metas",
  "permissions.manage": "gerenciar usuários e conjuntos de permissões",
  "team.viewMembers": "ver os membros da equipe",
  "deal.edit_own": "editar negócios dos quais você é responsável",
  "deal.edit_any": "editar negócios de outras pessoas",
  "deal.edit_team": "editar negócios de pessoas que você gerencia",
  "deal.delete_own": "excluir negócios dos quais você é responsável",
  "deal.delete_any": "excluir negócios de outras pessoas",
  "deal.changeOwner_own": "trocar o responsável por negócios dos quais você é responsável",
  "deal.changeOwner_any": "trocar o responsável por negócios de outras pessoas",
  "deal.changeOwner_team": "trocar o responsável por negócios de pessoas que você gerencia",
  "contact.edit_own": "editar pessoas e organizações das quais você é responsável",
  "contact.edit_any": "editar pessoas e organizações de outras pessoas",
  "contact.edit_team": "editar pessoas e organizações de pessoas que você gerencia",
  "contact.delete_own": "excluir pessoas e organizações das quais você é responsável",
  "contact.delete_any": "excluir pessoas e organizações de outras pessoas",
  "contact.merge_own": "mesclar pessoas e organizações das quais você é responsável",
  "contact.merge_any": "mesclar pessoas e organizações de outras pessoas",
  "activity.edit_own": "editar atividades das quais você é responsável",
  "activity.edit_any": "editar atividades de outras pessoas",
  "activity.edit_team": "editar atividades de pessoas que você gerencia",
  "activity.delete_own": "excluir atividades das quais você é responsável",
  "activity.delete_any": "excluir atividades de outras pessoas",
  "record.share_own": "compartilhar registros dos quais você é responsável",
  "record.share_any": "compartilhar registros de outras pessoas",
};

export const REASON_TEXT: Record<DenialReason, string> = {
  admin_only:
    "Somente administradores podem fazer isso. Fale com o administrador da sua organização.",
  pipeline_group:
    "Este funil é restrito a um grupo de visibilidade do qual você não faz parte. Fale com o administrador da sua organização, que pode adicionar você ao grupo.",
  visibility_group_choice:
    "Você só pode definir a visibilidade de um negócio para um grupo do qual faz parte. Fale com o administrador da sua organização, que pode adicionar você ao grupo.",
  mailbox_access:
    "Você não pode usar esta caixa de e-mail. Só o proprietário pode usá-la ou, no caso de uma caixa da equipe, os membros dela.",
  mailbox_manager: "Só o proprietário da caixa de e-mail pode alterar as configurações dela.",
  file_uploader: "Só a pessoa que enviou este arquivo pode concluir o envio.",
  linked_record:
    "Você não pode ver o registro ao qual isto pertence. Peça ao responsável que compartilhe com você.",
};
