import { prisma } from '../db/prisma';
import {
  normalizeRegion,
  getPlatformForRegion,
  getClusterForRegion,
  getQueueName,
  mapQueueFilterToId,
  SupportedRegion,
} from '../riot/regions';
import { getRiotClient } from '../riot/client';
import { getChampionNameByIdSync, loadChampionIdMap } from '../riot/ddragon';
import { enqueueHighPrioritySummoner, getSummonerJobStatus } from '../queue/bullmq';
import { config } from '../config';
import { findTeammateCoOccurrences, detectTeamPremades, PremadeGroupInfo } from './premadeService';
import { getSummonerChampionStats } from './matchService';
import { computePeakRank } from './lpService';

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

const DEFAULT_TAG_BY_REGION: Record<SupportedRegion, string> = {
  euw: 'EUW',
  eune: 'EUNE',
  na: 'NA1',
  kr: 'KR1',
  br: 'BR1',
  lan: 'LAN',
  las: 'LAS',
  oce: 'OCE',
  tr: 'TR1',
  ru: 'RU1',
  jp: 'JP1',
  sg: 'SG2',
  ph: 'PH2',
  tw: 'TW2',
  vn: 'VN2',
  th: 'TH2',
  me: 'ME1',
};

const TIER_BASE_LP: Record<string, number> = {
  IRON: 0,
  BRONZE: 400,
  SILVER: 800,
  GOLD: 1200,
  PLATINUM: 1600,
  EMERALD: 2000,
  DIAMOND: 2400,
  MASTER: 2800,
  GRANDMASTER: 3200,
  CHALLENGER: 3600,
};

const DIVISION_OFFSET_LP: Record<string, number> = {
  IV: 0,
  III: 100,
  II: 200,
  I: 300,
};

function withTimeout<T>(promise: Promise<T>, ms = 3000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ]);
}

function stripInvisibleChars(str: string): string {
  return str.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trim();
}

export function normalizeRole(rawPos?: string | null): MultiSearchRole | null {
  if (!rawPos) return null;
  const upper = rawPos.trim().toUpperCase();
  if (upper === 'TOP') return 'TOP';
  if (upper === 'JUNGLE') return 'JUNGLE';
  if (upper === 'MIDDLE' || upper === 'MID') return 'MID';
  if (upper === 'BOTTOM' || upper === 'BOT' || upper === 'ADC') return 'ADC';
  if (upper === 'UTILITY' || upper === 'SUPPORT' || upper === 'SUP') return 'SUPPORT';
  return null;
}

export function parseSummonerQueryEntry(
  rawEntry: string,
  region: SupportedRegion
): { gameName: string; tagLine: string; query: string } | null {
  const cleaned = stripInvisibleChars(rawEntry);
  if (!cleaned) return null;

  const defaultTag = DEFAULT_TAG_BY_REGION[region] || region.toUpperCase();

  if (cleaned.includes('#')) {
    const hashIdx = cleaned.indexOf('#');
    const gameName = cleaned.slice(0, hashIdx).trim();
    const tagLine = cleaned.slice(hashIdx + 1).trim() || defaultTag;
    if (!gameName) return null;
    return { gameName, tagLine, query: `${gameName}#${tagLine}` };
  }

  return { gameName: cleaned, tagLine: defaultTag, query: `${cleaned}#${defaultTag}` };
}

function formatRankTier(tier: string): string {
  if (!tier) return 'Unranked';
  return tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase();
}

