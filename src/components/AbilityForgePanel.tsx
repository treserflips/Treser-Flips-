import React, { useState } from 'react';
import { Flame, Plus, Power, Sparkles, Trash2, Wand2 } from 'lucide-react';
import type { CompanionAbility } from '../types';

interface AbilityForgePanelProps {
  abilities: CompanionAbility[];
  companionName: string;
  gameTitle: string;
  onForgeAbility: (description: string) => Promise<void>;
  onToggleAbility: (abilityId: string) => void;
  onDeleteAbility: (abilityId: string) => void;
  onTriggerAbility: (ability: CompanionAbility) => void;
}

const EXAMPLE_ABILITY_IDEAS = [
  'Count my deaths and roast me harder every 3 wipes',
  'Track boss phase cooldowns and warn me before big attacks',
  'Analyze loot drops when I share my screen and pick the best gear',
  'Keep track of offline RPG puzzle clues and remind me when stuck',
];

export const AbilityForgePanel: React.FC<AbilityForgePanelProps> = ({
  abilities,
  companionName,
  gameTitle,
  onForgeAbility,
  onToggleAbility,
  onDeleteAbility,
  onTriggerAbility,
}) => {
  const [prompt, setPrompt] = useState('');
  const [forging, setForging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() || forging) return;
    setError(null);
    setForging(true);
    try {
      await onForgeAbility(prompt.trim());
      setPrompt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not forge ability.');
    } finally {
      setForging(false);
    }
  };

  return (
    <div className="bg-[#14171F] border border-white/10 rounded-2xl p-5 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-[#F4F5F7]">
            Custom Ability Forge
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Describe any skill, tracker, or quirk you want and {companionName} will equip it live for {gameTitle || 'your game'}.
          </p>
        </div>
        <span className="text-xs font-mono text-amber-400 tabular-nums shrink-0">
          {abilities.filter((a) => a.enabled).length} active
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe an ability (e.g., 'Warn me when my ammo is low and hype headshots')"
            maxLength={280}
            className="flex-1 min-h-[44px] px-3.5 py-2.5 rounded-xl bg-[#0B0D11] border border-white/10 text-sm text-[#F4F5F7] placeholder:text-slate-500 focus:outline-none focus:border-amber-500/70"
          />
          <button
            type="submit"
            disabled={!prompt.trim() || forging}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wand2 className="w-4 h-4" />
            {forging ? 'Forging...' : 'Grant Ability'}
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXAMPLE_ABILITY_IDEAS.map((idea) => (
            <button
              key={idea}
              type="button"
              onClick={() => setPrompt(idea)}
              className="text-left text-xs text-slate-400 hover:text-amber-300 bg-[#0B0D11] border border-white/8 hover:border-amber-500/40 rounded-lg px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              + {idea}
            </button>
          ))}
        </div>

        {error && (
          <p className="text-xs text-red-400" role="alert">
            {error}
          </p>
        )}
      </form>

      <div className="divide-y divide-white/8 border-t border-white/8 pt-1">
        {abilities.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">
            No abilities equipped yet. Describe one above to give {companionName} a new power.
          </div>
        ) : (
          abilities.map((ability) => (
            <div
              key={ability.id}
              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <span className="font-medium text-amber-400">{ability.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">Trigger: {ability.triggerPhrase}</span>
                </div>
                <div className="text-sm font-semibold text-[#F4F5F7]">
                  {ability.name}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {ability.effectSummary}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onTriggerAbility(ability)}
                  disabled={!ability.enabled}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-[#1C202B] hover:bg-[#252B39] text-xs font-medium text-[#F4F5F7] disabled:opacity-40 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {ability.category === 'Banter' ? (
                    <Flame className="w-3.5 h-3.5 text-amber-400" />
                  ) : ability.category === 'Highlight' ? (
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  {ability.quickTriggerLabel}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleAbility(ability.id)}
                  aria-label={ability.enabled ? `Disable ${ability.name}` : `Enable ${ability.name}`}
                  className={`min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
                    ability.enabled
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-400'
                      : 'bg-[#0B0D11] border-white/10 text-slate-500 hover:text-slate-300'
                  }`}
                >
                  <Power className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteAbility(ability.id)}
                  aria-label={`Remove ${ability.name}`}
                  className="min-h-[40px] min-w-[40px] rounded-lg bg-[#0B0D11] border border-white/10 text-slate-500 hover:text-red-400 hover:border-red-500/30 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
