export type CategoryId =
  | 'general'
  | 'pvp'
  | 'safehouse'
  | 'chat'
  | 'mods'
  | 'network'
  | 'backups'
  | 'anticheat'
  | 'integrations'
  | 'other';

export interface CategoryDef {
  id: CategoryId;
  label: string;
  description: string;
}

export const CATEGORIES: readonly CategoryDef[] = [
  { id: 'general', label: 'General & Access', description: 'Server identity, slots, passwords, and world rules' },
  { id: 'pvp', label: 'PvP & Combat', description: 'Player combat, safety timers, and loot rules' },
  { id: 'safehouse', label: 'Safehouses & Factions', description: 'Claiming, trespassing, respawn, and faction limits' },
  { id: 'chat', label: 'Chat & Voice', description: 'Text streams, radio, VoIP range, and moderation' },
  { id: 'mods', label: 'Mods & Map', description: 'Workshop items, mod IDs, map regions, and spawn points' },
  { id: 'network', label: 'Network & Performance', description: 'Ports, ping limits, UPnP, and server tick settings' },
  { id: 'backups', label: 'Backups & Saves', description: 'Automatic world backups and retention' },
  { id: 'anticheat', label: 'Anti-Cheat & Security', description: 'Packet checks, kick/ban actions, and action logs' },
  { id: 'integrations', label: 'RCON, Discord & Steam', description: 'Remote console, Discord relay, and Steam browser' },
  { id: 'other', label: 'Other', description: 'Additional or newly added server keys' },
] as const;

export interface EnumChoice {
  value: string;
  label: string;
}

export const PASSWORD_KEYS: ReadonlySet<string> = new Set([
  'Password',
  'RCONPassword',
  'DiscordToken',
  'CoopServerPassword',
]);

export const LIST_SEPARATORS: Readonly<Record<string, ',' | ';'>> = {
  Mods: ';',
  WorkshopItems: ';',
  ClientCommandFilter: ';',
  ClientActionLogs: ';',
  SpawnItems: ',',
  ChatStreams: ',',
};

export const GENERATABLE_KEYS: Readonly<Record<string, 'int32' | 'seed'>> = {
  ResetID: 'int32',
  ServerPlayerID: 'int32',
  Seed: 'seed',
};

export const ANTICHEAT_ACTION_CHOICES: readonly EnumChoice[] = [
  { value: '1', label: 'Ban' },
  { value: '2', label: 'Kick' },
  { value: '3', label: 'Log only' },
  { value: '4', label: 'Disabled' },
];

