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
    const body = await req.json();
    const { imageBase64, mimeType } = body;

    if (!imageBase64 || !mimeType) {
      return NextResponse.json(
        { error: 'imageBase64 and mimeType are required' },
        { status: 400 }
      );
    }

    const prompt = `You are FormSaathi, a warm, helpful Indian form assistant helping villagers who cannot read English or complex forms.
Analyze this image of a physical paper form OR a screenshot of an online/mobile form (Hindi, English, or mixed).

Your task:
1. Identify what form this is in simple everyday Hindi.
2. Create a simple audio guide ("explainHindi") explaining what this form is for and how to fill it step by step.
3. Find ALL blank fields that need to be filled in, in top-to-bottom order.
4. For each field, explain in simple Hindi WHERE on the form it is located and WHAT to write/speak there ("whereHint").

Field types: text, number, phone, date, account, amount, textarea, select

Respond ONLY with valid JSON in this exact format:
{
  "formTitle": "English form title",
  "formTitleHindi": "Simple Hindi form title in Devanagari",
  "explainHindi": "2-3 simple sentences in Roman Hindi explaining what this form does and reassuring the user that we will fill it together step by step.",
  "greeting": "Warm Hindi greeting in Roman Hindi announcing this form and asking the first question.",
  "fields": [
    {
      "id": "unique_snake_case_id",
      "labelHindi": "Simple field label in Devanagari Hindi",
      "labelEnglish": "Field label in English",
      "whereHint": "Simple Devanagari Hindi hint telling where/what goes in this box (e.g. 'ऊपर पहले बॉक्स में अपना पूरा नाम लिखें')",
      "type": "text|number|phone|date|account|amount|textarea|select",
      "voicePrompt": "Warm Hindi instruction for what to speak (Roman script)",
      "placeholder": "Example value in English",
      "format": "digits-only|DD/MM/YYYY|INR|null"
    }
  ]
}

Rules:
- Minimum 1 field, maximum 15 fields
- voicePrompt & explainHindi must be simple, warm, respectful Hindi in Roman script (easy for TTS)
- Keep field IDs simple: full_name, dob, mobile, etc.`;

    const responseText = await generateWithFallback([
      prompt,
      {
        inlineData: {
          data: imageBase64,
          mimeType: mimeType as 'image/jpeg' | 'image/png' | 'image/webp',
        },
      },
    ]);
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Invalid JSON response from AI');
    }

    const parsed = JSON.parse(jsonMatch[0]);

    const fields = (parsed.fields || []).map(
      (
        f: {
          id?: string;
          labelHindi?: string;
          labelEnglish?: string;
          whereHint?: string;
          type?: string;
          voicePrompt?: string;
          placeholder?: string;
          format?: string;
        },
        index: number
      ) => ({
        id: f.id || `field_${index}`,
        labelHindi: f.labelHindi || f.labelEnglish || `Field ${index + 1}`,
        labelEnglish: f.labelEnglish || `Field ${index + 1}`,
        whereHint: f.whereHint || '',
        type: f.type || 'text',
        voicePrompt: f.voicePrompt || `${f.labelEnglish || 'Jaankari'} boliye.`,
        placeholder: f.placeholder || '',
        format: f.format || null,
        value: '',
        status: 'empty' as const,
      })
    );

    return NextResponse.json(
      {
        formTitle: parsed.formTitle || 'Scanned Form',
        formTitleHindi: parsed.formTitleHindi || 'स्कैन किया गया फॉर्म',
        explainHindi:
          parsed.explainHindi ||
          'Yeh form hum saath mein aasani se bhar sakte hain. Main har box ke baare mein aapko bolkar bataunga.',
        greeting:
          parsed.greeting ||
          'Namaste! Main FormSaathi hoon. Is form ko bharne mein main aapki madad karunga.',
        fields,
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error('scan-form error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: corsHeaders }
    );
  }
}
