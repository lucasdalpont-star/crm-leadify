import { eq, sql } from "drizzle-orm";
import type { CustomFieldType } from "@/constants/customFieldTypes";
import type { Db } from "@/db/client";
import { customFieldDefs, deals, leads, organizations, persons } from "@/db/schema";
import { invalidateDefsCache } from "@/features/custom-fields/defsRepo";
import type { CustomFieldDef } from "@/types/customFields";
import { formatCnpj } from "./registryText";

const TABLES = { deal: deals, lead: leads, organization: organizations, person: persons } as const;

function asCnpj(value: unknown): string | undefined {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) return undefined;
  const digits = String(value);
  return digits.length > 14 ? undefined : formatCnpj(digits);
}

async function numberToCnpj(db: Db, def: CustomFieldDef): Promise<void> {
  if (def.targetEntity === "activity") return;
  const table = TABLES[def.targetEntity];
  await db.transaction(async (tx) => {
    const rows = await tx
      .select({ id: table.id, value: sql<unknown>`${table.customFields} -> ${def.key}::text` })
      .from(table)
      .where(sql`jsonb_typeof(${table.customFields} -> ${def.key}::text) = 'number'`)
      .for("update");
    const converted = rows.map((row) => ({ id: row.id, text: asCnpj(row.value) }));
    if (converted.some((row) => row.text === undefined)) return;
    for (const { id, text } of converted) {
      const patch = JSON.stringify({ [def.key]: text });
      await tx
        .update(table)
        .set({ customFields: sql`${table.customFields} || ${patch}::jsonb` })
        .where(eq(table.id, id));
    }
    await tx.update(customFieldDefs).set({ type: "text" }).where(eq(customFieldDefs.id, def.id));
  });
}

export async function upgradeRegistryDef(
  db: Db,
  def: CustomFieldDef,
  wanted: { field: string; type: CustomFieldType },
): Promise<void> {
  if (wanted.field === "cnpj" && def.type === "numeric") {
    await numberToCnpj(db, def);
  } else if (wanted.type === "large_text" && def.type === "text") {
    await db
      .update(customFieldDefs)
      .set({ type: "large_text" })
      .where(eq(customFieldDefs.id, def.id));
  } else {
    return;
  }
  invalidateDefsCache(db);
}
