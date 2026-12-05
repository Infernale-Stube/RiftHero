export interface SummonerRank {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  winrate: number;
  peakTier?: string | null;
  peakRank?: string | null;
  peakLp?: number | null;
}

export interface SummonerData {
  id: string;
  puuid: string;
  gameName: string;
  tagLine: string;
  region: string;
  platform: string;
  profileIconId: number;
  summonerLevel: number;
  lastFetchedAt: string | null;
  backgroundUrl?: string | null;
}

export interface SummonerProfileResponse {
  summoner: SummonerData | null;
  ranks: SummonerRank[];
  isStale: boolean;
  isUpdating: boolean;
  status: 'cached' | 'fetching' | 'not_found';
}

export interface LpPoint {
  date: string;
  timestamp: number;
  tier: string;
  rank: string;
  leaguePoints: number;
  totalLp: number;
  delta: number;
  win?: boolean;
}

export interface LpHistorySummary {
  queueType: string;
  currentTier: string;
  currentRank: string;
  currentLp: number;
  netDeltaLp: number;
  peakTier: string;
  peakRank: string;
  peakLp: number;
  longestWinStreak: number;
  points: LpPoint[];
}

export interface PlayedWithTeammate {
  puuid: string;
  gameName: string;
  tagLine: string;
  profileIconId?: number;
  championName?: string;
  games: number;
  wins: number;
  losses: number;
  winrate: number;
}

export interface MatchLpChange {
  delta: number;
  tier?: string;
  rank?: string;
  leaguePoints?: number;
}

export interface PremadeGroupInfo {
  groupId: number; // 1, 2, ...
  size: number; // 2 (Duo), 3 (Trio), 4 (4-Stack), 5 (5-Stack)
  label: string; // 'Duo' | 'Trio' | '4-Stack' | '5-Stack'
  gamesTogether: number;
  totalGroups?: number;
}

export interface MatchParticipant {
  puuid: string;
  riotIdGameName: string;
  riotIdTagline: string;
  championId: number;
  championName: string;
  champLevel: number;
  teamId: number;
  win: boolean;
  role: string | null;
  lane: string | null;
  kills: number;
  deaths: number;
  assists: number;
  kda?: number;
  totalDamageDealtToChampions: number;
  totalDamageTaken: number;
  cs: number;
  csPerMinute: number;
  visionScore: number;
  wardsPlaced: number;
  wardsKilled: number;
  controlWards: number;
  goldEarned: number;
  items: number[];
  spells: number[];
  primaryRune: number | null;
  secondaryStyle: number | null;
  teamPosition?: string | null;
  killParticipation?: number;
  damageShare?: number;
  totalHeal?: number;
  goldSpent?: number;
  heroScore?: number | null;
  score?: DeepLolScore;
  lpDelta?: number | null;
  postGameLp?: number | null;
  postGameTier?: string | null;
  postGameRank?: string | null;
  postGameTotalLp?: number | null;
  lpChange?: MatchLpChange | null;
  largestMultiKill?: number;
  doubleKills?: number;
  tripleKills?: number;
  quadraKills?: number;
  pentaKills?: number;
  gameEndedInSurrender?: boolean;
  gameEndedInEarlySurrender?: boolean;
  premadeGroup?: PremadeGroupInfo | null;
}

export type ScoreTier = 'S+' | 'S' | 'A' | 'B' | 'C' | 'D';

export type HeroScoreRole =
  | 'TOP'
  | 'JUNGLE'
  | 'MIDDLE'
  | 'BOTTOM'
  | 'UTILITY'
  | 'ARAM'
  | 'UNKNOWN';

export interface HeroScoreCategoryMetrics {
  score: number;
  weight: number;
}

