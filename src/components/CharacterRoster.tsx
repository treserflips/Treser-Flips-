import React, { useEffect, useState } from 'react';
import { Check, Plus, Trash2, Volume2 } from 'lucide-react';
import type { CompanionGenre, CompanionPersona, VoiceOption } from '../types';
import { playBase64Wav } from '../utils/audio';

interface CharacterRosterProps {
  companions: CompanionPersona[];
  activeCompanionId: string;
  onSelectCompanion: (companion: CompanionPersona) => void;
  onCreateCompanion: (companion: Omit<CompanionPersona, 'id'>) => Promise<void>;
  onDeleteCompanion: (companionId: string) => Promise<void>;
}

const GENRES: CompanionGenre[] = ['Anime', 'Movie', 'Cartoon', 'Original'];

const FALLBACK_VOICES: VoiceOption[] = [
  { id: 'Puck', display_name: 'Puck', description: 'Upbeat, energetic & sharp', gender: 'male' },
  { id: 'Fenrir', display_name: 'Fenrir', description: 'Deep, gravelly & intense', gender: 'male' },
  { id: 'Kore', display_name: 'Kore', description: 'Crisp, poised & clear', gender: 'female' },
  { id: 'Zephyr', display_name: 'Zephyr', description: 'Bright, expressive & playful', gender: 'female' },
  { id: 'Charon', display_name: 'Charon', description: 'Calm, dry & authoritative', gender: 'male' },
  { id: 'Aoede', display_name: 'Aoede', description: 'Warm, melodic & cinematic', gender: 'female' },
];