function computeAverageTeamRank(
  ranks: Array<MultiSearchRankInfo | null>
): MultiSearchTeamSummary['averageRank'] {
  const points: number[] = [];

  for (const r of ranks) {
    if (!r || !r.tier) continue;
    const tier = r.tier.toUpperCase();
    const base = TIER_BASE_LP[tier];
    if (base === undefined) continue;

    if (tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER') {
      points.push(base + (r.leaguePoints || 0));
    } else {
      const div = (r.rank || 'IV').toUpperCase();
      const divOffset = DIVISION_OFFSET_LP[div] ?? 0;
      points.push(base + divOffset + (r.leaguePoints || 0));
    }
  }

  if (points.length === 0) return null;

  const avgPoints = Math.round(points.reduce((a, b) => a + b, 0) / points.length);

  let tier = 'IRON';
  let division = 'IV';
  let lp = 0;

  if (avgPoints >= 3600) {
    tier = 'CHALLENGER';
    division = '';
    lp = avgPoints - 3600;
  } else if (avgPoints >= 3200) {
    tier = 'GRANDMASTER';
    division = '';
    lp = avgPoints - 3200;
  } else if (avgPoints >= 2800) {
    tier = 'MASTER';
    division = '';
    lp = avgPoints - 2800;
  } else {
    const clamped = Math.max(0, avgPoints);
    const tierIndex = Math.min(6, Math.floor(clamped / 400));
    const tiers = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'EMERALD', 'DIAMOND'];
    tier = tiers[tierIndex] || 'IRON';

    const remainder = clamped % 400;
    const divIndex = Math.min(3, Math.floor(remainder / 100));
    const divisions = ['IV', 'III', 'II', 'I'];
    division = divisions[divIndex] || 'IV';
    lp = remainder % 100;
  }

  const formatted = division
    ? `${formatRankTier(tier)} ${division} (${lp} LP)`
    : `${formatRankTier(tier)} (${lp} LP)`;

  return {
    tier,
    division,
    lp,
    formatted,
    count: points.length,
  };
}

/**
 * Performs a fast lightweight Riot API lookup (Account-v1 -> Summoner-v4 -> League-v4)
 * when a summoner is not yet in PostgreSQL so Multi-Search shows ranks immediately
 * while BullMQ ingests match history in the background.
 */
async function quickResolveAndSeedSummoner(
  region: SupportedRegion,
  gameName: string,
  tagLine: string
): Promise<{
  notFound: boolean;
  summoner: any | null;
}> {
  const platform = getPlatformForRegion(region);
  const cluster = getClusterForRegion(region);
  const rApi = getRiotClient();

  try {
    const account = await withTimeout(
      rApi.account.getByRiotId({
        region: cluster as any,
        gameName,
        tagLine,
      }),
      3000
    );

    if (!account?.puuid) {
      return { notFound: true, summoner: null };
    }

    const cleanGameName = account.gameName || gameName;
    const cleanTagLine = account.tagLine || tagLine;
    const puuid = account.puuid;

    // Fetch Summoner-v4 & League-v4 in parallel
    const [summonerDto, leagueEntries] = await Promise.all([
      withTimeout(
        rApi.summoner.getByPUUID({
          region: platform as any,
          puuid,
        }),
        3000
      ).catch(() => null),
      withTimeout(
        rApi.league.getEntriesByPUUID({
          region: platform as any,
          puuid,
        }),
        3000
      ).catch(() => []),
    ]);

    if (!summonerDto) {
      return { notFound: true, summoner: null };
    }

    const entries = Array.isArray(leagueEntries) ? leagueEntries : [];
    const soloEntry = entries.find((e: any) => e.queueType?.toUpperCase() === 'RANKED_SOLO_5X5');
    const flexEntry = entries.find((e: any) => e.queueType?.toUpperCase() === 'RANKED_FLEX_SR');

    const existing = await prisma.summoner.findUnique({ where: { puuid } });

    const soloPeak = computePeakRank(
      soloEntry?.tier || existing?.soloTier || null,
      soloEntry?.rank || existing?.soloRank || null,
      soloEntry?.leaguePoints ?? existing?.soloLp ?? 0,
      existing?.soloPeakTier,
      existing?.soloPeakRank,
      existing?.soloPeakLp
    );

    const flexPeak = computePeakRank(
      flexEntry?.tier || existing?.flexTier || null,
      flexEntry?.rank || existing?.flexRank || null,
      flexEntry?.leaguePoints ?? existing?.flexLp ?? 0,
      existing?.flexPeakTier,
      existing?.flexPeakRank,
      existing?.flexPeakLp
    );

    // Preserve existing lastFetchedAt (or keep null so background worker still fetches matches!)
    const saved = await prisma.summoner.upsert({
      where: { puuid },
      create: {
        puuid,
        gameName: cleanGameName,
        tagLine: cleanTagLine,
        region,
        platform,
        profileIconId: summonerDto.profileIconId ?? 29,
        summonerLevel: BigInt(summonerDto.summonerLevel ?? 1),
        revisionDate: summonerDto.revisionDate ? BigInt(summonerDto.revisionDate) : null,
        lastFetchedAt: null,
        soloTier: soloEntry?.tier || null,
        soloRank: soloEntry?.rank || null,
        soloLp: soloEntry?.leaguePoints ?? 0,
        soloWins: soloEntry?.wins ?? 0,
        soloLosses: soloEntry?.losses ?? 0,
        soloPeakTier: soloPeak.peakTier,
        soloPeakRank: soloPeak.peakRank,
        soloPeakLp: soloPeak.peakLp,
        flexTier: flexEntry?.tier || null,
        flexRank: flexEntry?.rank || null,
        flexLp: flexEntry?.leaguePoints ?? 0,
        flexWins: flexEntry?.wins ?? 0,
        flexLosses: flexEntry?.losses ?? 0,
        flexPeakTier: flexPeak.peakTier,
        flexPeakRank: flexPeak.peakRank,
        flexPeakLp: flexPeak.peakLp,
      },
      update: {
        gameName: cleanGameName,
        tagLine: cleanTagLine,
        region,
        platform,
        profileIconId: summonerDto.profileIconId ?? existing?.profileIconId ?? 29,
        summonerLevel: BigInt(summonerDto.summonerLevel ?? Number(existing?.summonerLevel ?? 1)),
        ...(soloEntry
          ? {
              soloTier: soloEntry.tier,
              soloRank: soloEntry.rank,
              soloLp: soloEntry.leaguePoints ?? 0,
              soloWins: soloEntry.wins ?? 0,
              soloLosses: soloEntry.losses ?? 0,
              soloPeakTier: soloPeak.peakTier,
              soloPeakRank: soloPeak.peakRank,
              soloPeakLp: soloPeak.peakLp,
            }
          : {}),
        ...(flexEntry
          ? {
              flexTier: flexEntry.tier,
              flexRank: flexEntry.rank,
              flexLp: flexEntry.leaguePoints ?? 0,
              flexWins: flexEntry.wins ?? 0,
              flexLosses: flexEntry.losses ?? 0,
              flexPeakTier: flexPeak.peakTier,
              flexPeakRank: flexPeak.peakRank,
              flexPeakLp: flexPeak.peakLp,
            }
          : {}),
      },
    });

    return { notFound: false, summoner: saved };
  } catch (err: any) {
    const status = err?.status || err?.statusCode || err?.response?.status;
    if (status === 404) {
      return { notFound: true, summoner: null };
    }
    return { notFound: false, summoner: null };
  }
}

