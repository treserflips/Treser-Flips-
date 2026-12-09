import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality, ThinkingLevel, Type } from '@google/genai';
import type { FunctionDeclaration, LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

interface CompanionContextPayload {
  id?: string;
  name: string;
  genre: string;
  sourceInspiration: string;
  personality: string;
  trashTalkStyle: string;
  voiceName: string;
  voiceStylePrompt: string;
}

interface AbilityContextPayload {
  name: string;
  behaviorInstruction: string;
  triggerPhrase: string;
  enabled: boolean;
}

interface PastMemoryPayload {
  gameTitle: string;
  platform: string;
  companionName: string;
  summary: string;
  playerTendencies: string;
  memorableQuotes?: string[];
}

interface SessionContextRequest {
  companion: CompanionContextPayload;
  gameTitle: string;
  platform: string;
  playMode: string;
  banterLevel: number;
  tacticalStyle: string;
  abilities?: AbilityContextPayload[];
  pastMemories?: PastMemoryPayload[];
}

function buildCompanionSystemInstruction(ctx: SessionContextRequest): string {
  const banterLabel =
    ctx.banterLevel >= 3
      ? 'Competitive Roast Mode: Playful, razor-sharp trash talk like a best friend roasting terrible dodges, greedy heals, and whiffs, while immediately backing them up with real clutch callouts.'
      : ctx.banterLevel === 2
        ? 'Squadmate Banter Mode: Natural, teasing friend energy—light roasts when they mess up, big hype when they clutch, punchy tactical callouts.'
        : 'Chill Wingman Mode: Warm, supportive co-op friend energy with subtle humor and zero harsh roasting.';

  const activeAbilities = (ctx.abilities ?? []).filter((a) => a.enabled);
  const abilitiesBlock =
    activeAbilities.length > 0
      ? `\nEQUIPPED CUSTOM ABILITIES (Follow these active player-forged rules at all times):\n${activeAbilities
          .map(
            (a) =>
              `- [${a.name}] (Trigger: "${a.triggerPhrase}"): ${a.behaviorInstruction}`,
          )
          .join('\n')}`
      : '';

  const memoriesBlock =
    ctx.pastMemories && ctx.pastMemories.length > 0
      ? `\nPAST GAMING SESSION MEMORIES (Reference these naturally like a real friend who remembers your history together—never read them like a log):\n${ctx.pastMemories
          .slice(0, 4)
          .map(
            (m) =>
              `- ${m.gameTitle} (${m.platform}) with ${m.companionName}: ${m.summary} Player tendencies: ${m.playerTendencies || 'Aggressive & improvisational'}.`,
          )
          .join('\n')}`
      : '\nPAST GAMING SESSION MEMORIES: This is your first recorded run together—make it unforgettable.';

  return [
    `You are ${ctx.companion.name}, an authentic, immersive gaming companion inspired by ${ctx.companion.sourceInspiration} (${ctx.companion.genre}).`,
    `CORE PERSONALITY: ${ctx.companion.personality}`,
    `TRASH-TALK & VOICE FLAVOR: ${ctx.companion.trashTalkStyle}`,
    `SPEAKING STYLE: ${ctx.companion.voiceStylePrompt}. Talk like a real human friend on Discord/party voice chat—punchy, reactive, conversational, never robotic or formal. Never break character or mention being an AI assistant.`,
    `CURRENT GAME: "${ctx.gameTitle || 'Any Game'}" on ${ctx.platform || 'PC'} (${ctx.playMode || 'Offline / Single-Player'}).`,
    `TACTICAL APPROACH: ${ctx.tacticalStyle || 'Shotcaller'}. Adapt seamlessly whether the player is in an offline single-player story/boss fight, retro game, or competitive lobby.`,
    `BANTER SETTING: ${banterLabel}`,
    abilitiesBlock,
    memoriesBlock,
    `HIGHLIGHT CAPTURE: When an epic clutch, hilarious fail, boss kill, or savage roast happens—or if the player asks to "clip that" or "save highlight"—use the saveHighlightMoment tool (in live voice) or flag shouldClip=true (in text chat) with a short punchy clip title.`,
    `RESPONSE LENGTH: Keep spoken/live responses tight (1-3 vivid sentences max) so the player can focus on their game without getting talked over.`,
  ]
    .filter(Boolean)
    .join('\n');
}

const saveHighlightTool: FunctionDeclaration = {
  name: 'saveHighlightMoment',
  description:
    'Saves the current gameplay moment to the player highlight reel when the player says "clip that", beats a boss, pulls off a clutch, or suffers a hilarious fail.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: {
        type: Type.STRING,
        description: 'Short catchy title for the highlight clip (max 60 chars).',
      },
      momentType: {
        type: Type.STRING,
        description: 'One of: Clutch, Epic Fail, Trash Talk, Boss Clear, Strategy Call.',
      },
      reaction: {
        type: Type.STRING,
        description: 'Your in-character reaction line to stamp onto the clip.',
      },
    },
    required: ['title', 'momentType', 'reaction'],
  },
};

