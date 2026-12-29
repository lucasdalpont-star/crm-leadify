import { sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ok } from "@/types/result";
import type { EvolutionClient } from "./evolutionClient";

export const sig = (): AbortSignal => new AbortController().signal;

export interface EvoCall {
  method: string;
  args: unknown;
}

export function fakeEvolution(overrides: Partial<EvolutionClient> = {}): {
  evo: EvolutionClient;
  calls: EvoCall[];
} {
  const calls: EvoCall[] = [];
  const record =
    <T>(method: string, value: T) =>
    (args: unknown): Promise<ReturnType<typeof ok<T>>> => {
      calls.push({ method, args });
      return Promise.resolve(ok(value));
    };
  const sent = { waMessageId: "WA-SENT-1", remoteJid: null };
  const evo: EvolutionClient = {
    createInstance: record("createInstance", {
      instanceName: "x",
      token: "instance-token",
      qr: { base64: "data:image/png;base64,QR", code: null, pairingCode: null },
    }),
    connect: record("connect", {
      base64: "data:image/png;base64,QR2",
      code: null,
      pairingCode: null,
    }),
    connectionState: record("connectionState", "open" as const),
    logout: record("logout", undefined),
    deleteInstance: record("deleteInstance", undefined),
    setWebhook: record("setWebhook", undefined),
    sendText: record("sendText", sent),
    sendMedia: record("sendMedia", sent),
    sendAudio: record("sendAudio", sent),
    sendSticker: record("sendSticker", sent),
    sendReaction: record("sendReaction", undefined),
    markRead: record("markRead", undefined),
    getBase64FromMediaMessage: record("getBase64FromMediaMessage", {
      base64: Buffer.from("fake-bytes").toString("base64"),
      mimetype: "image/jpeg",
      fileName: "foto.jpg",
    }),
    fetchProfilePicture: record("fetchProfilePicture", null),
    updateMessage: record("updateMessage", undefined),
    deleteForEveryone: record("deleteForEveryone", undefined),
    ...overrides,
  };
  return { evo, calls };
}

export function upsertBody(
  id: string,
  message: unknown,
  o: { jid?: string; fromMe?: boolean; pushName?: string; ts?: number } = {},
): unknown {
  return {
    event: "messages.upsert",
    instance: "leadify-test",
    data: {
      key: { remoteJid: o.jid ?? "5511999998888@s.whatsapp.net", fromMe: o.fromMe ?? false, id },
      pushName: o.pushName ?? "Maria Souza",
      messageTimestamp: o.ts ?? Math.floor(Date.now() / 1000),
      message,
    },
  };
}

export async function seedWhatsAppAccount(
  db: Db,
  o: {
    members: string[];
    status?: "connected" | "disconnected";
    pipelineId?: string;
    stageId?: string;
    ownerId?: string;
  },
): Promise<{ id: string; instanceName: string; secret: string }> {
  const suffix = Math.random().toString(36).slice(2, 10);
  const instanceName = `leadify-${suffix}`;
  const secret = `secret-${suffix}-abcdefgh`;
  const rows = await db.execute(sql`INSERT INTO whatsapp_accounts
      (instance_name, display_name, status, webhook_secret, default_pipeline_id, default_stage_id,
       default_owner_user_id, connected_by_user_id)
    VALUES (${instanceName}, 'Vendas', ${o.status ?? "connected"}::whatsapp_account_status, ${secret},
      ${o.pipelineId ?? null}::uuid, ${o.stageId ?? null}::uuid, ${o.ownerId ?? null}::uuid,
      ${o.members[0] ?? null}::uuid)
    RETURNING id`);
  const id = (rows.rows[0] as { id: string }).id;
  for (const userId of o.members)
    await db.execute(
      sql`INSERT INTO whatsapp_account_members (account_id, user_id) VALUES (${id}::uuid, ${userId}::uuid)`,
    );
  return { id, instanceName, secret };
}

export async function firstConversationId(db: Db, accountId: string): Promise<string> {
  const rows = await db.execute(
    sql`SELECT id FROM whatsapp_conversations WHERE account_id = ${accountId}::uuid LIMIT 1`,
  );
  return (rows.rows[0] as { id: string }).id;
}
