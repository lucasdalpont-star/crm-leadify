import { z } from "zod";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import { WHATSAPP_EVOLUTION_MEDIA_TIMEOUT_MS, WHATSAPP_INTEGRATION } from "@/constants/whatsapp";
import { err, ok, type Result } from "@/types/result";
import { type EvolutionHttpConfig, evolutionRequest } from "./evolutionHttp";
import {
  audioBody,
  type MediaPayloadInput,
  mediaBody,
  type QuotedRef,
  reactionBody,
  stickerBody,
  textBody,
  webhookConfig,
} from "./evolutionPayloads";

export interface EvolutionClientConfig extends EvolutionHttpConfig {
  instancePrefix: string;
}

export interface QrResult {
  base64: string | null;
  code: string | null;
  pairingCode: string | null;
}

export interface CreatedInstance {
  instanceName: string;
  token: string | null;
  qr: QrResult;
}

export interface SentMessage {
  waMessageId: string;
  remoteJid: string | null;
}

export interface DownloadedMedia {
  base64: string;
  mimetype: string | null;
  fileName: string | null;
}

export type ConnectionState = "open" | "connecting" | "close" | "unknown";

export interface MessageKeyRef {
  remoteJid: string;
  fromMe: boolean;
  id: string;
}

export interface EvolutionClient {
  createInstance(
    args: { instanceName: string; webhookUrl: string },
    signal: AbortSignal,
  ): Promise<Result<CreatedInstance, AppError>>;
  connect(instanceName: string, signal: AbortSignal): Promise<Result<QrResult, AppError>>;
  connectionState(
    instanceName: string,
    signal: AbortSignal,
  ): Promise<Result<ConnectionState, AppError>>;
  logout(instanceName: string, signal: AbortSignal): Promise<Result<void, AppError>>;
  deleteInstance(instanceName: string, signal: AbortSignal): Promise<Result<void, AppError>>;
  setWebhook(
    args: { instanceName: string; webhookUrl: string },
    signal: AbortSignal,
  ): Promise<Result<void, AppError>>;
  sendText(
    args: { instanceName: string; number: string; text: string; quoted: QuotedRef | null },
    signal: AbortSignal,
  ): Promise<Result<SentMessage, AppError>>;
  sendMedia(
    args: { instanceName: string; media: MediaPayloadInput },
    signal: AbortSignal,
  ): Promise<Result<SentMessage, AppError>>;
  sendAudio(
    args: { instanceName: string; number: string; base64: string; quoted: QuotedRef | null },
    signal: AbortSignal,
  ): Promise<Result<SentMessage, AppError>>;
  sendSticker(
    args: {
      instanceName: string;
      number: string;
      base64: string;
      alreadyWebp: boolean;
      quoted: QuotedRef | null;
    },
    signal: AbortSignal,
  ): Promise<Result<SentMessage, AppError>>;
  sendReaction(
    args: { instanceName: string; key: MessageKeyRef; emoji: string },
    signal: AbortSignal,
  ): Promise<Result<void, AppError>>;
  markRead(
    args: { instanceName: string; keys: MessageKeyRef[] },
    signal: AbortSignal,
  ): Promise<Result<void, AppError>>;
  getBase64FromMediaMessage(
    args: { instanceName: string; waMessageId: string },
    signal: AbortSignal,
  ): Promise<Result<DownloadedMedia, AppError>>;
  updateMessage(
    args: { instanceName: string; number: string; key: MessageKeyRef; text: string },
    signal: AbortSignal,
  ): Promise<Result<void, AppError>>;
  deleteForEveryone(
    args: { instanceName: string; key: MessageKeyRef },
    signal: AbortSignal,
  ): Promise<Result<void, AppError>>;
  fetchProfilePicture(
    args: { instanceName: string; number: string },
    signal: AbortSignal,
  ): Promise<Result<string | null, AppError>>;
}