async function buildPlayerMultiSearchResult(
  parsed: { gameName: string; tagLine: string; query: string },
  region: SupportedRegion,
  queueFilter: string
): Promise<MultiSearchPlayerResult> {
  const platform = getPlatformForRegion(region);

  // 1. Look up in PostgreSQL
  let summoner = await prisma.summoner.findFirst({
    where: {
      region,
      gameName: { equals: parsed.gameName, mode: 'insensitive' },
      tagLine: { equals: parsed.tagLine, mode: 'insensitive' },
    },
  });

  // 2. If not in DB yet, try fast Riot API resolution so user gets immediate Rank & Icon
  let accountNotFound = false;
  if (!summoner) {
    const quick = await quickResolveAndSeedSummoner(region, parsed.gameName, parsed.tagLine);
    accountNotFound = quick.notFound;
    summoner = quick.summoner;
  }

  if (accountNotFound) {
    return {
      query: parsed.query,
      gameName: parsed.gameName,
      tagLine: parsed.tagLine,
      region,
      platform,
      status: 'not_found',
      isStale: false,
      isUpdating: false,
      puuid: null,
      profileIconId: 29,
      summonerLevel: 0,
      lastFetchedAt: null,
      soloRank: null,
      flexRank: null,
      roles: [],
      mainRole: null,
      recentSummary: null,
      topChampions: [],
      recentMatches: [],
      premadeGroup: null,
    };
  }

  const effectiveGameName = summoner?.gameName || parsed.gameName;
  const effectiveTagLine = summoner?.tagLine || parsed.tagLine;

  const now = Date.now();
  const staleThreshold = config.profileStaleMinutes * 60 * 1000;
  const isStale = !summoner || !summoner.lastFetchedAt || now - summoner.lastFetchedAt.getTime() > staleThreshold;

  const jobStatus = await getSummonerJobStatus(region, effectiveGameName, effectiveTagLine);
  let isUpdating = jobStatus === 'active' || jobStatus === 'waiting';

  if (isStale && !isUpdating) {
    try {
      await enqueueHighPrioritySummoner({
        gameName: effectiveGameName,
        tagLine: effectiveTagLine,
        region,
        matchCount: config.initialMatchCount,
      });
      isUpdating = true;
    } catch (err) {
      console.error('[MultiSearch] Failed to enqueue high priority refresh:', err);
    }
  }

  if (!summoner) {
    return {
      query: parsed.query,
      gameName: effectiveGameName,
      tagLine: effectiveTagLine,
      region,
      platform,
      status: 'fetching',
      isStale: true,
      isUpdating: true,
      puuid: null,
      profileIconId: 29,
      summonerLevel: 0,
      lastFetchedAt: null,
      soloRank: null,
      flexRank: null,
      roles: [],
      mainRole: null,
      recentSummary: null,
      topChampions: [],
      recentMatches: [],
      premadeGroup: null,
    };
  }

  // Format Solo & Flex ranks
  const soloRank: MultiSearchRankInfo | null = summoner.soloTier
    ? {
        queueType: 'RANKED_SOLO_5x5',
        tier: summoner.soloTier,
        rank: summoner.soloRank || 'I',
        leaguePoints: summoner.soloLp,
        wins: summoner.soloWins,
        losses: summoner.soloLosses,
        winrate:
          summoner.soloWins + summoner.soloLosses > 0
            ? Math.round((summoner.soloWins / (summoner.soloWins + summoner.soloLosses)) * 100)
            : 0,
        peakTier: summoner.soloPeakTier || summoner.soloTier,
        peakRank: summoner.soloPeakRank || summoner.soloRank || 'I',
        peakLp: summoner.soloPeakLp ?? summoner.soloLp,
      }
    : null;

  const flexRank: MultiSearchRankInfo | null = summoner.flexTier
    ? {
        queueType: 'RANKED_FLEX_SR',
        tier: summoner.flexTier,
        rank: summoner.flexRank || 'I',
        leaguePoints: summoner.flexLp,
        wins: summoner.flexWins,
        losses: summoner.flexLosses,
        winrate:
          summoner.flexWins + summoner.flexLosses > 0
            ? Math.round((summoner.flexWins / (summoner.flexWins + summoner.flexLosses)) * 100)
            : 0,
      }
    : null;

  // Query recent matches + season top champions in parallel
  const queueIds = mapQueueFilterToId(queueFilter === 'all' ? undefined : queueFilter);
  const matchWhere: any = {};
  if (queueIds && queueIds.length > 0) {
    matchWhere.queueId = { in: queueIds };
  }

  const [recentParticipations, seasonChampStats] = await Promise.all([
    prisma.matchParticipant.findMany({
      where: {
        puuid: summoner.puuid,
        match: matchWhere,
      },
      include: {
        match: {
          select: {
            id: true,
            gameCreation: true,
            gameDuration: true,
            queueId: true,
          },
        },
      },
      orderBy: {
        match: {
          gameCreation: 'desc',
        },
      },
      take: 25,
    }),
    getSummonerChampionStats(summoner.puuid, queueFilter === 'all' ? undefined : queueFilter),
  ]);

  const recentMatches: MultiSearchRecentMatch[] = [];
  const roleBuckets = new Map<MultiSearchRole, { games: number; wins: number }>();

  let summaryGames = 0;
  let summaryWins = 0;
  let summaryKills = 0;
  let summaryDeaths = 0;
  let summaryAssists = 0;
  let summaryCs = 0;
  let summaryDuration = 0;
  let summaryVision = 0;
  let heroScoreSum = 0;
  let heroScoreCount = 0;

  let streakType: 'win' | 'loss' | null = null;
  let streakCount = 0;
  let streakBroken = false;

  for (const p of recentParticipations) {
    const durationSec = p.match.gameDuration || 0;
    const isRemake = durationSec > 0 && durationSec < 300;
    const durationMin = durationSec / 60;
    const cs = p.totalMinionsKilled || 0;
    const csPerMinute = durationMin > 0 ? Number((cs / durationMin).toFixed(1)) : 0;
    const kda =
      p.deaths === 0
        ? Number((p.kills + p.assists).toFixed(2))
        : Number(((p.kills + p.assists) / p.deaths).toFixed(2));

    if (recentMatches.length < 10) {
      recentMatches.push({
        matchId: p.match.id,
        championId: p.championId,
        championName: getChampionNameByIdSync(p.championId),
        win: p.win,
        isRemake,
        kills: p.kills,
        deaths: p.deaths,
        assists: p.assists,
        kda,
        cs,
        csPerMinute,
        queueId: p.match.queueId,
        queueName: getQueueName(p.match.queueId),
        gameCreation: Number(p.match.gameCreation),
        gameDuration: durationSec,
        teamPosition: p.teamPosition || null,
        heroScore: p.heroScore ?? null,
        lpDelta: p.lpDelta ?? null,
      });
    }

    if (isRemake) continue;

    // Streak calculation (from most recent non-remake match)
    if (!streakBroken) {
      const currentOutcome: 'win' | 'loss' = p.win ? 'win' : 'loss';
      if (streakType === null) {
        streakType = currentOutcome;
        streakCount = 1;
      } else if (streakType === currentOutcome) {
        streakCount += 1;
      } else {
        streakBroken = true;
      }
    }

    // Role distribution (up to 25 recent non-remake SR games)
    const normalizedRole = normalizeRole(p.teamPosition);
    if (normalizedRole) {
      const bucket = roleBuckets.get(normalizedRole) || { games: 0, wins: 0 };
      bucket.games += 1;
      if (p.win) bucket.wins += 1;
      roleBuckets.set(normalizedRole, bucket);
    }

    // Recent summary over last 20 non-remake games
    if (summaryGames < 20) {
      summaryGames += 1;
      if (p.win) summaryWins += 1;
      summaryKills += p.kills;
      summaryDeaths += p.deaths;
      summaryAssists += p.assists;
      summaryCs += cs;
      summaryDuration += durationSec;
      summaryVision += p.visionScore || 0;
      if (typeof p.heroScore === 'number' && !isNaN(p.heroScore)) {
        heroScoreSum += p.heroScore;
        heroScoreCount += 1;
      }
    }
  }

  const totalRoleGames = Array.from(roleBuckets.values()).reduce((sum, b) => sum + b.games, 0);
  const roles: MultiSearchRoleStat[] = Array.from(roleBuckets.entries())
    .map(([role, stats]) => ({
      role,
      games: stats.games,
      wins: stats.wins,
      winrate: stats.games > 0 ? Math.round((stats.wins / stats.games) * 100) : 0,
      percentage: totalRoleGames > 0 ? Math.round((stats.games / totalRoleGames) * 100) : 0,
    }))
    .sort((a, b) => b.games - a.games);

  const mainRole = roles.length > 0 ? roles[0].role : null;

  const recentSummary =
    summaryGames > 0
      ? {
          games: summaryGames,
          wins: summaryWins,
          losses: summaryGames - summaryWins,
          winrate: Math.round((summaryWins / summaryGames) * 100),
          avgKills: Number((summaryKills / summaryGames).toFixed(1)),
          avgDeaths: Number((summaryDeaths / summaryGames).toFixed(1)),
          avgAssists: Number((summaryAssists / summaryGames).toFixed(1)),
          kda:
            summaryDeaths === 0
              ? Number((summaryKills + summaryAssists).toFixed(2))
              : Number(((summaryKills + summaryAssists) / summaryDeaths).toFixed(2)),
          avgCsPerMin: summaryDuration > 0 ? Number((summaryCs / (summaryDuration / 60)).toFixed(1)) : 0,
          avgVisionScore: Number((summaryVision / summaryGames).toFixed(1)),
          avgHeroScore: heroScoreCount > 0 ? Number((heroScoreSum / heroScoreCount).toFixed(1)) : null,
          streak: streakType && streakCount >= 2 ? { type: streakType, count: streakCount } : null,
        }
      : null;

  const topChampions: MultiSearchTopChampion[] = seasonChampStats.slice(0, 5).map((c) => ({
    championId: c.championId,
    championName: c.championName,
    games: c.games,
    wins: c.wins,
    losses: c.losses,
    winrate: c.winrate,
    kills: c.kills,
    deaths: c.deaths,
    assists: c.assists,
    kda: c.kda,
    avgCsPerMin: c.avgCsPerMin,
  }));

  return {
    query: parsed.query,
    gameName: summoner.gameName,
    tagLine: summoner.tagLine,
    region: summoner.region,
    platform: summoner.platform,
    status: 'ready',
    isStale,
    isUpdating,
    puuid: summoner.puuid,
    profileIconId: summoner.profileIconId,
    summonerLevel: Number(summoner.summonerLevel),
    lastFetchedAt: summoner.lastFetchedAt?.toISOString() || null,
    soloRank,
    flexRank,
    roles,
    mainRole,
    recentSummary,
    topChampions,
    recentMatches,
    premadeGroup: null,
  };
}

