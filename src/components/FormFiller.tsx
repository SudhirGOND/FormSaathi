'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Volume2,
  Download,
  Share2,
  AlertCircle,
  Loader2,
  Edit2,
  Zap,
  Hand,
} from 'lucide-react';
import { FormTemplate, ScannedForm, FormField } from '@/types/form';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import { useWisprFlow, InputMode } from '@/hooks/useWisprFlow';
import { prefetchHindiSpeech } from '@/utils/hindiTts';
import FormRenderer from '@/components/FormRenderer';
import VoiceButton from '@/components/VoiceButton';
import LiveTranscriptBar from '@/components/LiveTranscriptBar';
import { generateFormPDF, downloadPDF, shareOnWhatsApp } from '@/utils/pdfGenerator';

interface FormFillerProps {
  template: FormTemplate | null;
  scannedForm: ScannedForm | null;
  onBack: () => void;
}

type FormScreen = 'filling' | 'review';

export default function FormFiller({ template, scannedForm, onBack }: FormFillerProps) {
  const formInfo = template || scannedForm!;

  const [fields, setFields] = useState<FormField[]>(() =>
    (formInfo.fields || []).map((f, i) => ({
      ...f,
      status: i === 0 ? ('active' as const) : ('empty' as const),
    }))
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [formScreen, setFormScreen] = useState<FormScreen>('filling');
  const [statusMsg, setStatusMsg] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [pdfGenerating, setPdfGenerating] = useState(false);
  const [showError, setShowError] = useState<string | null>(null);
  const [hasGreeted, setHasGreeted] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('auto');
  const [debounceProgress, setDebounceProgress] = useState(0);

  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const DEBOUNCE_MS = 1800;

  // Inline edit state
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');
  const inlineInputRef = useRef<HTMLInputElement>(null);

  const {
    speechState,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    errorMessage: voiceError,
    recordedAudio,
    clearRecordedAudio,
  } = useVoiceAssistant();

  const stopProgress = useCallback(() => {
    if (progressTimer.current) {
      clearInterval(progressTimer.current);
      progressTimer.current = null;
    }
    setDebounceProgress(0);
  }, []);

  const startProgressBar = useCallback(() => {
    stopProgress();
    const start = Date.now();
    progressTimer.current = setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, (elapsed / DEBOUNCE_MS) * 100);
      setDebounceProgress(pct);
      if (pct >= 100) stopProgress();
    }, 50);
  }, [stopProgress]);

  const scrollToField = useCallback(
    (index: number) => {
      setTimeout(() => {
        const el = document.getElementById(`field-${fields[index]?.id}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 200);
    },
    [fields]
  );

  // Wispr Flow / manual typing hook
  const wisprFlowControls = useWisprFlow({
    debounceMs: DEBOUNCE_MS,
    mode: inputMode,
    onComplete: (text) => {
      processVoiceInput({ transcript: text });
    },
    onLiveTranscript: (text) => {
      if (inputMode === 'auto' && text.trim()) {
        startProgressBar();
      } else {
        stopProgress();
      }
    },
  });

  const wisprInputRef = wisprFlowControls.inputRef as React.RefObject<HTMLInputElement | null>;

  const advanceToField = useCallback(
    (index: number) => {
      setActiveIndex(index);
      setFields((prev) =>
        prev.map((f, i) => ({
          ...f,
          status:
            i === index
              ? 'active'
              : f.status === 'active'
              ? 'empty'
              : f.status,
        }))
      );
      scrollToField(index);
      setStatusMsg('');
      prefetchHindiSpeech([fields[index + 1]?.voicePrompt, fields[index + 2]?.voicePrompt]);
      setTimeout(() => {
        wisprFlowControls.clear();
        if (inputMode === 'auto') {
          wisprInputRef.current?.focus();
        }
        setTimeout(() => {
          speak(fields[index]?.voicePrompt || '');
        }, 250);
      }, 350);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scrollToField, fields, speak, inputMode]
  );

  // Unified processor: handles BOTH text (Wispr Flow / typed) AND recorded audio (Mic button)
  const processVoiceInput = useCallback(
    async (payload: {
      transcript?: string;
      audioBase64?: string;
      audioMimeType?: string;
    }) => {
      const currentField = fields[activeIndex];
      if (!currentField) return;
      if (!payload.transcript?.trim() && !payload.audioBase64) return;

      setIsProcessing(true);
      setStatusMsg('');
      setShowError(null);
      stopProgress();

      try {
        const res = await fetch('/api/process-voice', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: payload.transcript?.trim(),
            audioBase64: payload.audioBase64,
            audioMimeType: payload.audioMimeType,
            fieldName: currentField.labelEnglish,
            fieldType: currentField.type,
            fieldFormat: currentField.format,
            options: currentField.options,
          }),
        });

        const data = await res.json();
        const extractedValue: string = data.extractedValue || '';
        const confirmation: string = data.hindiConfirmation || 'Likh diya hai.';

        if (!res.ok || !extractedValue) {
          const msg =
            data.error ||
            'Awaaz saaf nahi aayi. Kripya Mic dabakar phir se boliye ya neeche type karein.';
          setShowError(msg);
          speak(data.hindiConfirmation || 'Mujhe samajh nahi aaya. Kripya phir se boliye.');
          setIsProcessing(false);
          return;
        }

        setFields((prev) => {
          const updated = [...prev];
          updated[activeIndex] = {
            ...updated[activeIndex],
            value: extractedValue,
            status: 'filled',
          };
          return updated;
        });

        setStatusMsg(confirmation);

        speak(confirmation, () => {
          const nextIndex = activeIndex + 1;
          if (nextIndex < fields.length) {
            advanceToField(nextIndex);
          } else {
            speak(
              'Bahut badiya! Aapka form poora bhar gaya. Ab aap poora form sun sakte hain ya PDF download kar sakte hain.',
              () => setFormScreen('review')
            );
          }
        });
      } catch {
        setShowError('Server se connect nahi ho paya. Check karein aur phir koshish karein.');
        speak('Kuch galat ho gaya. Phir se koshish karein.');
      } finally {
        setIsProcessing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeIndex, fields, speak, stopProgress]
  );

  // Initial greeting + prefetch upcoming field prompts so audio plays instantaneously
  useEffect(() => {
    prefetchHindiSpeech([
      formInfo.greeting,
      fields[0]?.voicePrompt,
      fields[1]?.voicePrompt,
    ]);
    if (!hasGreeted) {
      setHasGreeted(true);
      const delay = setTimeout(() => {
        speak(formInfo.greeting, () => {
          setTimeout(() => {
            if (fields[0]) {
              speak(fields[0].voicePrompt, () => {
                if (inputMode === 'auto') {
                  wisprInputRef.current?.focus();
                }
              });
            }
          }, 300);
        });
      }, 600);
      return () => clearTimeout(delay);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-process when Mic finishes recording audio
  useEffect(() => {
    if (recordedAudio) {
      const audio = recordedAudio;
      clearRecordedAudio();
      processVoiceInput({
        audioBase64: audio.base64,
        audioMimeType: audio.mimeType,
      });
    }
  }, [recordedAudio, clearRecordedAudio, processVoiceInput]);

  // Mic button: always records real audio via MediaRecorder (works in ALL browsers!)
  const handleMicPress = useCallback(() => {
    if (isProcessing) return;
    if (speechState === 'listening') {
      stopListening();
    } else {
      startListening();
    }
  }, [isProcessing, speechState, stopListening, startListening]);

  // Select or re-speak any field
  const handleRespeak = useCallback(
    (index: number) => {
      setActiveIndex(index);
      setFields((prev) =>
        prev.map((f, i) => ({
          ...f,
          status: i === index ? 'active' : f.status === 'active' ? 'empty' : f.status,
        }))
      );
      scrollToField(index);
      wisprFlowControls.clear();
      speak(fields[index]?.voicePrompt || '');
      if (inputMode === 'auto') {
        setTimeout(() => wisprInputRef.current?.focus(), 400);
      }
    },
    [scrollToField, fields, speak, inputMode, wisprFlowControls, wisprInputRef]
  );

  // Inline edit
  const handleStartEdit = useCallback(
    (index: number) => {
      setEditingIndex(index);
      setEditValue(fields[index]?.value || '');
      setTimeout(() => inlineInputRef.current?.focus(), 100);
    },
    [fields]
  );

  const handleSaveEdit = useCallback(() => {
    if (editingIndex === null) return;
    setFields((prev) => {
      const updated = [...prev];
      updated[editingIndex] = {
        ...updated[editingIndex],
        value: editValue,
        status: editValue.trim() ? 'filled' : 'empty',
      };
      return updated;
    });
    setEditingIndex(null);
    setEditValue('');
  }, [editingIndex, editValue]);

  const handleReadAloud = useCallback(() => {
    const parts: string[] = ['Yeh hai aapka bhara hua form:'];
    fields.forEach((f) => {
      if (f.value) parts.push(`${f.labelHindi}: ${f.value}.`);
    });
    parts.push('Kya sab theek hai?');
    speak(parts.join(' ... '));
  }, [fields, speak]);

  const handleDownloadPDF = useCallback(async () => {
    setPdfGenerating(true);
    try {
      const blob = await generateFormPDF(fields, formInfo);
      const filename = `${formInfo.nameEnglish.replace(/\s+/g, '-')}-FormSaathi.pdf`;
      downloadPDF(blob, filename);
    } catch {
      setShowError('PDF banane mein dikkat aayi. Phir koshish karein.');
    } finally {
      setPdfGenerating(false);
    }
  }, [fields, formInfo]);

  const handleShareWhatsApp = useCallback(() => {
    shareOnWhatsApp(fields, formInfo.nameHindi);
  }, [fields, formInfo]);

  const filledCount = fields.filter((f) => f.status === 'filled').length;
  const totalFields = fields.length;
  const progressPct = totalFields > 0 ? Math.round((filledCount / totalFields) * 100) : 0;
  const currentField = fields[activeIndex];
  const isAllFilled = totalFields > 0 && filledCount === totalFields;

  return (
    <div className="flex flex-col min-h-dvh bg-[#f8f4ef]">
      {/* Header */}
      <div
        className="px-5 pt-safe-top pb-4 text-white safe-top"
        style={{
          background: `linear-gradient(135deg, ${template?.color || '#065f46'}, ${template?.color || '#065f46'}cc)`,
        }}
      >
        <div className="flex items-center gap-3 pt-2 mb-3">
          <button
            onClick={() => {
              stopSpeaking();
              onBack();
            }}
            className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center active:bg-white/30"
          >
            <ArrowLeft size={18} className="text-white" />
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold truncate">{formInfo.nameHindi}</h1>
            <p className="text-white/70 text-xs truncate">{formInfo.nameEnglish}</p>
          </div>

          <button
            onClick={() => setInputMode((m) => (m === 'auto' ? 'manual' : 'auto'))}
            className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/20 text-white text-xs font-bold active:bg-white/30"
            title="Auto / Manual mode toggle"
          >
            {inputMode === 'auto' ? (
              <><Zap size={12} /> Auto</>
            ) : (
              <><Hand size={12} /> Manual</>
            )}
          </button>

          <button
            onClick={handleReadAloud}
            className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center active:bg-white/30"
            title="Poora form sunein"
          >
            <Volume2 size={16} className="text-white" />
          </button>
        </div>

        <div>
          <div className="flex justify-between text-xs text-white/80 mb-1.5">
            <span>{filledCount}/{totalFields} fields भरे गए</span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Form fields scroll area */}
      <div className="flex-1 overflow-y-auto pb-60">
        {formScreen === 'filling' && (
          <>
            {currentField && (
              <div className="mx-4 mt-4 mb-2 bg-orange-50 border border-orange-200 rounded-2xl px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span className="text-lg flex-shrink-0">🗣️</span>
                    <div>
                      <p className="text-xs text-orange-500 font-semibold mb-0.5 uppercase tracking-wide">
                        अभी यह बोलिए:
                      </p>
                      <p className="text-sm text-orange-900 font-medium leading-snug">
                        {currentField.voicePrompt}
                      </p>
                      {currentField.whereHint && (
                        <p className="text-xs text-teal-700 mt-1 font-medium">
                          👉 {currentField.whereHint}
                        </p>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => speak(currentField.voicePrompt)}
                    className="w-8 h-8 min-h-0 rounded-full bg-orange-200/70 text-orange-800 flex items-center justify-center flex-shrink-0"
                    title="Sawaal dubara sunein"
                  >
                    <Volume2 size={15} />
                  </button>
                </div>
              </div>
            )}

            {editingIndex !== null && (
              <div className="mx-4 mb-2 bg-blue-50 border-2 border-blue-300 rounded-2xl p-4 animate-slide-up">
                <p className="text-xs text-blue-600 font-bold mb-2">
                  ✏️ {fields[editingIndex]?.labelHindi} बदलें:
                </p>
                <input
                  ref={inlineInputRef}
                  type="text"
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveEdit();
                    if (e.key === 'Escape') {
                      setEditingIndex(null);
                      setEditValue('');
                    }
                  }}
                  className="w-full h-11 rounded-xl border-2 border-blue-300 px-3 text-base font-semibold text-gray-900 bg-white focus:outline-none focus:border-blue-500"
                />
                <div className="flex gap-2 mt-2">
                  <button
                    onClick={() => {
                      setEditingIndex(null);
                      setEditValue('');
                    }}
                    className="flex-1 h-10 rounded-xl bg-gray-100 text-gray-600 text-sm font-medium"
                  >
                    रद्द करें
                  </button>
                  <button
                    onClick={handleSaveEdit}
                    className="flex-1 h-10 rounded-xl bg-blue-500 text-white text-sm font-bold"
                  >
                    ✓ सेव करें
                  </button>
                </div>
              </div>
            )}

            {(showError || voiceError) && (
              <div className="mx-4 mb-2 bg-red-50 border border-red-200 rounded-2xl p-3 flex gap-2 animate-fade-in">
                <AlertCircle size={16} className="text-red-500 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-red-700">{showError || voiceError}</p>
              </div>
            )}

            {statusMsg && !isProcessing && (
              <div className="mx-4 mb-2 bg-green-50 border border-green-200 rounded-2xl p-3 flex gap-2 animate-slide-up">
                <CheckCircle size={16} className="text-green-500 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-green-700 font-medium">{statusMsg}</p>
              </div>
            )}

            {isProcessing && (
              <div className="mx-4 mb-2 bg-yellow-50 border border-yellow-200 rounded-2xl p-3 flex items-center gap-2 animate-fade-in">
                <Loader2 size={16} className="text-yellow-600 animate-spin flex-shrink-0" />
                <p className="text-sm text-yellow-800 font-medium">
                  Gemini AI samajh raha hai... ⚡
                </p>
              </div>
            )}

            {currentField?.type === 'select' && fields[activeIndex]?.status !== 'filled' && (
              <div className="mx-4 mb-2">
                <p className="text-xs text-gray-500 mb-2">या इनमें से चुनें:</p>
                <div className="flex flex-wrap gap-2">
                  {currentField.options?.map((opt) => (
                    <button
                      key={opt}
                      onClick={() => processVoiceInput({ transcript: opt })}
                      className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-sm text-gray-700 font-medium active:bg-orange-50 active:border-orange-300 shadow-sm"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <FormRenderer
              fields={fields}
              activeFieldIndex={activeIndex}
              onRespeak={handleRespeak}
              onEdit={handleStartEdit}
              onSelectField={handleRespeak}
              formColor={template?.color}
              editingIndex={editingIndex}
            />

            {isAllFilled && (
              <div className="px-4 mt-4 mb-2">
                <button
                  onClick={() => setFormScreen('review')}
                  className="w-full bg-green-500 text-white rounded-2xl py-4 font-bold text-base shadow-lg shadow-green-200"
                >
                  ✅ Form पूरा हुआ — Review करें
                </button>
              </div>
            )}
          </>
        )}

        {/* Review Screen */}
        {formScreen === 'review' && (
          <div className="p-4 space-y-4">
            <div className="bg-green-50 border border-green-200 rounded-2xl p-4 text-center">
              <div className="text-4xl mb-2">🎉</div>
              <p className="font-bold text-green-800 text-lg">Form तैयार है!</p>
              <p className="text-sm text-green-600 mt-1">सभी {totalFields} fields भर गई हैं</p>
            </div>

            <button
              onClick={handleReadAloud}
              className="w-full bg-blue-500 text-white rounded-2xl py-4 flex items-center justify-center gap-3 font-bold shadow-lg shadow-blue-200"
            >
              <Volume2 size={22} />
              पूरा Form सुनें
            </button>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="bg-gray-50 px-4 py-2 border-b border-gray-100">
                <p className="text-sm font-bold text-gray-700">भरी हुई जानकारी</p>
              </div>
              {fields.map((f, index) => (
                <div
                  key={f.id}
                  className="px-4 py-3 border-b border-gray-50 last:border-0 flex items-start gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-gray-500">{f.labelHindi}</p>
                    <p className="text-sm font-semibold text-gray-900 mt-0.5 break-words">
                      {f.value || <span className="text-gray-300 italic">खाली</span>}
                    </p>
                  </div>
                  <button
                    onClick={() => handleStartEdit(index)}
                    className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center active:bg-gray-200 flex-shrink-0"
                  >
                    <Edit2 size={14} className="text-gray-500" />
                  </button>
                </div>
              ))}
            </div>

            <button
              onClick={() => setFormScreen('filling')}
              className="w-full bg-white text-gray-600 rounded-2xl py-3 font-medium text-sm border border-gray-200"
            >
              ✏️ वापस जाएं — और बदलाव करें
            </button>
          </div>
        )}
      </div>

      {/* Bottom: Visible Wispr/Type Input + Universal Mic Button */}
      {formScreen === 'filling' && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px]">
          <LiveTranscriptBar
            inputRef={wisprInputRef}
            liveText={wisprFlowControls.liveText}
            isDictating={wisprFlowControls.isDictating}
            inputMode={inputMode}
            onToggleMode={() => setInputMode((m) => (m === 'auto' ? 'manual' : 'auto'))}
            onSubmit={wisprFlowControls.submit}
            onClear={wisprFlowControls.clear}
            fieldLabel={currentField?.labelHindi || ''}
            debounceProgress={debounceProgress}
          />

          <div className="bg-white border-t border-gray-100 px-5 py-3 safe-bottom flex items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              <p className="text-xs text-gray-500">
                {speechState === 'listening'
                  ? '🎙️ सुन रहे हैं... (बोलने के बाद फिर दबाएं)'
                  : speechState === 'speaking'
                  ? '🔊 बोल रहा हूँ...'
                  : isProcessing
                  ? '⏳ समझ रहा हूँ...'
                  : currentField
                  ? `Field ${activeIndex + 1}/${totalFields} • Mic दबाएं या ऊपर लिखें`
                  : 'Form तैयार!'}
              </p>
              <p className="text-sm font-semibold text-gray-800 truncate">
                {speechState === 'listening'
                  ? 'बोलिए, फिर Mic दबाकर भेजें...'
                  : isProcessing
                  ? 'Processing...'
                  : currentField?.labelHindi || 'Complete!'}
              </p>
            </div>
            <VoiceButton
              speechState={isProcessing ? 'processing' : speechState}
              onPress={handleMicPress}
              disabled={isProcessing}
              size="md"
            />
          </div>
        </div>
      )}

      {/* Review screen bottom buttons */}
      {formScreen === 'review' && (
        <div className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[480px] bg-white border-t border-gray-200 px-4 py-4 safe-bottom space-y-2">
          <button
            onClick={handleDownloadPDF}
            disabled={pdfGenerating}
            className="w-full bg-orange-500 text-white rounded-2xl py-4 flex items-center justify-center gap-3 font-bold text-base shadow-lg shadow-orange-200 disabled:opacity-70"
          >
            {pdfGenerating ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
            {pdfGenerating ? 'PDF बन रहा है...' : 'PDF Download करें'}
          </button>
          <button
            onClick={handleShareWhatsApp}
            className="w-full bg-green-500 text-white rounded-2xl py-3.5 flex items-center justify-center gap-3 font-bold shadow-lg shadow-green-200"
          >
            <Share2 size={20} />
            WhatsApp पर Share करें
          </button>
        </div>
      )}
    </div>
  );
}