const qrSchema = z.object({
  base64: z.string().nullish(),
  code: z.string().nullish(),
  pairingCode: z.string().nullish(),
});

const createSchema = z.object({
  instance: z.object({ instanceName: z.string() }),
  hash: z.union([z.string(), z.object({ apikey: z.string() })]).nullish(),
  qrcode: qrSchema.nullish(),
});

const stateSchema = z.object({
  instance: z.object({ state: z.string() }).optional(),
  state: z.string().optional(),
});

const sentSchema = z.object({
  key: z.object({ id: z.string(), remoteJid: z.string().nullish() }),
});

const mediaSchema = z.object({
  base64: z.string(),
  mimetype: z.string().nullish(),
  fileName: z.string().nullish(),
});

const pictureSchema = z.object({ profilePictureUrl: z.string().nullish() });

function parsed<T>(schema: z.ZodType<T>, payload: unknown, path: string): Result<T, AppError> {
  const r = schema.safeParse(payload);
  if (r.success) return ok(r.data);
  return err(
    new AppError(ERROR_IDS.WA_EVOLUTION_PARSE_FAILED, "Evolution API response shape unexpected", {
      path,
    }),
  );
}

function toQr(value: z.infer<typeof qrSchema> | null | undefined): QrResult {
  return {
    base64: value?.base64 ?? null,
    code: value?.code ?? null,
    pairingCode: value?.pairingCode ?? null,
  };
}

function toState(raw: string | undefined): ConnectionState {
  if (raw === "open" || raw === "connecting" || raw === "close") return raw;
  return "unknown";
}

