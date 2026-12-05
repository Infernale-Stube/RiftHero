'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Users,
  Search,
  Sparkles,
  Trash2,
  Share2,
  Check,
  RefreshCw,
  Flame,
  Snowflake,
  ExternalLink,
  AlertCircle,
  Trophy,
  ChevronDown,
  X,
  ClipboardPaste,
  ShieldAlert,
  ArrowUpDown,
} from 'lucide-react';
import Breadcrumbs from '@/components/Breadcrumbs';
import RankBadge from '@/components/RankBadge';
import PremadeBadge from '@/components/PremadeBadge';
import { useTranslation } from '@/i18n/LanguageContext';
import { fetchMultiSearchApi } from '@/lib/api';
import { parseMultiSearchInput, stripInvisibleCharacters } from '@/lib/multisearchParser';
import {
  getChampionIconUrl,
  getPositionIconUrl,
  getProfileIconUrl,
  PositionKey,
} from '@/lib/ddragon';
import {
  cn,
  formatTimeAgo,
  getKdaColor,
  getWinrateColor,
  TIER_BASE_LP,
  DIVISION_OFFSET_LP,
} from '@/lib/utils';
import {
  MultiSearchPlayerResult,
  MultiSearchResponse,
  MultiSearchRole,
} from '@/types';

const REGIONS = [
  { code: 'euw', label: 'EUW' },
  { code: 'eune', label: 'EUNE' },
  { code: 'na', label: 'NA' },
  { code: 'kr', label: 'KR' },
  { code: 'br', label: 'BR' },
  { code: 'lan', label: 'LAN' },
  { code: 'las', label: 'LAS' },
  { code: 'oce', label: 'OCE' },
  { code: 'tr', label: 'TR' },
  { code: 'ru', label: 'RU' },
  { code: 'jp', label: 'JP' },
  { code: 'sg', label: 'SG' },
  { code: 'ph', label: 'PH' },
  { code: 'tw', label: 'TW' },
  { code: 'vn', label: 'VN' },
  { code: 'th', label: 'TH' },
  { code: 'me', label: 'ME' },
];

const ROLE_ORDER: Array<{ key: MultiSearchRole; posKey: PositionKey; label: string }> = [
  { key: 'TOP', posKey: 'TOP', label: 'Top' },
  { key: 'JUNGLE', posKey: 'JUNGLE', label: 'Jungle' },
  { key: 'MID', posKey: 'MID', label: 'Mid' },
  { key: 'ADC', posKey: 'ADC', label: 'Bot' },
  { key: 'SUPPORT', posKey: 'SUPPORT', label: 'Sup' },
];

type SortMode = 'default' | 'rank' | 'winrate' | 'kda';

function formatTierName(tier: string): string {
  if (!tier) return '';
  return tier.charAt(0).toUpperCase() + tier.slice(1).toLowerCase();
}

function getPlayerRankScore(player: MultiSearchPlayerResult): number {
  const r = player.soloRank;
  if (!r || !r.tier) return -1;
  const tier = r.tier.toUpperCase();
  const base = TIER_BASE_LP[tier];
  if (base === undefined) return -1;
  if (tier === 'MASTER' || tier === 'GRANDMASTER' || tier === 'CHALLENGER') {
    return base + (r.leaguePoints || 0);
  }
  const divOffset = DIVISION_OFFSET_LP[(r.rank || 'IV').toUpperCase()] ?? 0;
  return base + divOffset + (r.leaguePoints || 0);
}

function getHeroScoreBadgeClass(score: number): string {
  if (score >= 80) return 'bg-amber-500/20 text-amber-300 border-amber-500/40';
  if (score >= 65) return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
  if (score >= 50) return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
  return 'bg-zinc-800 text-zinc-400 border-white/10';
}

