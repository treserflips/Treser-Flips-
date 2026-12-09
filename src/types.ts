export type GamingPlatform = 'PC' | 'PS5' | 'Xbox' | 'Switch' | 'Steam Deck' | 'Mobile';

export type PlayMode = 'Offline / Single-Player' | 'Co-Op / Online' | 'Couch / Local';

export type CompanionGenre = 'Anime' | 'Movie' | 'Cartoon' | 'Original';

export type MomentType = 'Clutch' | 'Epic Fail' | 'Trash Talk' | 'Boss Clear' | 'Strategy Call';

export type AbilityCategory = 'Tactical' | 'Banter' | 'Memory' | 'Vision' | 'Highlight';

export type TacticalStyle = 'Shotcaller' | 'Hype Friend' | 'Lore & Puzzle Whisperer' | 'Backseat Coach';

export interface VoiceOption {
  id: string;
  display_name: string;
  description?: string;
  gender?: string;
  language_code?: string;
  accent?: string;
  pitch?: string;
}

export interface CompanionPersona {
  id: string;
  ownerId?: string;
  name: string;
  genre: CompanionGenre;
  sourceInspiration: string;
  tagline: string;
  personality: string;
  trashTalkStyle: string;
  voiceName: string;
  voiceStylePrompt: string;
  avatarColor: string;
  avatarUrl?: string;
  isPreset?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CompanionAbility {
  id: string;
  ownerId?: string;
  name: string;
  description: string;
  category: AbilityCategory;
  triggerPhrase: string;
  behaviorInstruction: string;
  quickTriggerLabel: string;
  effectSummary: string;
  enabled: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SessionMessage {
  id: string;
  ownerId?: string;
  role: 'user' | 'companion' | 'event';
  text: string;
  timestampLabel?: string;
  createdAt?: unknown;
}

export interface GamingSession {
  id: string;
  ownerId?: string;
  gameTitle: string;
  platform: GamingPlatform;
  playMode: PlayMode;
  companionId: string;
  companionName: string;
  status: 'active' | 'completed';
  summary: string;
  memorableQuotes: string[];
  playerTendencies: string;
  durationSeconds: number;
  startedAt?: unknown;
  endedAt?: unknown;
  updatedAt?: unknown;
}

export interface HighlightMoment {
  id: string;
  ownerId?: string;
  sessionId?: string;
  gameTitle: string;
  platform: GamingPlatform;
  companionId: string;
  companionName: string;
  voiceName: string;
  title: string;
  momentType: MomentType;
  companionReaction: string;
  playerNote: string;
  thumbnailAsset: string;
  durationLabel: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  preferredPlatform: GamingPlatform;
  banterLevel: 1 | 2 | 3;
  activeCompanionId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PhoneLinkState {
  pairCode: string;
  ownerId?: string;
  platform: GamingPlatform;
  gameTitle: string;
  companionId: string;
  phoneConnected: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}
