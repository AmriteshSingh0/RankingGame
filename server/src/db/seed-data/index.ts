import { FOOTBALL_PLAYERS_ITEMS } from "./football-players.js";
import { OPEN_WORLD_GAMES_ITEMS } from "./open-world-games.js";
import { SPORTS_CARS_ITEMS } from "./sports-cars.js";
import { TALLEST_BUILDINGS_ITEMS } from "./tallest-buildings.js";
import type { SeedCategoryInput, SeedPredefinedListInput } from "./types.js";

export const SEED_CATEGORIES: SeedCategoryInput[] = [
  {
    name: "Sports Cars",
    slug: "sports-cars",
    description: "High-performance sports cars, supercars, and hypercars.",
  },
  {
    name: "Buildings",
    slug: "buildings",
    description: "Record-breaking skyscrapers and iconic architecture.",
  },
  {
    name: "Video Games",
    slug: "video-games",
    description: "Top-ranked video games across genres and eras.",
  },
  {
    name: "Football",
    slug: "football",
    description: "Legendary footballers, clubs, and world football rankings.",
  },
  {
    name: "Gaming Laptops",
    slug: "gaming-laptops",
    description: "Portable high-performance gaming machines.",
  },
  {
    name: "Luxury Watches",
    slug: "luxury-watches",
    description: "Iconic timepieces and haute horlogerie.",
  },
  {
    name: "Custom",
    slug: "custom",
    description: "AI-generated custom Top 100 rankings.",
  },
];

export const SEED_PREDEFINED_LISTS: SeedPredefinedListInput[] = [
  {
    categorySlug: "sports-cars",
    title: "Top 100 Sports Cars",
    slug: "top-100-sports-cars",
    items: SPORTS_CARS_ITEMS,
  },
  {
    categorySlug: "buildings",
    title: "Top 100 Tallest Buildings",
    slug: "top-100-tallest-buildings",
    items: TALLEST_BUILDINGS_ITEMS,
  },
  {
    categorySlug: "video-games",
    title: "Top 100 Open World Games",
    slug: "top-100-open-world-games",
    items: OPEN_WORLD_GAMES_ITEMS,
  },
  {
    categorySlug: "football",
    title: "Top 100 Football Players",
    slug: "top-100-football-players",
    items: FOOTBALL_PLAYERS_ITEMS,
  },
];
