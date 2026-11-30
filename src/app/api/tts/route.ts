import { NextRequest, NextResponse } from 'next/server';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
  'gemini-3.1-flash-tts-preview',
];

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

function getApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

/**
 * Wraps raw signed 16-bit little-endian PCM (e.g. audio/L16;rate=24000) in a standard 44-byte RIFF/WAVE header
 * so all desktop & mobile browsers can play it via HTMLAudioElement.
 */
function pcmToWavBase64(pcmBase64: string, sampleRate = 24000, channels = 1): string {
  const pcmBuf = Buffer.from(pcmBase64, 'base64');
  const bitsPerSample = 16;
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBuf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // Subchunk1Size for PCM
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcmBuf.length, 40);

  return Buffer.concat([header, pcmBuf]).toString('base64');
}

function parseSampleRateAndChannels(mimeType: string): { sampleRate: number; channels: number } {
  const rateMatch = mimeType.match(/rate=(\d+)/i);
  const chanMatch = mimeType.match(/channels=(\d+)/i);
  return {
    sampleRate: rateMatch ? parseInt(rateMatch[1], 10) : 24000,
    channels: chanMatch ? parseInt(chanMatch[1], 10) : 1,
  };
}

export async function POST(req: NextRequest) {
  try {
    const { text, voiceName } = (await req.json()) as {
      text?: string;
      voiceName?: string;
    };

    const cleanText = (text || '').trim().slice(0, 800);
    if (!cleanText) {
      return NextResponse.json(
        { error: 'text is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const apiKey = getApiKey();
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return NextResponse.json(
        { error: 'API key not set (GEMINI_API_KEY missing).' },
        { status: 500, headers: corsHeaders }
      );
    }

    const spokenPrompt =
      `Read the following Hindi/Hinglish text aloud in a warm, patient, crystal-clear natural Indian Hindi human voice ` +
      `(authentic Indian Hindi pronunciation for all words, even if written in Roman script, friendly and respectful tone, natural pacing):\n\n` +
      cleanText;

    let lastError = 'All TTS models failed';

    for (const model of TTS_MODELS) {
      try {
        const res = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${apiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: spokenPrompt }] }],
            generationConfig: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: voiceName || 'Aoede',
                  },
                },
              },
            },
          }),
          signal: AbortSignal.timeout(15000),
        });

        if (!res.ok) {
          lastError = `TTS ${model} HTTP ${res.status}`;
          continue;
        }

        const data = await res.json();
        const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (!inlineData?.data) {
          lastError = `TTS ${model} returned empty audio`;
          continue;
        }

        const rawMime = (inlineData.mimeType || 'audio/L16;rate=24000').toLowerCase();
        let audioBase64: string = inlineData.data;
        let mimeType = rawMime;

        if (rawMime.includes('l16') || rawMime.includes('pcm')) {
          const { sampleRate, channels } = parseSampleRateAndChannels(rawMime);
          audioBase64 = pcmToWavBase64(inlineData.data, sampleRate, channels);
          mimeType = 'audio/wav';
        } else if (rawMime.includes('wav')) {
          mimeType = 'audio/wav';
        }

        return NextResponse.json(
          { audioBase64, mimeType, model },
          { headers: corsHeaders }
        );
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }
    }

    return NextResponse.json(
      { error: lastError },
      { status: 502, headers: corsHeaders }
    );
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'TTS error' },
      { status: 500, headers: corsHeaders }
    );
  }
}
