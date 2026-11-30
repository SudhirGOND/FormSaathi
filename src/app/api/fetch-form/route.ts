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
    const { url } = await req.json();

    if (!url || typeof url !== 'string') {
      return NextResponse.json({ error: 'Valid URL is required' }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url.startsWith('http') ? url : `https://${url}`);
    } catch {
      return NextResponse.json(
        { error: 'Sahi website link daalein (jaise https://example.com)' },
        { status: 400 }
      );
    }

    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      return NextResponse.json({ error: 'Invalid protocol' }, { status: 400 });
    }

    const res = await fetch(parsedUrl.toString(), {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      return NextResponse.json(
        {
          error: `Website khul nahi saki (Status ${res.status}). Aap iska screenshot/photo lekar "Photo Scan" se bhi bhar sakte hain.`,
        },
        { status: 400 }
      );
    }

    const html = await res.text();
    // Trim HTML to form-relevant sections so Gemini handles it fast
    const formMatch = html.match(/<form[\s\S]*?<\/form>/gi);
    const bodyMatch = html.match(/<body[\s\S]*?<\/body>/i);
    const snippet = (formMatch?.join('\n') || bodyMatch?.[0] || html)
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?<\/style>/gi, '')
      .slice(0, 28000);

    const prompt = `You are FormSaathi, helping rural Indian users understand and fill an online website form in Hindi.
Analyze this HTML from URL: ${parsedUrl.toString()}

Extract ALL visible user-fillable form fields (inputs, selects, textareas — ignore hidden/CSRF/submit buttons).
If the page is a JS-rendered app with no static HTML fields, return "fields": [] and explain clearly.

Respond ONLY with valid JSON:
{
  "formTitle": "English form title",
  "formTitleHindi": "Simple Hindi form title in Devanagari",
  "explainHindi": "2 sentences in Roman Hindi explaining what this website form is for",
  "greeting": "Warm Roman Hindi greeting inviting user to start filling",
  "fields": [
    {
      "id": "unique_snake_case_id",
      "labelHindi": "Field label in Devanagari Hindi",
      "labelEnglish": "Field label in English",
      "whereHint": "Short Devanagari Hindi explanation of what to fill here",
      "type": "text|number|phone|date|account|amount|textarea|select",
      "voicePrompt": "Warm spoken Hindi question in Roman Hindi",
      "placeholder": "Example value",
      "options": ["optional list if select/radio"],
      "format": "digits-only|DD/MM/YYYY|INR|null"
    }
  ]
}

HTML:
${snippet}`;

    const responseText = await generateWithFallback(prompt);
    const jsonMatch = responseText.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      throw new Error('Could not parse form fields from website');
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
          options?: string[];
          format?: string;
        },
        index: number
      ) => ({
        id: f.id || `web_field_${index}`,
        labelHindi: f.labelHindi || f.labelEnglish || `Field ${index + 1}`,
        labelEnglish: f.labelEnglish || `Field ${index + 1}`,
        whereHint: f.whereHint || '',
        type: f.type || 'text',
        voicePrompt: f.voicePrompt || `${f.labelEnglish || 'Jaankari'} boliye.`,
        placeholder: f.placeholder || '',
        options: f.options,
        format: f.format || null,
        value: '',
        status: 'empty' as const,
      })
    );

    if (fields.length === 0) {
      return NextResponse.json(
        {
          error:
            'Is website par JavaScript se form load hota hai. Kripya is page ka Screenshot lekar "Photo Scan" option use karein, ya desktop par FormSaathi Chrome Extension chalayein.',
        },
        { status: 422 }
      );
    }

    return NextResponse.json(
      {
        formTitle: parsed.formTitle || parsedUrl.hostname,
        formTitleHindi: parsed.formTitleHindi || 'ऑनलाइन वेबसाइट फॉर्म',
        explainHindi:
          parsed.explainHindi ||
          'Yeh online form hai. Main aapse ek-ek sawaal Hindi mein poochunga.',
        greeting:
          parsed.greeting ||
          'Namaste! Chaliye is website ka form bolkar bharte hain.',
        fields,
      },
      { headers: corsHeaders }
    );
  } catch (error) {
    console.error('fetch-form error:', error);
    const msg = error instanceof Error ? error.message : '';
    const isMissingKey = msg.includes('API key not set') || msg.includes('GEMINI_API_KEY');
    return NextResponse.json(
      {
        error: isMissingKey
          ? msg
          : 'Website load nahi ho saki. Aap iska photo/screenshot lekar "Photo Scan" se bhi form samajh aur bhar sakte hain.',
      },
      { status: 500, headers: corsHeaders }
    );
  }
}
