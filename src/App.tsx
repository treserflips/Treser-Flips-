import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Film, Gamepad2, Mic, Users } from 'lucide-react';
import { CharacterRoster } from './components/CharacterRoster';
import { FloatingOrangeOrb } from './components/FloatingOrangeOrb';
import { HighlightReel } from './components/HighlightReel';
import { LiveSessionStudio } from './components/LiveSessionStudio';
import { PlatformHub } from './components/PlatformHub';
import { useLiveVoice } from './hooks/useLiveVoice';
import {
  PRESET_COMPANIONS,
  SAMPLE_STARTER_HIGHLIGHT,
  STARTER_ABILITIES,
} from './data/presets';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeFirestoreId,
} from './firebase';
import type {
  AbilityCategory,
  CompanionAbility,
  CompanionPersona,
  GamingPlatform,
  GamingSession,
  HighlightMoment,
  PlayMode,
  SessionMessage,
  TacticalStyle,
} from './types';

type ActiveTab = 'live' | 'characters' | 'highlights' | 'platforms';

function generatePairCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'SQ';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export default function App() {
  const initialPair = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    const code = (params.get('pair') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return code.length >= 4 ? code : '';
  }, []);

  const [activeTab, setActiveTab] = useState<ActiveTab>('live');
  const [phoneMode, setPhoneMode] = useState<boolean>(Boolean(initialPair));
  const [pairCode] = useState<string>(initialPair || generatePairCode());
  const [phoneConnected, setPhoneConnected] = useState(Boolean(initialPair));

  // Auth State
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  // Studio State
  const [customCompanions, setCustomCompanions] = useState<CompanionPersona[]>([]);
  const [activeCompanionId, setActiveCompanionId] = useState<string>(
    PRESET_COMPANIONS[0].id,
  );
  const [gameTitle, setGameTitle] = useState('Elden Ring');
  const [platform, setPlatform] = useState<GamingPlatform>('PS5');
  const [playMode, setPlayMode] = useState<PlayMode>('Offline / Single-Player');
  const [banterLevel, setBanterLevel] = useState<1 | 2 | 3>(2);
  const [tacticalStyle, setTacticalStyle] = useState<TacticalStyle>('Shotcaller');

  const [abilities, setAbilities] = useState<CompanionAbility[]>(STARTER_ABILITIES);
  const [sessions, setSessions] = useState<GamingSession[]>([]);
  const [highlights, setHighlights] = useState<HighlightMoment[]>([
    SAMPLE_STARTER_HIGHLIGHT,
  ]);
  const [messages, setMessages] = useState<SessionMessage[]>([]);
  const [sessionSeconds, setSessionSeconds] = useState(0);
  const [externalClipNotice, setExternalClipNotice] = useState<string | null>(null);

  const pairWsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSessionSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const allCompanions = useMemo(
    () => [...customCompanions, ...PRESET_COMPANIONS],
    [customCompanions],
  );

  const activeCompanion = useMemo(
    () =>
      allCompanions.find((c) => c.id === activeCompanionId) ||
      PRESET_COMPANIONS[0],
    [allCompanions, activeCompanionId],
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Load user cloud data when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    let active = true;

    const loadUserData = async () => {
      const uid = user.uid;

      // Ensure user profile exists
      const userRef = doc(db, 'users', uid);
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid,
            displayName: (user.displayName || 'Player').slice(0, 80),
            email: (user.email || 'player@example.com').slice(0, 120),
            photoURL: (user.photoURL || '').slice(0, 500),
            preferredPlatform: platform,
            banterLevel,
            activeCompanionId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const data = snap.data() as {
            preferredPlatform?: GamingPlatform;
            banterLevel?: 1 | 2 | 3;
            activeCompanionId?: string;
          };
          if (active) {
            if (data.preferredPlatform) setPlatform(data.preferredPlatform);
            if (data.banterLevel) setBanterLevel(data.banterLevel);
            if (data.activeCompanionId) setActiveCompanionId(data.activeCompanionId);
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
      }

      // Load custom companions
      try {
        const qComp = query(
          collection(db, 'companions'),
          where('ownerId', '==', uid),
          limit(30),
        );
        const snap = await getDocs(qComp);
        if (active) {
          setCustomCompanions(
            snap.docs.map((d) => d.data() as CompanionPersona),
          );
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'companions');
      }

      // Load custom abilities
      try {
        const qAb = query(
          collection(db, 'abilities'),
          where('ownerId', '==', uid),
          limit(30),
        );
        const snap = await getDocs(qAb);
        if (active && snap.docs.length > 0) {
          const cloudAbilities = snap.docs.map((d) => d.data() as CompanionAbility);
          setAbilities([...cloudAbilities, ...STARTER_ABILITIES]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'abilities');
      }

      // Load past sessions
      try {
        const qSess = query(
          collection(db, 'sessions'),
          where('ownerId', '==', uid),
          limit(25),
        );
        const snap = await getDocs(qSess);
        if (active) {
          const loaded = snap.docs.map((d) => d.data() as GamingSession);
          loaded.sort((a, b) => {
            const ta = (a.startedAt as { seconds?: number })?.seconds ?? 0;
            const tb = (b.startedAt as { seconds?: number })?.seconds ?? 0;
            return tb - ta;
          });
          setSessions(loaded);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'sessions');
      }

      // Load highlight reel moments
      try {
        const qHigh = query(
          collection(db, 'highlights'),
          where('ownerId', '==', uid),
          limit(40),
        );
        const snap = await getDocs(qHigh);
        if (active) {
          const loaded = snap.docs.map((d) => d.data() as HighlightMoment);
          loaded.sort((a, b) => {
            const ta = (a.createdAt as { seconds?: number })?.seconds ?? 0;
            const tb = (b.createdAt as { seconds?: number })?.seconds ?? 0;
            return tb - ta;
          });
          setHighlights([...loaded, SAMPLE_STARTER_HIGHLIGHT]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'highlights');
      }
    };

    void loadUserData();
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Real-time Phone Pairing WebSocket Bridge (/ws/pair)
  useEffect(() => {
    if (!pairCode) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const role = initialPair ? 'phone' : 'studio';
    const ws = new WebSocket(
      `${protocol}//${window.location.host}/ws/pair?code=${encodeURIComponent(pairCode)}&role=${role}`,
    );
    pairWsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          peerCount?: number;
          gameTitle?: string;
          platform?: GamingPlatform;
          companionId?: string;
          role?: 'user' | 'companion' | 'event';
          text?: string;
        };
        if (msg.type === 'room-ready' || msg.type === 'peer-joined' || msg.type === 'peer-left') {
          setPhoneConnected((msg.peerCount ?? 1) > 1);
        } else if (msg.type === 'state-sync') {
          if (msg.gameTitle) setGameTitle(msg.gameTitle);
          if (msg.platform) setPlatform(msg.platform);
          if (msg.companionId) setActiveCompanionId(msg.companionId);
        } else if (msg.type === 'transcript' && msg.text && msg.role) {
          setMessages((prev) => [
            ...prev,
            { id: `sync_${Date.now()}_${Math.random()}`, role: msg.role!, text: msg.text! },
          ]);
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
      pairWsRef.current = null;
    };
  }, [pairCode, initialPair]);

  // Sync studio state changes to paired phone
  useEffect(() => {
    if (pairWsRef.current?.readyState === WebSocket.OPEN) {
      pairWsRef.current.send(
        JSON.stringify({
          type: 'state-sync',
          gameTitle,
          platform,
          companionId: activeCompanionId,
        }),
      );
    }
  }, [gameTitle, platform, activeCompanionId]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setCustomCompanions([]);
    setSessions([]);
    setAbilities(STARTER_ABILITIES);
    setHighlights([SAMPLE_STARTER_HIGHLIGHT]);
  };

  const handleAppendMessage = (msg: Omit<SessionMessage, 'id'>) => {
    setMessages((prev) => [
      ...prev,
      { ...msg, id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` },
    ]);
  };

  const handleSelectCompanion = async (companion: CompanionPersona) => {
    setActiveCompanionId(companion.id);
    setActiveTab('live');
    if (user) {
      const uid = user.uid;
      try {
        await updateDoc(doc(db, 'users', uid), {
          activeCompanionId: sanitizeFirestoreId(companion.id),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }
  };

  const handleCreateCompanion = async (companionData: Omit<CompanionPersona, 'id'>) => {
    const id = sanitizeFirestoreId(`comp_${Date.now()}`);
    const newCompanion: CompanionPersona = { ...companionData, id };

    if (user) {
      try {
        await setDoc(doc(db, 'companions', id), {
          id,
          ownerId: user.uid,
          name: newCompanion.name.slice(0, 60),
          genre: newCompanion.genre,
          sourceInspiration: newCompanion.sourceInspiration.slice(0, 80),
          tagline: newCompanion.tagline.slice(0, 120),
          personality: newCompanion.personality.slice(0, 1000),
          trashTalkStyle: newCompanion.trashTalkStyle.slice(0, 400),
          voiceName: newCompanion.voiceName.slice(0, 64),
          voiceStylePrompt: newCompanion.voiceStylePrompt.slice(0, 240),
          avatarColor: newCompanion.avatarColor.slice(0, 24),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `companions/${id}`);
      }
    }

    setCustomCompanions((prev) => [newCompanion, ...prev]);
    setActiveCompanionId(id);
    setActiveTab('live');
  };

  const handleDeleteCompanion = async (companionId: string) => {
    if (user) {
      try {
        await deleteDoc(doc(db, 'companions', companionId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `companions/${companionId}`);
      }
    }
    setCustomCompanions((prev) => prev.filter((c) => c.id !== companionId));
    if (activeCompanionId === companionId) {
      setActiveCompanionId(PRESET_COMPANIONS[0].id);
    }
  };

  const handleForgeAbility = async (description: string) => {
    const res = await fetch('/api/gemini/forge-ability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        description,
        companionName: activeCompanion.name,
        gameTitle,
      }),
    });
    const data = (await res.json()) as {
      name?: string;
      category?: AbilityCategory;
      triggerPhrase?: string;
      behaviorInstruction?: string;
      quickTriggerLabel?: string;
      effectSummary?: string;
      error?: string;
    };

    if (!res.ok || !data.name) {
      throw new Error(data.error || 'Could not forge ability.');
    }

    const id = sanitizeFirestoreId(`ab_${Date.now()}`);
    const newAbility: CompanionAbility = {
      id,
      name: data.name.slice(0, 60),
      description: description.slice(0, 300),
      category: data.category || 'Tactical',
      triggerPhrase: (data.triggerPhrase || 'On demand').slice(0, 80),
      behaviorInstruction: (data.behaviorInstruction || description).slice(0, 600),
      quickTriggerLabel: (data.quickTriggerLabel || 'Trigger').slice(0, 40),
      effectSummary: (data.effectSummary || description).slice(0, 200),
      enabled: true,
    };

    if (user) {
      try {
        await setDoc(doc(db, 'abilities', id), {
          ...newAbility,
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `abilities/${id}`);
      }
    }

    setAbilities((prev) => [newAbility, ...prev]);
    handleAppendMessage({
      role: 'event',
      text: `New ability granted: "${newAbility.name}" — ${newAbility.effectSummary}`,
    });
  };

  const handleToggleAbility = async (abilityId: string) => {
    const target = abilities.find((a) => a.id === abilityId);
    if (!target) return;
    const nextEnabled = !target.enabled;
    setAbilities((prev) =>
      prev.map((a) => (a.id === abilityId ? { ...a, enabled: nextEnabled } : a)),
    );
    if (user && !abilityId.startsWith('starter_')) {
      try {
        await updateDoc(doc(db, 'abilities', abilityId), {
          enabled: nextEnabled,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `abilities/${abilityId}`);
      }
    }
  };

  const handleDeleteAbility = async (abilityId: string) => {
    setAbilities((prev) => prev.filter((a) => a.id !== abilityId));
    if (user && !abilityId.startsWith('starter_')) {
      try {
        await deleteDoc(doc(db, 'abilities', abilityId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `abilities/${abilityId}`);
      }
    }
  };

  const handleSaveHighlight = async (moment: Omit<HighlightMoment, 'id'>) => {
    const id = sanitizeFirestoreId(`hl_${Date.now()}`);
    const fullMoment: HighlightMoment = {
      ...moment,
      id,
      title: moment.title.slice(0, 100),
      companionReaction: moment.companionReaction.slice(0, 500),
      playerNote: (moment.playerNote || '').slice(0, 300),
      thumbnailAsset: (moment.thumbnailAsset || '').slice(0, 300),
      durationLabel: (moment.durationLabel || '0:15').slice(0, 16),
    };

    if (user) {
      try {
        await setDoc(doc(db, 'highlights', id), {
          id,
          ownerId: user.uid,
          gameTitle: fullMoment.gameTitle.slice(0, 100),
          platform: fullMoment.platform,
          companionId: sanitizeFirestoreId(fullMoment.companionId),
          companionName: fullMoment.companionName.slice(0, 60),
          voiceName: fullMoment.voiceName.slice(0, 64),
          title: fullMoment.title,
          momentType: fullMoment.momentType,
          companionReaction: fullMoment.companionReaction,
          playerNote: fullMoment.playerNote,
          thumbnailAsset: fullMoment.thumbnailAsset,
          durationLabel: fullMoment.durationLabel,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `highlights/${id}`);
      }
    }

    setHighlights((prev) => [fullMoment, ...prev]);
  };

  const handleDeleteHighlight = async (highlightId: string) => {
    setHighlights((prev) => prev.filter((h) => h.id !== highlightId));
    if (user && highlightId !== 'sample_highlight_1') {
      try {
        await deleteDoc(doc(db, 'highlights', highlightId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `highlights/${highlightId}`);
      }
    }
  };

  const handleEndAndSaveSession = async (durationSeconds: number) => {
    const res = await fetch('/api/gemini/summarize-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gameTitle,
        platform,
        companionName: activeCompanion.name,
        transcript: messages.map((m) => ({ role: m.role, text: m.text })),
      }),
    });
    const data = (await res.json()) as {
      summary?: string;
      memorableQuotes?: string[];
      playerTendencies?: string;
      error?: string;
    };
    if (!res.ok) {
      throw new Error(data.error || 'Could not summarize session.');
    }

    const id = sanitizeFirestoreId(`sess_${Date.now()}`);
    const newSession: GamingSession = {
      id,
      gameTitle: (gameTitle || 'Any Game').slice(0, 100),
      platform,
      playMode,
      companionId: sanitizeFirestoreId(activeCompanion.id),
      companionName: activeCompanion.name.slice(0, 60),
      status: 'completed',
      summary: (data.summary || 'Great run!').slice(0, 1500),
      memorableQuotes: (data.memorableQuotes ?? []).slice(0, 8),
      playerTendencies: (data.playerTendencies || '').slice(0, 500),
      durationSeconds: Math.max(0, Math.min(86400, Math.round(durationSeconds))),
    };

    if (user) {
      try {
        // Create active session then finalize completed status to satisfy Firestore terminal-state transition rules
        await setDoc(doc(db, 'sessions', id), {
          id,
          ownerId: user.uid,
          gameTitle: newSession.gameTitle,
          platform: newSession.platform,
          playMode: newSession.playMode,
          companionId: newSession.companionId,
          companionName: newSession.companionName,
          status: 'active',
          summary: '',
          memorableQuotes: [],
          playerTendencies: '',
          durationSeconds: 0,
          startedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'sessions', id), {
          status: 'completed',
          summary: newSession.summary,
          memorableQuotes: newSession.memorableQuotes,
          playerTendencies: newSession.playerTendencies,
          durationSeconds: newSession.durationSeconds,
          endedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `sessions/${id}`);
      }
    }

    setSessions((prev) => [newSession, ...prev]);
    setMessages([]);
  };

  const handleDeleteSession = async (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (user) {
      try {
        await deleteDoc(doc(db, 'sessions', sessionId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `sessions/${sessionId}`);
      }
    }
  };

  const handleOneTapConnectPhone = async () => {
    const nextConnected = !phoneMode;
    setPhoneConnected(true);
    setPhoneMode(nextConnected);
    setActiveTab('live');

    if (user) {
      try {
        await setDoc(doc(db, 'phoneLinks', pairCode), {
          pairCode,
          ownerId: user.uid,
          platform,
          gameTitle: (gameTitle || 'Any Game').slice(0, 100),
          companionId: sanitizeFirestoreId(activeCompanion.id),
          phoneConnected: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-blocking sync if already created; try update
        try {
          await updateDoc(doc(db, 'phoneLinks', pairCode), {
            platform,
            gameTitle: (gameTitle || 'Any Game').slice(0, 100),
            companionId: sanitizeFirestoreId(activeCompanion.id),
            phoneConnected: true,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Ignore transient phoneLink upsert conflict
        }
      }
    }
  };

  const liveVoice = useLiveVoice({
    companion: activeCompanion,
    gameTitle,
    platform,
    playMode,
    banterLevel,
    tacticalStyle,
    abilities,
    pastSessions: sessions,
    sessionSeconds,
    onAppendMessage: handleAppendMessage,
    onSaveHighlight: handleSaveHighlight,
    onClipNotice: (msg) => {
      setExternalClipNotice(msg);
      window.setTimeout(() => setExternalClipNotice(null), 3500);
    },
    pairWsRef,
  });

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F4F5F7] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#0B0D11]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('live')}
            className="text-xl font-display font-bold tracking-tight text-[#F4F5F7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            SquadLink
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'live', label: 'Play Live' },
                { id: 'characters', label: 'Characters' },
                { id: 'highlights', label: 'Highlights' },
                { id: 'platforms', label: 'Platforms' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                  activeTab === item.id
                    ? 'text-[#F4F5F7] border-amber-500'
                    : 'text-slate-400 border-transparent hover:text-[#F4F5F7]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action — Single-Tap Phone Connect */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleOneTapConnectPhone}
              className={`min-h-[40px] px-4 py-2 rounded-xl font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                phoneMode
                  ? 'bg-[#1C202B] text-amber-300 border border-amber-500/50 hover:bg-[#252B39]'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              {phoneMode ? 'Phone Connected' : 'Connect Phone'}
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Cloud Sync Strip (Clean Workspace Toolbar below header) */}
      <div className="border-b border-white/8 bg-[#14171F]/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-400 flex items-center gap-2">
            <span>Active Companion: {activeCompanion.name}</span>
            <span aria-hidden="true">·</span>
            <span>{sessions.length} remembered sessions</span>
            <span aria-hidden="true">·</span>
            <span>{highlights.length} highlight clips</span>
          </div>

          <div className="flex items-center gap-3">
            {authError && <span className="text-red-400">{authError}</span>}
            {user ? (
              <div className="flex items-center gap-3">
                <span className="text-slate-300">
                  Synced as {user.displayName || user.email}
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-slate-400 hover:text-white underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                className="text-amber-400 hover:text-amber-300 font-medium underline-offset-4 hover:underline whitespace-nowrap cursor-pointer"
              >
                Sign In with Google to Sync Memory Across Devices
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 md:py-8 pb-24 md:pb-12">
        {activeTab === 'live' && (
          <LiveSessionStudio
            companion={activeCompanion}
            gameTitle={gameTitle}
            onGameTitleChange={setGameTitle}
            platform={platform}
            onPlatformChange={setPlatform}
            playMode={playMode}
            onPlayModeChange={setPlayMode}
            banterLevel={banterLevel}
            onBanterLevelChange={setBanterLevel}
            tacticalStyle={tacticalStyle}
            onTacticalStyleChange={setTacticalStyle}
            abilities={abilities}
            pastSessions={sessions}
            messages={messages}
            onAppendMessage={handleAppendMessage}
            onSaveHighlight={handleSaveHighlight}
            onEndAndSaveSession={handleEndAndSaveSession}
            onForgeAbility={handleForgeAbility}
            onToggleAbility={handleToggleAbility}
            onDeleteAbility={handleDeleteAbility}
            phoneMode={phoneMode}
            onTogglePhoneMode={() => setPhoneMode((v) => !v)}
            phoneConnected={phoneConnected}
            onConnectPhoneOneTap={handleOneTapConnectPhone}
            pairWsRef={pairWsRef}
            voiceActive={liveVoice.voiceActive}
            voiceStatus={liveVoice.voiceStatus}
            voiceError={liveVoice.voiceError}
            onToggleVoice={liveVoice.toggleVoice}
            onSendLiveText={liveVoice.sendLiveText}
            onSendLiveVideoFrame={liveVoice.sendLiveVideoFrame}
            sessionSeconds={sessionSeconds}
            onResetSessionClock={() => setSessionSeconds(0)}
            externalClipNotice={externalClipNotice}
          />
        )}

        {activeTab === 'characters' && (
          <CharacterRoster
            companions={allCompanions}
            activeCompanionId={activeCompanion.id}
            onSelectCompanion={handleSelectCompanion}
            onCreateCompanion={handleCreateCompanion}
            onDeleteCompanion={handleDeleteCompanion}
          />
        )}

        {activeTab === 'highlights' && (
          <HighlightReel
            highlights={highlights}
            sessions={sessions}
            onDeleteHighlight={handleDeleteHighlight}
            onDeleteSession={handleDeleteSession}
          />
        )}

        {activeTab === 'platforms' && (
          <PlatformHub
            activePlatform={platform}
            onSelectPlatformAndPlay={(p) => {
              setPlatform(p);
              setActiveTab('live');
            }}
            onOpenPhoneBridge={handleOneTapConnectPhone}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (Thumb Zone Ergonomics, <= 15% mobile height) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#14171F]/95 backdrop-blur-md border-t border-white/10"
      >
        <div className="grid grid-cols-4 items-center h-16 pb-safe">
          {(
            [
              { id: 'live', label: 'Live', icon: Mic },
              { id: 'characters', label: 'Chars', icon: Users },
              { id: 'highlights', label: 'Reel', icon: Film },
              { id: 'platforms', label: 'Platforms', icon: Gamepad2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-amber-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Persistent Floating Orange Talk Circle (In-App + Document PiP Outside App) */}
      <FloatingOrangeOrb
        companionName={activeCompanion.name}
        voiceActive={liveVoice.voiceActive}
        voiceStatus={liveVoice.voiceStatus}
        onToggleTalk={liveVoice.toggleVoice}
      />
    </div>
  );
}