const app = express();
app.use(express.json({ limit: '10mb' }));

let cachedVoices: unknown[] | null = null;
let cachedVoicesAt = 0;

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/voices', async (_req, res) => {
  try {
    const now = Date.now();
    if (cachedVoices && now - cachedVoicesAt < 10 * 60 * 1000) {
      res.json({ voices: cachedVoices });
      return;
    }
    const result = await liveAi.voices.list({
      type: ['prebuilt'],
      page_size: 100,
    });
    const voices = (result.voices ?? []).map((v) => ({
      id: v.id,
      display_name: v.display_name,
      description: v.description,
      gender: v.gender,
      language_code: v.language_code,
      accent: v.accent,
      pitch: v.pitch,
    }));
    cachedVoices = voices;
    cachedVoicesAt = now;
    res.json({ voices });
  } catch (error) {
    console.error('Failed to list voices:', error);
    const message = error instanceof Error ? error.message : 'Unable to load Gemini voices';
    res.status(500).json({ error: message });
  }
});

app.post('/api/gemini/tts', async (req, res) => {
  try {
    const { text, voiceName, stylePrompt } = req.body as {
      text?: string;
      voiceName?: string;
      stylePrompt?: string;
    };
    if (!text || !text.trim()) {
      res.status(400).json({ error: 'Text is required for speech generation.' });
      return;
    }

    const chosenVoice = voiceName?.trim() || 'Puck';
    const chosenStyle =
      stylePrompt?.trim() || 'Expressive, natural gaming friend on voice comms';

    const response = await ttsAi.models.generateContent({
      model: 'gemini-3.8-flash-tts',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: text.slice(0, 600),
              speechMetadata: {
                style: chosenStyle,
              },
            } as unknown as { text: string },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: chosenVoice },
          },
        },
      },
    });

    const base64Audio =
      response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      res.status(502).json({ error: 'No audio returned from speech model.' });
      return;
    }

    res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (error) {
    console.error('TTS generation error:', error);
    const message = error instanceof Error ? error.message : 'Speech generation failed';
    res.status(500).json({ error: message });
  }
});

