import { z } from "zod";
import { AppError, ERROR_IDS } from "@/constants/errorIds";
import {
  WHATSAPP_READ_TIMEOUT_MS,
  WHATSAPP_SEND_TIMEOUT_MS,
  WHATSAPP_TEXT_MAX,
} from "@/constants/whatsapp";
import type { Db } from "@/db/client";
import { makeMediaStorageClient } from "@/features/files/storage";
import { checkRateLimitForKey } from "@/server/rateLimitGuard";
import { protectedProcedure, router } from "@/server/trpc/trpc";
import { unwrap } from "@/server/unwrap";
import { err, ok, type Result } from "@/types/result";
import { requireManage, whatsAppDisabled } from "./access";
import {
  type AdminDeps,
  createWhatsAppAccount,
  deleteWhatsAppAccount,
  disconnectWhatsAppAccount,
  refreshWhatsAppQr,
  setWhatsAppDefaults,
  setWhatsAppMembers,
  whatsAppAccountStatus,
} from "./admin";
import { listAdminAccounts, publicAdminAccount } from "./adminReads";
import { makeBulkRouter } from "./bulk/router";
import {
  getDealWhatsAppMessages,
  listDealWhatsAppConversations,
  listPersonWhatsAppConversations,
} from "./dealReads";
import { createDealFromConversation, linkWhatsAppDeal, linkWhatsAppPerson } from "./funnelLinks";
import { deleteWhatsAppMessage, editWhatsAppMessage } from "./messageChanges";
import { openWhatsAppChat } from "./openChat";
import {
  archiveWhatsAppConversation,
  assignWhatsAppConversation,
  markWhatsAppRead,
  markWhatsAppUnread,
  unarchiveWhatsAppConversation,
  whatsAppUnreadCount,
} from "./readState";
import {
  getWhatsAppConversation,
  listWhatsAppAccountsForActor,
  listWhatsAppConversations,
} from "./reads";
import { sendWhatsAppReaction } from "./send";
import {
  evolutionClientFromEnv,
  isWhatsAppEnabled,
  webhookUrlFor,
  whatsAppSettings,
} from "./settings";
import { listStickers, sendStoredSticker, setStickerFavorite } from "./stickers";
import type { WhatsAppAdminAccount } from "./types";

const READ_SIGNAL = (): AbortSignal => AbortSignal.timeout(WHATSAPP_READ_TIMEOUT_MS);
const WRITE_SIGNAL = (): AbortSignal => AbortSignal.timeout(WHATSAPP_SEND_TIMEOUT_MS);

const conversationInput = z.object({ conversationId: z.uuid() });
const accountInput = z.object({ accountId: z.uuid() });
const dealInput = z.object({ dealId: z.uuid() });
const defaultsFields = {
  defaultPipelineId: z.uuid().nullable().default(null),
  defaultStageId: z.uuid().nullable().default(null),
  defaultOwnerUserId: z.uuid().nullable().default(null),
};

const listInput = z.object({
  accountId: z.uuid().optional(),
  view: z.enum(["inbox", "archived", "unassigned", "mine", "unread", "read"]).default("inbox"),
  cursor: z.string().max(512).optional(),
});

const conversationDetailInput = conversationInput.extend({
  cursor: z.string().max(512).optional(),
});

const dealMessagesInput = z.object({
  dealId: z.uuid(),
  conversationId: z.uuid(),
  cursor: z.string().max(512).optional(),
});

const createAccountInput = z.object({
  displayName: z.string().trim().min(1).max(80),
  memberUserIds: z.array(z.uuid()).max(200).default([]),
  ...defaultsFields,
});

const createFromConversationInput = conversationInput.extend({
  pipelineId: z.uuid(),
  stageId: z.uuid(),
  title: z.string().trim().min(1).max(255).optional(),
});

const reactionInput = z.object({ messageId: z.uuid(), emoji: z.string().max(16) });

