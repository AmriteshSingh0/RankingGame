import assert from "node:assert/strict";
import { and, eq, sql } from "drizzle-orm";
import { db, pool } from "../db/index.js";
import {
    categories,
    listItemAliases,
    listItems,
    lists,
} from "../db/schema/index.js";

function getPgErrorCode(err: unknown): string | undefined {
    if (!err || typeof err !== "object") return undefined;
    const e = err as { code?: string; cause?: { code?: string } };
    return e.cause?.code ?? e.code;
}

async function run() {
    console.log("1. Testing Neon PostgreSQL connection...");
    await db.execute(sql`SELECT 1`);
    console.log("   Connection OK.");

    console.log("2. Checking composite index idx_list_items_search...");
    const indexCheck = await db.execute(sql`
    SELECT indexname
    FROM pg_indexes
    WHERE tablename = 'list_items' AND indexname = 'idx_list_items_search'
  `);
    assert.equal(
        indexCheck.rows.length,
        1,
        "Expected idx_list_items_search index to exist"
    );
    console.log("   Index idx_list_items_search verified.");

    console.log("3. Inserting sample categories, lists, items, and aliases...");
    await db
        .insert(categories)
        .values([
            {
                name: "Sports Cars",
                slug: "sports-cars",
                description: "High-performance sports and supercars",
            },
            {
                name: "Video Games",
                slug: "video-games",
                description: "Top ranked video games across genres",
            },
        ])
        .onConflictDoNothing({ target: categories.slug });

    const [sportsCategory] = await db
        .select()
        .from(categories)
        .where(eq(categories.slug, "sports-cars"));
    const [gamesCategory] = await db
        .select()
        .from(categories)
        .where(eq(categories.slug, "video-games"));

    assert.ok(sportsCategory, "Sports Cars category should exist");
    assert.ok(gamesCategory, "Video Games category should exist");

    await db
        .insert(lists)
        .values([
            {
                categoryId: sportsCategory.id,
                title: "Top 100 Sports Cars",
                slug: "top-100-sports-cars",
                type: "predefined",
                canonicalKey: "predefined:top-100-sports-cars",
                status: "ready",
            },
            {
                categoryId: gamesCategory.id,
                title: "Top 100 Open World Games",
                slug: "top-100-open-world-games",
                type: "predefined",
                canonicalKey: "predefined:top-100-open-world-games",
                status: "ready",
            },
        ])
        .onConflictDoNothing({ target: lists.slug });

    const [gamesList] = await db
        .select()
        .from(lists)
        .where(eq(lists.slug, "top-100-open-world-games"));
    assert.ok(gamesList, "Open World Games list should exist");

    await db
        .insert(listItems)
        .values([
            {
                listId: gamesList.id,
                name: "GTA V",
                normalizedName: "gta v",
                rank: 1,
            },
            {
                listId: gamesList.id,
                name: "Red Dead Redemption 2",
                normalizedName: "red dead redemption 2",
                rank: 2,
            },
            {
                listId: gamesList.id,
                name: "The Witcher 3",
                normalizedName: "the witcher 3",
                rank: 3,
            },
        ])
        .onConflictDoNothing();

    const [gtaItem] = await db
        .select()
        .from(listItems)
        .where(
            and(
                eq(listItems.listId, gamesList.id),
                eq(listItems.normalizedName, "gta v")
            )
        );
    assert.ok(gtaItem, "GTA V item should exist");

    await db
        .insert(listItemAliases)
        .values({
            listItemId: gtaItem.id,
            alias: "GTA 5",
            normalizedAlias: "gta 5",
        })
        .onConflictDoNothing();

    console.log("4. Testing exact rank lookup...");
    const [exactMatch] = await db
        .select({
            name: listItems.name,
            rank: listItems.rank,
            listId: listItems.listId,
        })
        .from(listItems)
        .where(
            and(
                eq(listItems.listId, gamesList.id),
                eq(listItems.normalizedName, "gta v")
            )
        );
    assert.deepEqual(exactMatch, {
        name: "GTA V",
        rank: 1,
        listId: gamesList.id,
    });
    console.log("   Exact lookup OK:", exactMatch);

    console.log("5. Testing alias lookup...");
    const [aliasMatch] = await db
        .select({
            name: listItems.name,
            rank: listItems.rank,
            listId: listItems.listId,
        })
        .from(listItemAliases)
        .innerJoin(listItems, eq(listItemAliases.listItemId, listItems.id))
        .where(
            and(
                eq(listItems.listId, gamesList.id),
                eq(listItemAliases.normalizedAlias, "gta 5")
            )
        );
    assert.deepEqual(aliasMatch, {
        name: "GTA V",
        rank: 1,
        listId: gamesList.id,
    });
    console.log("   Alias lookup OK:", aliasMatch);

    console.log("6. Verifying UNIQUE constraints reject duplicates...");
    let duplicateRankRejected = false;
    try {
        await db.insert(listItems).values({
            listId: gamesList.id,
            name: "Duplicate Rank Game",
            normalizedName: "duplicate rank game",
            rank: 1,
        });
    } catch (err) {
        if (getPgErrorCode(err) === "23505") {
            duplicateRankRejected = true;
        } else {
            throw err;
        }
    }
    assert.equal(duplicateRankRejected, true, "Duplicate rank must be rejected");

    let duplicateNameRejected = false;
    try {
        await db.insert(listItems).values({
            listId: gamesList.id,
            name: "GTA V",
            normalizedName: "gta v",
            rank: 99,
        });
    } catch (err) {
        if (getPgErrorCode(err) === "23505") {
            duplicateNameRejected = true;
        } else {
            throw err;
        }
    }
    assert.equal(
        duplicateNameRejected,
        true,
        "Duplicate normalized_name must be rejected"
    );
    console.log("   Unique constraints verified (23505).");

    console.log("\nMilestone 1 verification PASSED!");
}

run()
    .catch((err) => {
        console.error("Milestone 1 verification FAILED:", err);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });