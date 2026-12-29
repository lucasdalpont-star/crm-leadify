import { z } from "zod";
import {
  WHATSAPP_GROUP_JID_SUFFIX,
  WHATSAPP_STATUS_BROADCAST_JID,
  WHATSAPP_USER_JID_SUFFIX,
  type WhatsAppMessageStatus,
} from "@/constants/whatsapp";
import {
  asNumber,
  asRecord,
  asString,
  extractContent,
  isProtocolOnly,
  type Json,
  type MessageContent,
} from "./messageContent";
import { isLidJid, phoneFromJid } from "./phone";

export interface ParsedMessage extends MessageContent {
  waMessageId: string;
  remoteJid: string;
  fromMe: boolean;
  isGroup: boolean;
  pushName: string | null;
  contactPhone: string | null;
  sentAt: Date;
  inlineBase64: string | null;
}

export interface StatusUpdate {
  waMessageId: string;
  remoteJid: string | null;
  fromMe: boolean | null;
  status: WhatsAppMessageStatus;
}

export interface MessageChange {
  waMessageId: string;
  text: string | null;
  deleted: boolean;
}

export type ConnectionState = "open" | "connecting" | "close";

export type ParsedWebhook =
  | { kind: "messages"; messages: ParsedMessage[] }
  | { kind: "statuses"; updates: StatusUpdate[] }
  | { kind: "changes"; changes: MessageChange[] }
  | { kind: "connection"; state: ConnectionState; wuid: string | null }
  | { kind: "qr"; base64: string | null }
  | { kind: "ignored"; reason: string };

const envelope = z.object({ event: z.string().min(1), data: z.unknown() });

const STATUS_MAP: Record<string, WhatsAppMessageStatus> = {
  PENDING: "pending",
  SERVER_ACK: "sent",
  DELIVERY_ACK: "delivered",
  READ: "read",
  PLAYED: "read",
  ERROR: "failed",
};

const MESSAGE_EVENTS = new Set(["messages.upsert", "send.message"]);
const MS_PER_SECOND = 1000;

export function normalizeEventName(raw: string): string {
  return raw.trim().toLowerCase().replaceAll("_", ".").replaceAll("-", ".");
}

function list(data: unknown): Json[] {
  const items = Array.isArray(data) ? data : [data];
  return items.map(asRecord).filter((r): r is Json => r !== null);
}

function resolveJid(key: Json): string | null {
  const remote = asString(key.remoteJid);
  if (remote === null) return null;
  if (!isLidJid(remote)) return remote;
  const alt = asString(key.remoteJidAlt) ?? asString(key.senderPn);
  return alt !== null && alt.endsWith(WHATSAPP_USER_JID_SUFFIX) ? alt : remote;
}

function timestampOf(value: unknown): Date {
  const seconds = asNumber(value);
  return seconds === null ? new Date() : new Date(seconds * MS_PER_SECOND);
}

function parseOneMessage(item: Json): ParsedMessage | string {
  const key = asRecord(item.key);
  const waMessageId = asString(key?.id);
  const remoteJid = key === null ? null : resolveJid(key);
  if (key === null || waMessageId === null || remoteJid === null) return "missing key";
  if (remoteJid === WHATSAPP_STATUS_BROADCAST_JID || remoteJid.endsWith("@broadcast"))
    return "broadcast";
  const raw = asRecord(item.message);
  if (raw === null || isProtocolOnly(raw)) return "protocol";
  const content = extractContent(raw);
  const fromMe = key.fromMe === true;
  const isGroup = remoteJid.endsWith(WHATSAPP_GROUP_JID_SUFFIX);
  return {
    ...content,
    waMessageId,
    remoteJid,
    fromMe,
    isGroup,
    pushName: fromMe || isGroup ? null : asString(item.pushName),
    contactPhone: isGroup ? null : phoneFromJid(remoteJid),
    sentAt: timestampOf(item.messageTimestamp),
    inlineBase64: asString(raw.base64) ?? asString(item.base64),
  };
}

function parseMessages(data: unknown): ParsedWebhook {
  const messages: ParsedMessage[] = [];
  let lastReason = "empty";
  for (const item of list(data)) {
    const parsed = parseOneMessage(item);
    if (typeof parsed === "string") lastReason = parsed;
    else messages.push(parsed);
  }
  return messages.length === 0
    ? { kind: "ignored", reason: lastReason }
    : { kind: "messages", messages };
}

function parseStatuses(data: unknown): ParsedWebhook {
  const updates: StatusUpdate[] = [];
  for (const item of list(data)) {
    const waMessageId =
      asString(item.keyId) ?? asString(item.messageId) ?? asString(asRecord(item.key)?.id);
    const status = STATUS_MAP[(asString(item.status) ?? "").toUpperCase()];
    if (waMessageId === null || status === undefined) continue;
    updates.push({
      waMessageId,
      remoteJid: asString(item.remoteJid) ?? asString(asRecord(item.key)?.remoteJid),
      fromMe: typeof item.fromMe === "boolean" ? item.fromMe : null,
      status,
    });
  }
  return updates.length === 0
    ? { kind: "ignored", reason: "no status" }
    : { kind: "statuses", updates };
}

const REVOKE_TYPES: ReadonlySet<unknown> = new Set([0, "REVOKE"]);

function targetId(item: Json): string | null {
  return asString(asRecord(item.key)?.id) ?? asString(item.keyId) ?? asString(item.id);
}

function parseEdit(item: Json): MessageChange | null {
  const waMessageId = targetId(item);
  if (waMessageId === null) return null;
  const edited = asRecord(item.editedMessage);
  if (edited === null)
    return REVOKE_TYPES.has(item.type) ? { waMessageId, text: null, deleted: true } : null;
  const text = extractContent(edited).text;
  return text === null ? null : { waMessageId, text, deleted: false };
}

function parseRemoval(item: Json): MessageChange | null {
  const waMessageId = targetId(item);
  return waMessageId === null ? null : { waMessageId, text: null, deleted: true };
}

function parseChanges(data: unknown, parse: (item: Json) => MessageChange | null): ParsedWebhook {
  const changes = list(data)
    .map(parse)
    .filter((change): change is MessageChange => change !== null);
  return changes.length === 0
    ? { kind: "ignored", reason: "no change" }
    : { kind: "changes", changes };
}

function parseConnection(data: unknown): ParsedWebhook {
  const record = asRecord(data);
  const state = asString(record?.state);
  if (state !== "open" && state !== "connecting" && state !== "close")
    return { kind: "ignored", reason: "unknown connection state" };
  return { kind: "connection", state, wuid: asString(record?.wuid) };
}

function parseQr(data: unknown): ParsedWebhook {
  const record = asRecord(data);
  const inner = asRecord(record?.qrcode) ?? record;
  return { kind: "qr", base64: asString(inner?.base64) };
}

export function parseWebhook(body: unknown): ParsedWebhook {
  const env = envelope.safeParse(body);
  if (!env.success) return { kind: "ignored", reason: "invalid envelope" };
  const event = normalizeEventName(env.data.event);
  if (MESSAGE_EVENTS.has(event)) return parseMessages(env.data.data);
  if (event === "messages.update") return parseStatuses(env.data.data);
  if (event === "messages.edited") return parseChanges(env.data.data, parseEdit);
  if (event === "messages.delete") return parseChanges(env.data.data, parseRemoval);
  if (event === "connection.update") return parseConnection(env.data.data);
  if (event === "qrcode.updated") return parseQr(env.data.data);
  return { kind: "ignored", reason: "unhandled event" };
}
