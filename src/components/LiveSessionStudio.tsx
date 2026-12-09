import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Film,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Save,
  Send,
  Smartphone,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ASSETS, PLAY_MODES, PLATFORMS, QUICK_GAME_EVENTS, TACTICAL_STYLES } from '../data/presets';
import type {
  CompanionAbility,
  CompanionPersona,
  GamingPlatform,
  GamingSession,
  HighlightMoment,
  MomentType,
  PlayMode,
  SessionMessage,
  TacticalStyle,
} from '../types';
import { playBase64Wav } from '../utils/audio';
import { AbilityForgePanel } from './AbilityForgePanel';

interface LiveSessionStudioProps {
  companion: CompanionPersona;
  gameTitle: string;
  onGameTitleChange: (title: string) => void;
  platform: GamingPlatform;
  onPlatformChange: (p: GamingPlatform) => void;
  playMode: PlayMode;
  onPlayModeChange: (m: PlayMode) => void;
  banterLevel: 1 | 2 | 3;
  onBanterLevelChange: (lvl: 1 | 2 | 3) => void;
  tacticalStyle: TacticalStyle;
  onTacticalStyleChange: (s: TacticalStyle) => void;
  abilities: CompanionAbility[];
  pastSessions: GamingSession[];
  messages: SessionMessage[];
  onAppendMessage: (msg: Omit<SessionMessage, 'id'>) => void;
  onSaveHighlight: (moment: Omit<HighlightMoment, 'id'>) => Promise<void>;
  onEndAndSaveSession: (durationSeconds: number) => Promise<void>;
  onForgeAbility: (description: string) => Promise<void>;
  onToggleAbility: (abilityId: string) => void;
  onDeleteAbility: (abilityId: string) => void;
  phoneMode: boolean;
  onTogglePhoneMode: () => void;
  phoneConnected: boolean;
  onConnectPhoneOneTap: () => void;
  pairWsRef: React.MutableRefObject<WebSocket | null>;
  voiceActive: boolean;
  voiceStatus: 'idle' | 'connecting' | 'live';
  voiceError: string | null;
  onToggleVoice: () => void;
  onSendLiveText: (text: string) => boolean;
  onSendLiveVideoFrame: (jpegBase64: string) => void;
  sessionSeconds: number;
  onResetSessionClock: () => void;
  externalClipNotice: string | null;
}

