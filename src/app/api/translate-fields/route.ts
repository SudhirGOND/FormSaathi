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

interface RawWebField {
  id: string;
  label: string;
  placeholder?: string;
  type: string;
  options?: string[];
}

export async function POST(req: NextRequest) {
  try {
    const { pageTitle, fields } = (await req.json()) as {
      pageTitle?: string;
      fields: RawWebField[];
    };

    if (!Array.isArray(fields) || fields.length === 0) {
      return NextResponse.json(
        { error: 'fields array is required' },
        { status: 400, headers: corsHeaders }
      );
    }

    const prompt = `You are FormSaathi, helping rural and semi-urban Indian users understand ANY live website form in simple, respectful Hindi.

Website Page Title: "${pageTitle || 'Online Form'}"
Detected Website Fields (JSON):
${JSON.stringify(fields.slice(0, 25), null, 2)}

For EACH field in the exact same order, return:
1. "id": exact same id from input
2. "labelHindi": short, clear Hindi label in Devanagari (e.g. "पूरा नाम", "मोबाइल नंबर", "पता")
3. "voicePrompt": simple, warm spoken Hindi question in Roman Hindi so a villager who cannot read English immediately understands what to speak (e.g., "Apna poora naam boliye.", "Apna 10 ank ka mobile number boliye."). If there are options, mention 2-3 examples in simple Hindi.
4. "whereHint": 1 short sentence in Devanagari Hindi explaining what this box is for (e.g. "यहाँ आवेदक का पूरा नाम लिखना है").

Also return:
- "pageSummaryHindi": 1-2 short warm sentences in Roman Hindi explaining what this website form is about (e.g., "Namaste! Yeh PM Kisan ka form hai. Chaliye bolkar ek-ek karke saare box bharte hain.").

Respond ONLY with valid JSON:
{
  "pageSummaryHindi": "...",
  "fields": [
    {
      "id": "...",
      "labelHindi": "...",
      "voicePrompt": "...",
      "whereHint": "..."
    }
  ]
}`;

    const responseText = await generateWithFallback(prompt);
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      throw new Error('Invalid JSON response from AI');
    }

    const parsed = JSON.parse(jsonMatch[0]);
    return NextResponse.json(parsed, { headers: corsHeaders });
  } catch (error) {
    console.error('translate-fields error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500, headers: corsHeaders }
    );
  }
}
