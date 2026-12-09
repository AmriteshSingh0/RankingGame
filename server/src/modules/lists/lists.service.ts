import { asc, count, desc, eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { categories, listItems, lists } from "../../db/schema/index.js";
import { ConflictError, NotFoundError } from "../../utils/errors.js";

export async function getAllReadyLists() {
  const rows = await db
    .select({
      id: lists.id,
      categoryId: lists.categoryId,
      categoryName: categories.name,
      categorySlug: categories.slug,
      title: lists.title,
      slug: lists.slug,
      type: lists.type,
      status: lists.status,
      generationPrompt: lists.generationPrompt,
      createdAt: lists.createdAt,
    })
    .from(lists)
    .innerJoin(categories, eq(lists.categoryId, categories.id))
    .where(eq(lists.status, "ready"))
    .orderBy(desc(lists.createdAt), asc(lists.title));

  return rows;
}

export async function getListDetails(listId: number) {
  const [row] = await db
    .select({
      id: lists.id,
      categoryId: lists.categoryId,
      categoryName: categories.name,
      categorySlug: categories.slug,
      title: lists.title,
      slug: lists.slug,
      type: lists.type,
      status: lists.status,
      generationPrompt: lists.generationPrompt,
      createdAt: lists.createdAt,
    })
    .from(lists)
    .innerJoin(categories, eq(lists.categoryId, categories.id))
    .where(eq(lists.id, listId));

  if (!row) {
    throw new NotFoundError(`List ${listId} not found`);
  }

  const [itemCountRow] = await db
    .select({ total: count() })
    .from(listItems)
    .where(eq(listItems.listId, listId));

  return {
    ...row,
    itemCount: Number(itemCountRow?.total ?? 0),
  };
}

export async function getListItems(
  listId: number,
  options?: { limit?: number; offset?: number }
) {
  const [listRow] = await db
    .select({
      id: lists.id,
      title: lists.title,
      status: lists.status,
    })
    .from(lists)
    .where(eq(lists.id, listId));

  if (!listRow) {
    throw new NotFoundError(`List ${listId} not found`);
  }

  if (listRow.status !== "ready") {
    throw new ConflictError(
      `List ${listId} is currently "${listRow.status}" and items are not available`
    );
  }

  const limit = options?.limit ?? 100;
  const offset = options?.offset ?? 0;

  const items = await db
    .select({
      id: listItems.id,
      listId: listItems.listId,
      name: listItems.name,
      rank: listItems.rank,
    })
    .from(listItems)
    .where(eq(listItems.listId, listId))
    .orderBy(asc(listItems.rank))
    .limit(limit)
    .offset(offset);

  return {
    listId: listRow.id,
    title: listRow.title,
    items,
  };
}
