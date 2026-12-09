import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "../../db/index.js";
import { categories, lists } from "../../db/schema/index.js";
import { NotFoundError } from "../../utils/errors.js";

export async function getAllCategories() {
  const rows = await db
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      description: categories.description,
      createdAt: categories.createdAt,
      listCount: sql<number>`COUNT(${lists.id}) FILTER (WHERE ${lists.status} = 'ready')::int`,
    })
    .from(categories)
    .leftJoin(lists, eq(lists.categoryId, categories.id))
    .groupBy(categories.id)
    .orderBy(asc(categories.name));

  return rows;
}

export async function getCategoryListsBySlug(slug: string) {
  const [category] = await db
    .select()
    .from(categories)
    .where(eq(categories.slug, slug));

  if (!category) {
    throw new NotFoundError(`Category "${slug}" not found`);
  }

  const categoryLists = await db
    .select({
      id: lists.id,
      categoryId: lists.categoryId,
      title: lists.title,
      slug: lists.slug,
      type: lists.type,
      status: lists.status,
      createdAt: lists.createdAt,
    })
    .from(lists)
    .where(and(eq(lists.categoryId, category.id), eq(lists.status, "ready")))
    .orderBy(asc(lists.title));

  return {
    category,
    lists: categoryLists,
  };
}
