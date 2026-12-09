import type {
  CompanionAbility,
  CompanionPersona,
  GamingPlatform,
  HighlightMoment,
  PlayMode,
  TacticalStyle,
} from '../types';

export const ASSETS = {
  animeStriker: '/src/assets/images/companion_anime_striker_1796776572560.jpg',
  cinemaVet: '/src/assets/images/companion_cinema_vet_1796776572280.jpg',
  cartoonAce: '/src/assets/images/companion_cartoon_ace_1796776571754.jpg',
  mechaAnalyst: '/src/assets/images/companion_mecha_analyst_1796776572515.jpg',
  phoneBridge: '/src/assets/images/studio_phone_bridge_1796776572517.jpg',
  clutchMoment: '/src/assets/images/highlight_clutch_moment_1796776572939.jpg',
} as const;

export const PLATFORMS: Array<{
  id: GamingPlatform;
  label: string;
  bridgeMethod: string;
  setupSummary: string;
  recommendedMode: string;
}> = [
  {
    id: 'PC',
    label: 'PC (Steam / Epic / Battle.net)',
    bridgeMethod: 'Live Window Capture + Voice Comms',
    setupSummary:
      'Share any game window or monitor at 1 FPS while keeping mic comms open—works with full-screen, windowed, and offline mods.',
    recommendedMode: 'Desktop Studio + Screen Watch',
  },
  {
    id: 'PS5',
    label: 'PlayStation 5',
    bridgeMethod: 'One-Tap Phone Bridge',
    setupSummary:
      'Press Connect Phone once, prop your phone under your TV or clip it to your controller, and jump straight into voice chat during single-player or party play.',
    recommendedMode: 'Phone Companion Mode',
  },
  {
    id: 'Xbox',
    label: 'Xbox Series X|S',
    bridgeMethod: 'Phone Voice & Camera Comms',
    setupSummary:
      'Pair your phone over Wi-Fi or 5G so your companion sits in your headset ear—calling flanks and roasting wipes across any Game Pass title.',
    recommendedMode: 'Phone Companion Mode',
  },
  {
    id: 'Switch',
    label: 'Nintendo Switch',
    bridgeMethod: 'Couch & Handheld Phone Link',
    setupSummary:
      'Built for offline and couch sessions. Keep your phone beside the dock or handheld to get lore hints, boss tells, and slapstick co-op banter.',
    recommendedMode: 'Offline / Single-Player',
  },
  {
    id: 'Steam Deck',
    label: 'Steam Deck / Handheld',
    bridgeMethod: 'Low-Latency Audio Link',
    setupSummary:
      'Run SquadLink on your phone beside your handheld without costing a single frame of Deck battery or FPS.',
    recommendedMode: 'Phone Companion Mode',
  },
  {
    id: 'Mobile',
    label: 'iOS & Android Games',
    bridgeMethod: 'On-Device Thumb Companion',
    setupSummary:
      'Switch straight into compact Phone Mode with one-thumb voice triggers and instant highlight clipping.',
    recommendedMode: 'Phone Companion Mode',
  },
];

export const PLAY_MODES: PlayMode[] = [
  'Offline / Single-Player',
  'Co-Op / Online',
  'Couch / Local',
];

export const TACTICAL_STYLES: TacticalStyle[] = [
  'Shotcaller',
  'Hype Friend',
  'Lore & Puzzle Whisperer',
  'Backseat Coach',
];