export async function runMultiSearch(
  rawRegion: string,
  rawEntries: string[],
  queueFilter = 'all'
): Promise<MultiSearchResponse> {
  const region = normalizeRegion(rawRegion);

  // Ensure champion ID map is warmed up for championName resolution
  await loadChampionIdMap().catch(() => {});

  // Parse and deduplicate entries (max 10 players)
  const seen = new Set<string>();
  const parsedEntries: Array<{ gameName: string; tagLine: string; query: string }> = [];

  for (const raw of rawEntries) {
    const parsed = parseSummonerQueryEntry(raw, region);
    if (!parsed) continue;
    const key = `${parsed.gameName.toLowerCase()}#${parsed.tagLine.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    parsedEntries.push(parsed);
    if (parsedEntries.length >= 10) break;
  }

  // Resolve all players in parallel
  const players = await Promise.all(
    parsedEntries.map((entry) => buildPlayerMultiSearchResult(entry, region, queueFilter))
  );

  // Detect premade / duo / trio synergy across resolved players
  const puuids = players.map((p) => p.puuid).filter((id): id is string => Boolean(id));
  const premadesList: MultiSearchTeamSummary['premades'] = [];

  if (puuids.length >= 2) {
    const coOccurMap = await findTeammateCoOccurrences(puuids);
    const premadeMap = detectTeamPremades(
      puuids.map((puuid) => ({ puuid })),
      coOccurMap,
      undefined,
      2,
      1
    );

    const groupBuckets = new Map<
      number,
      {
        groupId: number;
        label: string;
        size: number;
        gamesTogether: number;
        members: Array<{ gameName: string; tagLine: string; puuid: string }>;
      }
    >();

    for (const player of players) {
      if (!player.puuid) continue;
      const group = premadeMap.get(player.puuid);
      if (!group) continue;

      player.premadeGroup = group;
      const existing = groupBuckets.get(group.groupId) || {
        groupId: group.groupId,
        label: group.label,
        size: group.size,
        gamesTogether: group.gamesTogether,
        members: [],
      };
      existing.members.push({
        gameName: player.gameName,
        tagLine: player.tagLine,
        puuid: player.puuid,
      });
      groupBuckets.set(group.groupId, existing);
    }

    premadesList.push(...Array.from(groupBuckets.values()));
  }

  // Compute Team Summary
  const soloRanks = players.map((p) => p.soloRank);
  const averageRank = computeAverageTeamRank(soloRanks);

  const rankedWinrates = players
    .filter((p) => p.soloRank && p.soloRank.wins + p.soloRank.losses > 0)
    .map((p) => p.soloRank!.winrate);
  const recentWinrates = players
    .filter((p) => p.recentSummary && p.recentSummary.games > 0)
    .map((p) => p.recentSummary!.winrate);

  const winratePool = rankedWinrates.length > 0 ? rankedWinrates : recentWinrates;
  const averageWinrate =
    winratePool.length > 0
      ? Math.round(winratePool.reduce((a, b) => a + b, 0) / winratePool.length)
      : null;

  const roleCounts: Record<MultiSearchRole, number> = {
    TOP: 0,
    JUNGLE: 0,
    MID: 0,
    ADC: 0,
    SUPPORT: 0,
  };

  for (const player of players) {
    if (player.mainRole) {
      roleCounts[player.mainRole] += 1;
    }
  }

  return {
    region,
    queue: queueFilter,
    players,
    teamSummary: {
      totalPlayers: players.length,
      resolvedPlayers: players.filter((p) => p.status === 'ready').length,
      updatingPlayers: players.filter((p) => p.isUpdating).length,
      notFoundPlayers: players.filter((p) => p.status === 'not_found').length,
      averageRank,
      averageWinrate,
      premades: premadesList,
      roleCounts,
    },
  };
}
