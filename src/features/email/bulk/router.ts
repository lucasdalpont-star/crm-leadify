import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  EMAIL_BULK_EARLIEST_HOUR,
  EMAIL_BULK_LATEST_HOUR,
  EMAIL_BULK_MAX_DAILY_LIMIT,
  EMAIL_BULK_MAX_INTERVAL_SECONDS,
  EMAIL_BULK_MAX_RECIPIENTS,
  EMAIL_BULK_MIN_INTERVAL_SECONDS,
  EMAIL_BULK_NAME_MAX,
  EMAIL_BULK_READ_TIMEOUT_MS,
} from "@/constants/emailBulk";
import type { AppError } from "@/constants/errorIds";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import type { Result } from "@/types/result";
import { loadAudience } from "./audience";
import { getBulkCampaign, listBulkCampaigns } from "./reads";
import { changeBulkState, createBulkCampaign, previewBulkMessage } from "./store";

const SIG = (): AbortSignal => AbortSignal.timeout(EMAIL_BULK_READ_TIMEOUT_MS);

async function unwrap<T>(result: Promise<Result<T, AppError>>): Promise<T> {
  const r = await result;
  if (r.ok) return r.value;
  throw new TRPCError({ code: "BAD_REQUEST", message: r.error.message, cause: r.error });
}

const seconds = z
  .number()
  .int()
  .min(EMAIL_BULK_MIN_INTERVAL_SECONDS)
  .max(EMAIL_BULK_MAX_INTERVAL_SECONDS);
const hour = z.number().int().min(EMAIL_BULK_EARLIEST_HOUR).max(EMAIL_BULK_LATEST_HOUR);

export const bulkSettingsInput = z
  .object({
    intervalMinSeconds: seconds,
    intervalMaxSeconds: seconds,
    dailyLimit: z.number().int().min(1).max(EMAIL_BULK_MAX_DAILY_LIMIT),
    windowStartHour: hour,
    windowEndHour: hour,
  })
  .refine((s) => s.intervalMinSeconds <= s.intervalMaxSeconds, {
    message: "O intervalo mínimo não pode ser maior que o máximo.",
  })
  .refine((s) => s.windowStartHour < s.windowEndHour, {
    message: "O horário inicial deve ser antes do final.",
  });

const filterInput = z.object({
  pipelineId: z.uuid(),
  stageId: z.uuid(),
  ownerId: z.uuid().nullable(),
  templateId: z.uuid(),
});

export const emailBulkRouter = router({
  audience: protectedProcedure
    .input(filterInput)
    .query(({ ctx, input }) => loadAudience(ctx.db, ctx.actor, input, SIG())),
  preview: protectedProcedure
    .input(filterInput.extend({ dealId: z.uuid() }))
    .query(({ ctx, input }) => unwrap(previewBulkMessage(ctx.db, ctx.actor, input, SIG()))),
  create: protectedProcedure
    .input(
      filterInput.extend({
        accountId: z.uuid(),
        name: z.string().trim().min(1).max(EMAIL_BULK_NAME_MAX),
        dealIds: z.array(z.uuid()).min(1).max(EMAIL_BULK_MAX_RECIPIENTS),
        settings: bulkSettingsInput,
      }),
    )
    .mutation(({ ctx, input }) => unwrap(createBulkCampaign(ctx.db, ctx.actor, input, SIG()))),
  list: protectedProcedure.query(({ ctx }) => listBulkCampaigns(ctx.db, ctx.actor.id, SIG())),
  get: protectedProcedure
    .input(z.object({ campaignId: z.uuid() }))
    .query(({ ctx, input }) => unwrap(getBulkCampaign(ctx.db, ctx.actor, input.campaignId, SIG()))),
  control: protectedProcedure
    .input(
      z.object({ campaignId: z.uuid(), action: z.enum(["start", "pause", "resume", "cancel"]) }),
    )
    .mutation(({ ctx, input }) =>
      unwrap(changeBulkState(ctx.db, { actorId: ctx.actor.id, ...input }, SIG())),
    ),
});
