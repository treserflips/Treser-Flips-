import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Mic, MicOff } from 'lucide-react';

interface FloatingOrangeOrbProps {
  companionName: string;
  voiceActive: boolean;
  voiceStatus: 'idle' | 'connecting' | 'live';
  onToggleTalk: () => void;
}

interface DocumentPiP {
  requestWindow: (opts?: { width?: number; height?: number }) => Promise<Window>;
}

export const FloatingOrangeOrb: React.FC<FloatingOrangeOrbProps> = ({
  companionName,
  voiceActive,
  voiceStatus,
  onToggleTalk,
}) => {
  const [poppedOut, setPoppedOut] = useState(false);
  const pipWindowRef = useRef<Window | null>(null);
  const onToggleTalkRef = useRef(onToggleTalk);
  onToggleTalkRef.current = onToggleTalk;

  const supportsDocumentPiP =
    typeof window !== 'undefined' && 'documentPictureInPicture' in window;

  const renderPiPContent = (win: Window) => {
    const doc = win.document;
    const btn = doc.getElementById('orb-talk-btn') as HTMLButtonElement | null;
    const label = doc.getElementById('orb-status-label');
    if (!btn || !label) return;

    if (voiceStatus === 'connecting') {
      btn.style.background = '#FB923C';
      btn.style.boxShadow = '0 0 0 6px rgba(249,115,22,0.28)';
      btn.textContent = '...';
      label.textContent = 'Connecting...';
    } else if (voiceActive) {
      btn.style.background = '#F97316';
      btn.style.boxShadow = '0 0 0 8px rgba(249,115,22,0.35)';
      btn.textContent = 'LIVE';
      label.textContent = `Talking to ${companionName}`;
    } else {
      btn.style.background = '#F97316';
      btn.style.boxShadow = '0 8px 24px rgba(249,115,22,0.4)';
      btn.textContent = 'TALK';
      label.textContent = `Press to talk · ${companionName}`;
    }
  };

  useEffect(() => {
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      renderPiPContent(pipWindowRef.current);
    }
  });

  const handlePopOut = async () => {
    if (!supportsDocumentPiP) return;
    if (pipWindowRef.current && !pipWindowRef.current.closed) {
      pipWindowRef.current.close();
      pipWindowRef.current = null;
      setPoppedOut(false);
      return;
    }

    try {
      const pipApi = (
        window as unknown as { documentPictureInPicture: DocumentPiP }
      ).documentPictureInPicture;
      const pipWin = await pipApi.requestWindow({ width: 220, height: 220 });
      pipWindowRef.current = pipWin;
      setPoppedOut(true);

      pipWin.document.body.style.margin = '0';
      pipWin.document.body.style.background = '#0B0D11';
      pipWin.document.body.style.color = '#F4F5F7';
      pipWin.document.body.style.fontFamily = 'system-ui, sans-serif';
      pipWin.document.body.style.display = 'flex';
      pipWin.document.body.style.flexDirection = 'column';
      pipWin.document.body.style.alignItems = 'center';
      pipWin.document.body.style.justifyContent = 'center';
      pipWin.document.body.style.height = '100vh';
      pipWin.document.body.style.gap = '14px';
      pipWin.document.body.style.padding = '12px';
      pipWin.document.body.style.boxSizing = 'border-box';

      const btn = pipWin.document.createElement('button');
      btn.id = 'orb-talk-btn';
      btn.type = 'button';
      btn.style.width = '92px';
      btn.style.height = '92px';
      btn.style.borderRadius = '9999px';
      btn.style.border = 'none';
      btn.style.cursor = 'pointer';
      btn.style.fontWeight = '700';
      btn.style.fontSize = '15px';
      btn.style.color = '#0B0D11';
      btn.style.transition = 'transform 150ms ease, box-shadow 150ms ease';
      btn.onclick = () => onToggleTalkRef.current();

      const label = pipWin.document.createElement('div');
      label.id = 'orb-status-label';
      label.style.fontSize = '12px';
      label.style.color = '#CBD5E1';
      label.style.textAlign = 'center';
      label.style.lineHeight = '1.3';

      pipWin.document.body.appendChild(btn);
      pipWin.document.body.appendChild(label);
      renderPiPContent(pipWin);

      pipWin.addEventListener('pagehide', () => {
        pipWindowRef.current = null;
        setPoppedOut(false);
      });
    } catch {
      // Ignore if PiP request was dismissed
    }
  };

  return (
    <div className="fixed bottom-20 right-4 md:bottom-6 md:right-6 z-50 flex flex-col items-end gap-2">
      {supportsDocumentPiP && (
        <button
          type="button"
          onClick={handlePopOut}
          title="Keep orange talk circle floating outside the app"
          className="min-h-[34px] px-3 py-1.5 rounded-full bg-[#14171F]/95 border border-white/15 text-[11px] font-medium text-slate-200 hover:border-orange-500/60 hover:text-orange-300 shadow-lg flex items-center gap-1.5 backdrop-blur-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <ExternalLink className="w-3 h-3 text-orange-400" />
          {poppedOut ? 'Floating Outside App' : 'Float Outside App'}
        </button>
      )}

      <button
        type="button"
        onClick={onToggleTalk}
        aria-label={
          voiceActive
            ? `Mute live voice chat with ${companionName}`
            : `Press to talk to ${companionName}`
        }
        className={`w-16 h-16 rounded-full bg-orange-500 hover:bg-orange-400 text-slate-950 flex items-center justify-center shadow-xl shadow-orange-500/30 active:scale-95 transition-transform cursor-pointer relative ${
          voiceActive ? 'ring-4 ring-orange-400/50' : ''
        }`}
      >
        {voiceActive && (
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full border-2 border-orange-300 animate-ping opacity-50"
          />
        )}
        {voiceStatus === 'connecting' ? (
          <span className="text-xs font-bold">...</span>
        ) : voiceActive ? (
          <MicOff className="w-7 h-7 relative z-10" />
        ) : (
          <Mic className="w-7 h-7 relative z-10" />
        )}
      </button>
    </div>
  );
};
