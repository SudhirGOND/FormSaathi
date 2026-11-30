import { GoogleGenerativeAI, Part } from '@google/generative-ai';

const FALLBACK_MODELS = [
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-2.5-flash',
];

function getApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '');
}

/**
 * Runs a Gemini generateContent call across a resilient fallback list of Flash models
 * so deprecated (404) or temporarily overloaded (503) models never break the user flow.
 */
export async function generateWithFallback(
  contents: string | Array<string | Part>
): Promise<string> {
  const apiKey = getApiKey();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    throw new Error(
      'API key not set (GEMINI_API_KEY missing). Add GEMINI_API_KEY in .env.local or Docker environment to enable AI features.'
    );
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  let lastError: unknown = null;

  for (const modelName of FALLBACK_MODELS) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(contents);
      return result.response.text().trim();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Only fall back on model availability/demand/rate issues; fail fast on invalid key
      if (msg.includes('API_KEY_INVALID') || msg.includes('401')) {
        throw err;
      }
      console.warn(`[FormSaathi] Model ${modelName} failed, trying next:`, msg);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('All Gemini models failed to respond');
}
