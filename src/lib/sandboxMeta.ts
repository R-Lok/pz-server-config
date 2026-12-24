import { formatKeyLabel, type CategoryMeta, type OptionSpec } from './configCore';

export const SANDBOX_LIST_SEPARATORS: Readonly<Record<string, ',' | ';'>> = {
  WorldItemRemovalList: ',',
  LootItemRemovalList: ',',
};

const ROOT_CATEGORIES: readonly CategoryMeta[] = [
  {
    id: 'population',
    label: 'Population & Zombies',
    description: 'Zombie count, distribution, and core population presets',
  },
  {
    id: 'time',
    label: 'Time & Calendar',
    description: 'Day length, start year, month, day, and starting time',
  },
  {
    id: 'world',
    label: 'World & Utilities',
    description: 'Water and power shutoff, rot speed, fire, alarms, and world cleanup',
  },
  {
    id: 'nature',
    label: 'Nature & Weather',
    description: 'Temperature, rainfall, fog, erosion, farming, and darkness',
  },
  {
    id: 'loot',
    label: 'Loot Rarity',
    description: 'Food, weapons, ammo, medical, survival gear, and loot depletion',
  },
  {
    id: 'character',
    label: 'Character & Stats',
    description: 'XP rate, starter kit, nutrition, injuries, traits, and combat feel',
  },
  {
    id: 'vehicles',
    label: 'Vehicles',
    description: 'Car spawn rate, fuel, condition, alarms, and crash damage',
  },
  {
    id: 'meta',
    label: 'Events & Meta',
    description: 'Helicopter, meta events, survivor stories, generators, and animals',
  },
  {
    id: 'other',
    label: 'Other World Settings',
    description: 'Additional or newly added top-level SandboxVars keys',
  },
];

const KNOWN_TABLE_CATEGORIES: Readonly<Record<string, { label: string; description: string }>> = {
  ZombieLore: {
    label: 'Zombie Lore',
    description: 'Speed, strength, toughness, infection transmission, mortality, and senses',
  },
  ZombieConfig: {
    label: 'Zombie Population & Behavior',
    description: 'Population multipliers, peak day, respawn timers, and rally groups',
  },
  Map: {
    label: 'In-Game Map',
    description: 'Mini-map, world map, and map exploration rules',
  },
  Basement: {
    label: 'Basements',
    description: 'Basement spawn frequency and underground generation',
  },
  MultiplierConfig: {
    label: 'XP Multipliers',
    description: 'Global and per-skill experience gain multipliers',
  },
};

const SIDEBAR_ORDER: readonly string[] = [
  'population',
  'table:ZombieLore',
  'table:ZombieConfig',
  'time',
  'world',
  'nature',
  'loot',
  'character',
  'vehicles',
  'meta',
  'table:Map',
  'table:Basement',
  'table:MultiplierConfig',
];