export interface HeroScoreBreakdown {
  role: HeroScoreRole;
  combat: HeroScoreCategoryMetrics;
  damage: HeroScoreCategoryMetrics;
  economy: HeroScoreCategoryMetrics;
  objectives: HeroScoreCategoryMetrics;
  vision: HeroScoreCategoryMetrics;
  lane: HeroScoreCategoryMetrics;
  winBonus: number;
  highlights: {
    kda: number;
    killParticipation: number;
    damageShare: number;
    csPerMin: number;
    goldPerMin: number;
    visionPerMin: number;
    goldDiffVsLane: number | null;
    csDiffVsLane: number | null;
    dmgDiffVsLane: number | null;
    objectiveTakedowns: number;
    teamObjectiveControl?: number;
  };
}

export interface DeepLolScore {
  score: number;
  rank: number;
  isMvp: boolean;
  isAce: boolean;
  tierRating: ScoreTier;
  breakdown?: HeroScoreBreakdown;
}

export interface ScoreTimelinePoint {
  minute: number;
  blueScore: number;
  redScore: number;
  diff: number;
  playerScores: Record<string, number>;
}

export interface TeamTotals {
  kills: number;
  deaths: number;
  assists: number;
  gold: number;
  damage: number;
}

export interface GameQueue {
  id: number;
  name: string;
}

export interface FormattedMatch {
  matchId: string;
  gameDuration: number;
  gameCreation: number;
  gameEndTimestamp?: number;
  mapId?: number;
  queueId: number;
  queueName: string;
  win: boolean;
  isRemake?: boolean;
  isSurrender?: boolean;
  isNew?: boolean;
  participant: MatchParticipant;
  blueTeam: MatchParticipant[];
  redTeam: MatchParticipant[];
  blueTeamTotals?: TeamTotals;
  redTeamTotals?: TeamTotals;
  maxDamage?: number;
  lpChange?: MatchLpChange | null;
  teams?: any[];
}

export interface ChampionStatSummary {
  championId: number;
  championName: string;
  games: number;
  wins: number;
  losses: number;
  winrate: number;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  avgCs: number;
  avgCsPerMin: number;
  avgDamage?: number;
  avgDamageTaken?: number;
  avgGold?: number;
  avgVisionScore?: number;
  doubleKills?: number;
  tripleKills?: number;
  quadraKills?: number;
  pentaKills?: number;
  maxKills?: number;
  maxDeaths?: number;
  roles?: Record<string, number>;
  primaryRole?: string;
}

// Challenges Types
export interface FormattedChallengeItem {
  challengeId: number;
  name: string;
  description: string;
  category: string;
  level: string;
  value: number;
  percentile: number;
  achievedTime?: number;
  iconUrl: string;
  isCapstone: boolean;
  thresholds?: Record<string, number>;
  nextThreshold?: {
    tier: string;
    value: number;
  } | null;
}

export interface ChallengeCategoryProgress {
  category: string;
  name: string;
  level: string;
  current: number;
  max: number;
  percentile: number;
  progressPercent: number;
  iconUrl: string;
}

export interface FormattedPlayerChallenges {
  totalPoints: {
    level: string;
    current: number;
    max: number;
    percentile: number;
    progressPercent: number;
    crystalIconUrl: string;
  };
  categoryPoints: Record<string, ChallengeCategoryProgress>;
  challenges: FormattedChallengeItem[];
  preferences?: {
    title?: string;
    bannerAccent?: string;
    challengeIds?: number[];
  };
}

export interface RecentSummoner {
  id: string;
  gameName: string;
  tagLine: string;
  region: string;
  profileIconId: number;
  summonerLevel: number;
  lastFetchedAt?: string;
  soloRank: {
    tier: string;
    rank: string;
    leaguePoints: number;
  } | null;
}

export interface SummonerSearchResult {
  gameName: string;
  tagLine: string;
  region: string;
  profileIconId: number;
  summonerLevel: number;
  tier: string;
  rank?: string;
  leaguePoints?: number;
}

export interface RecentSearchItem {
  gameName: string;
  tagLine: string;
  region: string;
  profileIconId?: number;
  summonerLevel?: number;
  tier?: string;
  timestamp: number;
}

