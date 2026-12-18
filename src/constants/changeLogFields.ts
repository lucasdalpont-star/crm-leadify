export const CHANGE_FIELD_STAGE_ID = "stageId";

export const CHANGE_FIELD_STATUS = "status";

export const CHANGE_FIELD_OWNER_ID = "ownerId";
export const CHANGE_FIELD_MERGED_DEAL = "mergedDealId";
export const CHANGE_FIELD_DUPLICATED_FROM_DEAL = "duplicatedFromDealId";
export const CHANGE_FIELD_CONVERTED_TO_LEAD = "convertedToLeadId";
export const CHANGE_FIELD_CREATED_FROM_DEAL = "createdFromDealId";
export const CHANGE_FIELD_CONVERTED_DEAL = "convertedDealId";
export const CHANGE_FIELD_MERGE = "__merge__";

export const REMOVED_USER_LABEL = "(usuário removido)";
export const UNAVAILABLE_RECORD_LABEL = "(indisponível)";

export const CHANGE_LABEL_OWNER = "Responsável";
export const CHANGE_LABEL_MERGED_WITH = "Mesclado com";
export const CHANGE_LABEL_MERGED_DEAL = "Negócio mesclado";
export const CHANGE_LABEL_DUPLICATED_FROM_DEAL = "Duplicado do negócio";
export const CHANGE_LABEL_CONVERTED_TO_LEAD = "Convertido em lead";
export const CHANGE_LABEL_CREATED_FROM_DEAL = "Criado a partir do negócio";
export const CHANGE_LABEL_CONVERTED_DEAL = "Convertido em negócio";

export const CHANGE_FIELD_TITLE = "title";
export const CHANGE_FIELD_VALUE = "value";
export const CHANGE_FIELD_EXPECTED_CLOSE = "expected_close_date";

export const CHANGE_FIELD_SOURCE_CHANNEL_ID = "source_channel_id";
export const CHANGE_FIELD_PERSON = "person_id";
export const CHANGE_FIELD_ORG = "org_id";
export const CHANGE_FIELD_PARTICIPANT = "participant";
export const CHANGE_FIELD_FOLLOWER = "follower";

export const CHANGE_FIELD_CUSTOM_PREFIX = "custom_field:";

export function customFieldChangeField(key: string): string {
  return `${CHANGE_FIELD_CUSTOM_PREFIX}${key}`;
}

export const CHANGE_LABEL_CUSTOM_FIELD = "Campo personalizado";
export const CHANGE_LABEL_PERSON_LINKED = "Vinculou uma pessoa";
export const CHANGE_LABEL_PERSON_UNLINKED = "Desvinculou a pessoa";
export const CHANGE_LABEL_PERSON_CHANGED = "Alterou a pessoa vinculada";
export const CHANGE_LABEL_ORG_LINKED = "Vinculou uma organização";
export const CHANGE_LABEL_ORG_UNLINKED = "Desvinculou a organização";
export const CHANGE_LABEL_ORG_CHANGED = "Alterou a organização vinculada";
export const CHANGE_LABEL_PARTICIPANT_ADDED = "Adicionou um participante";
export const CHANGE_LABEL_PARTICIPANT_REMOVED = "Removeu um participante";
export const CHANGE_LABEL_FOLLOWER_ADDED = "Começou a seguir";
export const CHANGE_LABEL_FOLLOWER_REMOVED = "Parou de seguir";
