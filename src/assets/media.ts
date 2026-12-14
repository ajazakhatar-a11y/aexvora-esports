import aexvoraHeroArena from './images/aexvora_hero_arena_1797130573138.jpg';
import avatarEsportsPro from './images/avatar_esports_pro_1797130572878.jpg';
import avatarProPlayer1 from './images/avatar_pro_player_1_1797130824749.jpg';
import bannerBermudaClash from './images/banner_bermuda_clash_1797130821144.jpg';
import bannerKalahariShowdown from './images/banner_kalahari_showdown_1797130823041.jpg';
import bannerPurgatoryCup from './images/banner_purgatory_cup_1797130823719.jpg';
import heroEsportsArena from './images/hero_esports_arena_1797130820939.jpg';
import tournamentBermudaClash from './images/tournament_bermuda_clash_1797130572088.jpg';
import tournamentKalahariDesert from './images/tournament_kalahari_desert_1797130572711.jpg';
import tournamentPurgatoryNight from './images/tournament_purgatory_night_1797130572457.jpg';

export const DEFAULT_AVATAR_URL = avatarProPlayer1;
export const HERO_ARENA_URL = heroEsportsArena;

export const TOURNAMENT_BANNERS: Record<string, string> = {
  Bermuda: bannerBermudaClash,
  Purgatory: bannerPurgatoryCup,
  Kalahari: bannerKalahariShowdown,
  Arena: heroEsportsArena,
};

const LEGACY_ASSET_MAP: Record<string, string> = {
  '/src/assets/images/aexvora_hero_arena_1797130573138.jpg': aexvoraHeroArena,
  '/src/assets/images/avatar_esports_pro_1797130572878.jpg': avatarEsportsPro,
  '/src/assets/images/avatar_pro_player_1_1797130824749.jpg': avatarProPlayer1,
  '/src/assets/images/banner_bermuda_clash_1797130821144.jpg': bannerBermudaClash,
  '/src/assets/images/banner_kalahari_showdown_1797130823041.jpg': bannerKalahariShowdown,
  '/src/assets/images/banner_purgatory_cup_1797130823719.jpg': bannerPurgatoryCup,
  '/src/assets/images/hero_esports_arena_1797130820939.jpg': heroEsportsArena,
  '/src/assets/images/tournament_bermuda_clash_1797130572088.jpg': tournamentBermudaClash,
  '/src/assets/images/tournament_kalahari_desert_1797130572711.jpg': tournamentKalahariDesert,
  '/src/assets/images/tournament_purgatory_night_1797130572457.jpg': tournamentPurgatoryNight,
};

export function resolveAssetUrl(url?: string | null, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed) return fallback;
  return LEGACY_ASSET_MAP[trimmed] || trimmed;
}
