export type TopicDomain =
  | "film_tv"
  | "video_games"
  | "products_vehicles"
  | "sports"
  | "places_architecture"
  | "general";

export interface RepairStrategy {
  name: string;
  angleInstruction: string;
}

export interface RepairRequestPlan {
  missingCount: number;
  requestCount: number;
  maxTokens: number;
}

const DOMAIN_KEYWORDS: Array<{ domain: TopicDomain; patterns: RegExp[] }> = [
  {
    domain: "film_tv",
    patterns: [
      /\b(movie|movies|film|films|cinema|bollywood|hollywood|tollywood|anime|tv|series|show|shows|documentar|sitcom|kdrama)\b/i,
    ],
  },
  {
    domain: "video_games",
    patterns: [
      /\b(game|games|gaming|rpg|mmorpg|fps|shooter|platformer|console|nintendo|playstation|xbox|pc games|esports)\b/i,
    ],
  },
  {
    domain: "products_vehicles",
    patterns: [
      /\b(car|cars|supercar|hypercar|suv|motorcycle|bike|watch|watches|timepiece|laptop|phone|smartphone|headphone|camera|brand|brands|clothing|sneaker|shoe|perfume)\b/i,
    ],
  },
  {
    domain: "sports",
    patterns: [
      /\b(football|soccer|basketball|nba|nfl|cricket|tennis|baseball|hockey|athlete|players|boxer|ufc|mma|f1|driver|golfer)\b/i,
    ],
  },
  {
    domain: "places_architecture",
    patterns: [
      /\b(building|buildings|skyscraper|tower|landmark|city|cities|country|countries|island|mountain|museum|university|restaurant|hotel)\b/i,
    ],
  },
];

