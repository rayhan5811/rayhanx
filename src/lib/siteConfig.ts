export interface SocialEntry {
  id: string;
  name: string;
  url: string;
  placeholder?: string;
  color?: string;
  enabled: boolean;
}

export interface SiteConfigPayload {
  displayName: string;
  nameTypewriter: boolean;
  nameCursor: boolean;
  nameStyle: 'gradient' | 'solid';
  nameColor: string;
  bio: string;
  bioFont: string;
  bioColor: string;
  bioSize: number;
  location: string;
  showLocation: boolean;
  cardAlign: 'center' | 'left';
  avatarSize: number;
  showAvatarRing: boolean;
  syncDiscordAvatar: boolean;
  showDiscord: boolean;
  discordUser: string;
  discordTag: string;
  discordStatus: string;
  discordPresence: 'online' | 'idle' | 'dnd' | 'offline';
  discordUrl: string;
  showDiscordBadges: boolean;
  badgeNitro: boolean;
  badgeBoost: boolean;
  badgeYears: boolean;
  badgeHype: boolean;
  audioMode: 'custom' | 'video';
  customAudioName: string;
  volume: number;
  startMuted: boolean;
  showSoundBtn: boolean;
  showBgVideo: boolean;
  bgColor: string;
  blur: number;
  opacity: number;
  bgBlur: number;
  bgDarkness: number;
  vignette: number;
  cardRadius: number;
  cardWidth: number;
  borderWidth: number;
  borderColor: string;
  cardTint: string;
  glowColor: string;
  glowStrength: number;
  showTopCreature: boolean;
  showBottomCreature: boolean;
  enableCardTilt: boolean;
  enableCustomCursor: boolean;
  socialSize: number;
  socialGap: number;
  socialGlow: boolean;
  socialLabels: boolean;
  socialMono: boolean;
  introEnabled: boolean;
  quote1: string;
  quote2: string;
  quote3: string;
  enterText: string;
  introSpeed: number;
  showQuoteCursor: boolean;
  socials: SocialEntry[];
}

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function clampHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_COLOR_RE.test(val) ? val : fallback;
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function toBool(val: unknown, fallback: boolean): boolean {
  return typeof val === 'boolean' ? val : fallback;
}

function toEnum<T extends string>(val: unknown, allowed: readonly T[], fallback: T): T {
  return typeof val === 'string' && (allowed as readonly string[]).includes(val)
    ? (val as T)
    : fallback;
}

function sanitizeSocials(raw: unknown): SocialEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .slice(0, 80)
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const entry: SocialEntry = {
        id: clampStr(item.id, 40, 'custom').replace(/[^a-zA-Z0-9_-]/g, '') || 'custom',
        name: clampStr(item.name, 60, 'Link'),
        url: clampStr(item.url, 400, ''),
        enabled: toBool(item.enabled, true),
      };
      if (typeof item.placeholder === 'string') {
        entry.placeholder = clampStr(item.placeholder, 120, 'https://...');
      }
      if (typeof item.color === 'string' && HEX_COLOR_RE.test(item.color)) {
        entry.color = item.color;
      }
      return entry;
    });
}

/**
 * Sanitizes outgoing config to strictly match firebase-blueprint.json (SiteConfigPublic)
 * and Firestore security rules. Explicitly drops adminPassword and any base64 media fields.
 */