export default function MultiSearchView() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialRegion = (searchParams.get('region') || 'euw').toLowerCase();
  const initialSummonersParam = searchParams.get('summoners') || '';
  const initialQueue = searchParams.get('queue') || 'all';

  const [region, setRegion] = useState(
    REGIONS.some((r) => r.code === initialRegion) ? initialRegion : 'euw'
  );
  const [rawInput, setRawInput] = useState(() => {
    if (!initialSummonersParam) return '';
    return initialSummonersParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .join('\n');
  });
  const [queueFilter, setQueueFilter] = useState<string>(initialQueue);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MultiSearchResponse | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const activeQueryRef = useRef<{ region: string; summoners: string[]; queue: string } | null>(null);
  const pollCountRef = useRef(0);

  const parsedInput = useMemo(
    () => parseMultiSearchInput(rawInput, region, 10),
    [rawInput, region]
  );

  const executeSearch = useCallback(
    async (
      targetRegion: string,
      summonersList: string[],
      targetQueue: string,
      options?: { silent?: boolean; syncUrl?: boolean }
    ) => {
      if (summonersList.length === 0) return;

      if (!options?.silent) {
        setIsLoading(true);
        setError(null);
      }

      activeQueryRef.current = {
        region: targetRegion,
        summoners: summonersList,
        queue: targetQueue,
      };

      if (options?.syncUrl !== false) {
        const params = new URLSearchParams();
        params.set('region', targetRegion);
        params.set('summoners', summonersList.join(','));
        if (targetQueue && targetQueue !== 'all') {
          params.set('queue', targetQueue);
        }
        router.replace(`/${locale}/multisearch?${params.toString()}`, { scroll: false });
      }

      try {
        const data = await fetchMultiSearchApi({
          region: targetRegion,
          summoners: summonersList,
          queue: targetQueue,
        });
        setResult(data);
        setError(null);
      } catch (err: any) {
        if (!options?.silent) {
          setError(err?.message || t('common.error'));
        }
      } finally {
        if (!options?.silent) {
          setIsLoading(false);
        }
      }
    },
    [locale, router, t]
  );

  // Auto-run search on mount if URL contains summoners
  const hasAutoRunRef = useRef(false);
  useEffect(() => {
    if (hasAutoRunRef.current) return;
    if (initialSummonersParam.trim()) {
      const initialParsed = parseMultiSearchInput(
        initialSummonersParam.split(',').join('\n'),
        initialRegion,
        10
      );
      if (initialParsed.summoners.length > 0) {
        hasAutoRunRef.current = true;
        pollCountRef.current = 0;
        executeSearch(
          REGIONS.some((r) => r.code === initialRegion) ? initialRegion : 'euw',
          initialParsed.summoners,
          initialQueue,
          { syncUrl: false }
        );
      }
    }
  }, [executeSearch, initialQueue, initialRegion, initialSummonersParam]);

  // Background polling when any player is syncing from Riot API
  useEffect(() => {
    if (!result || result.teamSummary.updatingPlayers === 0) {
      return;
    }
    if (pollCountRef.current >= 15) {
      return;
    }

    const timer = setTimeout(() => {
      const active = activeQueryRef.current;
      if (!active) return;
      pollCountRef.current += 1;
      executeSearch(active.region, active.summoners, active.queue, {
        silent: true,
        syncUrl: false,
      });
    }, 3000);

    return () => clearTimeout(timer);
  }, [result, executeSearch]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedInput.summoners.length === 0) return;
    pollCountRef.current = 0;
    executeSearch(region, parsedInput.summoners, queueFilter);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!pasted) return;
    const cleaned = stripInvisibleCharacters(pasted);
    if (cleaned !== pasted) {
      // Allow clean substitution if textarea is empty
      if (!rawInput.trim()) {
        e.preventDefault();
        setRawInput(cleaned);
      }
    }
  };

  const handleRemoveChip = (target: string) => {
    const remaining = parsedInput.summoners.filter(
      (s) => s.toLowerCase() !== target.toLowerCase()
    );
    setRawInput(remaining.join('\n'));
  };

  const handleRemoveResultPlayer = (player: MultiSearchPlayerResult) => {
    const targetKey = player.query.toLowerCase();
    const targetFull = `${player.gameName}#${player.tagLine}`.toLowerCase();
    const remaining = (activeQueryRef.current?.summoners || parsedInput.summoners).filter(
      (s) => s.toLowerCase() !== targetKey && s.toLowerCase() !== targetFull
    );
    setRawInput(remaining.join('\n'));
    if (remaining.length === 0) {
      setResult(null);
      activeQueryRef.current = null;
      router.replace(`/${locale}/multisearch`, { scroll: false });
      return;
    }
    pollCountRef.current = 0;
    executeSearch(result?.region || region, remaining, queueFilter);
  };

  const handleQueueChange = (newQueue: string) => {
    setQueueFilter(newQueue);
    const active = activeQueryRef.current;
    if (active && active.summoners.length > 0) {
      pollCountRef.current = 0;
      executeSearch(active.region, active.summoners, newQueue);
    }
  };

  const handleLoadExample = () => {
    const joinVerb = locale === 'de' ? 'ist der Lobby beigetreten' : 'joined the lobby';
    const examplesByRegion: Record<string, string[]> = {
      euw: [
        `Agurin #EUW ${joinVerb}`,
        `Noway4u #EUW ${joinVerb}`,
        `BrokenBlade #EUW ${joinVerb}`,
        `Caps #EUW ${joinVerb}`,
        `Tolkin #EUW ${joinVerb}`,
      ],
      na: [
        `Doublelift #NA1 ${joinVerb}`,
        `TfBlade #NA1 ${joinVerb}`,
        `Midbeast #NA1 ${joinVerb}`,
        `Baus #NA1 ${joinVerb}`,
        `Tarzaned #NA1 ${joinVerb}`,
      ],
      kr: [
        `Hide on bush #KR1 ${joinVerb}`,
        `Chovy #KR1 ${joinVerb}`,
        `Keria #KR1 ${joinVerb}`,
        `Gumayusi #KR1 ${joinVerb}`,
        `Zeus #KR1 ${joinVerb}`,
      ],
    };
    const sample = (examplesByRegion[region] || examplesByRegion.euw).join('\n');
    setRawInput(sample);
  };

  const handleClear = () => {
    setRawInput('');
    setResult(null);
    setError(null);
    activeQueryRef.current = null;
    router.replace(`/${locale}/multisearch`, { scroll: false });
  };

  const handleCopyShareLink = async () => {
    if (typeof window === 'undefined') return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const sortedPlayers = useMemo(() => {
    if (!result?.players) return [];
    const list = [...result.players];
    if (sortMode === 'rank') {
      list.sort((a, b) => getPlayerRankScore(b) - getPlayerRankScore(a));
    } else if (sortMode === 'winrate') {
      list.sort((a, b) => {
        const wrA = a.soloRank?.winrate ?? a.recentSummary?.winrate ?? -1;
        const wrB = b.soloRank?.winrate ?? b.recentSummary?.winrate ?? -1;
        return wrB - wrA;
      });
    } else if (sortMode === 'kda') {
      list.sort((a, b) => (b.recentSummary?.kda ?? -1) - (a.recentSummary?.kda ?? -1));
    }
    return list;
  }, [result, sortMode]);

  return (
    <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[{ label: t('nav.multisearch') || 'Multi-Search' }]}
        className="mb-5"
      />

      {/* Hero + Input Box */}
      <div className="rounded-3xl border border-white/[0.08] bg-[#0b0e14]/90 p-5 sm:p-8 shadow-2xl backdrop-blur-md mb-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-[11px] font-bold text-amber-400 uppercase tracking-wider mb-2.5">
              <Users className="h-3.5 w-3.5" />
              <span>{t('multisearch.badge')}</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
              {t('multisearch.pageTitle')}
            </h1>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl">
              {t('multisearch.pageSubtitle')}
            </p>
          </div>

          {/* Region Picker */}
          <div className="flex items-center gap-2 self-start lg:self-end">
            <div className="relative flex items-center rounded-xl border border-white/[0.08] bg-[#070a0f] px-3.5 py-2.5 shadow-inner">
              <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 mr-2">
                Region
              </span>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value)}
                className="cursor-pointer appearance-none bg-transparent pr-6 text-sm font-black uppercase tracking-wider text-amber-400 hover:text-amber-300 outline-none"
              >
                {REGIONS.map((r) => (
                  <option key={r.code} value={r.code} className="bg-[#0c1017] text-zinc-200 font-bold">
                    {r.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-4 w-4 text-zinc-400" />
            </div>
          </div>
        </div>

        {/* Input Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="relative rounded-2xl border border-white/[0.08] bg-[#070a0f]/95 focus-within:border-amber-500/60 focus-within:ring-2 focus-within:ring-amber-500/15 transition-all overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/[0.05] bg-white/[0.015]">
              <div className="flex items-center gap-2 text-xs font-bold text-zinc-300">
                <ClipboardPaste className="h-3.5 w-3.5 text-amber-400" />
                <span>{t('multisearch.inputLabel')}</span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-[11px] font-bold border',
                    parsedInput.summoners.length > 0
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-white/[0.04] text-zinc-500 border-white/[0.06]'
                  )}
                >
                  {t('multisearch.detectedPlayers', { count: parsedInput.summoners.length })} ·{' '}
                  {t('multisearch.maxPlayersHint')}
                </span>
              </div>
            </div>

            <textarea
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              onPaste={handlePaste}
              rows={4}
              placeholder={t('multisearch.inputPlaceholder')}
              className="w-full resize-y bg-transparent px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none font-mono leading-relaxed min-h-[110px]"
            />

            {/* Detected Player Chips Preview */}
            {parsedInput.summoners.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 px-4 py-2.5 border-t border-white/[0.05] bg-black/25">
                {parsedInput.summoners.map((s) => {
                  const [name, tag] = s.split('#');
                  return (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#111622] px-2.5 py-1 text-xs font-bold text-zinc-200"
                    >
                      <span>{name}</span>
                      <span className="text-zinc-500 font-semibold">#{tag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveChip(s)}
                        className="text-zinc-500 hover:text-rose-400 transition-colors ml-0.5 cursor-pointer"
                        aria-label={t('multisearch.removePlayer')}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>

          {parsedInput.truncated && (
            <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-xl px-3.5 py-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{t('multisearch.truncatedNotice')}</span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-zinc-500">{t('multisearch.pasteHint')}</p>

            <div className="flex flex-wrap items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={handleLoadExample}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] hover:bg-white/[0.08] px-3.5 py-2 text-xs font-bold text-zinc-300 hover:text-white transition-all cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                <span>{t('multisearch.loadExampleButton')}</span>
              </button>

              {rawInput.trim().length > 0 && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] hover:bg-rose-500/15 hover:border-rose-500/30 px-3.5 py-2 text-xs font-bold text-zinc-400 hover:text-rose-300 transition-all cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('multisearch.clearButton')}</span>
                </button>
              )}

              <button
                type="submit"
                disabled={isLoading || parsedInput.summoners.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 disabled:opacity-40 disabled:cursor-not-allowed px-5 py-2.5 text-xs sm:text-sm font-black text-zinc-950 shadow-lg shadow-amber-500/20 transition-all cursor-pointer active:scale-[0.98]"
              >
                {isLoading ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>
                  {isLoading ? t('multisearch.searching') : t('multisearch.searchButton')}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Results View */}
      {result ? (
        <div className="space-y-5">
          {/* Controls & Syncing Banner */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            {/* Queue Filter Tabs */}
            <div className="inline-flex items-center rounded-xl border border-white/[0.08] bg-[#0b0e14] p-1 self-start">
              {[
                { key: 'all', label: t('multisearch.queueAll') },
                { key: 'solo', label: t('multisearch.queueSolo') },
                { key: 'flex', label: t('multisearch.queueFlex') },
              ].map((q) => {
                const active = queueFilter === q.key;
                return (
                  <button
                    key={q.key}
                    type="button"
                    onClick={() => handleQueueChange(q.key)}
                    className={cn(
                      'rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer',
                      active
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                    )}
                  >
                    {q.label}
                  </button>
                );
              })}
            </div>

            {/* Right Controls: Sort + Share */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0b0e14] px-3 py-1.5">
                <ArrowUpDown className="h-3.5 w-3.5 text-zinc-400" />
                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="bg-transparent text-xs font-bold text-zinc-200 outline-none cursor-pointer"
                >
                  <option value="default" className="bg-[#0c1017]">
                    {t('multisearch.sortDefault')}
                  </option>
                  <option value="rank" className="bg-[#0c1017]">
                    {t('multisearch.sortRank')}
                  </option>
                  <option value="winrate" className="bg-[#0c1017]">
                    {t('multisearch.sortWinrate')}
                  </option>
                  <option value="kda" className="bg-[#0c1017]">
                    {t('multisearch.sortKda')}
                  </option>
                </select>
              </div>

              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0b0e14] hover:border-amber-500/40 hover:bg-white/[0.04] px-3.5 py-1.5 text-xs font-bold text-zinc-200 transition-all cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-300">{t('multisearch.linkCopied')}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="h-3.5 w-3.5 text-amber-400" />
                    <span>{t('multisearch.copyShareLink')}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Background Sync Notice */}
          {result.teamSummary.updatingPlayers > 0 && (
            <div className="flex items-center gap-2.5 rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs font-semibold text-sky-300">
              <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" />
              <span>
                {t('multisearch.syncingBanner', {
                  count: result.teamSummary.updatingPlayers,
                })}
              </span>
            </div>
          )}

          {/* Lobby / Team Summary Bar */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5 rounded-2xl border border-white/[0.08] bg-[#0c1017]/95 p-4 shadow-xl">
            {/* Average Team Rank */}
            <div className="flex items-center gap-3 rounded-xl bg-black/30 border border-white/[0.05] px-3.5 py-2.5">
              <RankBadge
                tier={result.teamSummary.averageRank?.tier || 'UNRANKED'}
                size="md"
                showGlow
              />
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  {t('multisearch.avgTeamRank')}
                </div>
                <div className="text-sm font-black text-white truncate">
                  {result.teamSummary.averageRank
                    ? result.teamSummary.averageRank.formatted
                    : t('multisearch.unranked')}
                </div>
              </div>
            </div>

            {/* Average Winrate */}
            <div className="flex items-center justify-between rounded-xl bg-black/30 border border-white/[0.05] px-3.5 py-2.5">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  {t('multisearch.avgWinrate')}
                </div>
                <div
                  className={cn(
                    'text-lg font-black',
                    result.teamSummary.averageWinrate !== null
                      ? getWinrateColor(result.teamSummary.averageWinrate)
                      : 'text-zinc-500'
                  )}
                >
                  {result.teamSummary.averageWinrate !== null
                    ? `${result.teamSummary.averageWinrate}%`
                    : '—'}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                  Lobby
                </div>
                <div className="text-xs font-bold text-zinc-300">
                  {result.teamSummary.resolvedPlayers}/{result.teamSummary.totalPlayers}
                </div>
              </div>
            </div>

            {/* Detected Premades */}
            <div className="flex flex-col justify-center rounded-xl bg-black/30 border border-white/[0.05] px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">
                {t('multisearch.detectedPremades')}
              </div>
              {result.teamSummary.premades.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {result.teamSummary.premades.map((pm) => (
                    <span
                      key={pm.groupId}
                      title={t('multisearch.gamesTogether', { count: pm.gamesTogether })}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-300"
                    >
                      <Users className="h-3 w-3 shrink-0" />
                      <span>
                        {pm.label}: {pm.members.map((m) => m.gameName).join(' + ')}
                      </span>
                      <span className="text-amber-400/70">({pm.gamesTogether})</span>
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-zinc-500 font-medium">
                  {t('multisearch.noPremades')}
                </span>
              )}
            </div>

            {/* Role Coverage */}
            <div className="flex flex-col justify-center rounded-xl bg-black/30 border border-white/[0.05] px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                {t('multisearch.roleCoverage')}
              </div>
              <div className="flex items-center justify-between gap-1.5">
                {ROLE_ORDER.map((r) => {
                  const count = result.teamSummary.roleCounts[r.key] || 0;
                  const isOverlap = count > 1;
                  const isMissing = count === 0;
                  return (
                    <div
                      key={r.key}
                      className={cn(
                        'flex flex-1 flex-col items-center rounded-lg border py-1 px-1 text-center transition-colors',
                        isOverlap
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : isMissing
                          ? 'border-white/[0.04] bg-white/[0.02] opacity-50'
                          : 'border-emerald-500/30 bg-emerald-500/10'
                      )}
                      title={`${r.label}: ${count}`}
                    >
                      <Image
                        src={getPositionIconUrl(r.posKey)}
                        alt={r.label}
                        width={16}
                        height={16}
                        className="h-4 w-4 object-contain"
                        unoptimized
                      />
                      <span
                        className={cn(
                          'text-[10px] font-black mt-0.5',
                          isOverlap
                            ? 'text-amber-300'
                            : isMissing
                            ? 'text-zinc-500'
                            : 'text-emerald-300'
                        )}
                      >
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* OP.GG Style Side-by-Side Player Columns Grid */}
          <div
            className={cn(
              'grid gap-3.5',
              sortedPlayers.length === 1 && 'grid-cols-1 max-w-md',
              sortedPlayers.length === 2 && 'grid-cols-1 md:grid-cols-2',
              sortedPlayers.length === 3 && 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
              sortedPlayers.length === 4 && 'grid-cols-1 md:grid-cols-2 xl:grid-cols-4',
              sortedPlayers.length >= 5 && 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
            )}
          >
            {sortedPlayers.map((player) => (
              <PlayerMultiCard
                key={`${player.region}:${player.gameName}#${player.tagLine}`}
                player={player}
                locale={locale}
                t={t}
                onRemove={() => handleRemoveResultPlayer(player)}
              />
            ))}
          </div>
        </div>
      ) : (
        /* Empty State Tips */
        !isLoading && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-2">
            <div className="rounded-2xl border border-white/[0.07] bg-[#0c1017]/80 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mb-3">
                <ClipboardPaste className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-extrabold text-white mb-1">
                {t('multisearch.tip1Title')}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {t('multisearch.tip1Desc')}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-[#0c1017]/80 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 mb-3">
                <Users className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-extrabold text-white mb-1">
                {t('multisearch.tip2Title')}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {t('multisearch.tip2Desc')}
              </p>
            </div>

            <div className="rounded-2xl border border-white/[0.07] bg-[#0c1017]/80 p-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 mb-3">
                <Trophy className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-extrabold text-white mb-1">
                {t('multisearch.tip3Title')}
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                {t('multisearch.tip3Desc')}
              </p>
            </div>
          </div>
        )
      )}
    </div>
  );
}

interface PlayerMultiCardProps {
  player: MultiSearchPlayerResult;
  locale: string;
  t: (key: string, params?: Record<string, string | number>) => string;
  onRemove: () => void;
}

function PlayerMultiCard({ player, locale, t, onRemove }: PlayerMultiCardProps) {
  const profileUrl = `/${locale}/summoner/${player.region}/${encodeURIComponent(
    `${player.gameName}-${player.tagLine}`
  )}`;

  const solo = player.soloRank;
  const flex = player.flexRank;
  const summary = player.recentSummary;

  return (
    <div className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#0c1017]/95 shadow-xl overflow-hidden hover:border-white/[0.15] transition-colors">
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2 p-3.5 border-b border-white/[0.06] bg-white/[0.02]">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link href={profileUrl} className="relative shrink-0 group">
            <Image
              src={getProfileIconUrl(player.profileIconId || 29)}
              alt={player.gameName}
              width={40}
              height={40}
              className="h-10 w-10 rounded-xl border border-white/10 object-cover group-hover:border-amber-400/60 transition-colors"
              unoptimized
            />
            {player.summonerLevel > 0 && (
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 rounded bg-[#070a0f] border border-white/15 px-1 text-[9px] font-black text-zinc-300 leading-tight">
                {player.summonerLevel}
              </span>
            )}
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Link
                href={profileUrl}
                className="text-sm font-extrabold text-white hover:text-amber-300 transition-colors truncate"
                title={`${player.gameName}#${player.tagLine}`}
              >
                {player.gameName}
              </Link>
              <ExternalLink className="h-3 w-3 text-zinc-500 shrink-0" />
            </div>
            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
              <span className="text-[11px] font-semibold text-zinc-500">
                #{player.tagLine}
              </span>
              {player.premadeGroup && (
                <PremadeBadge group={player.premadeGroup} />
              )}
              {player.isUpdating && (
                <span
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-sky-400"
                  title={t('multisearch.syncingPlayer')}
                >
                  <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onRemove}
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-white/[0.06] transition-colors cursor-pointer"
          title={t('multisearch.removePlayer')}
          aria-label={t('multisearch.removePlayer')}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Not Found State */}
      {player.status === 'not_found' ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center min-h-[240px]">
          <ShieldAlert className="h-8 w-8 text-rose-400/80 mb-2" />
          <div className="text-sm font-bold text-zinc-200">
            {t('multisearch.notFoundTitle')}
          </div>
          <p className="text-xs text-zinc-500 mt-1">{t('multisearch.notFoundDesc')}</p>
        </div>
      ) : (
        <div className="flex flex-1 flex-col divide-y divide-white/[0.05]">
          {/* Rank Section */}
          <div className="p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <RankBadge tier={solo?.tier || 'UNRANKED'} size="md" showGlow={Boolean(solo)} />
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {t('multisearch.soloQueue')}
                  </div>
                  {solo ? (
                    <div className="text-xs font-black text-white truncate">
                      {formatTierName(solo.tier)}{' '}
                      {['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(solo.tier.toUpperCase())
                        ? ''
                        : solo.rank}{' '}
                      <span className="text-amber-400">{solo.leaguePoints} LP</span>
                    </div>
                  ) : (
                    <div className="text-xs font-bold text-zinc-500">
                      {t('multisearch.unranked')}
                    </div>
                  )}
                </div>
              </div>

              {solo && (
                <div className="text-right shrink-0">
                  <div className={cn('text-xs font-black', getWinrateColor(solo.winrate))}>
                    {solo.winrate}%
                  </div>
                  <div className="text-[10px] font-medium text-zinc-500">
                    {solo.wins}W {solo.losses}L
                  </div>
                </div>
              )}
            </div>

            {/* Flex Sub-row if ranked */}
            {flex && (
              <div className="flex items-center justify-between rounded-lg bg-white/[0.02] border border-white/[0.04] px-2.5 py-1 text-[11px]">
                <span className="text-zinc-500 font-semibold">
                  {t('multisearch.flexQueue')}:{' '}
                  <span className="text-zinc-300 font-bold">
                    {formatTierName(flex.tier)} {flex.rank} ({flex.leaguePoints} LP)
                  </span>
                </span>
                <span className={cn('font-bold', getWinrateColor(flex.winrate))}>
                  {flex.winrate}%
                </span>
              </div>
            )}
          </div>

          {/* Primary & Secondary Roles */}
          {player.roles.length > 0 && (
            <div className="px-3.5 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                {t('multisearch.mainRoles')}
              </div>
              <div className="flex items-center gap-1.5">
                {player.roles.slice(0, 2).map((r) => (
                  <div
                    key={r.role}
                    className="flex flex-1 items-center justify-between gap-1.5 rounded-lg border border-white/[0.06] bg-white/[0.025] px-2 py-1"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Image
                        src={getPositionIconUrl(r.role as PositionKey)}
                        alt={r.role}
                        width={14}
                        height={14}
                        className="h-3.5 w-3.5 shrink-0 object-contain"
                        unoptimized
                      />
                      <span className="text-[11px] font-bold text-zinc-200 truncate">
                        {r.role}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] font-bold text-zinc-400">
                        {r.percentage}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Performance Summary */}
          <div className="p-3.5">
            {summary ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                    {t('multisearch.recentGames', { count: summary.games })}
                  </span>
                  {summary.streak && (
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black border',
                        summary.streak.type === 'win'
                          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                      )}
                    >
                      {summary.streak.type === 'win' ? (
                        <Flame className="h-2.5 w-2.5" />
                      ) : (
                        <Snowflake className="h-2.5 w-2.5" />
                      )}
                      {summary.streak.type === 'win'
                        ? t('multisearch.winStreak', { count: summary.streak.count })
                        : t('multisearch.lossStreak', { count: summary.streak.count })}
                    </span>
                  )}
                </div>

                {/* W/L Progress Bar */}
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span className="text-zinc-300">
                      {summary.wins}W - {summary.losses}L
                    </span>
                    <span className={getWinrateColor(summary.winrate)}>{summary.winrate}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-rose-500/40 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 rounded-full transition-all"
                      style={{ width: `${summary.winrate}%` }}
                    />
                  </div>
                </div>

                {/* Avg KDA & Hero Score */}
                <div className="flex items-center justify-between text-[11px] pt-0.5">
                  <div>
                    <span className="text-zinc-500 mr-1">{t('multisearch.avgKda')}:</span>
                    <span className={cn('font-black', getKdaColor(summary.kda))}>
                      {summary.kda.toFixed(2)}
                    </span>
                    <span className="text-zinc-500 ml-1 text-[10px]">
                      ({summary.avgKills}/{summary.avgDeaths}/{summary.avgAssists})
                    </span>
                  </div>
                  {summary.avgHeroScore !== null && (
                    <span
                      className={cn(
                        'rounded-md border px-1.5 py-0.5 text-[10px] font-black',
                        getHeroScoreBadgeClass(summary.avgHeroScore)
                      )}
                      title={t('multisearch.avgHeroScore')}
                    >
                      HS {summary.avgHeroScore.toFixed(0)}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center py-3 text-xs text-zinc-500">
                {player.isUpdating ? (
                  <span className="inline-flex items-center gap-1.5 text-sky-400">
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    {t('multisearch.syncingPlayer')}
                  </span>
                ) : (
                  <span>{t('multisearch.noMatchesYet')}</span>
                )}
              </div>
            )}
          </div>

          {/* Top Champions */}
          <div className="p-3.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">
              {t('multisearch.topChampions')}
            </div>
            {player.topChampions.length > 0 ? (
              <div className="space-y-1.5">
                {player.topChampions.slice(0, 4).map((c) => (
                  <div
                    key={c.championId}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.02] px-2 py-1.5 border border-white/[0.04]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Image
                        src={getChampionIconUrl(c.championName)}
                        alt={c.championName}
                        width={24}
                        height={24}
                        className="h-6 w-6 rounded-md object-cover border border-white/10 shrink-0"
                        unoptimized
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-zinc-200 truncate">
                          {c.championName}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          {c.games}G ·{' '}
                          <span className={getKdaColor(c.kda)}>{c.kda.toFixed(1)} KDA</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className={cn('text-xs font-black', getWinrateColor(c.winrate))}>
                        {c.winrate}%
                      </div>
                      <div className="text-[10px] text-zinc-500">
                        {c.wins}W {c.losses}L
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-zinc-500 py-2">
                {t('multisearch.noMatchesYet')}
              </div>
            )}
          </div>

          {/* Recent Matches Strip */}
          <div className="p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                {t('multisearch.matchHistory')}
              </span>
              <Link
                href={profileUrl}
                className="text-[10px] font-bold text-amber-400 hover:text-amber-300 transition-colors"
              >
                {t('multisearch.viewProfile')} →
              </Link>
            </div>
            {player.recentMatches.length > 0 ? (
              <div className="space-y-1">
                {player.recentMatches.slice(0, 8).map((m) => (
                  <Link
                    key={m.matchId}
                    href={`/${locale}/match/${player.region}/${encodeURIComponent(m.matchId)}`}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-lg px-2 py-1 border transition-colors hover:brightness-110',
                      m.isRemake
                        ? 'bg-zinc-900/60 border-white/[0.05]'
                        : m.win
                        ? 'bg-emerald-500/[0.07] border-emerald-500/20'
                        : 'bg-rose-500/[0.07] border-rose-500/20'
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          'h-4 w-1 rounded-full shrink-0',
                          m.isRemake
                            ? 'bg-zinc-500'
                            : m.win
                            ? 'bg-emerald-400'
                            : 'bg-rose-400'
                        )}
                      />
                      <Image
                        src={getChampionIconUrl(m.championName)}
                        alt={m.championName}
                        width={20}
                        height={20}
                        className="h-5 w-5 rounded object-cover shrink-0"
                        unoptimized
                      />
                      <span className="text-[11px] font-bold text-zinc-200 tabular-nums">
                        {m.kills}/{m.deaths}/{m.assists}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
                      {typeof m.heroScore === 'number' && (
                        <span
                          className={cn(
                            'rounded px-1 py-0.5 font-black border',
                            getHeroScoreBadgeClass(m.heroScore)
                          )}
                        >
                          {Math.round(m.heroScore)}
                        </span>
                      )}
                      <span className="text-zinc-500 tabular-nums">
                        {formatTimeAgo(m.gameCreation, locale)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="text-[11px] text-zinc-500 py-2">
                {t('multisearch.noMatchesYet')}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
