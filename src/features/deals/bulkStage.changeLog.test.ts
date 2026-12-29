import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { changeLogs } from "@/db/schema";
import { withTestDb } from "@/db/testing";
import { seedPipelineWithStages, seedUser } from "@/db/testing/factories";
import { bulkUpdateStage } from "./bulkActions";
import { createDeal } from "./dealActions";
import { adminSession, createSession, seedSettings } from "./dealMove.test-helpers";

const signal = (): AbortSignal => new AbortController().signal;

describe("bulkUpdateStage change log", () => {
  it("records each deal that changes stage, and only those", async () => {
    await withTestDb(async (db) => {
      await seedSettings(db);
      const u = await seedUser(db);
      const p = await seedPipelineWithStages(db, ["A", "B"]);
      const [a, b] = p.stages;
      if (a === undefined || b === undefined) throw new Error("stages");
      const make = async (stageId: string, title: string) => {
        const r = await createDeal(
          db,
          createSession(u.id),
          { title, pipelineId: p.pipeline.id, stageId },
          signal(),
        );
        if (!r.ok) throw new Error(r.error.message);
        return r.value.id;
      };
      const moving = await make(a.id, "moves");
      const already = await make(b.id, "already there");

      await bulkUpdateStage(
        db,
        adminSession(u.id),
        { dealIds: [moving, already], toStageId: b.id },
        signal(),
      );

      const rows = await db.select().from(changeLogs).where(eq(changeLogs.field, "stageId"));
      expect(rows.map((r) => [r.entityId, r.oldValue, r.newValue, r.actorId])).toEqual([
        [moving, a.id, b.id, u.id],
      ]);
    });
  });
});