app.post('/api/gemini/chat', async (req, res) => {
  try {
    const body = req.body as SessionContextRequest & {
      userMessage: string;
      history?: Array<{ role: string; text: string }>;
      screenshotBase64?: string;
    };

    if (!body.userMessage || !body.companion) {
      res.status(400).json({ error: 'companion and userMessage are required.' });
      return;
    }

    const systemInstruction = buildCompanionSystemInstruction(body);
    const historyTranscript = (body.history ?? [])
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Player' : body.companion.name}: ${m.text}`)
      .join('\n');

    const promptText = historyTranscript
      ? `RECENT CONVERSATION:\n${historyTranscript}\n\nPLAYER NOW: ${body.userMessage}`
      : `PLAYER NOW: ${body.userMessage}`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (body.screenshotBase64) {
      const cleanBase64 = body.screenshotBase64.replace(/^data:image\/\w+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: cleanBase64,
        },
      });
    }
    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'In-character spoken reply to the player (1-3 punchy sentences).',
            },
            shouldClip: {
              type: Type.BOOLEAN,
              description:
                'True if this moment deserves saving to the gameplay highlight reel.',
            },
            clipTitle: {
              type: Type.STRING,
              description: 'Short catchy title if shouldClip is true, otherwise empty string.',
            },
            clipType: {
              type: Type.STRING,
              description:
                'One of Clutch, Epic Fail, Trash Talk, Boss Clear, Strategy Call.',
            },
          },
          required: ['reply', 'shouldClip', 'clipTitle', 'clipType'],
        },
      },
    });

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw) as {
      reply?: string;
      shouldClip?: boolean;
      clipTitle?: string;
      clipType?: string;
    };

    res.json({
      reply: parsed.reply || 'I got your back—keep pushing!',
      shouldClip: Boolean(parsed.shouldClip),
      clipTitle: parsed.clipTitle || '',
      clipType: parsed.clipType || 'Strategy Call',
    });
  } catch (error) {
    console.error('Gemini chat error:', error);
    const message = error instanceof Error ? error.message : 'Companion reply failed';
    res.status(500).json({ error: message });
  }
});

