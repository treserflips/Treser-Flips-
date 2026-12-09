import React from 'react';
import { ArrowRight, Gamepad2, Monitor, Smartphone } from 'lucide-react';
import { ASSETS, PLATFORMS } from '../data/presets';
import type { GamingPlatform } from '../types';

interface PlatformHubProps {
  activePlatform: GamingPlatform;
  onSelectPlatformAndPlay: (platform: GamingPlatform) => void;
  onOpenPhoneBridge: () => void;
}

export const PlatformHub: React.FC<PlatformHubProps> = ({
  activePlatform,
  onSelectPlatformAndPlay,
  onOpenPhoneBridge,
}) => {
  return (
    <div className="space-y-8">
      {/* Studio Phone Bridge Feature Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-[#14171F] border border-white/10 rounded-2xl overflow-hidden">
        <div className="lg:col-span-6 p-6 md:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="text-xs font-medium text-amber-400">
              One-Tap Phone Connection
            </div>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-[#F4F5F7] text-balance">
              Play on Any Console, PC, or Offline Handheld
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Press one button to connect your phone—no QR codes, console mods, or capture cards required. Your phone becomes your companion&rsquo;s wireless voice mic and optional TV-watching eyes, syncing straight into your studio highlight reel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenPhoneBridge}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Smartphone className="w-4 h-4" />
              Connect Phone Now
            </button>
            <button
              type="button"
              onClick={() => onSelectPlatformAndPlay(activePlatform)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#1C202B] hover:bg-[#252B39] text-sm font-medium text-[#F4F5F7] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              Open Live Studio
              <ArrowRight className="w-4 h-4 text-amber-400" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-6 relative min-h-[240px]">
          <img
            src={ASSETS.phoneBridge}
            alt="Smartphone connected beside a precision gaming controller and headset"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        </div>
      </div>

      {/* All Major Platforms */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {PLATFORMS.map((p) => {
          const isCurrent = p.id === activePlatform;
          return (
            <div
              key={p.id}
              className={`bg-[#14171F] border rounded-2xl p-5 flex flex-col justify-between gap-5 transition-colors ${
                isCurrent ? 'border-amber-500/70' : 'border-white/10 hover:border-white/20'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-amber-400">
                    {p.recommendedMode}
                  </span>
                  {p.id === 'PC' ? (
                    <Monitor className="w-4 h-4 text-slate-400" />
                  ) : p.id === 'Mobile' ? (
                    <Smartphone className="w-4 h-4 text-slate-400" />
                  ) : (
                    <Gamepad2 className="w-4 h-4 text-slate-400" />
                  )}
                </div>
                <h2 className="text-lg font-semibold text-[#F4F5F7]">{p.label}</h2>
                <div className="text-xs text-slate-400">{p.bridgeMethod}</div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {p.setupSummary}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSelectPlatformAndPlay(p.id)}
                className={`min-h-[42px] w-full px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isCurrent
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-[#1C202B] hover:bg-amber-500 hover:text-slate-950 text-[#F4F5F7]'
                }`}
              >
                {isCurrent ? `Active: ${p.id} — Launch Comms` : `Switch to ${p.id}`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
