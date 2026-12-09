import React, { useState } from 'react';
import { Film, Play, Square, Trash2, Volume2 } from 'lucide-react';
import type { GamingSession, HighlightMoment, MomentType } from '../types';
import { playBase64Wav, stopTtsAudio } from '../utils/audio';

interface HighlightReelProps {
  highlights: HighlightMoment[];
  sessions: GamingSession[];
  onDeleteHighlight: (id: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

const MOMENT_FILTERS: Array<'All' | MomentType> = [
  'All',
  'Clutch',
  'Boss Clear',
  'Trash Talk',
  'Epic Fail',
  'Strategy Call',
];

export const HighlightReel: React.FC<HighlightReelProps> = ({
  highlights,
  sessions,
  onDeleteHighlight,
  onDeleteSession,
}) => {
  const [filter, setFilter] = useState<'All' | MomentType>('All');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [reelRunning, setReelRunning] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);

  const filtered = highlights.filter((h) =>
    filter === 'All' ? true : h.momentType === filter,
  );

  const playMomentVoice = async (moment: HighlightMoment) => {
    setAudioError(null);
    setPlayingId(moment.id);
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: moment.companionReaction,
          voiceName: moment.voiceName || 'Puck',
          stylePrompt: `Authentic ${moment.momentType} reaction from ${moment.companionName}`,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Voice replay unavailable.');
      }
      await playBase64Wav(data.audioBase64);
    } catch (err) {
      setAudioError(err instanceof Error ? err.message : 'Unable to replay voice clip.');
    } finally {
      setPlayingId(null);
    }
  };

  const playFullReel = async () => {
    if (reelRunning) {
      setReelRunning(false);
      stopTtsAudio();
      setPlayingId(null);
      return;
    }
    if (filtered.length === 0) return;
    setReelRunning(true);
    for (const clip of filtered) {
      await playMomentVoice(clip);
      await new Promise((r) => setTimeout(r, 450));
    }
    setReelRunning(false);
  };

  return (
    <div className="space-y-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#F4F5F7] text-balance">
            Highlight Reel &amp; Session Memory
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Replay your best single-player boss clears, ridiculous wipes, and companion trash-talk clips with original character voiceover.
          </p>
        </div>

        <button
          type="button"
          onClick={playFullReel}
          disabled={filtered.length === 0}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-40 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          {reelRunning ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {reelRunning ? 'Stop Highlight Reel' : `Play Reel (${filtered.length})`}
        </button>
      </div>

      {audioError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {audioError}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14171F] border border-white/10 rounded-xl w-fit">
        {MOMENT_FILTERS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filter === tab
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-[#F4F5F7]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Highlights Grid */}
      {filtered.length === 0 ? (
        <div className="bg-[#14171F] border border-white/10 rounded-2xl p-10 text-center space-y-2">
          <Film className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-slate-300">No highlight moments in this filter yet</p>
          <p className="text-xs text-slate-500">
            Say &ldquo;Clip that!&rdquo; during live voice chat or hit Capture Highlight during any session.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((moment) => {
            const isPlaying = playingId === moment.id;
            return (
              <div
                key={moment.id}
                className={`bg-[#14171F] border rounded-2xl overflow-hidden flex flex-col justify-between transition-colors ${
                  isPlaying ? 'border-amber-500' : 'border-white/10'
                }`}
              >
                <div>
                  <div className="relative aspect-video bg-[#0B0D11] overflow-hidden">
                    {moment.thumbnailAsset ? (
                      <img
                        src={moment.thumbnailAsset}
                        alt={moment.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-[#1C202B] to-[#0B0D11] flex items-center justify-center">
                        <Film className="w-8 h-8 text-slate-600" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                    <div className="absolute bottom-3 left-3.5 right-3.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs text-amber-300 font-medium">
                          {moment.momentType} · {moment.platform}
                        </div>
                        <h3 className="text-sm font-semibold text-white truncate">
                          {moment.title}
                        </h3>
                      </div>
                      <span className="text-xs font-mono text-slate-200 tabular-nums shrink-0">
                        {moment.durationLabel}
                      </span>
                    </div>
                  </div>

                  <div className="p-4 space-y-2.5">
                    <div className="text-xs text-slate-400">
                      {moment.gameTitle} · {moment.companionName}
                    </div>
                    <p className="text-sm text-slate-200 leading-relaxed">
                      &ldquo;{moment.companionReaction}&rdquo;
                    </p>
                    {moment.playerNote && (
                      <p className="text-xs text-slate-400">{moment.playerNote}</p>
                    )}
                  </div>
                </div>

                <div className="px-4 pb-4 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => playMomentVoice(moment)}
                    disabled={isPlaying}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1C202B] hover:bg-[#252B39] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                    {isPlaying ? 'Playing Voice...' : 'Replay Reaction'}
                  </button>

                  {moment.id !== 'sample_highlight_1' && (
                    <button
                      type="button"
                      onClick={() => onDeleteHighlight(moment.id)}
                      aria-label={`Delete ${moment.title}`}
                      className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0B0D11] border border-white/10 text-slate-500 hover:text-red-400 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Session Memory Archive */}
      <div className="space-y-4 border-t border-white/10 pt-8">
        <div>
          <h2 className="text-xl font-semibold text-[#F4F5F7]">
            Remembered Gaming Sessions
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Your companion automatically recalls these past runs, inside jokes, and habits in future sessions.
          </p>
        </div>

        {sessions.length === 0 ? (
          <div className="bg-[#14171F] border border-white/10 rounded-2xl p-6 text-sm text-slate-400">
            No saved session capsules yet. End &amp; Save a live session to build long-term companion memory.
          </div>
        ) : (
          <div className="divide-y divide-white/8 bg-[#14171F] border border-white/10 rounded-2xl">
            {sessions.map((s) => (
              <div key={s.id} className="p-5 flex flex-col md:flex-row justify-between gap-4">
                <div className="space-y-2 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="text-amber-400 font-medium">{s.gameTitle}</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.platform}</span>
                    <span aria-hidden="true">·</span>
                    <span>{s.playMode}</span>
                    <span aria-hidden="true">·</span>
                    <span>With {s.companionName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {Math.max(1, Math.round(s.durationSeconds / 60))}m
                    </span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{s.summary}</p>
                  {s.playerTendencies && (
                    <p className="text-xs text-slate-400">
                      <span className="text-slate-300 font-medium">Player reads: </span>
                      {s.playerTendencies}
                    </p>
                  )}
                  {s.memorableQuotes && s.memorableQuotes.length > 0 && (
                    <p className="text-xs text-slate-400 italic">
                      &ldquo;{s.memorableQuotes[0]}&rdquo;
                    </p>
                  )}
                </div>

                <div className="shrink-0 flex items-start">
                  <button
                    type="button"
                    onClick={() => onDeleteSession(s.id)}
                    aria-label={`Delete session ${s.gameTitle}`}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0B0D11] border border-white/10 text-slate-500 hover:text-red-400 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
