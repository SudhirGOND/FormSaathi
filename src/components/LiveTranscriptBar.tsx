'use client';

import { RefObject } from 'react';
import { Send, X } from 'lucide-react';
import { InputMode } from '@/hooks/useWisprFlow';

interface LiveTranscriptBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  liveText: string;
  isDictating: boolean;
  inputMode: InputMode;
  onToggleMode: () => void;
  onSubmit: () => void;
  onClear: () => void;
  fieldLabel: string;
  debounceProgress?: number;
}

export default function LiveTranscriptBar({
  inputRef,
  liveText,
  isDictating,
  inputMode,
  onToggleMode,
  onSubmit,
  onClear,
  fieldLabel,
  debounceProgress = 0,
}: LiveTranscriptBarProps) {
  return (
    <div className="bg-white border-t-2 border-orange-200 shadow-lg">
      {/* Mode toggle + field label */}
      <div className="flex items-center justify-between px-4 pt-2.5 pb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-2 h-2 rounded-full flex-shrink-0 ${
              isDictating ? 'bg-green-500 animate-pulse' : 'bg-gray-300'
            }`}
          />
          <span className="text-xs font-semibold text-gray-600 truncate">
            {isDictating ? '🎙️ लिख रहे हैं...' : `📝 ${fieldLabel}`}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleMode}
          className={`
            flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold transition-all min-h-[30px]
            ${
              inputMode === 'auto'
                ? 'bg-orange-100 text-orange-700 border border-orange-200'
                : 'bg-blue-100 text-blue-700 border border-blue-200'
            }
          `}
          title={inputMode === 'auto' ? 'Switch to Manual mode' : 'Switch to Auto mode'}
        >
          {inputMode === 'auto' ? '⚡ Auto' : '✋ Manual'}
        </button>
      </div>

      {/* Visible input box (works with Wispr Flow AND manual keyboard typing) */}
      <div className="px-4 pb-2">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            aria-label="Wispr Flow ya type input"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={
              inputMode === 'auto'
                ? 'Wispr Flow se bolein ya yahan type karein...'
                : 'Yahan likhein ya neeche Mic button dabayein...'
            }
            className={`
              w-full h-12 rounded-xl border-2 px-3 pr-20 text-sm font-medium transition-all focus:outline-none
              ${
                isDictating
                  ? 'border-orange-400 bg-orange-50 text-gray-900'
                  : 'border-gray-200 bg-gray-50 text-gray-900 focus:border-orange-400 focus:bg-white'
              }
            `}
          />

          {liveText && (
            <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={onClear}
                className="w-8 h-8 min-h-0 rounded-lg bg-gray-200 text-gray-600 flex items-center justify-center active:bg-gray-300"
                title="Mitaein"
              >
                <X size={14} />
              </button>
              <button
                type="button"
                onClick={onSubmit}
                className="h-8 px-2.5 min-h-0 rounded-lg bg-orange-500 text-white text-xs font-bold flex items-center gap-1 active:bg-orange-600"
                title="Bharein"
              >
                <Send size={12} />
                भरें
              </button>
            </div>
          )}

          {inputMode === 'auto' && isDictating && debounceProgress > 0 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 rounded-b-xl overflow-hidden bg-orange-100">
              <div
                className="h-full bg-orange-500 transition-all duration-100"
                style={{ width: `${debounceProgress}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