export const LiveSessionStudio: React.FC<LiveSessionStudioProps> = ({
  companion,
  gameTitle,
  onGameTitleChange,
  platform,
  onPlatformChange,
  playMode,
  onPlayModeChange,
  banterLevel,
  onBanterLevelChange,
  tacticalStyle,
  onTacticalStyleChange,
  abilities,
  pastSessions,
  messages,
  onAppendMessage,
  onSaveHighlight,
  onEndAndSaveSession,
  onForgeAbility,
  onToggleAbility,
  onDeleteAbility,
  phoneMode,
  onTogglePhoneMode,
  phoneConnected,
  onConnectPhoneOneTap,
  pairWsRef,
  voiceActive,
  voiceStatus,
  voiceError,
  onToggleVoice,
  onSendLiveText,
  onSendLiveVideoFrame,
  sessionSeconds,
  onResetSessionClock,
  externalClipNotice,
}) => {
  const [textInput, setTextInput] = useState('');
  const [sendingText, setSendingText] = useState(false);
  const [autoSpeakText, setAutoSpeakText] = useState(true);
  const [visionActive, setVisionActive] = useState<'none' | 'screen' | 'camera'>('none');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingSession, setSavingSession] = useState(false);
  const [clipNotice, setClipNotice] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const onSendLiveVideoFrameRef = useRef(onSendLiveVideoFrame);
  onSendLiveVideoFrameRef.current = onSendLiveVideoFrame;

  // Keep latest context in a ref for text chat turns
  const latestContextRef = useRef({
    companion,
    gameTitle,
    platform,
    playMode,
    banterLevel,
    tacticalStyle,
    abilities,
    pastMemories: pastSessions.slice(0, 4).map((s) => ({
      gameTitle: s.gameTitle,
      platform: s.platform,
      companionName: s.companionName,
      summary: s.summary,
      playerTendencies: s.playerTendencies,
      memorableQuotes: s.memorableQuotes,
    })),
  });

  useEffect(() => {
    latestContextRef.current = {
      companion,
      gameTitle,
      platform,
      playMode,
      banterLevel,
      tacticalStyle,
      abilities,
      pastMemories: pastSessions.slice(0, 4).map((s) => ({
        gameTitle: s.gameTitle,
        platform: s.platform,
        companionName: s.companionName,
        summary: s.summary,
        playerTendencies: s.playerTendencies,
        memorableQuotes: s.memorableQuotes,
      })),
    };
  }, [companion, gameTitle, platform, playMode, banterLevel, tacticalStyle, abilities, pastSessions]);

  useEffect(() => {
    setImgFailed(false);
  }, [companion.id]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const stopVision = () => {
    if (videoIntervalRef.current !== null) {
      window.clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((t) => t.stop());
      videoStreamRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.srcObject = null;
    }
    setVisionActive('none');
  };

  useEffect(() => {
    return () => {
      stopVision();
    };
  }, []);

  const captureCurrentVideoFrame = (): string | undefined => {
    const video = videoElRef.current;
    if (!video || video.readyState < 2) return undefined;
    const canvas = canvasRef.current || document.createElement('canvas');
    canvasRef.current = canvas;
    const scale = Math.min(1, 768 / Math.max(1, video.videoWidth));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.72);
  };

  const startVision = async (mode: 'screen' | 'camera') => {
    setErrorMsg(null);
    stopVision();
    try {
      const stream =
        mode === 'screen'
          ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
          : await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'environment' },
              audio: false,
            });
      videoStreamRef.current = stream;
      setVisionActive(mode);

      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => stopVision();
      }

      window.setTimeout(() => {
        if (videoElRef.current) {
          videoElRef.current.srcObject = stream;
          void videoElRef.current.play();
        }
      }, 50);

      // Stream at 1 FPS max when Live Voice is open
      videoIntervalRef.current = window.setInterval(() => {
        const frame = captureCurrentVideoFrame();
        if (frame) {
          onSendLiveVideoFrameRef.current(frame);
        }
      }, 1000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to access screen or camera capture.',
      );
      stopVision();
    }
  };

  const speakLine = async (text: string) => {
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          voiceName: companion.voiceName,
          stylePrompt: companion.voiceStylePrompt,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string };
      if (res.ok && data.audioBase64) {
        await playBase64Wav(data.audioBase64);
      }
    } catch {
      // ignore non-blocking TTS preview failure
    }
  };

  const sendStrategyOrBanter = async (messageText: string) => {
    const trimmed = messageText.trim();
    if (!trimmed || sendingText) return;
    setErrorMsg(null);
    onAppendMessage({ role: 'user', text: trimmed });

    // If Live Voice is running, forward text nudge directly into the live session
    if (onSendLiveText(trimmed)) {
      return;
    }

    setSendingText(true);
    try {
      const frame = visionActive !== 'none' ? captureCurrentVideoFrame() : undefined;
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...latestContextRef.current,
          userMessage: trimmed,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          screenshotBase64: frame,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        shouldClip?: boolean;
        clipTitle?: string;
        clipType?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Companion response failed.');
      }

      const replyText = data.reply || 'Stay sharp—next play is ours.';
      onAppendMessage({ role: 'companion', text: replyText });

      if (pairWsRef.current?.readyState === WebSocket.OPEN) {
        pairWsRef.current.send(
          JSON.stringify({ type: 'transcript', role: 'companion', text: replyText }),
        );
      }

      if (data.shouldClip && data.clipTitle) {
        const validTypes: MomentType[] = [
          'Clutch',
          'Epic Fail',
          'Trash Talk',
          'Boss Clear',
          'Strategy Call',
        ];
        const safeType = validTypes.includes(data.clipType as MomentType)
          ? (data.clipType as MomentType)
          : 'Clutch';
        await onSaveHighlight({
          gameTitle: gameTitle || 'Live Session',
          platform,
          companionId: companion.id,
          companionName: companion.name,
          voiceName: companion.voiceName,
          title: data.clipTitle,
          momentType: safeType,
          companionReaction: replyText,
          playerNote: `Captured during ${playMode} on ${platform}.`,
          thumbnailAsset: companion.avatarUrl || ASSETS.clutchMoment,
          durationLabel: formatClock(sessionSeconds),
        });
        setClipNotice(`Clipped to Highlight Reel: ${data.clipTitle}`);
        window.setTimeout(() => setClipNotice(null), 3500);
      }

      if (autoSpeakText) {
        void speakLine(replyText);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach companion.');
    } finally {
      setSendingText(false);
    }
  };

  const handleManualClip = async (reactionOverride?: string) => {
    const lastCompanionMsg = [...messages]
      .reverse()
      .find((m) => m.role === 'companion')?.text;
    const reaction =
      reactionOverride ||
      lastCompanionMsg ||
      `${companion.name} witnessed an unforgettable play in ${gameTitle || 'this run'}!`;

    const title = `${gameTitle || 'Gameplay'} Moment`;
    await onSaveHighlight({
      gameTitle: gameTitle || 'Any Game',
      platform,
      companionId: companion.id,
      companionName: companion.name,
      voiceName: companion.voiceName,
      title,
      momentType: 'Clutch',
      companionReaction: reaction.slice(0, 480),
      playerNote: `Manual clip at ${formatClock(sessionSeconds)} (${playMode}).`,
      thumbnailAsset: companion.avatarUrl || ASSETS.clutchMoment,
      durationLabel: formatClock(sessionSeconds),
    });
    setClipNotice(`Saved "${title}" to your Highlight Reel.`);
    window.setTimeout(() => setClipNotice(null), 3500);
  };

  const handleSaveSession = async () => {
    setSavingSession(true);
    setErrorMsg(null);
    try {
      await onEndAndSaveSession(sessionSeconds);
      onResetSessionClock();
      setClipNotice('Session memory capsule saved for future runs.');
      window.setTimeout(() => setClipNotice(null), 3500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save session memory.');
    } finally {
      setSavingSession(false);
    }
  };

  const matchingMemory = pastSessions.find(
    (s) =>
      gameTitle &&
      s.gameTitle.toLowerCase().includes(gameTitle.toLowerCase().trim()),
  ) || pastSessions[0];

  // PHONE COMPANION MODE (Thumb-Zone Ergonomic Cockpit)
  if (phoneMode) {
    return (
      <div className="max-w-md mx-auto space-y-5 pb-20">
        <div className="bg-[#14171F] border border-white/10 rounded-3xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#0B0D11] border border-white/10 shrink-0 flex items-center justify-center">
                {companion.avatarUrl && !imgFailed ? (
                  <img
                    src={companion.avatarUrl}
                    alt={companion.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-bold text-amber-400">
                    {companion.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs text-slate-400">
                  Phone Connected · {platform}
                </div>
                <div className="text-base font-semibold text-[#F4F5F7] truncate">
                  {companion.name}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onTogglePhoneMode}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#1C202B] text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Desktop View
            </button>
          </div>

          <input
            type="text"
            value={gameTitle}
            onChange={(e) => onGameTitleChange(e.target.value)}
            placeholder="Game you are playing..."
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7]"
          />

          {visionActive !== 'none' && (
            <div className="rounded-xl overflow-hidden bg-black aspect-video border border-white/10">
              <video
                ref={videoElRef}
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            </div>
          )}

          {/* Live Feed (Compact Mobile) */}
          <div className="bg-[#0B0D11] border border-white/10 rounded-2xl p-3.5 h-56 overflow-y-auto space-y-2.5">
            {messages.length === 0 ? (
              <p className="text-xs text-slate-500 text-center pt-16">
                Tap Live Voice below or point your phone camera at your TV/monitor.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`text-xs leading-relaxed p-2.5 rounded-xl ${
                    m.role === 'user'
                      ? 'bg-[#1C202B] text-slate-200 ml-6'
                      : 'bg-[#14171F] border border-white/8 text-slate-100 mr-4'
                  }`}
                >
                  <span className="font-semibold text-amber-400 mr-1.5">
                    {m.role === 'user' ? 'You:' : `${companion.name}:`}
                  </span>
                  {m.text}
                </div>
              ))
            )}
            <div ref={feedEndRef} />
          </div>

          {(errorMsg || voiceError) && (
            <p className="text-xs text-red-400">{errorMsg || voiceError}</p>
          )}
          {(clipNotice || externalClipNotice) && (
            <p className="text-xs text-amber-300">{clipNotice || externalClipNotice}</p>
          )}

          {/* Natural Thumb Zone Controls */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onToggleVoice}
              disabled={voiceStatus === 'connecting'}
              className={`min-h-[56px] col-span-2 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                voiceActive
                  ? 'bg-red-500 text-white hover:bg-red-400'
                  : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
              }`}
            >
              {voiceActive ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              {voiceStatus === 'connecting'
                ? 'Connecting Live Voice...'
                : voiceActive
                  ? 'End Voice Comms'
                  : 'Start Live Voice Chat'}
            </button>

            <button
              type="button"
              onClick={() =>
                visionActive === 'camera' ? stopVision() : startVision('camera')
              }
              className={`min-h-[48px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border cursor-pointer ${
                visionActive === 'camera'
                  ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                  : 'bg-[#1C202B] border-white/10 text-slate-200'
              }`}
            >
              <Camera className="w-4 h-4" />
              {visionActive === 'camera' ? 'Stop TV Cam' : 'Point Cam at TV'}
            </button>

            <button
              type="button"
              onClick={() => handleManualClip()}
              className="min-h-[48px] rounded-xl bg-[#1C202B] border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Film className="w-4 h-4 text-amber-400" />
              Clip Moment
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {QUICK_GAME_EVENTS.map((ev) => (
              <button
                key={ev.label}
                type="button"
                onClick={() => sendStrategyOrBanter(ev.prompt)}
                className="min-h-[44px] px-3 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-xs font-medium text-slate-200 hover:border-amber-500/50 cursor-pointer"
              >
                {ev.label}
              </button>
            ))}
            {abilities
              .filter((a) => a.enabled)
              .slice(0, 2)
              .map((ab) => (
                <button
                  key={ab.id}
                  type="button"
                  onClick={() =>
                    sendStrategyOrBanter(`Trigger ability [${ab.name}]: ${ab.triggerPhrase}`)
                  }
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#1C202B] text-xs font-medium text-amber-300 truncate cursor-pointer"
                >
                  {ab.quickTriggerLabel}
                </button>
              ))}
          </div>
        </div>
      </div>
    );
  }

  // DESKTOP COMPANION STUDIO
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Active Companion Stage + Game Setup + Vision */}
        <div className="lg:col-span-5 space-y-5">
          {/* Focal Anchor: Companion Stage */}
          <div className="bg-[#14171F] border border-white/10 rounded-2xl p-5 space-y-5">
            <div className="flex items-start gap-4">
              <div
                className="w-20 h-20 rounded-2xl overflow-hidden bg-[#0B0D11] border border-white/10 shrink-0 flex items-center justify-center"
                style={{ borderColor: voiceActive ? '#F59E0B' : undefined }}
              >
                {companion.avatarUrl && !imgFailed ? (
                  <img
                    src={companion.avatarUrl}
                    alt={`${companion.name} portrait`}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span
                    className="text-2xl font-display font-bold"
                    style={{ color: companion.avatarColor }}
                  >
                    {companion.name.slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="text-amber-400 font-medium">{companion.genre}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{companion.voiceName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatClock(sessionSeconds)}</span>
                </div>
                <h1 className="text-xl font-bold text-[#F4F5F7] truncate">
                  {companion.name}
                </h1>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {companion.tagline}
                </p>
              </div>
            </div>

            {/* Live Voice & Vision Primary Controls */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onToggleVoice}
                disabled={voiceStatus === 'connecting'}
                className={`min-h-[48px] col-span-2 px-4 py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  voiceActive
                    ? 'bg-red-500 text-white hover:bg-red-400'
                    : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                }`}
              >
                {voiceActive ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {voiceStatus === 'connecting'
                  ? 'Connecting Live Voice...'
                  : voiceActive
                    ? 'Live Voice Active — End Call'
                    : 'Start Real-Time Voice Chat'}
              </button>

              <button
                type="button"
                onClick={() =>
                  visionActive === 'screen' ? stopVision() : startVision('screen')
                }
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap cursor-pointer ${
                  visionActive === 'screen'
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                    : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                {visionActive === 'screen' ? (
                  <MonitorOff className="w-4 h-4" />
                ) : (
                  <Monitor className="w-4 h-4 text-amber-400" />
                )}
                {visionActive === 'screen' ? 'Stop Screen' : 'Watch Screen'}
              </button>

              <button
                type="button"
                onClick={() =>
                  visionActive === 'camera' ? stopVision() : startVision('camera')
                }
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors whitespace-nowrap cursor-pointer ${
                  visionActive === 'camera'
                    ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                    : 'bg-[#0B0D11] border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                <Camera className="w-4 h-4 text-amber-400" />
                {visionActive === 'camera' ? 'Stop Cam' : 'Camera View'}
              </button>
            </div>

            {visionActive !== 'none' && (
              <div className="rounded-xl overflow-hidden bg-black aspect-video border border-white/10">
                <video
                  ref={videoElRef}
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            {/* One-Tap Phone Connection Bar */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/8 text-xs">
              <div className="text-slate-400 truncate">
                {phoneConnected ? 'Phone connected & ready' : 'Phone ready for one-tap link'}
              </div>
              <button
                type="button"
                onClick={onConnectPhoneOneTap}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1C202B] hover:bg-amber-500 hover:text-slate-950 text-amber-300 font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5" />
                {phoneConnected ? 'Open Phone View' : 'Connect Phone'}
              </button>
            </div>
          </div>

          {/* Game & Vibe Controls */}
          <div className="bg-[#14171F] border border-white/10 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#F4F5F7]">
              Game &amp; Play Vibe
            </h2>

            <div className="space-y-3">
              <label className="block space-y-1 text-xs text-slate-400">
                <span>Current Game (Any Title, Online or Offline)</span>
                <input
                  type="text"
                  maxLength={100}
                  value={gameTitle}
                  onChange={(e) => onGameTitleChange(e.target.value)}
                  placeholder="e.g., Elden Ring, Balatro, Valorant, Zelda"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs text-slate-400">
                  <span>Platform</span>
                  <select
                    value={platform}
                    onChange={(e) => onPlatformChange(e.target.value as GamingPlatform)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-amber-500"
                  >
                    {PLATFORMS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs text-slate-400">
                  <span>Mode</span>
                  <select
                    value={playMode}
                    onChange={(e) => onPlayModeChange(e.target.value as PlayMode)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-amber-500"
                  >
                    {PLAY_MODES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block space-y-1 text-xs text-slate-400">
                <span>Tactical Role</span>
                <select
                  value={tacticalStyle}
                  onChange={(e) => onTacticalStyleChange(e.target.value as TacticalStyle)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-xs text-[#F4F5F7] focus:outline-none focus:border-amber-500"
                >
                  {TACTICAL_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Trash-Talk &amp; Banter</span>
                  <span className="text-amber-400 font-medium">
                    {banterLevel === 1
                      ? 'Chill Wingman'
                      : banterLevel === 2
                        ? 'Friend Banter'
                        : 'Competitive Roast'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0D11] border border-white/10 rounded-xl">
                  {([1, 2, 3] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => onBanterLevelChange(lvl)}
                      className={`min-h-[36px] text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                        banterLevel === lvl
                          ? 'bg-amber-500 text-slate-950 font-semibold'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {lvl === 1 ? 'Chill' : lvl === 2 ? 'Banter' : 'Roast'}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recalled Memory Capsule */}
          {matchingMemory && (
            <div className="bg-[#14171F] border border-white/10 rounded-2xl p-5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span className="text-amber-400 font-medium">Recalled Session Memory</span>
                <span>{matchingMemory.gameTitle}</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                {matchingMemory.summary}
              </p>
              {matchingMemory.playerTendencies && (
                <p className="text-xs text-slate-400">
                  Tendency noted: {matchingMemory.playerTendencies}
                </p>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Live Comms Feed + Quick Triggers + Custom Ability Forge */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-[#14171F] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/8 pb-3.5">
              <div>
                <h2 className="text-base font-semibold text-[#F4F5F7]">
                  Live Squad Comms
                </h2>
                <p className="text-xs text-slate-400">
                  {gameTitle || 'Any Game'} · {platform} · {playMode}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAutoSpeakText((v) => !v)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                    autoSpeakText
                      ? 'bg-[#1C202B] border-amber-500/40 text-amber-300'
                      : 'bg-[#0B0D11] border-white/10 text-slate-400'
                  }`}
                >
                  {autoSpeakText ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  Voice Replies
                </button>

                <button
                  type="button"
                  onClick={() => handleManualClip()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1C202B] hover:bg-[#252B39] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Film className="w-3.5 h-3.5 text-amber-400" />
                  Clip Moment
                </button>

                <button
                  type="button"
                  onClick={handleSaveSession}
                  disabled={savingSession}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-xs hover:bg-amber-400 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSession ? 'Saving...' : 'Save Memory'}
                </button>
              </div>
            </div>

            {/* Transcript Feed */}
            <div className="bg-[#0B0D11] border border-white/8 rounded-2xl p-4 h-[340px] overflow-y-auto space-y-3">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 space-y-2">
                  <p className="text-sm font-medium text-slate-300">
                    {companion.name} is tuned in and ready for {gameTitle || 'your game'}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                    Start Real-Time Voice Chat for hands-free trash talk &amp; callouts, tap a quick event below, or describe a custom ability you want your companion to gain.
                  </p>
                </div>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col gap-1.5 p-3.5 rounded-xl ${
                      m.role === 'user'
                        ? 'bg-[#1C202B] ml-8'
                        : m.role === 'event'
                          ? 'bg-[#14171F] border border-amber-500/30 text-amber-200'
                          : 'bg-[#14171F] border border-white/8 mr-6'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          m.role === 'user' ? 'text-slate-300' : 'text-amber-400'
                        }`}
                      >
                        {m.role === 'user'
                          ? 'You'
                          : m.role === 'event'
                            ? 'Ability Equipped'
                            : companion.name}
                      </span>
                      {m.role === 'companion' && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => speakLine(m.text)}
                            className="text-slate-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                          >
                            <Volume2 className="w-3 h-3" />
                            Speak
                          </button>
                          <button
                            type="button"
                            onClick={() => handleManualClip(m.text)}
                            className="text-slate-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                          >
                            <Film className="w-3 h-3" />
                            Clip
                          </button>
                        </div>
                      )}
                    </div>
                    <p className="text-sm text-[#F4F5F7] leading-relaxed">{m.text}</p>
                  </div>
                ))
              )}
              <div ref={feedEndRef} />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-400" role="alert">
                {errorMsg}
              </p>
            )}
            {clipNotice && (
              <p className="text-xs text-amber-300">{clipNotice}</p>
            )}

            {/* Quick Event & Active Ability Buttons */}
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_GAME_EVENTS.map((ev) => (
                <button
                  key={ev.label}
                  type="button"
                  onClick={() => sendStrategyOrBanter(ev.prompt)}
                  disabled={sendingText}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#0B0D11] border border-white/10 hover:border-amber-500/50 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {ev.label}
                </button>
              ))}
              {abilities
                .filter((a) => a.enabled)
                .map((ab) => (
                  <button
                    key={ab.id}
                    type="button"
                    onClick={() =>
                      sendStrategyOrBanter(
                        `Execute ability "${ab.name}" (${ab.triggerPhrase}): ${ab.behaviorInstruction}`,
                      )
                    }
                    disabled={sendingText}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1C202B] hover:bg-[#252B39] border border-amber-500/30 text-xs font-medium text-amber-300 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {ab.quickTriggerLabel}
                  </button>
                ))}
            </div>

            {/* Text / Callout Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const val = textInput;
                setTextInput('');
                void sendStrategyOrBanter(val);
              }}
              className="flex items-center gap-2.5"
            >
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder={`Talk or strategize with ${companion.name}...`}
                className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={!textInput.trim() || sendingText}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                {sendingText ? 'Replying...' : 'Send'}
              </button>
            </form>
          </div>

          {/* Ability Forge ("describe an ability you want and it gives you") */}
          <AbilityForgePanel
            abilities={abilities}
            companionName={companion.name}
            gameTitle={gameTitle}
            onForgeAbility={onForgeAbility}
            onToggleAbility={onToggleAbility}
            onDeleteAbility={onDeleteAbility}
            onTriggerAbility={(ab) =>
              sendStrategyOrBanter(
                `Execute ability "${ab.name}" (${ab.triggerPhrase}): ${ab.behaviorInstruction}`,
              )
            }
          />
        </div>
      </div>
    </div>
  );
};

function formatClock(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
