import { useCallback, useEffect, useRef, useState } from 'react';
import { ASSETS } from '../data/presets';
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
import { float32ToPcm16Base64, LiveAudioPlayer } from '../utils/audio';

interface UseLiveVoiceOptions {
  companion: CompanionPersona;
  gameTitle: string;
  platform: GamingPlatform;
  playMode: PlayMode;
  banterLevel: 1 | 2 | 3;
  tacticalStyle: TacticalStyle;
  abilities: CompanionAbility[];
  pastSessions: GamingSession[];
  sessionSeconds: number;
  onAppendMessage: (msg: Omit<SessionMessage, 'id'>) => void;
  onSaveHighlight: (moment: Omit<HighlightMoment, 'id'>) => Promise<void>;
  onClipNotice: (notice: string) => void;
  pairWsRef: React.MutableRefObject<WebSocket | null>;
}

export function useLiveVoice({
  companion,
  gameTitle,
  platform,
  playMode,
  banterLevel,
  tacticalStyle,
  abilities,
  pastSessions,
  sessionSeconds,
  onAppendMessage,
  onSaveHighlight,
  onClipNotice,
  pairWsRef,
}: UseLiveVoiceOptions) {
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const liveWsRef = useRef<WebSocket | null>(null);
  const audioPlayerRef = useRef<LiveAudioPlayer | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);

  const userTranscriptBufRef = useRef('');
  const modelTranscriptBufRef = useRef('');
  const sessionSecondsRef = useRef(sessionSeconds);
  sessionSecondsRef.current = sessionSeconds;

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

    if (liveWsRef.current && liveWsRef.current.readyState === WebSocket.OPEN) {
      liveWsRef.current.send(
        JSON.stringify({
          type: 'updateContext',
          context: latestContextRef.current,
        }),
      );
    }
  }, [companion, gameTitle, platform, playMode, banterLevel, tacticalStyle, abilities, pastSessions]);

  const stopVoice = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    if (liveWsRef.current) {
      liveWsRef.current.close();
      liveWsRef.current = null;
    }
    if (audioPlayerRef.current) {
      audioPlayerRef.current.close();
      audioPlayerRef.current = null;
    }
    setVoiceActive(false);
    setVoiceStatus('idle');
  }, []);

  const startVoice = useCallback(async () => {
    setVoiceError(null);
    setVoiceStatus('connecting');
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = micStream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      inputAudioCtxRef.current = inputCtx;
      const source = inputCtx.createMediaStreamSource(micStream);
      const processor = inputCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;

      const player = new LiveAudioPlayer();
      audioPlayerRef.current = player;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      liveWsRef.current = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'start',
            context: latestContextRef.current,
          }),
        );
      };

      ws.onmessage = async (event) => {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          audio?: string;
          text?: string;
          message?: string;
          title?: string;
          momentType?: string;
          reaction?: string;
        };

        if (msg.type === 'ready') {
          setVoiceStatus('live');
          setVoiceActive(true);
          source.connect(processor);
          processor.connect(inputCtx.destination);
          processor.onaudioprocess = (e) => {
            if (ws.readyState === WebSocket.OPEN) {
              const b64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
              ws.send(JSON.stringify({ audio: b64 }));
            }
          };
        } else if (msg.type === 'audio' && msg.audio) {
          player.enqueuePcm24k(msg.audio);
        } else if (msg.type === 'interrupted') {
          player.interrupt();
          if (modelTranscriptBufRef.current.trim()) {
            onAppendMessage({
              role: 'companion',
              text: modelTranscriptBufRef.current.trim(),
            });
            modelTranscriptBufRef.current = '';
          }
        } else if (msg.type === 'inputTranscript' && msg.text) {
          userTranscriptBufRef.current += msg.text;
        } else if (msg.type === 'outputTranscript' && msg.text) {
          if (userTranscriptBufRef.current.trim()) {
            onAppendMessage({
              role: 'user',
              text: userTranscriptBufRef.current.trim(),
            });
            userTranscriptBufRef.current = '';
          }
          modelTranscriptBufRef.current += msg.text;
        } else if (msg.type === 'turnComplete') {
          if (userTranscriptBufRef.current.trim()) {
            onAppendMessage({
              role: 'user',
              text: userTranscriptBufRef.current.trim(),
            });
            userTranscriptBufRef.current = '';
          }
          if (modelTranscriptBufRef.current.trim()) {
            const spoken = modelTranscriptBufRef.current.trim();
            onAppendMessage({
              role: 'companion',
              text: spoken,
            });
            if (pairWsRef.current?.readyState === WebSocket.OPEN) {
              pairWsRef.current.send(
                JSON.stringify({ type: 'transcript', role: 'companion', text: spoken }),
              );
            }
            modelTranscriptBufRef.current = '';
          }
        } else if (msg.type === 'highlightToolCall') {
          const clipTitle = msg.title || 'Voice Highlight';
          const mType = (msg.momentType as MomentType) || 'Clutch';
          const reaction = msg.reaction || 'Clipped live from party comms!';
          const mins = Math.floor(sessionSecondsRef.current / 60);
          const secs = sessionSecondsRef.current % 60;
          await onSaveHighlight({
            gameTitle: latestContextRef.current.gameTitle || 'Live Session',
            platform: latestContextRef.current.platform,
            companionId: latestContextRef.current.companion.id || 'custom',
            companionName: latestContextRef.current.companion.name,
            voiceName: latestContextRef.current.companion.voiceName,
            title: clipTitle,
            momentType: mType,
            companionReaction: reaction,
            playerNote: 'Clipped automatically via voice callout.',
            thumbnailAsset: latestContextRef.current.companion.avatarUrl || ASSETS.clutchMoment,
            durationLabel: `${mins}:${secs.toString().padStart(2, '0')}`,
          });
          onClipNotice(`Saved highlight: ${clipTitle}`);
        } else if (msg.type === 'error') {
          setVoiceError(msg.message || 'Live voice connection failed.');
          stopVoice();
        } else if (msg.type === 'closed') {
          stopVoice();
        }
      };

      ws.onerror = () => {
        setVoiceError('WebSocket voice connection dropped.');
        stopVoice();
      };
    } catch (err) {
      setVoiceError(
        err instanceof Error
          ? err.message
          : 'Microphone access is required for live voice chat.',
      );
      stopVoice();
    }
  }, [onAppendMessage, onClipNotice, onSaveHighlight, pairWsRef, stopVoice]);

  const toggleVoice = useCallback(() => {
    if (voiceActive || voiceStatus === 'connecting') {
      stopVoice();
    } else {
      void startVoice();
    }
  }, [startVoice, stopVoice, voiceActive, voiceStatus]);

  const sendLiveText = useCallback((text: string): boolean => {
    if (liveWsRef.current && liveWsRef.current.readyState === WebSocket.OPEN) {
      liveWsRef.current.send(JSON.stringify({ text }));
      return true;
    }
    return false;
  }, []);

  const sendLiveVideoFrame = useCallback((jpegBase64: string) => {
    if (liveWsRef.current && liveWsRef.current.readyState === WebSocket.OPEN) {
      liveWsRef.current.send(JSON.stringify({ video: jpegBase64 }));
    }
  }, []);

  // Keep background audio & headset/lock-screen controls active when out of the app
  useEffect(() => {
    if (!voiceActive) return;

    const handleVisibility = () => {
      if (inputAudioCtxRef.current && inputAudioCtxRef.current.state === 'suspended') {
        void inputAudioCtxRef.current.resume();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `${companion.name} · Live Voice Comms`,
        artist: gameTitle || 'SquadLink Companion',
        album: platform,
      });
      navigator.mediaSession.playbackState = 'playing';
      navigator.mediaSession.setActionHandler('pause', () => stopVoice());
      navigator.mediaSession.setActionHandler('stop', () => stopVoice());
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
      }
    };
  }, [voiceActive, companion.name, gameTitle, platform, stopVoice]);

  useEffect(() => {
    return () => {
      stopVoice();
    };
  }, [stopVoice]);

  return {
    voiceActive,
    voiceStatus,
    voiceError,
    setVoiceError,
    startVoice,
    stopVoice,
    toggleVoice,
    sendLiveText,
    sendLiveVideoFrame,
  };
}