const EXACT_ROOT_CATEGORIES: Readonly<Record<string, string>> = {
  Zombies: 'population',
  Distribution: 'population',
  ZombieVoronoiNoise: 'population',
  ZombieMigrate: 'population',
  ZombieRespawn: 'population',

  DayLength: 'time',
  DayNightCycle: 'time',
  StartYear: 'time',
  StartMonth: 'time',
  StartDay: 'time',
  StartTime: 'time',
  TimeSinceApo: 'time',

  WaterShut: 'world',
  ElecShut: 'world',
  WaterShutModifier: 'world',
  ElecShutModifier: 'world',
  Alarm: 'world',
  LockedHouses: 'world',
  FoodRotSpeed: 'world',
  FridgeFactor: 'world',
  LootRespawn: 'world',
  SeenHoursPreventLootRespawn: 'world',
  WorldItemRemovalList: 'world',
  HoursForWorldItemRemoval: 'world',
  ItemRemovalListBlacklistToggle: 'world',
  FireSpread: 'world',
  EnablePoisoning: 'world',
  MaggotSpawn: 'world',
  LightBulbLifespan: 'world',
  BloodLevel: 'world',
  ClothingDegradation: 'world',
  DaysForRottenFoodRemoval: 'world',
  AllowExteriorGenerator: 'world',
  GeneratorTileRange: 'world',
  GeneratorVerticalPowerRange: 'world',
  AlarmDecay: 'world',
  AlarmDecayModifier: 'world',
  MaximumFireFuelHours: 'world',
  CorpseShadow: 'world',
  HoursForCorpseRemoval: 'world',
  DecayingCorpseHealthImpact: 'world',
  ZombieHealthImpact: 'world',
  BloodSplatLifespanDays: 'world',

  Temperature: 'nature',
  Rain: 'nature',
  ClimateCycle: 'nature',
  FogCycle: 'nature',
  ErosionSpeed: 'nature',
  ErosionDays: 'nature',
  Farming: 'nature',
  CompostTime: 'nature',
  NatureAbundance: 'nature',
  PlantResilience: 'nature',
  PlantAbundance: 'nature',
  EndRegen: 'nature',
  MaxFogIntensity: 'nature',
  MaxRainFxIntensity: 'nature',
  EnableSnowOnGround: 'nature',
  NightDarkness: 'nature',
  NightLength: 'nature',
  FishAbundance: 'nature',
  ClayLakeChance: 'nature',
  ClayRiverChance: 'nature',

  RollsMultiplier: 'loot',
  LootItemRemovalList: 'loot',
  RemoveStoryLoot: 'loot',
  RemoveZombieLoot: 'loot',
  ZombiePopLootEffect: 'loot',
  MaximumLooted: 'loot',
  DaysUntilMaximumLooted: 'loot',
  RuralLooted: 'loot',
  MaximumDiminishedLoot: 'loot',
  DaysUntilMaximumDiminishedLoot: 'loot',
  MaximumLootedBuildingRooms: 'loot',
  HoursForLootRespawn: 'loot',
  MaxItemsForLootRespawn: 'loot',
  ConstructionPreventsLootRespawn: 'loot',

  XpMultiplier: 'character',
  XpMultiplierAffectsPassive: 'character',
  StatsDecrease: 'character',
  StarterKit: 'character',
  Nutrition: 'character',
  BoneFracture: 'character',
  InjurySeverity: 'character',
  AllClothesUnlocked: 'character',
  EnableTaintedWaterText: 'character',
  RearVulnerability: 'character',
  AttackBlockMovements: 'character',
  MultiHitZombies: 'character',
  CharacterFreePoints: 'character',
  ConstructionBonusPoints: 'character',
  SleepAllowed: 'character',
  SleepNeeded: 'character',
  MinutesPerPage: 'character',
  MuscleStrainFactor: 'character',
  DiscomfortFactor: 'character',
  WoundInfectionFactor: 'character',
  NoBlackClothes: 'character',
  EasyClimbing: 'character',
  LevelForMediaXPCutoff: 'character',
  LevelForDismantleXPCutoff: 'character',
  KillInsideCrops: 'character',
  PlantGrowingSeasons: 'character',
  PlaceDirtAboveground: 'character',
  FarmingSpeedNew: 'character',
  FarmingAmountNew: 'character',
  LiteratureCooldown: 'character',
  NegativeTraitsPenalty: 'character',

  EnableVehicles: 'vehicles',
  ChanceHasGas: 'vehicles',
  InitialGas: 'vehicles',
  LockedCar: 'vehicles',
  TrafficJam: 'vehicles',
  PlayerDamageFromCrash: 'vehicles',
  DamageToPlayerFromHitByACar: 'vehicles',
  SirenShutoffHours: 'vehicles',
  SirenEffectsZombies: 'vehicles',
  RecentlySurvivorVehicles: 'vehicles',
  ZombieAttractionMultiplier: 'vehicles',

  Helicopter: 'meta',
  MetaEvent: 'meta',
  SleepingEvent: 'meta',
  GeneratorSpawning: 'meta',
  GeneratorFuelConsumption: 'meta',
  SurvivorHouseChance: 'meta',
  VehicleStoryChance: 'meta',
  ZoneStoryChance: 'meta',
  AnnotatedMapChance: 'meta',
  MetaKnowledge: 'meta',
  SeeNotLearntRecipe: 'meta',
  MaximumRatIndex: 'meta',
  DaysUntilMaximumRatIndex: 'meta',
};

export function resolveSandboxCategory(section: string, key: string): string {
  if (section.length > 0) {
    return `table:${section}`;
  }

  const exact = EXACT_ROOT_CATEGORIES[key];
  if (exact) {
    return exact;
  }

  if (
    key.endsWith('Loot') ||
    key.endsWith('LootNew') ||
    key.endsWith('LootFactor') ||
    key.startsWith('Loot')
  ) {
    return 'loot';
  }
  if (
    key.startsWith('Car') ||
    key.startsWith('Vehicle') ||
    key.startsWith('FuelStation')
  ) {
    return 'vehicles';
  }
  if (key.startsWith('Firearm') || key.startsWith('Xp') || key.startsWith('XP')) {
    return 'character';
  }
  if (key.startsWith('Animal') || key.startsWith('Meta')) {
    return 'meta';
  }
  if (key.startsWith('Farming') || key.startsWith('Plant') || key.startsWith('Erosion')) {
    return 'nature';
  }
  if (key.startsWith('Water') || key.startsWith('Elec')) {
    return 'world';
  }

  return 'other';
}

export function buildSandboxCategories(options: readonly OptionSpec[]): CategoryMeta[] {
  const byId = new Map<string, CategoryMeta>();

  for (const cat of ROOT_CATEGORIES) {
    byId.set(cat.id, cat);
  }

  for (const [section, meta] of Object.entries(KNOWN_TABLE_CATEGORIES)) {
    byId.set(`table:${section}`, {
      id: `table:${section}`,
      label: meta.label,
      description: meta.description,
    });
  }

  const dynamicTableIds: string[] = [];
  for (const opt of options) {
    if (!byId.has(opt.category) && opt.category.startsWith('table:')) {
      const section = opt.category.slice('table:'.length);
      const label = section
        .split('.')
        .map((part) => formatKeyLabel(part))
        .join(' / ');
      byId.set(opt.category, {
        id: opt.category,
        label,
        description: `Settings inside the ${section} table`,
      });
      dynamicTableIds.push(opt.category);
    }
  }

  const ordered: CategoryMeta[] = [];
  const added = new Set<string>();

  for (const id of SIDEBAR_ORDER) {
    const meta = byId.get(id);
    if (meta && !added.has(id)) {
      ordered.push(meta);
      added.add(id);
    }
  }

  for (const id of dynamicTableIds) {
    const meta = byId.get(id);
    if (meta && !added.has(id)) {
      ordered.push(meta);
      added.add(id);
    }
  }

  const other = byId.get('other');
  if (other && !added.has('other')) {
    ordered.push(other);
  }

  return ordered;
}