export const CharacterRoster: React.FC<CharacterRosterProps> = ({
  companions,
  activeCompanionId,
  onSelectCompanion,
  onCreateCompanion,
  onDeleteCompanion,
}) => {
  const [genreFilter, setGenreFilter] = useState<'All' | CompanionGenre>('All');
  const [voices, setVoices] = useState<VoiceOption[]>(FALLBACK_VOICES);
  const [auditioningId, setAuditioningId] = useState<string | null>(null);
  const [auditionError, setAuditionError] = useState<string | null>(null);
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  // Custom Character Forge State
  const [showForge, setShowForge] = useState(false);
  const [name, setName] = useState('');
  const [genre, setGenre] = useState<CompanionGenre>('Anime');
  const [sourceInspiration, setSourceInspiration] = useState('');
  const [tagline, setTagline] = useState('');
  const [personality, setPersonality] = useState('');
  const [trashTalkStyle, setTrashTalkStyle] = useState('');
  const [voiceName, setVoiceName] = useState('Puck');
  const [voiceStylePrompt, setVoiceStylePrompt] = useState(
    'Expressive, fast-talking gaming buddy with authentic character cadence',
  );
  const [avatarColor, setAvatarColor] = useState('#F59E0B');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/voices')
      .then((res) => res.json())
      .then((data: { voices?: VoiceOption[] }) => {
        if (active && data.voices && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {
        // Retain fallback voices if offline/unconfigured
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = companions.filter((c) =>
    genreFilter === 'All' ? true : c.genre === genreFilter,
  );

  const handleAudition = async (
    key: string,
    sampleLine: string,
    voice: string,
    style: string,
  ) => {
    setAuditionError(null);
    setAuditioningId(key);
    try {
      const res = await fetch('/api/gemini/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: sampleLine,
          voiceName: voice,
          stylePrompt: style,
        }),
      });
      const data = (await res.json()) as { audioBase64?: string; error?: string };
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Voice preview failed.');
      }
      await playBase64Wav(data.audioBase64);
    } catch (err) {
      setAuditionError(err instanceof Error ? err.message : 'Unable to preview voice.');
    } finally {
      setAuditioningId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !personality.trim()) {
      setFormError('Give your character a name and personality.');
      return;
    }
    setFormError(null);
    setSaving(true);
    try {
      await onCreateCompanion({
        name: name.trim(),
        genre,
        sourceInspiration: sourceInspiration.trim() || `${genre} Universe`,
        tagline: tagline.trim() || 'Custom voice-synced squadmate',
        personality: personality.trim(),
        trashTalkStyle:
          trashTalkStyle.trim() ||
          'Playful roasts when you whiff, huge hype when you clutch.',
        voiceName,
        voiceStylePrompt: voiceStylePrompt.trim(),
        avatarColor,
      });
      setName('');
      setSourceInspiration('');
      setTagline('');
      setPersonality('');
      setTrashTalkStyle('');
      setShowForge(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create character.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-2 max-w-2xl">
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#F4F5F7] text-balance">
            Choose Your Companion &amp; Voice
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Pick an anime rival, movie tactician, or cartoon sidekick—or build any custom character from scratch with real voice auditioning.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForge((prev) => !prev)}
          className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {showForge ? 'Close Character Forge' : 'Create Custom Character'}
        </button>
      </div>

      {auditionError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-300">
          {auditionError}
        </div>
      )}

      {showForge && (
        <form
          onSubmit={handleCreate}
          className="bg-[#14171F] border border-white/10 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-[#F4F5F7]">
                Custom Character &amp; Voice Forge
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Design any anime, movie, cartoon, or original friend with authentic speech patterns.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Character Name</span>
              <input
                type="text"
                required
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Spike, Deadpool, Gojo, Captain Rex"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Genre / World</span>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value as CompanionGenre)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Archetype / Inspiration</span>
              <input
                type="text"
                maxLength={80}
                value={sourceInspiration}
                onChange={(e) => setSourceInspiration(e.target.value)}
                placeholder="e.g., 90s Space Bounty Hunter Anime"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Personality &amp; Role</span>
              <textarea
                required
                rows={3}
                maxLength={900}
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                placeholder="Describe how they act, how they treat you in single-player or co-op games, and what makes their dialogue feel authentic."
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              />
            </label>

            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Trash-Talk &amp; Catchphrase Style</span>
              <textarea
                rows={3}
                maxLength={380}
                value={trashTalkStyle}
                onChange={(e) => setTrashTalkStyle(e.target.value)}
                placeholder="How do they roast your bad dodges or celebrate a 1HP boss clear?"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Voice Model ({voices.length} available)</span>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.display_name || v.id} {v.gender ? `(${v.gender})` : ''}{' '}
                    {v.accent ? `· ${v.accent}` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5 text-xs font-medium text-slate-300">
              <span>Voice Direction</span>
              <input
                type="text"
                maxLength={220}
                value={voiceStylePrompt}
                onChange={(e) => setVoiceStylePrompt(e.target.value)}
                placeholder="e.g., Confident anime swordsman, slightly raspy"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
              />
            </label>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  handleAudition(
                    'forge_preview',
                    `Alright, squad up! ${name || 'I'} got your six—try not to walk straight into the boss slam this time.`,
                    voiceName,
                    voiceStylePrompt,
                  )
                }
                disabled={auditioningId === 'forge_preview'}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1C202B] hover:bg-[#252B39] text-sm font-medium text-[#F4F5F7] flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Volume2 className="w-4 h-4 text-amber-400" />
                {auditioningId === 'forge_preview' ? 'Speaking...' : 'Audition Voice'}
              </button>

              <input
                type="color"
                aria-label="Character accent color"
                value={avatarColor}
                onChange={(e) => setAvatarColor(e.target.value)}
                className="h-[44px] w-12 rounded-xl bg-[#0B0D11] border border-white/10 p-1 cursor-pointer"
              />
            </div>
          </div>

          <label className="block space-y-1.5 text-xs font-medium text-slate-300">
            <span>One-Line Tagline</span>
            <input
              type="text"
              maxLength={120}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g., Cool-headed bounty hunter who always takes the high-risk play"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-500"
            />
          </label>

          {formError && (
            <p className="text-xs text-red-400" role="alert">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowForge(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-slate-300 hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save & Equip Character'}
            </button>
          </div>
        </form>
      )}

      {/* Segmented Genre Filter */}
      <div className="inline-flex items-center gap-1 p-1 bg-[#14171F] border border-white/10 rounded-xl">
        {(['All', ...GENRES] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setGenreFilter(tab)}
            className={`min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              genreFilter === tab
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-[#F4F5F7]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Character Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((c) => {
          const isActive = c.id === activeCompanionId;
          const showImg = c.avatarUrl && !imgErrors[c.id];
          return (
            <div
              key={c.id}
              className={`bg-[#14171F] rounded-2xl p-5 border transition-colors flex flex-col justify-between gap-5 ${
                isActive ? 'border-amber-500/70' : 'border-white/10 hover:border-white/20'
              }`}
            >
              <div className="flex items-start gap-4">
                <div
                  className="w-20 h-20 rounded-xl overflow-hidden shrink-0 border border-white/10 flex items-center justify-center bg-[#0B0D11]"
                  style={{ borderColor: isActive ? c.avatarColor : undefined }}
                >
                  {showImg ? (
                    <img
                      src={c.avatarUrl}
                      alt={`${c.name} companion portrait`}
                      referrerPolicy="no-referrer"
                      onError={() => setImgErrors((p) => ({ ...p, [c.id]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span
                      className="text-2xl font-display font-bold"
                      style={{ color: c.avatarColor }}
                    >
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span className="text-amber-400 font-medium">{c.genre}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{c.sourceInspiration}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{c.voiceName}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-[#F4F5F7] truncate">
                    {c.name}
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {c.tagline}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs text-slate-400 border-t border-white/8 pt-3.5">
                <p className="leading-relaxed">
                  <span className="text-slate-200 font-medium">Personality: </span>
                  {c.personality}
                </p>
                <p className="leading-relaxed">
                  <span className="text-slate-200 font-medium">Banter: </span>
                  {c.trashTalkStyle}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleAudition(
                        c.id,
                        `Yo, it's ${c.name}! ${c.tagline}. Ready when you are—let's run it.`,
                        c.voiceName,
                        c.voiceStylePrompt,
                      )
                    }
                    disabled={auditioningId === c.id}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1C202B] hover:bg-[#252B39] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                    {auditioningId === c.id ? 'Playing...' : 'Hear Voice'}
                  </button>

                  {!c.isPreset && (
                    <button
                      type="button"
                      onClick={() => onDeleteCompanion(c.id)}
                      aria-label={`Delete ${c.name}`}
                      className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B0D11] border border-white/10 text-slate-400 hover:text-red-400 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelectCompanion(c)}
                  className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                  }`}
                >
                  {isActive && <Check className="w-3.5 h-3.5" />}
                  {isActive ? 'Equipped' : 'Equip Companion'}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