const STRATEGIES_BY_DOMAIN: Record<TopicDomain, readonly RepairStrategy[]> = {
  film_tv: [
    {
      name: "classic-era",
      angleInstruction:
        "Focus on classic and golden-age entries from earlier decades (1950s–1989) that remain widely celebrated.",
    },
    {
      name: "1990-2009-era",
      angleInstruction:
        "Focus on notable releases from 1990 through 2009 across drama, comedy, action, thriller, and romance.",
    },
    {
      name: "2010-present-era",
      angleInstruction:
        "Focus on acclaimed and commercially successful releases from 2010 to the present day.",
    },
    {
      name: "acclaimed-and-genre-gems",
      angleInstruction:
        "Focus on critically acclaimed works, cult classics, thrillers, biopics, and ensemble dramas often overlooked in mainstream top-20 lists.",
    },
    {
      name: "deep-cuts-pivot",
      angleInstruction:
        "Pivot to deeper-cut respected entries, sleeper hits, and diverse sub-genres that clearly fit ranks #60–#100.",
    },
  ],
  video_games: [
    {
      name: "retro-classics",
      angleInstruction:
        "Focus on foundational 1980s, 1990s, and early-2000s classics across console, arcade, and PC.",
    },
    {
      name: "modern-aaa",
      angleInstruction:
        "Focus on major critically acclaimed releases from 2010 to the present across PC and modern consoles.",
    },
    {
      name: "indie-and-cult",
      angleInstruction:
        "Focus on standout indie titles, cult favorites, and acclaimed mid-budget games.",
    },
    {
      name: "niche-genres",
      angleInstruction:
        "Focus on strategy, simulation, puzzle, RPG, co-op, and handheld standouts.",
    },
    {
      name: "deep-cuts-pivot",
      angleInstruction:
        "Pivot to lesser-mentioned but highly rated titles across different platforms and eras that fit ranks #60–#100.",
    },
  ],
  products_vehicles: [
    {
      name: "flagship-icons",
      angleInstruction:
        "Focus on flagship, limited-run, and benchmark models or makers not yet listed.",
    },
    {
      name: "heritage-vintage",
      angleInstruction:
        "Focus on heritage, vintage, and historically significant models or editions.",
    },
    {
      name: "enthusiast-specialist",
      angleInstruction:
        "Focus on enthusiast favorites, track/pro-grade editions, and independent or boutique makers.",
    },
    {
      name: "modern-innovations",
      angleInstruction:
        "Focus on recent releases, modern redesigns, and notable regional/international entries.",
    },
    {
      name: "deep-cuts-pivot",
      angleInstruction:
        "Pivot to lesser-known specialist models and distinct product lines that belong in ranks #60–#100.",
    },
  ],
  sports: [
    {
      name: "historical-legends",
      angleInstruction:
        "Focus on pre-2000s legends, pioneers, and Hall of Fame icons.",
    },
    {
      name: "2000s-2010s-stars",
      angleInstruction:
        "Focus on standout stars and champions from the 2000s and 2010s.",
    },
    {
      name: "modern-era-stars",
      angleInstruction:
        "Focus on current-era elite performers and recent breakout stars.",
    },
    {
      name: "specialists-and-positions",
      angleInstruction:
        "Focus on underrated specialists, defensive/support greats, and record holders across different positions or eras.",
    },
    {
      name: "deep-cuts-pivot",
      angleInstruction:
        "Pivot to respected veterans, international standouts, and multi-time award nominees fitting ranks #60–#100.",
    },
  ],
  places_architecture: [
    {
      name: "asia-middle-east",
      angleInstruction:
        "Focus on qualifying entries located across Asia and the Middle East.",
    },
    {
      name: "americas",
      angleInstruction:
        "Focus on qualifying entries located across North and South America.",
    },
    {
      name: "europe-africa-oceania",
      angleInstruction:
        "Focus on qualifying entries located across Europe, Africa, and Oceania.",
    },
    {
      name: "recent-and-historic",
      angleInstruction:
        "Focus on newly completed, historic, or lesser-cited qualifying entries.",
    },
    {
      name: "deep-cuts-pivot",
      angleInstruction:
        "Pivot to notable secondary cities/regions and overlooked qualifying entries fitting ranks #60–#100.",
    },
  ],
  general: [
    {
      name: "foundational-classics",
      angleInstruction:
        "Focus on foundational, historic, or classic entries from earlier eras.",
    },
    {
      name: "modern-standouts",
      angleInstruction:
        "Focus on modern and contemporary entries that gained wide recognition.",
    },
    {
      name: "critical-and-specialist",
      angleInstruction:
        "Focus on critically praised, specialist, or niche entries within the topic.",
    },
    {
      name: "global-and-diverse",
      angleInstruction:
        "Focus on notable entries across different regions, sub-categories, or styles.",
    },
    {
      name: "deep-cuts-pivot",
      angleInstruction:
        "Pivot to deeper-cut, underrated, yet genuinely qualifying entries fitting ranks #60–#100.",
    },
  ],
};

export function detectTopicDomain(
  prompt: string,
  category?: string
): TopicDomain {
  const combined = `${prompt} ${category ?? ""}`;
  for (const entry of DOMAIN_KEYWORDS) {
    if (entry.patterns.some((pattern) => pattern.test(combined))) {
      return entry.domain;
    }
  }
  return "general";
}

/**
 * Selects a diversified discovery strategy for the current repair attempt.
 * When stuck (consecutive low-yield passes), jumps to the deep-cuts pivot strategy.
 */
export function selectRepairStrategy(params: {
  domain: TopicDomain;
  repairAttempt: number;
  isStuck: boolean;
}): RepairStrategy {
  const strategies = STRATEGIES_BY_DOMAIN[params.domain];
  if (params.isStuck) {
    return strategies[strategies.length - 1]!;
  }
  const regularPool = strategies.slice(0, -1);
  return regularPool[(params.repairAttempt - 1) % regularPool.length]!;
}

/**
 * Adaptive sizing based on remaining missing count:
 * - Missing 10 -> ~15
 * - Missing 30 -> ~38-40
 * - Missing 50 -> ~60-63
 */
export function computeRepairRequestPlan(
  missingCount: number,
  maxPerCall: number = 65
): RepairRequestPlan {
  const buffer = Math.min(15, Math.max(5, Math.ceil(missingCount * 0.25)));
  const requestCount = Math.min(missingCount + buffer, maxPerCall);
  const maxTokens = Math.min(4096, Math.max(1024, requestCount * 45 + 256));

  return {
    missingCount,
    requestCount,
    maxTokens,
  };
}
