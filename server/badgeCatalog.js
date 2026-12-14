export const BADGE_CATALOG = [
  {
    slug: 'first_scout',
    name: 'First Scout',
    criteria: 'Discover your first species in the Pokédex',
    icon: '🎯',
    metric: 'distinct_species',
    threshold: 1,
    tier: 'bronze',
    points_required: 35
  },
  {
    slug: 'wild_tracker',
    name: 'Wild Tracker',
    criteria: 'Discover 5 distinct species',
    icon: '🐾',
    metric: 'distinct_species',
    threshold: 5,
    tier: 'bronze',
    points_required: 100
  },
  {
    slug: 'dex_explorer',
    name: 'Dex Explorer',
    criteria: 'Discover 15 distinct species',
    icon: '🧭',
    metric: 'distinct_species',
    threshold: 15,
    tier: 'silver',
    points_required: 300
  },
  {
    slug: 'biodiversity_master',
    name: 'Bio Master',
    criteria: 'Discover 35 distinct species',
    icon: '👑',
    metric: 'distinct_species',
    threshold: 35,
    tier: 'gold',
    points_required: 700
  },
  {
    slug: 'class_collector',
    name: 'Class Collector',
    criteria: 'Capture animals across all 5 classes',
    icon: '🌈',
    metric: 'distinct_categories',
    threshold: 5,
    tier: 'gold',
    points_required: 250
  },
  {
    slug: 'rare_finder',
    name: 'Rare Finder',
    criteria: 'Discover a Rare or Exotic species',
    icon: '💎',
    metric: 'rare_or_exotic_species',
    threshold: 1,
    tier: 'silver',
    points_required: 75
  },
  {
    slug: 'kind_samaritan',
    name: 'Kind Samaritan',
    criteria: 'Post your first community aid request',
    icon: '🤝',
    metric: 'listings_created',
    threshold: 1,
    tier: 'bronze',
    points_required: 40
  },
  {
    slug: 'community_beacon',
    name: 'Beacon',
    criteria: 'Post 10 community aid listings',
    icon: '📣',
    metric: 'listings_created',
    threshold: 10,
    tier: 'silver',
    points_required: 400
  },
  {
    slug: 'guardian_angel',
    name: 'Guardian Angel',
    criteria: 'Verify and complete 1 animal care deed',
    icon: '🛡️',
    metric: 'deeds_resolved',
    threshold: 1,
    tier: 'bronze',
    points_required: 100
  },
  {
    slug: 'street_hero',
    name: 'Street Hero',
    criteria: 'Complete 5 verified animal care deeds',
    icon: '🦸',
    metric: 'deeds_resolved',
    threshold: 5,
    tier: 'silver',
    points_required: 500
  },
  {
    slug: 'sanctuary_champion',
    name: 'Sanctuary Champ',
    criteria: 'Complete 15 verified animal care deeds',
    icon: '🏆',
    metric: 'deeds_resolved',
    threshold: 15,
    tier: 'gold',
    points_required: 1500
  },
  {
    slug: 'emergency_responder',
    name: 'Rescue Medic',
    criteria: 'Complete 3 emergency rescue deeds',
    icon: '🚑',
    metric: 'rescues_resolved',
    threshold: 3,
    tier: 'gold',
    points_required: 600
  },
  {
    slug: 'helpful_voice',
    name: 'Helpful Voice',
    criteria: 'Coordinate with 5 community replies',
    icon: '💬',
    metric: 'comments_posted',
    threshold: 5,
    tier: 'bronze',
    points_required: 25
  },
  {
    slug: 'three_day_spark',
    name: '3-Day Spark',
    criteria: 'Maintain a 3-day care streak',
    icon: '🔥',
    metric: 'longest_streak',
    threshold: 3,
    tier: 'bronze',
    points_required: 45
  },
  {
    slug: 'weekly_guardian',
    name: 'Week Guardian',
    criteria: 'Maintain a 7-day care streak',
    icon: '⚡',
    metric: 'longest_streak',
    threshold: 7,
    tier: 'silver',
    points_required: 190
  },
  {
    slug: 'paw_legend',
    name: 'Paw Legend',
    criteria: 'Reach 1,500 total PawPoints',
    icon: '⭐',
    metric: 'paw_points',
    threshold: 1500,
    tier: 'legend',
    points_required: 1500
  }
];