// Champion Mastery Types
export interface ChampionMasteryItem {
  championId: number;
  championName: string;
  championLevel: number;
  championPoints: number;
  lastPlayTime: number;
  championPointsSinceLastLevel: number;
  championPointsUntilNextLevel: number;
  tokensEarned: number;
  markRequiredForNextLevel: number;
  championSeasonMilestone?: number;
}

export interface SummonerMasteriesResponse {
  totalMasteryScore: number;
  totalMasteryPoints: number;
  masteryCount: number;
  topMasteryChampions: ChampionMasteryItem[];
  masteries: ChampionMasteryItem[];
}

// Live Game Types
export interface LiveGameParticipantMastery {
  championLevel: number;
  championPoints: number;
  tokensEarned?: number;
  championSeasonMilestone?: number;
}

export interface LiveGameParticipant {
  puuid: string;
  riotId: string;
  summonerName: string;
  summonerLevel?: number;
  teamId: number;
  championId: number;
  championName: string;
  teamPosition?: string | null;
  spell1Id: number;
  spell2Id: number;
  profileIconId: number;
  primaryRune: number | null;
  secondaryStyle: number | null;
  rank?: {
    tier: string;
    rank: string;
    leaguePoints: number;
    wins: number;
    losses: number;
    winrate: number;
  } | null;
  championStats?: {
    games: number;
    wins: number;
    losses: number;
    winrate: number;
  } | null;
  mastery?: LiveGameParticipantMastery | null;
  premadeGroup?: PremadeGroupInfo | null;
}

export interface BannedChampion {
  championId: number;
  championName: string;
  teamId: number;
  pickTurn: number;
}

export interface LiveGameWinProbability {
  blueWinrate: number;
  redWinrate: number;
  favoredTeam: 'blue' | 'red' | 'even';
  confidence: 'high' | 'medium' | 'low';
  factors: {
    rankDiffLp: number;
    blueAvgMmr: number;
    redAvgMmr: number;
    blueAvgWinrate: number | null;
    redAvgWinrate: number | null;
    blueChampWinrate: number | null;
    redChampWinrate: number | null;
    sideAdvantage: number;
    blueAvgMasteryPts?: number | null;
    redAvgMasteryPts?: number | null;
    blueAvgMasteryLevel?: number | null;
    redAvgMasteryLevel?: number | null;
    masteryAdvantage?: number;
    mmrAdvantage?: number;
    wrAdvantage?: number;
    champAdvantage?: number;
    matchupAdvantage?: number;
    blueAvgMatchupWinrate?: number | null;
    redAvgMatchupWinrate?: number | null;
    matchupCount?: number;
    matchupTier?: string | null;
  };
}

export interface LiveGameLaneMatchup {
  role: 'TOP' | 'JUNGLE' | 'MID' | 'ADC' | 'SUPPORT';
  lolalyticsRole: string;
  blueChampionId: number;
  blueChampionName: string;
  redChampionId: number;
  redChampionName: string;
  blueWinrate: number | null;
  redWinrate: number | null;
  games: number | null;
  favoredSide: 'blue' | 'red' | 'even' | null;
  tier: string;
  requestedTier: string;
  patch: string | null;
}

export interface LiveGameData {
  gameId: number;
  gameStartTime: number;
  gameLength: number;
  mapId: number;
  queueId: number;
  queueName: string;
  blueTeam: LiveGameParticipant[];
  redTeam: LiveGameParticipant[];
  bans: BannedChampion[];
  avgMatchTier?: string;
  laneMatchups?: LiveGameLaneMatchup[];
  winProbability?: LiveGameWinProbability;
}

export interface LiveGameResponse {
  inGame: boolean;
  game?: LiveGameData;
  message?: string;
}

// Dedicated Match Page Types (League of Graphs style)
export interface ObjectiveDetail {
  first: boolean;
  kills: number;
}

