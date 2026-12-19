import { z } from "zod";
import type { AppError } from "@/constants/errorIds";
import {
  WHATSAPP_READ_TIMEOUT_MS,
  WHATSAPP_SEND_TIMEOUT_MS,
  WHATSAPP_TEXT_MAX,
} from "@/constants/whatsapp";
import {
  WHATSAPP_BULK_MAX_CSV_CHARS,
  WHATSAPP_BULK_MAX_DAILY_LIMIT,
  WHATSAPP_BULK_MAX_INTERVAL_SECONDS,
  WHATSAPP_BULK_MIN_INTERVAL_SECONDS,
  WHATSAPP_BULK_NAME_MAX,
} from "@/constants/whatsappBulk";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import { unwrap } from "@/server/unwrap";
import { err, ok, type Result } from "@/types/result";
import { whatsAppDisabled } from "../access";
import { analyzeUpload } from "./analyze";
import { changeCampaignState, createCampaign, getCampaign, listCampaigns } from "./store";

const READ_SIGNAL = (): AbortSignal => AbortSignal.timeout(WHATSAPP_READ_TIMEOUT_MS);
const WRITE_SIGNAL = (): AbortSignal => AbortSignal.timeout(WHATSAPP_SEND_TIMEOUT_MS);

const seconds = z
  .number()
  .int()
  .min(WHATSAPP_BULK_MIN_INTERVAL_SECONDS)
  .max(WHATSAPP_BULK_MAX_INTERVAL_SECONDS);
const hour = z.number().int().min(0).max(24);

const settingsInput = z
  .object({
    intervalMinSeconds: seconds,
    intervalMaxSeconds: seconds,
    dailyLimit: z.number().int().min(1).max(WHATSAPP_BULK_MAX_DAILY_LIMIT),
    windowStartHour: hour,
    windowEndHour: hour,
  })
  .refine((s) => s.intervalMinSeconds <= s.intervalMaxSeconds, {
    message: "O intervalo mínimo não pode ser maior que o máximo.",
  })
  .refine((s) => s.windowStartHour < s.windowEndHour, {
    message: "O horário inicial deve ser antes do final.",
  });

const uploadInput = z.object({
  accountId: z.uuid(),
  csv: z.string().min(1).max(WHATSAPP_BULK_MAX_CSV_CHARS),
  template: z.string().trim().min(1).max(WHATSAPP_TEXT_MAX),
});

const createInput = uploadInput.extend({
  name: z.string().trim().min(1).max(WHATSAPP_BULK_NAME_MAX),
  settings: settingsInput,
});

const campaignInput = z.object({ campaignId: z.uuid() });

export function makeBulkRouter(enabled: () => boolean) {
  const guard = <T>(run: () => Promise<Result<T, AppError>>): Promise<T> =>
    unwrap(enabled() ? run() : Promise.resolve(err(whatsAppDisabled())));

  return router({
    preview: protectedProcedure.input(uploadInput).mutation(({ ctx, input }) =>
      guard(async () => {
        const result = await analyzeUpload(ctx.db, input, READ_SIGNAL());
        return result.ok ? ok(result.value.preview) : result;
      }),
    ),
    create: protectedProcedure.input(createInput).mutation(({ ctx, input }) =>
      guard(async () => {
        const signal = WRITE_SIGNAL();
        const analyzed = await analyzeUpload(ctx.db, input, signal);
        if (!analyzed.ok) return analyzed;
        const { sheet } = analyzed.value;
        return createCampaign(
          ctx.db,
          {
            actorId: ctx.actor.id,
            accountId: input.accountId,
            name: input.name,
            messageTemplate: input.template,
            settings: input.settings,
            recipients: sheet.recipients,
            invalidCount: sheet.invalid.length,
            duplicateCount: sheet.duplicates.length,
          },
          signal,
        );
      }),
    ),
    list: protectedProcedure.query(({ ctx }) =>
      enabled() ? listCampaigns(ctx.db, ctx.actor.id, READ_SIGNAL()) : [],
    ),
    get: protectedProcedure
      .input(campaignInput)
      .query(({ ctx, input }) =>
        guard(() =>
          getCampaign(
            ctx.db,
            { actorId: ctx.actor.id, campaignId: input.campaignId },
            READ_SIGNAL(),
          ),
        ),
      ),
    control: protectedProcedure
      .input(campaignInput.extend({ action: z.enum(["start", "pause", "resume", "cancel"]) }))
      .mutation(({ ctx, input }) =>
        guard(() =>
          changeCampaignState(ctx.db, { actorId: ctx.actor.id, ...input }, WRITE_SIGNAL()),
        ),
      ),
  });
}