const EXACT_CATEGORIES: Readonly<Record<string, CategoryId>> = {
  // General & Access
  Open: 'general',
  AutoCreateUserInWhiteList: 'general',
  DropOffWhiteListAfterDeath: 'general',
  Password: 'general',
  CoopServerPassword: 'general',
  MaxPlayers: 'general',
  PauseEmpty: 'general',
  SaveWorldEveryMinutes: 'general',
  ResetID: 'general',
  ServerPlayerID: 'general',
  Seed: 'general',
  Public: 'general',
  PublicName: 'general',
  PublicDescription: 'general',
  ServerWelcomeMessage: 'general',
  DisplayUserName: 'general',
  ShowFirstAndLastName: 'general',
  HidePlayersBehindYou: 'general',
  SleepAllowed: 'general',
  SleepNeeded: 'general',
  HoursForLootRespawn: 'general',
  MaxItemsForLootRespawn: 'general',
  ConstructionPreventsLootRespawn: 'general',
  TrashDeleteAll: 'general',
  NoFire: 'general',
  NoFireSpread: 'general',
  AnnounceDeath: 'general',
  MinutesPerPage: 'general',
  HoursForCorpseRemoval: 'general',
  RemovePlayerCorpsesOnCorpseRemoval: 'general',
  ItemNumbersLimitPerContainer: 'general',
  BloodSplatLifespanDays: 'general',
  AllowNonAsciiUsername: 'general',
  BanKickGlobalSound: 'general',
  DisableRadioStaff: 'general',
  DisableRadioAdmin: 'general',
  DisableRadioGM: 'general',
  DisableRadioOverseer: 'general',
  DisableRadioModerator: 'general',
  DisableRadioInvisible: 'general',
  FastForwardMultiplier: 'general',
  PlayerBumpPlayer: 'general',
  MapRemotePlayerVisibility: 'general',
  AllowCoop: 'general',
  MaxAccountsPerUser: 'general',
  AllowDestructionBySledgehammer: 'general',
  SledgehammerOnlyInSafehouse: 'general',
  CarEngineAtSpawn: 'general',
  PlayerRespawnWithSelf: 'general',
  PlayerRespawnWithOther: 'general',
  SpawnItems: 'general',
  LoginQueueEnabled: 'general',
  LoginQueueConnectTimeout: 'general',
  PerkLogs: 'general',
  AllowTradeUI: 'general',

  // PvP & Combat
  PVP: 'pvp',
  SafetySystem: 'pvp',
  ShowSafety: 'pvp',
  SafetyToggleTimer: 'pvp',
  SafetyCooldownTimer: 'pvp',
  SafetyDisconnectDelay: 'pvp',
  PVPMeleeDamageModifier: 'pvp',
  PVPFirearmDamageModifier: 'pvp',
  PVPMeleeWhileHitReaction: 'pvp',
  KnockedDownAllowed: 'pvp',
  SneakModeHideFromOtherPlayers: 'pvp',
  MurderAtSafety: 'pvp',

  // Safehouses & Factions
  PlayerSafehouse: 'safehouse',
  AdminSafehouse: 'safehouse',
  SafehouseAllowTrepass: 'safehouse',
  SafehouseAllowFire: 'safehouse',
  SafehouseAllowLoot: 'safehouse',
  SafehouseAllowRespawn: 'safehouse',
  SafehouseDaySurvivedToClaim: 'safehouse',
  SafeHouseRemovalTime: 'safehouse',
  SafehouseAllowNonResidential: 'safehouse',
  SafehouseDisableDisguises: 'safehouse',
  DisableSafehouseWhenPlayerConnected: 'safehouse',
  Faction: 'safehouse',
  FactionDaySurvivedToCreate: 'safehouse',
  FactionPlayersRequiredForTag: 'safehouse',

  // Chat & Voice
  GlobalChat: 'chat',
  ChatStreams: 'chat',
  VoiceEnable: 'chat',
  VoiceMinDistance: 'chat',
  VoiceMaxDistance: 'chat',
  Voice3D: 'chat',
  VoiceComplexity: 'chat',
  BadWordListFile: 'chat',
  GoodWordListFile: 'chat',
  BadWordPolicy: 'chat',
  BadWordReplacement: 'chat',

  // Mods & Map
  Mods: 'mods',
  WorkshopItems: 'mods',
  Map: 'mods',
  SpawnPoint: 'mods',
  SpawnRegions: 'mods',
  DoLuaChecksum: 'mods',

  // Network & Performance
  DefaultPort: 'network',
  UDPPort: 'network',
  UPnP: 'network',
  PingLimit: 'network',
  PingFrequency: 'network',
  SpeedLimit: 'network',
  ServerBrowserAnnouncedIP: 'network',
  UseTCPForMapDownloads: 'network',
  MouseOverToSeeDisplayName: 'network',
  DenyLoginOnOverloadedServer: 'network',
  MaxPing: 'network',
  ClientCommandFilter: 'network',
  ClientActionLogs: 'network',
  SteamScoreboard: 'network',
  SteamVAC: 'network',
  CoopMasterPingTimeout: 'network',

  // Backups
  BackupsCount: 'backups',
  BackupsOnStart: 'backups',
  BackupsOnVersionChange: 'backups',
  BackupsPeriod: 'backups',

  // Anti-Cheat
  KickFastPlayers: 'anticheat',
  UsernameDisallows: 'anticheat',

  // Integrations
  RCONPort: 'integrations',
  RCONPassword: 'integrations',
  DiscordEnable: 'integrations',
  DiscordToken: 'integrations',
  DiscordChannel: 'integrations',
  DiscordChannelID: 'integrations',
  WebhookAddress: 'integrations',
};

const PREFIX_CATEGORIES: ReadonlyArray<readonly [string, CategoryId]> = [
  ['AntiCheat', 'anticheat'],
  ['Backups', 'backups'],
  ['Safehouse', 'safehouse'],
  ['SafeHouse', 'safehouse'],
  ['Faction', 'safehouse'],
  ['PVP', 'pvp'],
  ['Safety', 'pvp'],
  ['Voice', 'chat'],
  ['Chat', 'chat'],
  ['BadWord', 'chat'],
  ['Discord', 'integrations'],
  ['RCON', 'integrations'],
  ['Steam', 'integrations'],
  ['Webhook', 'integrations'],
  ['Workshop', 'mods'],
  ['Spawn', 'mods'],
  ['Ping', 'network'],
  ['UDP', 'network'],
  ['UPnP', 'network'],
];

export function resolveCategory(key: string): CategoryId {
  const exact = EXACT_CATEGORIES[key];
  if (exact) {
    return exact;
  }
  for (const [prefix, category] of PREFIX_CATEGORIES) {
    if (key.startsWith(prefix)) {
      return category;
    }
  }
  return 'other';
}

export function resolveKnownChoices(key: string, defaultValue: string): EnumChoice[] | undefined {
  if (
    key.startsWith('AntiCheat') &&
    !key.includes('ThresholdMultiplier') &&
    (defaultValue === '1' || defaultValue === '2' || defaultValue === '3' || defaultValue === '4')
  ) {
    return ANTICHEAT_ACTION_CHOICES.map((c) => ({ ...c }));
  }
  return undefined;
}
