import assert from "node:assert/strict";
import { count, eq, sql } from "drizzle-orm";
import { db, pool } from "./index.js";
import {
  categories,
  listItemAliases,
  listItems,
  lists,
} from "./schema/index.js";
import {
  SEED_CATEGORIES,
  SEED_PREDEFINED_LISTS,
} from "./seed-data/index.js";
import type { SeedPredefinedListInput } from "./seed-data/types.js";
import { normalizeName } from "../utils/normalize.js";

function assertValidSeedList(listInput: SeedPredefinedListInput): void {
  assert.equal(
    listInput.items.length,
    100,
    `${listInput.slug} must contain exactly 100 items (got ${listInput.items.length})`
  );

  const seenRanks = new Set<number>();
  const seenNames = new Set<string>();

  for (let i = 0; i < listInput.items.length; i++) {
    const item = listInput.items[i]!;
    assert.equal(
      item.rank,
      i + 1,
      `${listInput.slug}: expected rank ${i + 1}, got ${item.rank}`
    );
    assert.ok(!seenRanks.has(item.rank), `${listInput.slug}: duplicate rank ${item.rank}`);
    seenRanks.add(item.rank);

    const normalized = normalizeName(item.name);
    assert.ok(normalized.length > 0, `${listInput.slug}: empty normalized name`);
    assert.ok(
      !seenNames.has(normalized),
      `${listInput.slug}: duplicate normalized item "${normalized}"`
    );
    seenNames.add(normalized);
  }
}

async function seed() {
  console.log("Validating predefined Top 100 seed datasets...");
  for (const listInput of SEED_PREDEFINED_LISTS) {
    assertValidSeedList(listInput);
  }
  console.log("All seed datasets validated (100 unique consecutive items each).");

  console.log("Seeding categories...");
  for (const cat of SEED_CATEGORIES) {
    await db
      .insert(categories)
      .values(cat)
      .onConflictDoUpdate({
        target: categories.slug,
        set: {
          name: cat.name,
          description: cat.description,
        },
      });
  }

  const allCategories = await db.select().from(categories);
  const categoryIdBySlug = new Map(allCategories.map((c) => [c.slug, c.id]));

  for (const listInput of SEED_PREDEFINED_LISTS) {
    const categoryId = categoryIdBySlug.get(listInput.categorySlug);
    assert.ok(categoryId, `Missing category for slug: ${listInput.categorySlug}`);

    await db.transaction(async (tx) => {
      await tx
        .insert(lists)
        .values({
          categoryId,
          title: listInput.title,
          slug: listInput.slug,
          type: "predefined",
          canonicalKey: `predefined:${listInput.slug}`,
          status: "ready",
        })
        .onConflictDoUpdate({
          target: lists.slug,
          set: {
            categoryId,
            title: listInput.title,
            status: "ready",
          },
        });

      const [listRow] = await tx
        .select()
        .from(lists)
        .where(eq(lists.slug, listInput.slug));
      assert.ok(listRow, `Failed to load list ${listInput.slug}`);

      const [existingCountRow] = await tx
        .select({ total: count() })
        .from(listItems)
        .where(eq(listItems.listId, listRow.id));

      const existingCount = Number(existingCountRow?.total ?? 0);

      if (existingCount === 100) {
        console.log(`List "${listInput.title}" already has 100 items, skipping item insert.`);
        return;
      }

      if (existingCount > 0) {
        // Clean up partial sample rows (e.g. from Milestone 1 verification) before inserting all 100.
        await tx.delete(listItems).where(eq(listItems.listId, listRow.id));
      }

      const insertedItems = await tx
        .insert(listItems)
        .values(
          listInput.items.map((item) => ({
            listId: listRow.id,
            name: item.name,
            normalizedName: normalizeName(item.name),
            rank: item.rank,
          }))
        )
        .returning({
          id: listItems.id,
          rank: listItems.rank,
        });

      const itemIdByRank = new Map(insertedItems.map((row) => [row.rank, row.id]));
      const aliasRows: Array<{
        listItemId: number;
        alias: string;
        normalizedAlias: string;
      }> = [];

      for (const item of listInput.items) {
        if (!item.aliases?.length) continue;
        const listItemId = itemIdByRank.get(item.rank);
        if (!listItemId) continue;

        const seenAliases = new Set<string>();
        for (const alias of item.aliases) {
          const normalizedAlias = normalizeName(alias);
          if (!normalizedAlias || seenAliases.has(normalizedAlias)) continue;
          seenAliases.add(normalizedAlias);
          aliasRows.push({
            listItemId,
            alias,
            normalizedAlias,
          });
        }
      }

      if (aliasRows.length > 0) {
        await tx
          .insert(listItemAliases)
          .values(aliasRows)
          .onConflictDoNothing();
      }

      console.log(
        `Seeded "${listInput.title}" with 100 items and ${aliasRows.length} aliases.`
      );
    });
  }

  console.log("\nVerifying database integrity for seeded lists...");
  for (const listInput of SEED_PREDEFINED_LISTS) {
    const integrity = await db.execute(sql`
      SELECT
        COUNT(*)::int AS total_items,
        COUNT(DISTINCT rank)::int AS distinct_ranks,
        MIN(rank)::int AS min_rank,
        MAX(rank)::int AS max_rank
      FROM list_items li
      INNER JOIN lists l ON l.id = li.list_id
      WHERE l.slug = ${listInput.slug}
    `);

    const row = integrity.rows[0] as
      | {
          total_items: number;
          distinct_ranks: number;
          min_rank: number;
          max_rank: number;
        }
      | undefined;

    assert.ok(row, `Integrity query returned no rows for ${listInput.slug}`);
    assert.equal(row.total_items, 100, `${listInput.slug} total_items != 100`);
    assert.equal(row.distinct_ranks, 100, `${listInput.slug} distinct_ranks != 100`);
    assert.equal(row.min_rank, 1, `${listInput.slug} min_rank != 1`);
    assert.equal(row.max_rank, 100, `${listInput.slug} max_rank != 100`);
  }

  console.log("Database seed and integrity checks PASSED!");
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