export interface TeamMatchDetail {
  teamId: number;
  win: boolean;
  totalKills: number;
  totalDeaths: number;
  totalAssists: number;
  totalGold: number;
  totalDamage: number;
  bans: Array<{ championId: number; championName: string; pickTurn: number }>;
  objectives: {
    baron: ObjectiveDetail;
    dragon: ObjectiveDetail;
    riftHerald: ObjectiveDetail;
    horde: ObjectiveDetail; // voidgrubs
    tower: ObjectiveDetail;
    inhibitor: ObjectiveDetail;
  };
  dragonTypes?: string[];
}

export interface MatchDetailResponse {
  matchId: string;
  cluster: string;
  gameDuration: number;
  gameCreation: number;
  gameEndTimestamp?: number;
  mapId: number;
  gameVersion: string;
  queueId: number;
  queueName: string;
  isRemake?: boolean;
  blueTeam: TeamMatchDetail;
  redTeam: TeamMatchDetail;
  participants: MatchParticipant[];
  maxDamage: number;
  maxDamageTaken: number;
  goldAdvantageTimeline: Array<{
    minute: number;
    blueGold: number;
    redGold: number;
    diff: number;
  }>;
  scoreTimeline?: ScoreTimelinePoint[];
  lpChange?: MatchLpChange | null;
}

// Items Wiki Types
export interface ItemGold {
  base: number;
  total: number;
  sell: number;
  purchasable: boolean;
}

export interface ItemComponentRef {
  id: string;
  name: string;
  icon: string;
  totalGold: number;
}

export interface ItemStatFormatted {
  name: string;
  value: string;
  color?: string;
}

export interface ItemRosterItem {
  id: string;
  name: string;
  plaintext: string;
  description: string;
  colloq: string;
  gold: ItemGold;
  tags: string[];
  categories: string[];
  tier: 'basic' | 'epic' | 'legendary' | 'boots' | 'consumable' | 'starter';
  depth: number;
  maps: Record<string, boolean>;
  stats: Record<string, number>;
  formattedStats: ItemStatFormatted[];
  from: string[];
  into: string[];
  fromItems?: ItemComponentRef[];
  intoItems?: ItemComponentRef[];
  icon: string;
  inStore: boolean;
  requiredChampion?: string | null;
  requiredAlly?: string | null;
  consumed?: boolean;
  stacks?: number;
}

export interface ItemsRosterResponse {
  version: string;
  patch: string;
  totalItems: number;
  items: ItemRosterItem[];
  tree: any[];
}

export interface CounterPickChampionSummary {
  id: number;
  key: string;
  name: string;
  nameDe: string;
  nameEn: string;
  title: string;
  image: string;
  role?: string | null;
  positions: string[];
}

export interface CounterPickMetaResponse {
  patches: {
    current: {
      slot: 'current';
      patch: string;
      fetchedAt: string | null;
      rowCount: number;
      available: boolean;
    };
    previous: {
      slot: 'previous';
      patch: string | null;
      fetchedAt: string | null;
      rowCount: number;
      available: boolean;
    };
  };
  tiers: string[];
  roles: string[];
  champions: CounterPickChampionSummary[];
}

export interface CounterPickMatchupEntry {
  enemyChampionId: number;
  enemyKey: string;
  enemyName: string;
  enemyNameDe: string;
  enemyNameEn: string;
  enemyTitle: string;
  enemyImage: string;
  enemyPositions: string[];
  vsWr: number | null;
  games: number | null;
  defaultLane: string | null;
}

export interface CounterPickChampionResponse {
  slot: 'current' | 'previous';
  patch: string | null;
  tier: string;
  role: string;
  hasData: boolean;
  fetchedAt: string | null;
  champion: CounterPickChampionSummary;
  stats: {
    winrate: number | null;
    pickrate: number | null;
    banrate: number | null;
    analysedGames: number | null;
  };
  roleShares: Array<{
    role: string;
    roleShare: number | null;
    winrate: number | null;
    pickrate: number | null;
  }>;
  strongestCounters: CounterPickMatchupEntry[];
  weakestCounters: CounterPickMatchupEntry[];
  matchups: CounterPickMatchupEntry[];
}

