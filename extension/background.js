// FormSaathi Extension — background.js (Service Worker)
// Strategy:
//   1. Try FormSaathi server (localhost & 127.0.0.1 fallback, or custom Vercel URL)
//   2. If server unreachable, call Gemini API directly using stored API key
//   3. Supports TRANSLATE_FIELDS, PROCESS_VOICE, TTS_SPEAK, and CHECK_SERVER

const DEFAULT_API_BASE = 'http://localhost:3000';

// Models verified for FormSaathi Gemini API keys
const GEMINI_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
];

const GEMINI_TTS_MODELS = [
  'gemini-3.8-flash-lite-tts',
  'gemini-2.5-flash-preview-tts',
  'gemini-3.1-flash-tts-preview',
];

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

async function getSettings() {
  const data = await chrome.storage.local.get(['apiBaseUrl', 'geminiApiKey', 'useDirectApi']);
  return {
    apiBase: (data.apiBaseUrl || DEFAULT_API_BASE).replace(/\/+$/, ''),
    geminiKey: (data.geminiApiKey || '').trim(),
    useDirectApi: !!data.useDirectApi,
  };
}

/**
 * Returns candidate base URLs; when configured for localhost, also tries 127.0.0.1
 * so IPv6/IPv4 loopback mismatches on Windows never break extension->server fetch.
 */
function getCandidateBases(apiBase) {
  const bases = [apiBase];
  if (apiBase.includes('://localhost:')) {
    bases.push(apiBase.replace('://localhost:', '://127.0.0.1:'));
  } else if (apiBase.endsWith('://localhost')) {
    bases.push(apiBase.replace('://localhost', '://127.0.0.1'));
  }
  return bases;
}

