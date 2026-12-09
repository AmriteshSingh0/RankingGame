import { and, asc, eq, ilike, or } from "drizzle-orm";
import { db } from "../../db/index.js";
import { listItemAliases, listItems, lists } from "../../db/schema/index.js";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../../utils/errors.js";
import { escapeLikePattern, normalizeName } from "../../utils/normalize.js";

export type ExactSearchResult =
  | {
      found: true;
      matchType: "exact" | "alias";
      item: string;
      rank: number;
      listId: number;
    }
  | {
      found: false;
      ambiguous: boolean;
      candidates: Array<{ name: string }>;
      listId: number;
    };

export async function searchItemRank(
  listId: number,
  rawQuery: string
): Promise<ExactSearchResult> {
  const [listRow] = await db
    .select({ id: lists.id, status: lists.status })
    .from(lists)
    .where(eq(lists.id, listId));

  if (!listRow) {
    throw new NotFoundError(`List ${listId} not found`);
  }

  if (listRow.status !== "ready") {
    throw new ConflictError(
      `List ${listId} is currently "${listRow.status}" and cannot be searched`
    );
  }

  const normalizedQuery = normalizeName(rawQuery);
  if (!normalizedQuery) {
    throw new BadRequestError("Search query cannot be empty after normalization");
  }

  // Step 1: Exact normalized_name lookup using composite index (list_id, normalized_name).
  const [exactMatch] = await db
    .select({
      name: listItems.name,
      rank: listItems.rank,
    })
    .from(listItems)
    .where(
      and(
        eq(listItems.listId, listId),
        eq(listItems.normalizedName, normalizedQuery)
      )
    );

  if (exactMatch) {
    return {
      found: true,
      matchType: "exact",
      item: exactMatch.name,
      rank: exactMatch.rank,
      listId,
    };
  }

  // Step 2: Exact alias lookup via list_item_aliases.
  const aliasMatches = await db
    .select({
      id: listItems.id,
      name: listItems.name,
      rank: listItems.rank,
    })
    .from(listItemAliases)
    .innerJoin(listItems, eq(listItemAliases.listItemId, listItems.id))
    .where(
      and(
        eq(listItems.listId, listId),
        eq(listItemAliases.normalizedAlias, normalizedQuery)
      )
    );

  if (aliasMatches.length === 1) {
    const match = aliasMatches[0]!;
    return {
      found: true,
      matchType: "alias",
      item: match.name,
      rank: match.rank,
      listId,
    };
  }

  if (aliasMatches.length > 1) {
    return {
      found: false,
      ambiguous: true,
      candidates: aliasMatches.map((m) => ({ name: m.name })),
      listId,
    };
  }

  // Step 3: Return clarification candidates for partial matches without guessing a rank.
  const pattern = `%${escapeLikePattern(normalizedQuery)}%`;
  const partialRows = await db
    .selectDistinct({
      id: listItems.id,
      name: listItems.name,
      rank: listItems.rank,
    })
    .from(listItems)
    .leftJoin(listItemAliases, eq(listItemAliases.listItemId, listItems.id))
    .where(
      and(
        eq(listItems.listId, listId),
        or(
          ilike(listItems.normalizedName, pattern),
          ilike(listItemAliases.normalizedAlias, pattern)
        )
      )
    )
    .orderBy(asc(listItems.rank))
    .limit(5);

  return {
    found: false,
    ambiguous: partialRows.length > 0,
    candidates: partialRows.map((row) => ({ name: row.name })),
    listId,
  };
}