export const PRESET_COMPANIONS: CompanionPersona[] = [
  {
    id: 'preset_ren_anime',
    name: 'Ren "Crimson" Kurosawa',
    genre: 'Anime',
    sourceInspiration: 'Shonen Battle Anime Rival',
    tagline: 'Hot-blooded rival who roasts sloppy dodges and screams for comebacks',
    personality:
      'Fiercely competitive anime rival who treats every boss fight or ranked match like a tournament arc finale. Acts tough when you mess up, then locks in dead serious the second your HP drops below 20%.',
    trashTalkStyle:
      'Dramatic shonen disbelief ("Did you just roll straight into that cleave?!"), then explosive hype ("NOW! Break their stance!")',
    voiceName: 'Puck',
    voiceStylePrompt: 'Energetic, fast-paced, bold young anime rival with expressive punchy delivery',
    avatarColor: '#EF4444',
    avatarUrl: ASSETS.animeStriker,
    isPreset: true,
  },
  {
    id: 'preset_jack_movie',
    name: 'Jack "Brick" Mercer',
    genre: 'Movie',
    sourceInspiration: '90s Action Cinema Tactician',
    tagline: 'Gravel-voiced veteran wingman with dry one-liners and cold flanks',
    personality:
      'Seasoned action-movie squad leader who has seen a thousand ambushes. Speaks calmly under chaotic gunfire, calls reload timings and cover angles, and delivers deadpan one-liners whenever you walk into a trap.',
    trashTalkStyle:
      'Dry, gravelly cinema quips ("Nice peek. Want me to write your obituary now or after respawn?")',
    voiceName: 'Fenrir',
    voiceStylePrompt: 'Deep, gravelly, calm tactical action-movie veteran with dry deadpan humor',
    avatarColor: '#D97706',
    avatarUrl: ASSETS.cinemaVet,
    isPreset: true,
  },
  {
    id: 'preset_zippy_cartoon',
    name: 'Zippy "Bolt" Vance',
    genre: 'Cartoon',
    sourceInspiration: 'Saturday-Morning Arcade Sidekick',
    tagline: 'Unstoppable cartoon hype machine with slapstick sound-effect banter',
    personality:
      'Hyper-expressive cartoon sidekick straight out of an animated arcade series. Celebrates tiny wins like world records, turns embarrassing deaths into comedy sketches, and spots hidden collectibles fast.',
    trashTalkStyle:
      'Playful cartoon teasing ("BEEP BEEP! You forgot to heal again, genius—classic!")',
    voiceName: 'Zephyr',
    voiceStylePrompt: 'Bright, bouncy, mischievous cartoon sidekick with lively comic timing',
    avatarColor: '#3B82F6',
    avatarUrl: ASSETS.cartoonAce,
    isPreset: true,
  },
  {
    id: 'preset_aria_mecha',
    name: 'Aria-07',
    genre: 'Anime',
    sourceInspiration: 'Mecha Cockpit Combat Analyst',
    tagline: 'Razor-sharp tactical co-pilot with surgical frame-data reads',
    personality:
      'Composed mecha-anime flight tactician who tracks boss patterns, cooldown windows, and stamina economy. Keeps comms crisp and analytical with subtle, biting dry sarcasm whenever you ignore the gameplan.',
    trashTalkStyle:
      'Clinical deadpan burns ("Statistically impressive. Nobody else has died to that sweep three times in a row.")',
    voiceName: 'Kore',
    voiceStylePrompt: 'Crisp, poised, razor-sharp anime tactical officer with subtle dry wit',
    avatarColor: '#0EA5E9',
    avatarUrl: ASSETS.mechaAnalyst,
    isPreset: true,
  },
];

export const STARTER_ABILITIES: CompanionAbility[] = [
  {
    id: 'starter_ability_death_roast',
    name: 'Wipe Counter & Roast',
    description: 'Tracks every death or round loss in the session and escalates the trash talk.',
    category: 'Banter',
    triggerPhrase: 'Just died / got wiped',
    behaviorInstruction:
      'Keep a running mental tally of player deaths this session. Roast the mistake with escalating comedic intensity each time while offering one quick fix so they do not repeat it.',
    quickTriggerLabel: 'I Just Died',
    effectSummary: 'Tracks session deaths and fires custom in-character roasts + 1-line fix.',
    enabled: true,
  },
  {
    id: 'starter_ability_boss_read',
    name: 'Boss Tell & Phase Callout',
    description: 'Calls out phase transitions, heal windows, and aggression pacing in solo RPGs.',
    category: 'Tactical',
    triggerPhrase: 'Boss phase 2 / Low HP',
    behaviorInstruction:
      'When the player enters a boss phase transition or shares a frame, immediately call out spacing, stamina/heal discipline, and punish windows in 2 punchy sentences.',
    quickTriggerLabel: 'Boss Phase Call',
    effectSummary: 'Delivers fast boss spacing, punish, and heal timing calls.',
    enabled: true,
  },
];

export const QUICK_GAME_EVENTS = [
  { label: 'Clutch Play!', prompt: 'I just pulled off an insane clutch play—react and check if we should clip it!' },
  { label: 'Just Wiped', prompt: 'I just died in the dumbest way possible. Give me your honest reaction and what I missed.' },
  { label: 'What Next?', prompt: 'Quick strategy check: what should my next move or build priority be right here?' },
  { label: 'Clip That!', prompt: 'Clip that moment right now for my highlight reel and drop your signature line!' },
];

export const SAMPLE_STARTER_HIGHLIGHT: HighlightMoment = {
  id: 'sample_highlight_1',
  gameTitle: 'Elden Ring: Shadow Run',
  platform: 'PS5',
  companionId: 'preset_ren_anime',
  companionName: 'Ren "Crimson" Kurosawa',
  voiceName: 'Puck',
  title: 'One-HP Boss Parry Finish',
  momentType: 'Clutch',
  companionReaction:
    'NO WAY YOU PARRIED ON ONE PIXEL OF HEALTH! Tell the lobby to pack their bags—that was pure main-character energy!',
  playerNote: 'Captured from Phone Bridge during offline boss attempt #11.',
  thumbnailAsset: ASSETS.clutchMoment,
  durationLabel: '0:24',
};
