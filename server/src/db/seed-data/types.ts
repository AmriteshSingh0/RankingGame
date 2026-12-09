export interface SeedListItemInput {
  rank: number;
  name: string;
  aliases?: string[];
}

export interface SeedCategoryInput {
  name: string;
  slug: string;
  description: string;
}

export interface SeedPredefinedListInput {
  categorySlug: string;
  title: string;
  slug: string;
  items: SeedListItemInput[];
}
