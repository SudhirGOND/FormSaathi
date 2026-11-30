import { NextRequest, NextResponse } from 'next/server';
import { generateWithFallback } from '@/lib/gemini';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return NextResponse.json({}, { headers: corsHeaders });
}

export async function POST(req: NextRequest) {
  try {
    const {
      transcript,
      audioBase64,
      audioMimeType,
      fieldName,
      fieldType,
      fieldFormat,
      options,
    } = await req.json();

    const hasTranscript = typeof transcript === 'string' && transcript.trim().length > 0;
    const hasAudio = typeof audioBase64 === 'string' && audioBase64.length > 0;

    if (!hasTranscript && !hasAudio) {
      return NextResponse.json(
        { error: 'transcript or audioBase64 is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const systemContext = `You are FormSaathi, a smart Indian voice form-filling assistant.
Your job is to extract clean, properly formatted English values from spoken Hindi, Bhojpuri, Awadhi, Hinglish, or mixed-language input.
Current date for reference: ${new Date().toLocaleDateString('en-IN')}.`;

    const fieldInstructions: Record<string, string> = {
      text: 'Extract the name or text value. Capitalize each word properly. Remove filler words.',
      email:
        'Extract a valid lowercase email address with no spaces. Convert spoken "at" or "at the rate" to "@" and "dot" to ".".',
      account:
        'Extract ONLY digits. The user may say numbers in Hindi words (ek=1, do=2, teen=3, char=4, paanch=5, chhah/chhe=6, saat=7, aath=8, nau=9, shunya/zero=0). Convert all Hindi number words to digits. Remove any spaces.',
      phone:
        'Extract exactly 10 digits for Indian mobile number. Convert Hindi number words to digits. Remove +91 or 0 prefix if present. No spaces.',
      number:
        'Extract the numeric value in digits only. Convert Hindi number words to digits.',
      amount:
        'Extract the numeric amount in INR. Convert Hindi words: hazaar=1000, lakh=100000, karod=10000000, so=100, pachaas=50, bis=20, das=10. Output as digits only without commas or currency symbols.',
      date:
        'Extract and format as DD/MM/YYYY (or YYYY-MM-DD if fieldFormat is YYYY-MM-DD). Convert Hindi month names (January=01, February=02, March=03, April=04, May=05, June=06, July=07, August=08, September=09, October=10, November=11, December=12). Convert written years to digits (unnis sau assi = 1980, do hazaar chhabbis = 2026).',
      textarea:
        'Extract the full description. Keep it in clear English/Hinglish. Clean up filler words, and structure it as a clear sentence or paragraph.',
      select:
        'Match the spoken value to the closest option from the provided Options list. Return ONLY the exact matching option string from the list.',
      checkbox:
        'If user agrees/says yes/haan/theek hai/tick karo, return "true". If no/nahi, return "false".',
    };

    const optionsPrompt =
      Array.isArray(options) && options.length > 0
        ? `Available Options (pick EXACTLY one): ${JSON.stringify(options)}`
        : '';

    const prompt = `${systemContext}

Field Name: "${fieldName || 'Field'}"
Field Type: "${fieldType || 'text'}"
${fieldFormat ? `Field Format: "${fieldFormat}"` : ''}
${optionsPrompt}
Extraction Rule: ${fieldInstructions[fieldType] || fieldInstructions['text']}

${
  hasAudio
    ? 'Listen carefully to the attached audio spoken by the user in Hindi, Bhojpuri, Awadhi, Hinglish, or English. First transcribe what they actually said into "transcript", then extract the clean value.'
    : `User spoke/typed: "${transcript}"`
}

IMPORTANT RULES:
1. extractedValue MUST be in English/digits format suitable for a form input
2. hindiConfirmation should be warm, brief (max 15 words), in simple spoken Roman Hindi confirming what was written
3. If the audio is silent, only background noise, or unclear (do NOT guess or hallucinate words!), set transcript to "", extractedValue to "", and hindiConfirmation to "Awaaz saaf nahi aayi. Kripya mic dabakar phir se boliye."
4. For amounts, return only numbers (e.g., "5000" not "₹5,000")
5. For phone/account, return only digits
6. If Available Options are provided, extractedValue MUST match one of those options verbatim

Respond ONLY with valid JSON in this exact format:
{
  "transcript": "...",
  "extractedValue": "...",
  "hindiConfirmation": "..."
}`;

    const responseText = hasAudio
      ? await generateWithFallback([
          prompt,
          {
            inlineData: {
              data: audioBase64,
              mimeType: audioMimeType || 'audio/webm',
            },
          },
        ])
      : await generateWithFallback(prompt);

    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Invalid JSON response from AI');
    }

    const parsed = JSON.parse(jsonMatch[0]);

    return NextResponse.json(
      {
        transcript: parsed.transcript || transcript || '',
        extractedValue: parsed.extractedValue || '',
        hindiConfirmation: parsed.hindiConfirmation || 'Likh diya hai.',
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error('process-voice error:', error);
    return NextResponse.json(
      {
        transcript: '',
        extractedValue: '',
        hindiConfirmation: 'Kuch galat ho gaya. Kripya phir se boliye.',
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500, headers: corsHeaders }
    );
  }
}
