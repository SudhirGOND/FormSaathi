'use client';

import { Mic, Loader2 } from 'lucide-react';
import { SpeechState } from '@/hooks/useVoiceAssistant';

interface VoiceButtonProps {
  speechState: SpeechState;
  onPress: () => void;
  onRelease?: () => void;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export default function VoiceButton({
  speechState,
  onPress,
  onRelease,
  disabled = false,
  size = 'lg',
}: VoiceButtonProps) {
  const isListening = speechState === 'listening';
  const isProcessing = speechState === 'processing';
  const isSpeaking = speechState === 'speaking';

  const sizeClasses = {
    sm: 'w-14 h-14',
    md: 'w-18 h-18',
    lg: 'w-24 h-24',
  };

  const iconSize = {
    sm: 20,
    md: 24,
    lg: 32,
  };

  return (
    <div className="relative flex items-center justify-center">
      {/* Pulse rings when listening */}
      {isListening && (
        <>
          <span
            className="absolute rounded-full bg-red-400 opacity-30"
            style={{
              width: size === 'lg' ? 128 : 80,
              height: size === 'lg' ? 128 : 80,
              animation: 'mic-ring 1.5s ease-out infinite',
            }}
          />
          <span
            className="absolute rounded-full bg-red-400 opacity-20"
            style={{
              width: size === 'lg' ? 160 : 100,
              height: size === 'lg' ? 160 : 100,
              animation: 'mic-ring 1.5s ease-out infinite 0.5s',
            }}
          />
        </>
      )}

      {/* Main button */}
      <button
        onPointerDown={!disabled ? onPress : undefined}
        onPointerUp={!disabled && onRelease ? onRelease : undefined}
        disabled={disabled || isProcessing}
        className={`
          relative ${sizeClasses[size]} rounded-full flex items-center justify-center
          transition-all duration-200 select-none touch-none
          ${
            isListening
              ? 'bg-red-500 shadow-xl shadow-red-300 scale-110'
              : isProcessing
              ? 'bg-orange-400 shadow-lg'
              : isSpeaking
              ? 'bg-blue-500 shadow-lg shadow-blue-300'
              : 'bg-orange-500 shadow-lg shadow-orange-300 active:scale-95'
          }
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
        aria-label={
          isListening
            ? 'Sunna band karo'
            : isProcessing
            ? 'Processing...'
            : 'Mic dabao aur bolo'
        }
      >
        {isProcessing ? (
          <Loader2 size={iconSize[size]} className="text-white animate-spin" />
        ) : isListening ? (
          <div className="flex items-end gap-0.5 h-8 justify-center">
            {[1, 2, 3, 4, 5].map((i) => (
              <span
                key={i}
                className="wave-bar bg-white"
                style={{
                  height: `${20 + Math.random() * 12}px`,
                  animationDelay: `${(i - 1) * 0.1}s`,
                }}
              />
            ))}
          </div>
        ) : (
          <Mic size={iconSize[size]} className="text-white" />
        )}
      </button>
    </div>
  );
}