export interface CounterPickPoolRecommendation {
  championId: number;
  key: string;
  name: string;
  nameDe: string;
  nameEn: string;
  title: string;
  image: string;
  positions: string[];
  vsWr: number | null;
  games: number | null;
  source: 'direct' | 'inverse' | null;
  championWinrate: number | null;
  championPickrate: number | null;
  championBanrate: number | null;
  roleShare: number | null;
}

export interface CounterPickPoolResponse {
  slot: 'current' | 'previous';
  patch: string | null;
  tier: string;
  role: string;
  enemyChampion: CounterPickChampionSummary;
  hasGoodMatchup: boolean;
  poolCount: number;
  recommendations: CounterPickPoolRecommendation[];
}

export type MultiSearchRole = 'TOP' | 'JUNGLE' | 'MID' | 'ADC' | 'SUPPORT';

export interface MultiSearchRoleStat {
  role: MultiSearchRole;
  games: number;
  wins: number;
  winrate: number;
  percentage: number;
}

export interface MultiSearchRankInfo {
  queueType: string;
  tier: string;
  rank: string;
  leaguePoints: number;
  wins: number;
  losses: number;
  winrate: number;
  peakTier?: string | null;
  peakRank?: string | null;
  peakLp?: number | null;
}

export interface MultiSearchRecentMatch {
  matchId: string;
  championId: number;
  championName: string;
  win: boolean;
  isRemake: boolean;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  cs: number;
  csPerMinute: number;
  queueId: number;
  queueName: string;
  gameCreation: number;
  gameDuration: number;
  teamPosition: string | null;
  heroScore: number | null;
  lpDelta: number | null;
}

export interface MultiSearchTopChampion {
  championId: number;
  championName: string;
  games: number;
  wins: number;
  losses: number;
  winrate: number;
  kills: number;
  deaths: number;
  assists: number;
  kda: number;
  avgCsPerMin: number;
}

export interface MultiSearchPlayerResult {
  query: string;
  gameName: string;
  tagLine: string;
  region: string;
  platform: string;
  status: 'ready' | 'fetching' | 'not_found';
  isStale: boolean;
  isUpdating: boolean;
  puuid: string | null;
  profileIconId: number;
  summonerLevel: number;
  lastFetchedAt: string | null;
  soloRank: MultiSearchRankInfo | null;
  flexRank: MultiSearchRankInfo | null;
  roles: MultiSearchRoleStat[];
  mainRole: MultiSearchRole | null;
  recentSummary: {
    games: number;
    wins: number;
    losses: number;
    winrate: number;
    avgKills: number;
    avgDeaths: number;
    avgAssists: number;
    kda: number;
    avgCsPerMin: number;
    avgVisionScore: number;
    avgHeroScore: number | null;
    streak: { type: 'win' | 'loss'; count: number } | null;
  } | null;
  topChampions: MultiSearchTopChampion[];
  recentMatches: MultiSearchRecentMatch[];
  premadeGroup: PremadeGroupInfo | null;
}

export interface MultiSearchTeamSummary {
  totalPlayers: number;
  resolvedPlayers: number;
  updatingPlayers: number;
  notFoundPlayers: number;
  averageRank: {
    tier: string;
    division: string;
    lp: number;
    formatted: string;
    count: number;
  } | null;
  averageWinrate: number | null;
  premades: Array<{
    groupId: number;
    label: string;
    size: number;
    gamesTogether: number;
    members: Array<{ gameName: string; tagLine: string; puuid: string }>;
  }>;
  roleCounts: Record<MultiSearchRole, number>;
}

export interface MultiSearchResponse {
  region: string;
  queue: string;
  players: MultiSearchPlayerResult[];
  teamSummary: MultiSearchTeamSummary;
}




