'use client';

import { useState, useRef } from 'react';
import {
  Camera,
  Upload,
  ArrowLeft,
  Loader2,
  AlertCircle,
  Volume2,
  Mic,
} from 'lucide-react';
import { ScannedForm } from '@/types/form';
import { speakHindiNatural, stopHindiSpeech } from '@/utils/hindiTts';

interface PaperScannerProps {
  onFormReady: (form: ScannedForm) => void;
  onBack: () => void;
}

type ScanState = 'idle' | 'preview' | 'scanning' | 'guide' | 'error';

export default function PaperScanner({ onFormReady, onBack }: PaperScannerProps) {
  const [scanState, setScanState] = useState<ScanState>('idle');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<ScannedForm | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const speakHindi = (text: string) => {
    void speakHindiNatural(text);
  };

  const handleFileSelected = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Sirf image file (JPG, PNG) choose karein.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setErrorMsg('Image 10MB se choti honi chahiye.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      setImageDataUrl(e.target?.result as string);
      setScanState('preview');
      setErrorMsg(null);
    };
    reader.readAsDataURL(file);
  };

  const handleScan = async () => {
    if (!imageDataUrl) return;

    setScanState('scanning');
    setErrorMsg(null);

    try {
      const [header, base64Data] = imageDataUrl.split(',');
      const mimeType = header.match(/:(.*?);/)?.[1] || 'image/jpeg';

      const response = await fetch('/api/scan-form', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64Data,
          mimeType,
        }),
      });

      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || `Server error: ${response.status}`);
      }

      const form: ScannedForm = {
        id: `scanned-${Date.now()}`,
        imageDataUrl,
        nameHindi: data.formTitleHindi,
        nameEnglish: data.formTitle,
        explainHindi: data.explainHindi,
        fields: data.fields,
        greeting: data.greeting,
      };

      setScannedResult(form);
      setScanState('guide');

      // Immediately speak the simple Hindi explanation aloud!
      speakHindi(
        `${data.explainHindi} Is form mein kul ${data.fields?.length || 0} jagah bharna hai.`
      );
    } catch (err) {
      setScanState('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Form scan nahi ho saka. Phir koshish karein.'
      );
    }
  };

  const handleListenFullGuide = () => {
    if (!scannedResult) return;
    const lines = [
      scannedResult.explainHindi || `${scannedResult.nameHindi} ko aise bharein:`,
    ];
    scannedResult.fields.forEach((f, idx) => {
      lines.push(
        `Number ${idx + 1}: ${f.labelHindi}. ${f.whereHint || f.voicePrompt}`
      );
    });
    speakHindi(lines.join(' ... '));
  };

  const reset = () => {
    stopHindiSpeech();
    setScanState('idle');
    setImageDataUrl(null);
    setScannedResult(null);
    setErrorMsg(null);
  };

  return (
    <div className="flex flex-col min-h-dvh bg-[#f8f4ef]">
      {/* Header */}
      <div className="bg-gradient-to-b from-teal-600 to-emerald-700 px-5 pt-safe-top pb-5 text-white safe-top">
        <div className="flex items-center gap-3 pt-2 mb-1">
          <button
            onClick={() => {
              stopHindiSpeech();
              onBack();
            }}
            className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center active:bg-white/30"
          >
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div>
            <h1 className="text-lg font-bold">फोटो से फॉर्म समझें और भरें</h1>
            <p className="text-teal-100 text-xs">
              कागज या स्क्रीनशॉट — किस जगह क्या भरना है, सुनें!
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 p-4 space-y-4 overflow-y-auto pb-28">
        {/* Instructions */}
        {scanState === 'idle' && (
          <>
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
              <p className="text-sm text-blue-800 font-bold mb-1">📸 कैसे इस्तेमाल करें:</p>
              <ul className="text-xs text-blue-700 space-y-1 list-none">
                <li>• किसी भी कागज़ के फॉर्म की फोटो लें या मोबाइल स्क्रीनशॉट चुनें</li>
                <li>• FormSaathi बोलकर समझाएगा कि <strong>किस बॉक्स में क्या भरना है</strong></li>
                <li>• फिर आप बोलकर पूरा फॉर्म भर सकते हैं और PDF निकाल सकते हैं</li>
              </ul>
            </div>

            <div className="space-y-3">
              <button
                onClick={() => cameraInputRef.current?.click()}
                className="w-full bg-teal-500 text-white rounded-2xl p-5 flex items-center gap-4 shadow-lg shadow-teal-200 active:scale-[0.98] transition-all"
              >
                <div className="w-14 h-14 rounded-xl bg-white/20 flex items-center justify-center">
                  <Camera size={28} className="text-white" />
                </div>
                <div className="text-left">
                  <p className="font-bold text-base">कैमरे से फोटो लें</p>
                  <p className="text-teal-100 text-sm">फॉर्म की फोटो अभी खींचें</p>
                </div>
              </button>
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) =>
                  e.target.files?.[0] && handleFileSelected(e.target.files[0])
                }
              />

              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full bg-white border-2 border-dashed border-gray-300 rounded-2xl p-5 flex items-center gap-4 active:bg-gray-50 transition-all"
              >
                <div className="w-14 h-14 rounded-xl bg-gray-100 flex items-center justify-center">
                  <Upload size={28} className="text-gray-400" />
                </div>
                <div className="text-left">
                  <p className="font-bold text-base text-gray-700">
                    गैलरी / स्क्रीनशॉट चुनें
                  </p>
                  <p className="text-gray-400 text-sm">
                    फोन में सेव फोटो या वेबसाइट स्क्रीनशॉट डालें
                  </p>
                </div>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  e.target.files?.[0] && handleFileSelected(e.target.files[0])
                }
              />
            </div>
          </>
        )}

        {/* Image preview */}
        {imageDataUrl && scanState !== 'idle' && (
          <div className="bg-white rounded-2xl overflow-hidden border border-gray-200 shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageDataUrl}
              alt="Scanned form preview"
              className="w-full object-contain max-h-60"
            />
          </div>
        )}

        {/* Scanning */}
        {scanState === 'scanning' && (
          <div className="bg-white rounded-2xl p-6 flex flex-col items-center gap-3 text-center border border-orange-100">
            <Loader2 size={40} className="text-orange-500 animate-spin" />
            <p className="font-bold text-gray-800">AI फॉर्म पढ़ और समझ रहा है...</p>
            <p className="text-sm text-gray-500">
              अभी आपको हिंदी में बताएगा कि किस जगह क्या भरना है
            </p>
          </div>
        )}

        {/* Guide Mode: Hear what goes where BEFORE filling */}
        {scanState === 'guide' && scannedResult && (
          <div className="space-y-3">
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-emerald-600 uppercase">
                    पहचाना गया फॉर्म:
                  </p>
                  <h2 className="text-lg font-bold text-emerald-950">
                    {scannedResult.nameHindi}
                  </h2>
                  <p className="text-xs text-emerald-700">{scannedResult.nameEnglish}</p>
                </div>
                <button
                  onClick={() =>
                    speakHindi(scannedResult.explainHindi || scannedResult.greeting)
                  }
                  className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center flex-shrink-0"
                  aria-label="Form ke baare mein sunein"
                >
                  <Volume2 size={18} />
                </button>
              </div>
              {scannedResult.explainHindi && (
                <p className="text-xs text-emerald-800 mt-2 leading-relaxed">
                  {scannedResult.explainHindi}
                </p>
              )}
            </div>

            <button
              onClick={handleListenFullGuide}
              className="w-full bg-blue-600 text-white rounded-2xl py-3.5 px-4 font-bold text-sm flex items-center justify-center gap-2 shadow-md"
            >
              <Volume2 size={20} />
              🔊 पूरा सुनें: किस जगह क्या भरना है ({scannedResult.fields.length} बॉक्स)
            </button>

            <div className="space-y-2">
              {scannedResult.fields.map((field, idx) => (
                <div
                  key={field.id}
                  className="bg-white rounded-2xl p-3.5 border border-gray-200 flex items-start gap-3"
                >
                  <span className="w-7 h-7 rounded-full bg-orange-100 text-orange-700 font-bold text-xs flex items-center justify-center flex-shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-gray-900">{field.labelHindi}</p>
                    <p className="text-xs text-gray-500">{field.labelEnglish}</p>
                    {field.whereHint && (
                      <p className="text-xs text-teal-700 bg-teal-50 rounded-lg px-2 py-1 mt-1.5 font-medium">
                        👉 {field.whereHint}
                      </p>
                    )}
                  </div>
                  <button
                    onClick={() =>
                      speakHindi(
                        `Number ${idx + 1}: ${field.labelHindi}. ${field.whereHint || field.voicePrompt}`
                      )
                    }
                    className="w-9 h-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center flex-shrink-0 active:bg-orange-100"
                    title="Ise sunein"
                  >
                    <Volume2 size={16} />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Error */}
        {(scanState === 'error' || errorMsg) && (
          <div className="bg-red-50 rounded-2xl p-4 border border-red-200 flex items-start gap-3">
            <AlertCircle size={20} className="text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-red-800 text-sm">Error</p>
              <p className="text-red-700 text-sm">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Preview actions */}
        {scanState === 'preview' && (
          <div className="space-y-2">
            <button
              onClick={handleScan}
              className="w-full bg-orange-500 text-white rounded-2xl py-4 font-bold text-base shadow-lg shadow-orange-200 active:scale-[0.98] transition-all"
            >
              🔍 फॉर्म समझें और बोलकर भरें
            </button>
            <button
              onClick={reset}
              className="w-full bg-white text-gray-600 rounded-2xl py-3 font-medium text-sm border border-gray-200"
            >
              दूसरी फोटो लें
            </button>
          </div>
        )}

        {scanState === 'error' && (
          <div className="space-y-2">
            <button
              onClick={handleScan}
              className="w-full bg-orange-500 text-white rounded-2xl py-4 font-bold text-base"
            >
              फिर कोशिश करें
            </button>
            <button
              onClick={reset}
              className="w-full bg-white text-gray-600 rounded-2xl py-3 font-medium text-sm border border-gray-200"
            >
              दूसरी फोटो लें
            </button>
          </div>
        )}
      </div>

      {/* Sticky bottom CTA in guide mode */}
      {scanState === 'guide' && scannedResult && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white border-t border-gray-200 px-4 py-3 safe-bottom space-y-2">
          <button
            onClick={() => {
              stopHindiSpeech();
              onFormReady(scannedResult);
            }}
            className="w-full bg-orange-500 text-white rounded-2xl py-4 font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-orange-200"
          >
            <Mic size={20} />
            🎙️ बोलकर यह फॉर्म भरना शुरू करें
          </button>
        </div>
      )}
    </div>
  );
}