const rateLimited = (): AppError =>
  new AppError(ERROR_IDS.WA_INPUT_INVALID, "too many WhatsApp requests", {});

type AdminContext = AdminDeps & { storage: ReturnType<typeof makeMediaStorageClient> };

function adminDeps(db: Db): Result<AdminContext, AppError> {
  const evo = evolutionClientFromEnv();
  const settings = whatsAppSettings();
  if (evo === null || settings === null) return err(whatsAppDisabled());
  return ok({
    db,
    evo,
    storage: makeMediaStorageClient(),
    instancePrefix: settings.instancePrefix,
    webhookUrlFor: (accountId, secret) => webhookUrlFor(accountId, secret) ?? "",
  });
}

async function withAdmin<T>(
  db: Db,
  run: (deps: AdminContext) => Promise<Result<T, AppError>>,
): Promise<Result<T, AppError>> {
  const deps = adminDeps(db);
  return deps.ok ? run(deps.value) : deps;
}

export function makeWhatsAppRouter(enabled: () => boolean = isWhatsAppEnabled) {
  const guard = <T>(run: () => Promise<Result<T, AppError>>): Promise<T> =>
    unwrap(enabled() ? run() : Promise.resolve(err(whatsAppDisabled())));

  const conversationMutation = (
    op: (
      db: Db,
      args: { actorId: string; conversationId: string },
      signal: AbortSignal,
    ) => Promise<Result<void, AppError>>,
  ) =>
    protectedProcedure
      .input(conversationInput)
      .mutation(({ ctx, input }) =>
        guard(() =>
          op(
            ctx.db,
            { actorId: ctx.actor.id, conversationId: input.conversationId },
            WRITE_SIGNAL(),
          ),
        ),
      );

  return router({
    bulk: makeBulkRouter(enabled),
    enabled: protectedProcedure.query(() => enabled()),
    accounts: protectedProcedure.query(({ ctx }) =>
      enabled() ? listWhatsAppAccountsForActor(ctx.db, ctx.actor.id, READ_SIGNAL()) : [],
    ),
    list: protectedProcedure
      .input(listInput)
      .query(({ ctx, input }) =>
        enabled()
          ? unwrap(
              listWhatsAppConversations(ctx.db, { actorId: ctx.actor.id, ...input }, READ_SIGNAL()),
            )
          : { rows: [], nextCursor: null },
      ),
    conversation: protectedProcedure
      .input(conversationDetailInput)
      .query(({ ctx, input }) =>
        guard(() =>
          getWhatsAppConversation(ctx.db, { actorId: ctx.actor.id, ...input }, READ_SIGNAL()),
        ),
      ),
    unreadCount: protectedProcedure
      .input(z.object({ accountId: z.uuid().optional() }))
      .query(({ ctx, input }) =>
        enabled()
          ? whatsAppUnreadCount(
              ctx.db,
              { actorId: ctx.actor.id, accountId: input.accountId },
              READ_SIGNAL(),
            )
          : 0,
      ),
    dealConversations: protectedProcedure
      .input(dealInput)
      .query(({ ctx, input }) =>
        enabled()
          ? listDealWhatsAppConversations(ctx.db, ctx.actor, input.dealId, READ_SIGNAL())
          : [],
      ),
    dealMessages: protectedProcedure
      .input(dealMessagesInput)
      .query(({ ctx, input }) =>
        guard(() => getDealWhatsAppMessages(ctx.db, ctx.actor, input, READ_SIGNAL())),
      ),
    personConversations: protectedProcedure
      .input(z.object({ personId: z.uuid() }))
      .query(({ ctx, input }) =>
        enabled()
          ? listPersonWhatsAppConversations(ctx.db, ctx.actor, input.personId, READ_SIGNAL())
          : [],
      ),
    markRead: protectedProcedure
      .input(conversationInput)
      .mutation(({ ctx, input }) =>
        guard(() =>
          markWhatsAppRead(
            ctx.db,
            { actorId: ctx.actor.id, conversationId: input.conversationId },
            evolutionClientFromEnv(),
            WRITE_SIGNAL(),
          ),
        ),
      ),
    markUnread: conversationMutation((db, args, signal) => markWhatsAppUnread(db, args, signal)),
    archive: conversationMutation((db, args, signal) =>
      archiveWhatsAppConversation(db, args, signal),
    ),
    unarchive: conversationMutation((db, args, signal) =>
      unarchiveWhatsAppConversation(db, args, signal),
    ),
    assign: protectedProcedure
      .input(conversationInput.extend({ userId: z.uuid().nullable() }))
      .mutation(({ ctx, input }) =>
        guard(() =>
          assignWhatsAppConversation(
            ctx.db,
            { actorId: ctx.actor.id, conversationId: input.conversationId, userId: input.userId },
            WRITE_SIGNAL(),
          ),
        ),
      ),
    openChat: protectedProcedure
      .input(
        z.object({
          phone: z.string().min(1).max(64),
          personId: z.uuid(),
          dealId: z.uuid().nullable(),
          accountId: z.uuid().optional(),
        }),
      )
      .mutation(({ ctx, input }) =>
        guard(() => openWhatsAppChat(ctx.db, ctx.actor, input, WRITE_SIGNAL())),
      ),
    linkPerson: protectedProcedure
      .input(conversationInput.extend({ personId: z.uuid() }))
      .mutation(({ ctx, input }) =>
        guard(() => linkWhatsAppPerson(ctx.db, ctx.actor, input, WRITE_SIGNAL())),
      ),
    linkDeal: protectedProcedure
      .input(conversationInput.extend({ dealId: z.uuid() }))
      .mutation(({ ctx, input }) =>
        guard(() => linkWhatsAppDeal(ctx.db, ctx.actor, input, WRITE_SIGNAL())),
      ),
    createDealFromConversation: protectedProcedure
      .input(createFromConversationInput)
      .mutation(({ ctx, input }) =>
        guard(() => createDealFromConversation(ctx.db, ctx.actor, input, WRITE_SIGNAL())),
      ),
    react: protectedProcedure.input(reactionInput).mutation(({ ctx, input }) =>
      guard(async () => {
        const evo = evolutionClientFromEnv();
        if (evo === null) return err(whatsAppDisabled());
        if (!checkRateLimitForKey("whatsappSend", ctx.actor.id).allowed) return err(rateLimited());
        return sendWhatsAppReaction({ db: ctx.db, evo }, ctx.actor, input, WRITE_SIGNAL());
      }),
    ),
    editMessage: protectedProcedure
      .input(z.object({ messageId: z.uuid(), text: z.string().max(WHATSAPP_TEXT_MAX) }))
      .mutation(({ ctx, input }) =>
        guard(async () => {
          const evo = evolutionClientFromEnv();
          if (evo === null) return err(whatsAppDisabled());
          if (!checkRateLimitForKey("whatsappSend", ctx.actor.id).allowed)
            return err(rateLimited());
          return editWhatsAppMessage({ db: ctx.db, evo }, ctx.actor, input, WRITE_SIGNAL());
        }),
      ),
    deleteMessage: protectedProcedure
      .input(z.object({ messageId: z.uuid() }))
      .mutation(({ ctx, input }) =>
        guard(async () => {
          const evo = evolutionClientFromEnv();
          if (evo === null) return err(whatsAppDisabled());
          if (!checkRateLimitForKey("whatsappSend", ctx.actor.id).allowed)
            return err(rateLimited());
          return deleteWhatsAppMessage({ db: ctx.db, evo }, ctx.actor, input, WRITE_SIGNAL());
        }),
      ),
    stickers: protectedProcedure
      .input(conversationInput)
      .query(({ ctx, input }) =>
        enabled()
          ? listStickers(
              ctx.db,
              { actorId: ctx.actor.id, conversationId: input.conversationId },
              READ_SIGNAL(),
            )
          : [],
      ),
    favoriteSticker: protectedProcedure
      .input(z.object({ messageId: z.uuid(), favorite: z.boolean() }))
      .mutation(({ ctx, input }) =>
        guard(() =>
          setStickerFavorite(ctx.db, { actorId: ctx.actor.id, ...input }, WRITE_SIGNAL()),
        ),
      ),
    sendSticker: protectedProcedure
      .input(conversationInput.extend({ stickerMessageId: z.uuid() }))
      .mutation(({ ctx, input }) =>
        guard(async () => {
          const evo = evolutionClientFromEnv();
          if (evo === null) return err(whatsAppDisabled());
          if (!checkRateLimitForKey("whatsappSend", ctx.actor.id).allowed)
            return err(rateLimited());
          const deps = { db: ctx.db, evo, storage: makeMediaStorageClient() };
          return sendStoredSticker(deps, ctx.actor, input, WRITE_SIGNAL());
        }),
      ),
    adminAccounts: protectedProcedure.query(({ ctx }) =>
      guard(async () => {
        const allowed = requireManage(ctx.actor);
        if (!allowed.ok) return allowed;
        const rows = await listAdminAccounts(ctx.db, READ_SIGNAL());
        return ok(rows.map(publicAdminAccount) satisfies WhatsAppAdminAccount[]);
      }),
    ),
    createAccount: protectedProcedure
      .input(createAccountInput)
      .mutation(({ ctx, input }) =>
        guard(() =>
          withAdmin(ctx.db, (deps) =>
            createWhatsAppAccount(deps, ctx.actor, input, WRITE_SIGNAL()),
          ),
        ),
      ),
    refreshQr: protectedProcedure
      .input(accountInput)
      .mutation(({ ctx, input }) =>
        guard(() =>
          withAdmin(ctx.db, (deps) =>
            refreshWhatsAppQr(deps, ctx.actor, input.accountId, WRITE_SIGNAL()),
          ),
        ),
      ),
    accountStatus: protectedProcedure
      .input(accountInput)
      .query(({ ctx, input }) =>
        guard(() =>
          withAdmin(ctx.db, (deps) =>
            whatsAppAccountStatus(deps, ctx.actor, input.accountId, READ_SIGNAL()),
          ),
        ),
      ),
    setMembers: protectedProcedure
      .input(accountInput.extend({ memberUserIds: z.array(z.uuid()).max(200) }))
      .mutation(({ ctx, input }) =>
        guard(async () => {
          const r = await withAdmin(ctx.db, (deps) =>
            setWhatsAppMembers(deps, ctx.actor, input, WRITE_SIGNAL()),
          );
          return r.ok ? ok(publicAdminAccount(r.value)) : r;
        }),
      ),
    setDefaults: protectedProcedure
      .input(accountInput.extend(defaultsFields))
      .mutation(({ ctx, input }) =>
        guard(async () => {
          const r = await withAdmin(ctx.db, (deps) =>
            setWhatsAppDefaults(deps, ctx.actor, input, WRITE_SIGNAL()),
          );
          return r.ok ? ok(publicAdminAccount(r.value)) : r;
        }),
      ),
    disconnect: protectedProcedure.input(accountInput).mutation(({ ctx, input }) =>
      guard(async () => {
        const r = await withAdmin(ctx.db, (deps) =>
          disconnectWhatsAppAccount(deps, ctx.actor, input.accountId, WRITE_SIGNAL()),
        );
        return r.ok ? ok(publicAdminAccount(r.value)) : r;
      }),
    ),
    deleteAccount: protectedProcedure
      .input(accountInput)
      .mutation(({ ctx, input }) =>
        guard(() =>
          withAdmin(ctx.db, (deps) =>
            deleteWhatsAppAccount(deps, ctx.actor, input.accountId, WRITE_SIGNAL()),
          ),
        ),
      ),
  });
}

export const whatsappRouter = makeWhatsAppRouter();
