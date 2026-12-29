import type {
  WhatsAppAccountStatus,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  WhatsAppSendableKind,
} from "@/constants/whatsapp";

export type {
  WhatsAppAccountStatus,
  WhatsAppMessageDirection,
  WhatsAppMessageStatus,
  WhatsAppMessageType,
  WhatsAppSendableKind,
};

export type WhatsAppListView = "inbox" | "archived" | "unassigned" | "mine" | "unread" | "read";

export interface WhatsAppAccountSummary {
  id: string;
  displayName: string;
  phone: string | null;
  status: WhatsAppAccountStatus;
  unread: number;
}

export interface WhatsAppConversationRow {
  id: string;
  accountId: string;
  isGroup: boolean;
  contactName: string | null;
  contactPhone: string | null;
  contactAvatarUrl: string | null;
  personId: string | null;
  personName: string | null;
  dealId: string | null;
  dealTitle: string | null;
  assignedUserId: string | null;
  assignedUserName: string | null;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  unreadCount: number;
  archived: boolean;
}

export interface WhatsAppConversationPage {
  rows: WhatsAppConversationRow[];
  nextCursor: string | null;
}

export interface WhatsAppMessageMedia {
  url: string;
  mime: string | null;
  name: string | null;
  sizeBytes: number | null;
  seconds: number | null;
}

export interface WhatsAppQuotedMessage {
  id: string;
  waMessageId: string;
  direction: WhatsAppMessageDirection;
  type: WhatsAppMessageType;
  text: string | null;
}

export interface WhatsAppReaction {
  emoji: string;
  direction: WhatsAppMessageDirection;
}

export interface WhatsAppMessageRow {
  id: string;
  waMessageId: string;
  direction: WhatsAppMessageDirection;
  type: WhatsAppMessageType;
  text: string | null;
  media: WhatsAppMessageMedia | null;
  mediaFailed: boolean;
  latitude: number | null;
  longitude: number | null;
  quoted: WhatsAppQuotedMessage | null;
  reactions: WhatsAppReaction[];
  status: WhatsAppMessageStatus;
  error: string | null;
  sentAt: string;
  sentByUserId: string | null;
  sentByName: string | null;
  editedAt: string | null;
  deleted: boolean;
  stickerFavorite?: boolean;
}

export interface WhatsAppMessagePage {
  messages: WhatsAppMessageRow[];
  nextCursor: string | null;
}

export interface WhatsAppConversationDetail {
  conversation: WhatsAppConversationRow;
  account: { id: string; displayName: string; phone: string | null; status: WhatsAppAccountStatus };
  canReply: boolean;
  messages: WhatsAppMessageRow[];
  nextCursor: string | null;
}

export interface WhatsAppDealConversation {
  id: string;
  accountId: string;
  accountDisplayName: string;
  contactName: string | null;
  contactPhone: string | null;
  contactAvatarUrl: string | null;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  messageCount: number;
  unreadCount: number;
  archived: boolean;
}

export interface WhatsAppQr {
  base64: string | null;
  pairingCode: string | null;
}

export interface WhatsAppAdminAccount {
  id: string;
  displayName: string;
  phone: string | null;
  status: WhatsAppAccountStatus;
  lastError: string | null;
  lastEventAt: string | null;
  createdAt: string;
  memberUserIds: string[];
  defaultPipelineId: string | null;
  defaultStageId: string | null;
  defaultOwnerUserId: string | null;
}

export interface WhatsAppAccountDefaults {
  defaultPipelineId: string | null;
  defaultStageId: string | null;
  defaultOwnerUserId: string | null;
}

export interface WhatsAppCreatedAccount {
  account: WhatsAppAdminAccount;
  qr: WhatsAppQr | null;
}

export interface WhatsAppAccountStatusResult {
  status: WhatsAppAccountStatus;
  phone: string | null;
  lastError: string | null;
  qr: WhatsAppQr | null;
}

export interface WhatsAppSendResult {
  messageId: string;
  status: WhatsAppMessageStatus;
  error: string | null;
}

export interface WhatsAppSendInput {
  conversationId: string;
  kind: WhatsAppSendableKind;
  text: string | null;
  quotedMessageId: string | null;
  file: {
    bytes: Buffer;
    mime: string;
    name: string;
  } | null;
}

export interface OpenWhatsAppChatInput {
  phone: string;
  personId: string;
  dealId: string | null;
  accountId?: string;
}

export type OpenWhatsAppChatResult =
  | { kind: "open"; accountId: string; conversationId: string }
  | { kind: "choose"; accounts: { id: string; displayName: string }[] }
  | { kind: "noAccount" }
  | { kind: "invalidPhone" };

export interface WhatsAppSticker {
  messageId: string;
  url: string;
  favorite: boolean;
}