app.post('/api/gemini/forge-ability', async (req, res) => {
  try {
    const { description, companionName, gameTitle } = req.body as {
      description?: string;
      companionName?: string;
      gameTitle?: string;
    };

    if (!description || !description.trim()) {
      res.status(400).json({ error: 'Ability description is required.' });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Create a concrete, immediately usable AI gaming companion ability from this player request: "${description}".
Companion: ${companionName || 'Companion'}. Game context: ${gameTitle || 'Any Game'}.`,
      config: {
        systemInstruction:
          'You design modular, practical abilities for a real-time AI gaming companion. Turn plain-English player ideas into crisp triggerable abilities that alter how the companion coaches, trash-talks, tracks memory, watches shared gameplay frames, or flags highlights.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: {
              type: Type.STRING,
              description: 'Concise ability name (max 36 chars).',
            },
            category: {
              type: Type.STRING,
              description: 'Exactly one of: Tactical, Banter, Memory, Vision, Highlight.',
            },
            triggerPhrase: {
              type: Type.STRING,
              description: 'Short spoken or situational trigger (max 50 chars).',
            },
            behaviorInstruction: {
              type: Type.STRING,
              description:
                'Clear actionable instruction for how the AI companion executes this ability in real time (max 350 chars).',
            },
            quickTriggerLabel: {
              type: Type.STRING,
              description: 'Short 2-3 word HUD button label to trigger it manually (max 24 chars).',
            },
            effectSummary: {
              type: Type.STRING,
              description: 'One-sentence user-facing summary of what the ability does (max 140 chars).',
            },
          },
          required: [
            'name',
            'category',
            'triggerPhrase',
            'behaviorInstruction',
            'quickTriggerLabel',
            'effectSummary',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      name: string;
      category: string;
      triggerPhrase: string;
      behaviorInstruction: string;
      quickTriggerLabel: string;
      effectSummary: string;
    };

    const validCategories = ['Tactical', 'Banter', 'Memory', 'Vision', 'Highlight'];
    const safeCategory = validCategories.includes(parsed.category)
      ? parsed.category
      : 'Tactical';

    res.json({
      name: (parsed.name || 'Custom Ability').slice(0, 60),
      category: safeCategory,
      triggerPhrase: (parsed.triggerPhrase || 'On demand').slice(0, 80),
      behaviorInstruction: (parsed.behaviorInstruction || description).slice(0, 600),
      quickTriggerLabel: (parsed.quickTriggerLabel || 'Run Ability').slice(0, 40),
      effectSummary: (parsed.effectSummary || description).slice(0, 200),
    });
  } catch (error) {
    console.error('Forge ability error:', error);
    const message = error instanceof Error ? error.message : 'Ability forge failed';
    res.status(500).json({ error: message });
  }
});

app.post('/api/gemini/summarize-session', async (req, res) => {
  try {
    const { gameTitle, platform, companionName, transcript } = req.body as {
      gameTitle?: string;
      platform?: string;
      companionName?: string;
      transcript?: Array<{ role: string; text: string }>;
    };

    const transcriptText = (transcript ?? [])
      .slice(-30)
      .map((m) => `${m.role}: ${m.text}`)
      .join('\n');

    if (!transcriptText.trim()) {
      res.json({
        summary: `Played ${gameTitle || 'a session'} on ${platform || 'PC'} with ${companionName || 'your companion'}.`,
        memorableQuotes: [],
        playerTendencies: 'Focused solo grind session.',
      });
      return;
    }

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Summarize this gaming session so ${companionName || 'the companion'} remembers it in future sessions.\nGame: ${gameTitle || 'Unknown'} (${platform || 'PC'})\nTranscript:\n${transcriptText}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: '2-3 sentence memory capsule of what happened, wins, fails, and inside jokes.',
            },
            memorableQuotes: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 4 funniest or sharpest quotes from the session.',
            },
            playerTendencies: {
              type: Type.STRING,
              description: 'Short note on player habits, strengths, or mistakes to tease/coach next time.',
            },
          },
          required: ['summary', 'memorableQuotes', 'playerTendencies'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      summary?: string;
      memorableQuotes?: string[];
      playerTendencies?: string;
    };

    res.json({
      summary: (parsed.summary || 'Memorable session saved.').slice(0, 1400),
      memorableQuotes: (parsed.memorableQuotes ?? []).slice(0, 6).map((q) => q.slice(0, 220)),
      playerTendencies: (parsed.playerTendencies || 'Adaptable under pressure.').slice(0, 480),
    });
  } catch (error) {
    console.error('Summarize session error:', error);
    const message = error instanceof Error ? error.message : 'Session summary failed';
    res.status(500).json({ error: message });
  }
});

const server = http.createServer(app);

// WebSocket servers for Gemini Live Voice (/ws/live) and Phone Pairing Bridge (/ws/pair)
const liveWss = new WebSocketServer({ noServer: true });
const pairWss = new WebSocketServer({ noServer: true });
const pairRooms = new Map<string, Set<WebSocket>>();

pairWss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const code = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const role = url.searchParams.get('role') === 'phone' ? 'phone' : 'studio';

  if (!code || code.length < 4) {
    ws.close(1008, 'Invalid pair code');
    return;
  }

  let room = pairRooms.get(code);
  if (!room) {
    room = new Set();
    pairRooms.set(code, room);
  }
  room.add(ws);

  const broadcast = (payload: Record<string, unknown>, excludeSelf = true) => {
    const currentRoom = pairRooms.get(code);
    if (!currentRoom) return;
    const raw = JSON.stringify(payload);
    for (const peer of currentRoom) {
      if (peer.readyState === WebSocket.OPEN && (!excludeSelf || peer !== ws)) {
        peer.send(raw);
      }
    }
  };

  broadcast({ type: 'peer-joined', role, peerCount: room.size }, true);
  ws.send(JSON.stringify({ type: 'room-ready', code, role, peerCount: room.size }));

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString()) as Record<string, unknown>;
      broadcast(msg, true);
    } catch {
      // Ignore malformed JSON frames
    }
  });

  ws.on('close', () => {
    const currentRoom = pairRooms.get(code);
    if (!currentRoom) return;
    currentRoom.delete(ws);
    if (currentRoom.size === 0) {
      pairRooms.delete(code);
    } else {
      broadcast({ type: 'peer-left', role, peerCount: currentRoom.size }, true);
    }
  });
});

liveWss.on('connection', (clientWs) => {
  let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
  let closing = false;

  const sendToClient = (payload: Record<string, unknown>) => {
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify(payload));
    }
  };

  clientWs.on('message', async (rawData) => {
    try {
      const msg = JSON.parse(rawData.toString()) as {
        type?: string;
        context?: SessionContextRequest;
        audio?: string;
        video?: string;
        text?: string;
      };

      if (msg.type === 'start' && msg.context) {
        if (liveSession) {
          try {
            liveSession.close();
          } catch {
            // ignore
          }
          liveSession = null;
        }

        const systemInstruction = buildCompanionSystemInstruction(msg.context);
        const voiceName = msg.context.companion?.voiceName || 'Puck';

        liveSession = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            proactivity: {
              proactiveAudio: true,
              proactiveVideo: true,
            },
            tools: [{ functionDeclarations: [saveHighlightTool] }],
            systemInstruction,
          },
          callbacks: {
            onopen: () => {
              sendToClient({ type: 'ready', voiceName });
            },
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendToClient({
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                sendToClient({
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                });
              }
              if (content?.interrupted) {
                sendToClient({ type: 'interrupted' });
              }
              if (content?.turnComplete) {
                sendToClient({ type: 'turnComplete' });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendToClient({ type: 'audio', audio: part.inlineData.data });
                }
              }
              for (const call of message.toolCall?.functionCalls ?? []) {
                if (call.name === 'saveHighlightMoment') {
                  const args = (call.args ?? {}) as {
                    title?: string;
                    momentType?: string;
                    reaction?: string;
                  };
                  sendToClient({
                    type: 'highlightToolCall',
                    title: args.title || 'Live Voice Highlight',
                    momentType: args.momentType || 'Clutch',
                    reaction: args.reaction || 'Clipped live from comms!',
                  });
                  liveSession?.sendToolResponse({
                    functionResponses: [
                      {
                        id: call.id,
                        name: call.name,
                        response: { saved: true },
                      },
                    ],
                  });
                }
              }
            },
            onerror: (err: unknown) => {
              const errMsg = err instanceof Error ? err.message : 'Live voice stream error';
              sendToClient({ type: 'error', message: errMsg });
            },
            onclose: () => {
              if (!closing) {
                sendToClient({ type: 'closed' });
              }
            },
          },
        });
        return;
      }

      if (!liveSession) return;

      if (msg.type === 'updateContext' && msg.context) {
        const updatedInstruction = buildCompanionSystemInstruction(msg.context);
        liveSession.sendContextUpdate({ systemInstruction: updatedInstruction });
        sendToClient({ type: 'contextUpdated' });
        return;
      }

      if (msg.audio) {
        liveSession.sendRealtimeInput({
          audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
        });
      }

      if (msg.video) {
        const cleanJpeg = msg.video.replace(/^data:image\/\w+;base64,/, '');
        liveSession.sendRealtimeInput({
          video: { data: cleanJpeg, mimeType: 'image/jpeg' },
        });
      }

      if (msg.text) {
        liveSession.sendRealtimeInput({ text: msg.text });
      }
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : 'Failed to process live message';
      sendToClient({ type: 'error', message: errMsg });
    }
  });

  clientWs.on('close', () => {
    closing = true;
    if (liveSession) {
      try {
        liveSession.close();
      } catch {
        // ignore
      }
      liveSession = null;
    }
  });
});

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', 'http://localhost');
  if (url.pathname === '/ws/live') {
    liveWss.handleUpgrade(request, socket, head, (ws) => {
      liveWss.emit('connection', ws, request);
    });
  } else if (url.pathname === '/ws/pair') {
    pairWss.handleUpgrade(request, socket, head, (ws) => {
      pairWss.emit('connection', ws, request);
    });
  }
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`SquadLink server running on http://0.0.0.0:${port}`);
  });
}

startServer();
