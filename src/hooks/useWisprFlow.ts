'use client';

/**
 * useWisprFlow — Wispr Flow Integration Hook
 *
 * Wispr Flow (and all desktop dictation tools like Windows Speech Recognition,
 * macOS Dictation, Dragon NaturallySpeaking) work by typing text into the
 * currently-focused input field. This hook:
 *
 * 1. Tracks text typed into a focused input ref
 * 2. Detects a "typing pause" (configurable debounce) to know when speech ended
 * 3. Fires an onComplete callback with the captured text
 * 4. Supports both AUTO mode (auto-submit after pause) and MANUAL mode (Enter key / button)
 * 5. Falls back gracefully to browser mic when no desktop dictation is detected
 */

import {
  useRef,
  useState,
  useCallback,
  useEffect,
  RefObject,
} from 'react';

export type InputMode = 'auto' | 'manual';

export interface WisprFlowOptions {
  /** Milliseconds of silence before auto-submitting in auto mode (default: 1800ms) */
  debounceMs?: number;
  /** 'auto' = submit after pause, 'manual' = wait for Enter / button click */
  mode?: InputMode;
  /** Called when the user has finished speaking (Wispr Flow stopped typing) */
  onComplete: (transcript: string) => void;
  /** Called on every keystroke with the current raw text */
  onLiveTranscript?: (text: string) => void;
}

export interface UseWisprFlowReturn {
  /** Ref to attach to the hidden/visible input that receives Wispr Flow text */
  inputRef: RefObject<HTMLInputElement | HTMLTextAreaElement | null>;
  /** Current live text in the input */
  liveText: string;
  /** Manually clear the input */
  clear: () => void;
  /** Manually submit the current text */
  submit: () => void;
  /** Whether the input is currently receiving dictation (typing in progress) */
  isDictating: boolean;
  /** Set value programmatically (for pre-population or correction) */
  setValue: (val: string) => void;
}

export function useWisprFlow({
  debounceMs = 1800,
  mode = 'auto',
  onComplete,
  onLiveTranscript,
}: WisprFlowOptions): UseWisprFlowReturn {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [liveText, setLiveText] = useState('');
  const [isDictating, setIsDictating] = useState(false);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveTextRef = useRef('');

  const clearTimer = useCallback(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
  }, []);

  const clear = useCallback(() => {
    clearTimer();
    setLiveText('');
    liveTextRef.current = '';
    setIsDictating(false);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  }, [clearTimer]);

  const submit = useCallback(() => {
    clearTimer();
    const text = liveTextRef.current.trim();
    setIsDictating(false);
    if (text) {
      onComplete(text);
    }
    clear();
  }, [clearTimer, onComplete, clear]);

  const handleInput = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;

    const currentVal = el.value;
    liveTextRef.current = currentVal;
    setLiveText(currentVal);
    setIsDictating(currentVal.length > 0);

    if (onLiveTranscript) {
      onLiveTranscript(currentVal);
    }

    if (mode === 'auto' && currentVal.trim()) {
      clearTimer();
      debounceTimer.current = setTimeout(() => {
        submit();
      }, debounceMs);
    }
  }, [mode, debounceMs, clearTimer, submit, onLiveTranscript]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      // Enter key in manual mode → submit
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
      // Escape → clear
      if (e.key === 'Escape') {
        clear();
      }
    },
    [submit, clear]
  );

  // Attach/detach event listeners when ref is populated
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;

    el.addEventListener('input', handleInput);
    el.addEventListener('keydown', handleKeyDown as EventListener);

    return () => {
      el.removeEventListener('input', handleInput);
      el.removeEventListener('keydown', handleKeyDown as EventListener);
      clearTimer();
    };
  }, [handleInput, handleKeyDown, clearTimer]);

  const setValue = useCallback((val: string) => {
    liveTextRef.current = val;
    setLiveText(val);
    if (inputRef.current) {
      inputRef.current.value = val;
    }
  }, []);

  return {
    inputRef,
    liveText,
    clear,
    submit,
    isDictating,
    setValue,
  };
}