export function sanitizeSiteConfig(raw: Record<string, unknown>): SiteConfigPayload {
  return {
    displayName: clampStr(raw.displayName, 80, '! RAYHAN'),
    nameTypewriter: toBool(raw.nameTypewriter, true),
    nameCursor: toBool(raw.nameCursor, true),
    nameStyle: toEnum(raw.nameStyle, ['gradient', 'solid'], 'gradient'),
    nameColor: clampHex(raw.nameColor, '#ffffff'),
    bio: clampStr(raw.bio, 300, ''),
    bioFont: clampStr(raw.bioFont, 60, 'Cinzel'),
    bioColor: clampHex(raw.bioColor, '#ffe4e6'),
    bioSize: clampNum(raw.bioSize, 10, 32, 14),
    location: clampStr(raw.location, 80, ''),
    showLocation: toBool(raw.showLocation, true),
    cardAlign: toEnum(raw.cardAlign, ['center', 'left'], 'center'),
    avatarSize: clampNum(raw.avatarSize, 60, 180, 112),
    showAvatarRing: toBool(raw.showAvatarRing, true),
    syncDiscordAvatar: toBool(raw.syncDiscordAvatar, true),
    showDiscord: toBool(raw.showDiscord, true),
    discordUser: clampStr(raw.discordUser, 80, ''),
    discordTag: clampStr(raw.discordTag, 40, ''),
    discordStatus: clampStr(raw.discordStatus, 80, ''),
    discordPresence: toEnum(raw.discordPresence, ['online', 'idle', 'dnd', 'offline'], 'online'),
    discordUrl: clampStr(raw.discordUrl, 300, ''),
    showDiscordBadges: toBool(raw.showDiscordBadges, true),
    badgeNitro: toBool(raw.badgeNitro, true),
    badgeBoost: toBool(raw.badgeBoost, true),
    badgeYears: toBool(raw.badgeYears, true),
    badgeHype: toBool(raw.badgeHype, true),
    audioMode: toEnum(raw.audioMode, ['custom', 'video'], 'custom'),
    customAudioName: clampStr(raw.customAudioName, 120, ''),
    volume: clampNum(raw.volume, 0, 1, 0.35),
    startMuted: toBool(raw.startMuted, false),
    showSoundBtn: toBool(raw.showSoundBtn, true),
    showBgVideo: toBool(raw.showBgVideo, true),
    bgColor: clampHex(raw.bgColor, '#050510'),
    blur: clampNum(raw.blur, 0, 40, 5),
    opacity: clampNum(raw.opacity, 0, 100, 16),
    bgBlur: clampNum(raw.bgBlur, 0, 40, 0),
    bgDarkness: clampNum(raw.bgDarkness, 0, 100, 0),
    vignette: clampNum(raw.vignette, 0, 100, 100),
    cardRadius: clampNum(raw.cardRadius, 0, 60, 26),
    cardWidth: clampNum(raw.cardWidth, 260, 720, 405),
    borderWidth: clampNum(raw.borderWidth, 0, 12, 1),
    borderColor: clampHex(raw.borderColor, '#f43f5e'),
    cardTint: clampHex(raw.cardTint, '#0c0a18'),
    glowColor: clampHex(raw.glowColor, '#e11d48'),
    glowStrength: clampNum(raw.glowStrength, 0, 120, 38),
    showTopCreature: toBool(raw.showTopCreature, true),
    showBottomCreature: toBool(raw.showBottomCreature, true),
    enableCardTilt: toBool(raw.enableCardTilt, true),
    enableCustomCursor: toBool(raw.enableCustomCursor, true),
    socialSize: clampNum(raw.socialSize, 12, 48, 22),
    socialGap: clampNum(raw.socialGap, 0, 48, 16),
    socialGlow: toBool(raw.socialGlow, true),
    socialLabels: toBool(raw.socialLabels, false),
    socialMono: toBool(raw.socialMono, false),
    introEnabled: toBool(raw.introEnabled, true),
    quote1: clampStr(raw.quote1, 320, ''),
    quote2: clampStr(raw.quote2, 320, ''),
    quote3: clampStr(raw.quote3, 320, ''),
    enterText: clampStr(raw.enterText, 80, 'Click to enter'),
    introSpeed: clampNum(raw.introSpeed, 10, 200, 42),
    showQuoteCursor: toBool(raw.showQuoteCursor, true),
    socials: sanitizeSocials(raw.socials),
  };
}