export function makeEvolutionClient(config: EvolutionClientConfig): EvolutionClient {
  const owned = (name: string): AppError | null =>
    name.startsWith(`${config.instancePrefix}-`) && !name.includes("/")
      ? null
      : new AppError(ERROR_IDS.WA_INPUT_INVALID, "instance outside the configured prefix", {});

  async function call(
    instanceName: string,
    req: Parameters<typeof evolutionRequest>[1],
    signal: AbortSignal,
  ): Promise<Result<unknown, AppError>> {
    const refused = owned(instanceName);
    if (refused !== null) return err(refused);
    return evolutionRequest(config, req, signal);
  }

  const path = (group: string, action: string, name: string): string =>
    `/${group}/${action}/${encodeURIComponent(name)}`;

  async function send(
    name: string,
    action: string,
    body: object,
    signal: AbortSignal,
  ): Promise<Result<SentMessage, AppError>> {
    const p = path("message", action, name);
    const r = await call(
      name,
      { method: "POST", path: p, body, timeoutMs: WHATSAPP_EVOLUTION_MEDIA_TIMEOUT_MS },
      signal,
    );
    if (!r.ok) return r;
    const s = parsed(sentSchema, r.value, p);
    if (!s.ok) return s;
    return ok({ waMessageId: s.value.key.id, remoteJid: s.value.key.remoteJid ?? null });
  }

  async function voidCall(
    name: string,
    req: Parameters<typeof evolutionRequest>[1],
    signal: AbortSignal,
  ): Promise<Result<void, AppError>> {
    const r = await call(name, req, signal);
    return r.ok ? ok(undefined) : r;
  }

  return {
    async createInstance(args, signal) {
      const r = await call(
        args.instanceName,
        {
          method: "POST",
          path: "/instance/create",
          body: {
            instanceName: args.instanceName,
            qrcode: true,
            integration: WHATSAPP_INTEGRATION,
            webhook: webhookConfig(args.webhookUrl),
          },
        },
        signal,
      );
      if (!r.ok) return r;
      const c = parsed(createSchema, r.value, "/instance/create");
      if (!c.ok) return c;
      const hash = c.value.hash;
      return ok({
        instanceName: c.value.instance.instanceName,
        token: typeof hash === "string" ? hash : (hash?.apikey ?? null),
        qr: toQr(c.value.qrcode),
      });
    },
    async connect(name, signal) {
      const p = path("instance", "connect", name);
      const r = await call(name, { method: "GET", path: p }, signal);
      if (!r.ok) return r;
      const q = parsed(qrSchema, r.value, p);
      return q.ok ? ok(toQr(q.value)) : q;
    },
    async connectionState(name, signal) {
      const p = path("instance", "connectionState", name);
      const r = await call(name, { method: "GET", path: p }, signal);
      if (!r.ok) return r;
      const s = parsed(stateSchema, r.value, p);
      return s.ok ? ok(toState(s.value.instance?.state ?? s.value.state)) : s;
    },
    logout: (name, signal) =>
      voidCall(name, { method: "DELETE", path: path("instance", "logout", name) }, signal),
    deleteInstance: (name, signal) =>
      voidCall(name, { method: "DELETE", path: path("instance", "delete", name) }, signal),
    setWebhook: (args, signal) =>
      voidCall(
        args.instanceName,
        {
          method: "POST",
          path: path("webhook", "set", args.instanceName),
          body: { webhook: webhookConfig(args.webhookUrl) },
        },
        signal,
      ),
    sendText: (a, signal) =>
      send(a.instanceName, "sendText", textBody(a.number, a.text, a.quoted), signal),
    sendMedia: (a, signal) => send(a.instanceName, "sendMedia", mediaBody(a.media), signal),
    sendAudio: (a, signal) =>
      send(a.instanceName, "sendWhatsAppAudio", audioBody(a.number, a.base64, a.quoted), signal),
    sendSticker: (a, signal) =>
      send(
        a.instanceName,
        "sendSticker",
        stickerBody(a.number, a.base64, a.alreadyWebp, a.quoted),
        signal,
      ),
    sendReaction: (a, signal) =>
      voidCall(
        a.instanceName,
        {
          method: "POST",
          path: path("message", "sendReaction", a.instanceName),
          body: reactionBody(a.key, a.emoji),
        },
        signal,
      ),
    markRead: (a, signal) =>
      voidCall(
        a.instanceName,
        {
          method: "POST",
          path: path("chat", "markMessageAsRead", a.instanceName),
          body: { readMessages: a.keys },
        },
        signal,
      ),
    updateMessage: (a, signal) =>
      voidCall(
        a.instanceName,
        {
          method: "POST",
          path: path("chat", "updateMessage", a.instanceName),
          body: { number: a.number, key: a.key, text: a.text },
        },
        signal,
      ),
    deleteForEveryone: (a, signal) =>
      voidCall(
        a.instanceName,
        {
          method: "DELETE",
          path: path("chat", "deleteMessageForEveryone", a.instanceName),
          body: a.key,
        },
        signal,
      ),
    async getBase64FromMediaMessage(a, signal) {
      const p = path("chat", "getBase64FromMediaMessage", a.instanceName);
      const r = await call(
        a.instanceName,
        {
          method: "POST",
          path: p,
          body: { message: { key: { id: a.waMessageId } } },
          timeoutMs: WHATSAPP_EVOLUTION_MEDIA_TIMEOUT_MS,
        },
        signal,
      );
      if (!r.ok) return r;
      const m = parsed(mediaSchema, r.value, p);
      if (!m.ok) return m;
      return ok({
        base64: m.value.base64,
        mimetype: m.value.mimetype ?? null,
        fileName: m.value.fileName ?? null,
      });
    },
    async fetchProfilePicture(a, signal) {
      const p = path("chat", "fetchProfilePictureUrl", a.instanceName);
      const r = await call(
        a.instanceName,
        { method: "POST", path: p, body: { number: a.number } },
        signal,
      );
      if (!r.ok) return r;
      const pic = parsed(pictureSchema, r.value, p);
      return pic.ok ? ok(pic.value.profilePictureUrl ?? null) : pic;
    },
  };
}