async function tryServerFetch(apiBase, path, init, timeoutMs = 20000) {
  const bases = getCandidateBases(apiBase);
  let lastError = null;

  for (const base of bases) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      const res = await fetch(`${base}${path}`, {
        ...init,
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        return { ok: true, data, base };
      }
      lastError = data?.error || `Server HTTP ${res.status}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }
  return { ok: false, error: lastError || 'Server unreachable' };
}

async function injectAndOpen(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    await chrome.tabs.sendMessage(tabId, { type: 'OPEN_PANEL' });
  } catch {
    await chrome.scripting.insertCSS({ target: { tabId }, files: ['content.css'] });
    await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
    await chrome.tabs.sendMessage(tabId, { type: 'OPEN_PANEL' });
  }
}

async function callGeminiJson(parts, geminiKey, maxOutputTokens = 1024, temperature = 0.2) {
  let lastError = 'All Gemini models failed';
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${geminiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: { temperature, maxOutputTokens },
        }),
      });

      if (!res.ok) {
        const errText = await res.text();
        if (errText.includes('API_KEY_INVALID') || res.status === 401) {
          throw new Error('Invalid Gemini API key');
        }
        lastError = `Model ${model} HTTP ${res.status}`;
        continue;
      }

      const json = await res.json();
      const text = json?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) {
        lastError = `Model ${model} returned non-JSON`;
        continue;
      }
      return { ok: true, data: JSON.parse(match[0]) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Invalid Gemini API key')) throw err;
      lastError = msg;
    }
  }
  throw new Error(lastError);
}

async function callGeminiTranslate(payload, geminiKey) {
  const { pageTitle, fields } = payload;
  const prompt = `You are FormSaathi, a form assistant for rural India. Translate these form fields to simple Hindi.

Page: "${pageTitle}"
Fields: ${JSON.stringify((fields || []).slice(0, 25))}

Respond ONLY with valid JSON:
{
  "pageSummaryHindi": "Brief page intro in simple Roman Hindi (1 sentence)",
  "fields": [
    {
      "id": "<same id>",
      "labelHindi": "<Devanagari Hindi label>",
      "voicePrompt": "<Warm Roman Hindi instruction e.g. 'Apna poora naam boliye'>",
      "whereHint": "<Optional Devanagari hint>"
    }
  ]
}`;
  return callGeminiJson([{ text: prompt }], geminiKey, 2048, 0.2);
}

async function callGeminiProcessVoice(payload, geminiKey) {
  const {
    transcript,
    audioBase64,
    audioMimeType,
    fieldName,
    fieldType,
    fieldFormat,
    options,
  } = payload;

  const optionsText = options?.length
    ? `Available options (pick EXACTLY one): ${JSON.stringify(options.slice(0, 12))}`
    : '';
  const formatHint = fieldFormat ? `Format required: ${fieldFormat}` : '';

  const prompt = `You are FormSaathi. Extract the clean English/digits value for a form field from the user's Hindi/Hinglish/English spoken input.

Field: "${fieldName}"
Type: ${fieldType || 'text'}
${optionsText}
${formatHint}
${transcript ? `Spoken text: "${transcript}"` : 'Listen carefully to the attached audio.'}

Rules:
- Convert Hindi number words to digits (paanch hazaar -> 5000)
- For phone: 10 digits only
- For date: format as YYYY-MM-DD if required
- For select: match closest option verbatim
- If unclear or silent, set extractedValue to ""

Respond ONLY with valid JSON:
{
  "transcript": "...",
  "extractedValue": "<clean value to fill>",
  "hindiConfirmation": "<Short Roman Hindi confirmation e.g. 'Aapka naam Ramesh Yadav bhar diya hai'>"
}`;

  const parts = [{ text: prompt }];
  if (!transcript && audioBase64 && audioMimeType) {
    parts.push({ inlineData: { mimeType: audioMimeType, data: audioBase64 } });
  } else if (!transcript) {
    throw new Error('No transcript or audio provided');
  }

  return callGeminiJson(parts, geminiKey, 512, 0.1);
}

function pcmBase64ToWavBase64(pcmBase64, sampleRate = 24000, channels = 1) {
  const bin = atob(pcmBase64);
  const pcmLen = bin.length;
  const wav = new Uint8Array(44 + pcmLen);
  const view = new DataView(wav.buffer);

  const writeStr = (offset, s) => {
    for (let i = 0; i < s.length; i++) wav[offset + i] = s.charCodeAt(i);
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + pcmLen, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, pcmLen, true);

  for (let i = 0; i < pcmLen; i++) wav[44 + i] = bin.charCodeAt(i);

  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < wav.length; i += chunkSize) {
    binary += String.fromCharCode.apply(null, wav.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function callGeminiTts(text, geminiKey) {
  const prompt =
    `Read the following Hindi/Hinglish text aloud in a warm, patient, crystal-clear natural Indian Hindi human voice ` +
    `(authentic Indian Hindi pronunciation for all words, even if written in Roman script):\n\n${text}`;

  for (const model of GEMINI_TTS_MODELS) {
    try {
      const res = await fetch(`${GEMINI_API_BASE}/${model}:generateContent?key=${geminiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Aoede' } },
            },
          },
        }),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const inlineData = data?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData?.data) continue;

      const rawMime = (inlineData.mimeType || 'audio/L16;rate=24000').toLowerCase();
      let audioBase64 = inlineData.data;
      if (rawMime.includes('l16') || rawMime.includes('pcm')) {
        const rateMatch = rawMime.match(/rate=(\d+)/i);
        const chanMatch = rawMime.match(/channels=(\d+)/i);
        audioBase64 = pcmBase64ToWavBase64(
          inlineData.data,
          rateMatch ? parseInt(rateMatch[1], 10) : 24000,
          chanMatch ? parseInt(chanMatch[1], 10) : 1
        );
      }
      return { ok: true, data: { audioBase64, mimeType: 'audio/wav' } };
    } catch {}
  }
  return { ok: false, error: 'TTS models unavailable' };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === 'LAUNCH_ON_TAB') {
    injectAndOpen(message.tabId)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === 'TRANSLATE_FIELDS') {
    (async () => {
      const { apiBase, geminiKey, useDirectApi } = await getSettings();

      if (!useDirectApi) {
        const serverRes = await tryServerFetch(
          apiBase,
          '/api/translate-fields',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(message.payload),
          },
          25000
        );
        if (serverRes.ok) {
          sendResponse({ ok: true, data: serverRes.data, source: 'server' });
          return;
        }
      }

      if (!geminiKey) {
        sendResponse({
          ok: false,
          error: `FormSaathi server (${apiBase}) nahi mila. Server chalu karein ya Extension popup mein Gemini API Key daalein.`,
          needsApiKey: true,
        });
        return;
      }

      try {
        const result = await callGeminiTranslate(message.payload, geminiKey);
        sendResponse(result);
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return true;
  }

  if (message.type === 'PROCESS_VOICE') {
    (async () => {
      const { apiBase, geminiKey, useDirectApi } = await getSettings();

      if (!useDirectApi) {
        const serverRes = await tryServerFetch(
          apiBase,
          '/api/process-voice',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(message.payload),
          },
          25000
        );
        if (serverRes.ok) {
          sendResponse({ ok: true, data: serverRes.data, source: 'server' });
          return;
        }
      }

      if (!geminiKey) {
        sendResponse({
          ok: false,
          error: `FormSaathi server (${apiBase}) nahi mila. Server chalu karein ya Extension popup mein Gemini API Key daalein.`,
          needsApiKey: true,
        });
        return;
      }

      try {
        const result = await callGeminiProcessVoice(message.payload, geminiKey);
        sendResponse(result);
      } catch (err) {
        sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    })();
    return true;
  }

  if (message.type === 'TTS_SPEAK') {
    (async () => {
      const { apiBase, geminiKey, useDirectApi } = await getSettings();
      const text = (message.text || '').trim().slice(0, 800);
      if (!text) {
        sendResponse({ ok: false });
        return;
      }

      if (!useDirectApi) {
        const serverRes = await tryServerFetch(
          apiBase,
          '/api/tts',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text }),
          },
          10000
        );
        if (serverRes.ok) {
          sendResponse({ ok: true, data: serverRes.data });
          return;
        }
      }

      if (geminiKey) {
        const ttsRes = await callGeminiTts(text, geminiKey);
        sendResponse(ttsRes);
        return;
      }

      sendResponse({ ok: false });
    })();
    return true;
  }

  if (message.type === 'CHECK_SERVER') {
    (async () => {
      const { apiBase } = await getSettings();
      const res = await tryServerFetch(apiBase, '/api/health', { method: 'GET' }, 3500);
      sendResponse({ ok: res.ok, base: res.base || apiBase });
    })();
    return true;
  }
});
