'use client';

import { useEffect } from 'react';
import { Mic, Camera, Globe, ChevronRight } from 'lucide-react';
import { FormTemplate } from '@/types/form';
import { FORM_TEMPLATES } from '@/data/formTemplates';
import PwaInstaller from '@/components/PwaInstaller';
import {
  speakHindiNatural,
  stopHindiSpeech,
  prefetchHindiSpeech,
} from '@/utils/hindiTts';

interface HomeScreenProps {
  onSelectTemplate: (template: FormTemplate) => void;
  onScanForm: () => void;
  onOpenUrlForm: () => void;
}

const HOME_SECTION_GUIDE =
  'नमस्ते! मैं फॉर्मसाथी हूँ। यहाँ तीन आसान तरीके हैं। ' +
  'पहला, फोटो खींचकर समझें और भरें: किसी भी कागज़ के फॉर्म की फोटो खींचें, मैं बताऊँगा किस जगह क्या भरना है। ' +
  'दूसरा, वेबसाइट लिंक से फॉर्म भरें: किसी भी ऑनलाइन फॉर्म का लिंक डालकर बोलकर भरें। ' +
  'तीसरा, तैयार फॉर्म चुनें: नीचे बैंक जमा पर्ची, पैन या सरकारी योजना फॉर्म, और शिकायत पत्र दिए हैं। जो भी काम हो, उस पर दबाइए।';

export default function HomeScreen({
  onSelectTemplate,
  onScanForm,
  onOpenUrlForm,
}: HomeScreenProps) {
  useEffect(() => {
    let cancelled = false;
    prefetchHindiSpeech([HOME_SECTION_GUIDE]);

    const timer = setTimeout(() => {
      if (!cancelled) {
        void speakHindiNatural(HOME_SECTION_GUIDE);
      }
    }, 500);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopHindiSpeech();
    };
  }, []);

  const handleScanClick = () => {
    stopHindiSpeech();
    onScanForm();
  };

  const handleUrlClick = () => {
    stopHindiSpeech();
    onOpenUrlForm();
  };

  const handleTemplateClick = (template: FormTemplate) => {
    stopHindiSpeech();
    onSelectTemplate(template);
  };

  const formIcons: Record<string, { emoji: string; gradient: string; shadow: string }> = {
    'bank-deposit': {
      emoji: '🏦',
      gradient: 'from-blue-600 to-blue-800',
      shadow: 'shadow-blue-200',
    },
    'pan-sarkari': {
      emoji: '🪪',
      gradient: 'from-purple-600 to-purple-800',
      shadow: 'shadow-purple-200',
    },
    'jan-sunwai': {
      emoji: '📋',
      gradient: 'from-emerald-600 to-emerald-800',
      shadow: 'shadow-emerald-200',
    },
  };

  return (
    <div className="flex flex-col min-h-dvh bg-[#f8f4ef]">
      {/* Header */}
      <div className="bg-gradient-to-b from-orange-500 to-orange-600 px-5 pt-safe-top pb-6 text-white safe-top">
        <div className="mb-4 pt-2">
          <h1 className="text-2xl font-bold tracking-tight">FormSaathi</h1>
          <p className="text-orange-100 text-sm mt-0.5">
            गाँव-गाँव के लिए — बोलकर फॉर्म भरने का साथी
          </p>
        </div>

        <div className="bg-white/15 rounded-2xl p-4 backdrop-blur-sm">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-white/25 flex items-center justify-center flex-shrink-0">
              <Mic size={24} className="text-white" />
            </div>
            <div>
              <p className="text-white font-semibold text-base leading-snug">
                फोटो खींचें, सुनें और बोलकर भरें!
              </p>
              <p className="text-orange-100 text-sm mt-0.5">
                अंग्रेजी पढ़ने की ज़रूरत नहीं — सब हिंदी में बोलकर होगा
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 px-4 py-5 space-y-5 overflow-y-auto">
        {/* PWA Install Banner for Mobile Villagers */}
        <PwaInstaller />

        {/* Section: Any Form (Photo + Live Website Link) */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <div className="w-1 h-5 bg-emerald-500 rounded-full" />
            <h2 className="text-base font-bold text-gray-800">
              कोई भी फॉर्म समझें और भरें
            </h2>
          </div>

          <button
            onClick={handleScanClick}
            className="form-card w-full bg-gradient-to-br from-emerald-500 to-teal-600 rounded-2xl p-5 flex items-center gap-4 shadow-lg shadow-emerald-200 active:scale-[0.97] transition-all"
          >
            <div className="w-14 h-14 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
              <Camera size={28} className="text-white" />
            </div>
            <div className="flex-1 text-left">
              <p className="text-base font-bold text-white">
                📸 फोटो खींचकर समझें / भरें
              </p>
              <p className="text-emerald-100 text-sm mt-0.5">
                कागज या स्क्रीनशॉट डालें — किस जगह क्या भरना है, सुनें!
              </p>
            </div>
            <ChevronRight size={20} className="text-white/70 flex-shrink-0" />
          </button>

          <button
            onClick={handleUrlClick}
            className="form-card w-full bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl p-4 flex items-center gap-4 shadow-md shadow-blue-200 active:scale-[0.97] transition-all"
          >
            <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center flex-shrink-0">
              <Globe size={24} className="text-white" />
            </div>
            <div className="flex-1 text-left">
              <p className="text-base font-bold text-white">
                🌐 वेबसाइट लिंक से फॉर्म भरें
              </p>
              <p className="text-blue-100 text-xs mt-0.5">
                किसी भी ऑनलाइन फॉर्म का लिंक पेस्ट करें
              </p>
            </div>
            <ChevronRight size={20} className="text-white/70 flex-shrink-0" />
          </button>
        </section>

        {/* Divider */}
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-gray-200" />
          <span className="text-sm text-gray-400 font-medium">या तैयार फॉर्म चुनें</span>
          <div className="flex-1 h-px bg-gray-200" />
        </div>

        {/* Section: Ready Forms */}
        <section>
          <div className="space-y-3">
            {FORM_TEMPLATES.map((template) => {
              const style = formIcons[template.id];
              return (
                <button
                  key={template.id}
                  onClick={() => handleTemplateClick(template)}
                  className="form-card w-full bg-white rounded-2xl p-4 flex items-center gap-4 shadow-sm border border-gray-100 active:scale-[0.97] transition-all"
                >
                  <div
                    className={`w-14 h-14 rounded-xl bg-gradient-to-br ${style.gradient} flex items-center justify-center flex-shrink-0 shadow-lg ${style.shadow}`}
                  >
                    <span className="text-2xl">{style.emoji}</span>
                  </div>
                  <div className="flex-1 text-left">
                    <p className="text-base font-bold text-gray-900">
                      {template.nameHindi}
                    </p>
                    <p className="text-sm text-gray-500 mt-0.5">
                      {template.nameEnglish}
                    </p>
                    <div className="flex items-center gap-1 mt-1.5">
                      <span className="text-xs bg-orange-50 text-orange-600 px-2 py-0.5 rounded-full font-medium">
                        {template.fields.length} fields
                      </span>
                      <span className="text-xs text-gray-400">• Voice guided</span>
                    </div>
                  </div>
                  <ChevronRight size={20} className="text-gray-300 flex-shrink-0" />
                </button>
              );
            })}
          </div>
        </section>

        <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
          <p className="text-xs text-blue-700 text-center leading-relaxed">
            🔒 <strong>सुरक्षित:</strong> आपकी जानकारी केवल आपके फोन पर रहती है।
          </p>
        </div>

        <div className="h-4" />
      </div>
    </div>
  );
}
