import type { PgBoss } from "pg-boss";
import { expect, it, vi } from "vitest";
import { PGBOSS_QUEUE_TELEPHONY_SYNC } from "@/constants/jobNames";
import { registerTelephonySyncJob } from "./job";

it("schedules one exclusive sync every two minutes and runs one right away", async () => {
  const boss = { createQueue: vi.fn(), work: vi.fn(), schedule: vi.fn(), send: vi.fn() };
  await registerTelephonySyncJob(boss as unknown as PgBoss);
  expect(boss.createQueue).toHaveBeenCalledWith(PGBOSS_QUEUE_TELEPHONY_SYNC, {
    policy: "exclusive",
  });
  expect(boss.work).toHaveBeenCalledWith(PGBOSS_QUEUE_TELEPHONY_SYNC, expect.any(Function));
  expect(boss.schedule).toHaveBeenCalledWith(PGBOSS_QUEUE_TELEPHONY_SYNC, "*/2 * * * *");
  expect(boss.send).toHaveBeenCalledWith(PGBOSS_QUEUE_TELEPHONY_SYNC, {});
});
