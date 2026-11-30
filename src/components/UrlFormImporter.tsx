'use client';

import { useState } from 'react';
import { ArrowLeft, Globe, Loader2, AlertCircle, Camera } from 'lucide-react';
import { ScannedForm } from '@/types/form';

interface UrlFormImporterProps {
  onFormReady: (form: ScannedForm) => void;
  onSwitchToScanner: () => void;
  onBack: () => void;
}

export default function UrlFormImporter({
  onFormReady,
  onSwitchToScanner,
  onBack,
}: UrlFormImporterProps) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleFetch = async () => {
    if (!url.trim()) {
      setErrorMsg('Kripya website ka link paste karein.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/fetch-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url.trim() }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Website form nahi mil saka.');
      }

      onFormReady({
        id: `web-${Date.now()}`,
        imageDataUrl: '',
        nameHindi: data.formTitleHindi,
        nameEnglish: data.formTitle,
        explainHindi: data.explainHindi,
        greeting: data.greeting,
        fields: data.fields,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Website load nahi ho saki. Screenshot lekar Photo Scan use karein.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col min-h-dvh bg-[#f8f4ef]">
      <div className="bg-gradient-to-b from-blue-600 to-indigo-700 px-5 pt-safe-top pb-5 text-white safe-top">
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={onBack}
            className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center active:bg-white/30"
          >
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div>
            <h1 className="text-lg font-bold">वेबसाइट लिंक से फॉर्म भरें</h1>
            <p className="text-blue-100 text-xs">
              किसी भी ऑनलाइन फॉर्म का लिंक यहाँ डालें
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 p-5 space-y-4">
        <div className="bg-white rounded-2xl p-4 border border-gray-200 space-y-3 shadow-sm">
          <label className="block text-sm font-bold text-gray-800">
            🌐 वेबसाइट का लिंक (URL) पेस्ट करें:
          </label>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.gov.in/form"
            className="w-full h-12 rounded-xl border-2 border-gray-200 px-3 text-sm font-medium focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={handleFetch}
            disabled={loading}
            className="w-full bg-blue-600 text-white rounded-2xl py-4 font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-200 disabled:opacity-60"
          >
            {loading ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                फॉर्म पढ़ा जा रहा है...
              </>
            ) : (
              <>
                <Globe size={20} />
                फॉर्म खोलें और बोलकर भरें
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-start gap-2">
              <AlertCircle size={18} className="text-red-500 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-700 leading-relaxed">{errorMsg}</p>
            </div>
            <button
              onClick={onSwitchToScanner}
              className="w-full bg-emerald-600 text-white rounded-xl py-3 font-bold text-sm flex items-center justify-center gap-2"
            >
              <Camera size={18} />
              फोटो / स्क्रीनशॉट से स्कैन करें
            </button>
          </div>
        )}

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4">
          <p className="text-xs text-amber-800 leading-relaxed">
            💡 <strong>टिप:</strong> अगर कोई सरकारी वेबसाइट लॉगिन के अंदर है या सीधे लिंक से नहीं खुलती, तो मोबाइल पर उसका <strong>Screenshot</strong> लें और{' '}
            <strong>फोटो खींचकर समझें</strong> ऑप्शन का उपयोग करें — AI पूरा फॉर्म हिंदी में पढ़कर सुना देगा!
          </p>
        </div>
      </div>
    </div>
  );
}
