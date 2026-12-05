export const DEFAULT_TAG_BY_REGION: Record<string, string> = {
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

const JOIN_PATTERNS: RegExp[] = [
  /^(.+?)\s+joined the lobby\.?$/i,
  /^(.+?)\s+has joined the lobby\.?$/i,
  /^(.+?)\s+joined the room\.?$/i,
  /^(.+?)\s+ist der lobby beigetreten\.?$/i,
  /^(.+?)\s+hat die lobby betreten\.?$/i,
  /^(.+?)\s+ist dem chat beigetreten\.?$/i,
  /^(.+?)\s+a rejoint le salon\.?$/i,
  /^(.+?)\s+a rejoint la salle\.?$/i,
  /^(.+?)\s+se ha unido a la sala\.?$/i,
  /^(.+?)\s+se unió a la sala\.?$/i,
  /^(.+?)\s+entró al lobby\.?$/i,
  /^(.+?)\s+entrou no saguão\.?$/i,
  /^(.+?)\s+entrou na sala\.?$/i,
  /^(.+?)\s+è entrato nella lobby\.?$/i,
  /^(.+?)\s+dołączył do poczekalni\.?$/i,
  /^(.+?)\s+lobiye katıldı\.?$/i,
  /^(.+?)\s+присоединился к лобби\.?$/i,
  /^(.+?)\s*님이 로비에 참가하셨습니다\.?$/i,
  /^(.+?)\s*がロビーに参加しました。?$/i,
];

const LEAVE_PATTERNS: RegExp[] = [
  /^(.+?)\s+left the lobby\.?$/i,
  /^(.+?)\s+left the room\.?$/i,
  /^(.+?)\s+hat die lobby verlassen\.?$/i,
  /^(.+?)\s+verließ die lobby\.?$/i,
  /^(.+?)\s+a quitté le salon\.?$/i,
  /^(.+?)\s+salió de la sala\.?$/i,
  /^(.+?)\s+saiu do saguão\.?$/i,
  /^(.+?)\s+è uscito dalla lobby\.?$/i,
  /^(.+?)\s+opuścił poczekalnię\.?$/i,
  /^(.+?)\s+lobiden ayrıldı\.?$/i,
  /^(.+?)\s+покинул лобби\.?$/i,
  /^(.+?)\s*님이 로비에서 나가셨습니다\.?$/i,
  /^(.+?)\s*がロビーから退出しました。?$/i,
];

export function stripInvisibleCharacters(input: string): string {
  return input.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}

function normalizeRiotIdToken(token: string, defaultTag: string): string | null {
  const cleaned = stripInvisibleCharacters(token).trim();
  if (!cleaned) return null;

  // Ignore pure chat messages like "Player #TAG: hi mid pls"
  const colonIdx = cleaned.indexOf(':');
  if (colonIdx > 0 && !cleaned.slice(0, colonIdx).includes('#')) {
    return null;
  }

  // Handle "Name #TAG" (spaces before/after #)
  if (cleaned.includes('#')) {
    const hashIdx = cleaned.indexOf('#');
    const gameName = cleaned.slice(0, hashIdx).trim();
    const rawTag = cleaned.slice(hashIdx + 1).trim();
    // If someone pasted "Name #TAG: chat message", stop at whitespace/colon if tag has trailing text
    const tagLine = rawTag.split(/[:\s]+/)[0]?.trim() || defaultTag;
    if (!gameName || gameName.length > 32) return null;
    return `${gameName}#${tagLine}`;
  }

  // Skip obvious multi-word non-RiotID sentences if there is no '#'
  if (cleaned.split(/\s+/).length > 4) return null;
  if (cleaned.length > 32) return null;

  return `${cleaned}#${defaultTag}`;
}

export interface ParsedMultiSearchResult {
  summoners: string[];
  totalDetected: number;
  truncated: boolean;
}

/**
 * Parses League of Legends champion select lobby chat logs, comma/semicolon-separated
 * Riot IDs, or newline-separated player names into deduplicated `GameName#TagLine` entries.
 */
export function parseMultiSearchInput(
  rawInput: string,
  region = 'euw',
  maxPlayers = 10
): ParsedMultiSearchResult {
  if (!rawInput || !rawInput.trim()) {
    return { summoners: [], totalDetected: 0, truncated: false };
  }

  const defaultTag = DEFAULT_TAG_BY_REGION[region.toLowerCase()] || region.toUpperCase();
  const normalizedInput = stripInvisibleCharacters(rawInput);

  // Split by newlines, commas, or semicolons
  const rawChunks = normalizedInput
    .split(/[\r\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const orderedKeys: string[] = [];
  const keyToDisplay = new Map<string, string>();

  const addPlayer = (rawName: string) => {
    const normalized = normalizeRiotIdToken(rawName, defaultTag);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (!keyToDisplay.has(key)) {
      orderedKeys.push(key);
      keyToDisplay.set(key, normalized);
    }
  };

  const removePlayer = (rawName: string) => {
    const normalized = normalizeRiotIdToken(rawName, defaultTag);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (keyToDisplay.has(key)) {
      keyToDisplay.delete(key);
      const idx = orderedKeys.indexOf(key);
      if (idx !== -1) orderedKeys.splice(idx, 1);
    }
  };

  for (const chunk of rawChunks) {
    let matchedLeave = false;
    for (const pattern of LEAVE_PATTERNS) {
      const m = chunk.match(pattern);
      if (m && m[1]) {
        removePlayer(m[1]);
        matchedLeave = true;
        break;
      }
    }
    if (matchedLeave) continue;

    let matchedJoin = false;
    for (const pattern of JOIN_PATTERNS) {
      const m = chunk.match(pattern);
      if (m && m[1]) {
        addPlayer(m[1]);
        matchedJoin = true;
        break;
      }
    }
    if (matchedJoin) continue;

    // Ignore chat lines like "Agurin #EUW: glhf" when pasting full lobby chat
    if (/^.+?#.+?:\s+/.test(chunk)) {
      const prefix = chunk.split(':')[0];
      if (prefix) addPlayer(prefix);
      continue;
    }

    addPlayer(chunk);
  }

  const allPlayers = orderedKeys.map((k) => keyToDisplay.get(k)!);
  return {
    summoners: allPlayers.slice(0, maxPlayers),
    totalDetected: allPlayers.length,
    truncated: allPlayers.length > maxPlayers,
  };
}

/**
 * Checks whether a string pasted into the standard SearchBar looks like a
 * Multi-Search lobby paste or multiple summoners.
 */
export function isMultiSearchInput(rawInput: string): boolean {
  if (!rawInput) return false;
  const cleaned = stripInvisibleCharacters(rawInput).trim();
  if (!cleaned) return false;

  if (JOIN_PATTERNS.some((re) => cleaned.split(/[\r\n]+/).some((line) => re.test(line.trim())))) {
    return true;
  }

  if (/[\r\n,;]/.test(cleaned)) {
    const parsed = parseMultiSearchInput(cleaned);
    return parsed.summoners.length >= 2;
  }

  return false;
}
