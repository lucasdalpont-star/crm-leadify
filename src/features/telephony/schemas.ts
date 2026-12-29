import { z } from "zod";
import { fromApiTime } from "./apiTime";
import { TOKEN_MAX_LENGTH, TOKEN_MIN_LENGTH } from "./constants";

export const profileResponse = z.object({
  uuid: z.string().min(1),
  name: z.string().default(""),
  email: z.string().default(""),
});

export const extensionResponse = z.array(
  z.object({ metadata: z.object({ username: z.coerce.string().min(1) }) }),
);

export const integrationResponse = z.object({ id: z.number().int(), gateway: z.string() });

export const integrationListResponse = z.array(integrationResponse);

export const callResponse = z.object({ id: z.string().min(1) });

export const hangupPayload = z.object({
  eventType: z.literal("channel-hangup"),
  id: z.string().min(1).max(200).optional().catch(undefined),
  duration: z.coerce.number().int().min(0).catch(0),
  hangupCause: z.string().max(100).catch(""),
  recordUrl: z.string().max(2000).nullish(),
  metadata: z.object({ callRef: z.uuid() }),
});

export const callListResponse = z.object({
  data: z.array(z.unknown()),
  meta: z.object({ nextPage: z.number().nullish() }).default({}),
});

const apiTime = z.string().transform(fromApiTime).pipe(z.date());

export const listedCall = z.object({
  id: z.coerce.string().min(1).max(200),
  call_type: z.string().catch(""),
  started_at: apiTime,
  ended_at: apiTime.nullable().catch(null),
  from: z.coerce.string().max(100).catch(""),
  to: z.coerce.string().max(100).catch(""),
  duration: z.coerce.number().int().min(0).catch(0),
  hangup_cause: z.string().max(100).catch(""),
  record_url: z.string().max(2000).nullish().catch(null),
  email: z.string().max(320).catch(""),
  metadata: z.object({ callRef: z.uuid().optional().catch(undefined) }).catch({}),
});

export type ListedCall = z.infer<typeof listedCall>;

export type HangupPayload = z.infer<typeof hangupPayload>;

export const tokenInput = z
  .string()
  .trim()
  .min(TOKEN_MIN_LENGTH)
  .max(TOKEN_MAX_LENGTH)
  .regex(/^[\x21-\x7e]+$/);

export const startCallInput = z.object({
  personId: z.uuid(),
  dealId: z.uuid().nullable(),
  phone: z.string().min(1).max(100),
});

export type StartCallInput = z.infer<typeof startCallInput>;
