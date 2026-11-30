'use client';

import { useRef, useState, useCallback, useEffect } from 'react';
import {
  speakHindiNatural,
  stopHindiSpeech,
  prefetchHindiSpeech,
} from '@/utils/hindiTts';

export type SpeechState = 'idle' | 'listening' | 'processing' | 'speaking' | 'error';

export interface RecordedAudio {
  base64: string;
  mimeType: string;
}

export interface UseVoiceAssistantReturn {
  speechState: SpeechState;
  isSupported: boolean;
  startListening: () => void;
  stopListening: () => void;
  speak: (text: string, onEnd?: () => void) => void;
  stopSpeaking: () => void;
  errorMessage: string | null;
  recordedAudio: RecordedAudio | null;
  clearRecordedAudio: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const res = reader.result as string;
      const base64 = res.split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function useVoiceAssistant(): UseVoiceAssistantReturn {
  const [speechState, setSpeechState] = useState<SpeechState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudio | null>(null);

  const onEndCallbackRef = useRef<(() => void) | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSupported =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia &&
    typeof MediaRecorder !== 'undefined';

  const cleanupStream = useCallback(() => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopHindiSpeech();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {}
      }
      cleanupStream();
    };
  }, [cleanupStream]);

  const stopSpeaking = useCallback(() => {
    onEndCallbackRef.current = null;
    stopHindiSpeech();
    setSpeechState((prev) => (prev === 'speaking' ? 'idle' : prev));
  }, []);

  const speak = useCallback((text: string, onEnd?: () => void) => {
    if (!text) {
      if (onEnd) onEnd();
      return;
    }
    onEndCallbackRef.current = onEnd || null;

    void speakHindiNatural(text, {
      onStart: () => setSpeechState('speaking'),
      onEnd: () => {
        setSpeechState('idle');
        if (onEndCallbackRef.current) {
          const cb = onEndCallbackRef.current;
          onEndCallbackRef.current = null;
          cb();
        }
      },
    });
  }, []);

  const stopListening = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    } else {
      cleanupStream();
      setSpeechState('idle');
    }
  }, [cleanupStream]);

  const startListening = useCallback(async () => {
    if (!isSupported) {
      setErrorMessage(
        'Is browser mein microphone recording support nahi hai. Kripya neeche box mein type karein ya Chrome kholein.'
      );
      setSpeechState('error');
      return;
    }

    stopSpeaking();
    setErrorMessage(null);
    setRecordedAudio(null);
    chunksRef.current = [];

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg;codecs=opus',
      ];
      const mimeType =
        preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        cleanupStream();
        const actualMime = (recorder.mimeType || mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunksRef.current, { type: actualMime });
        chunksRef.current = [];

        if (blob.size < 400) {
          setErrorMessage(
            'Awaaz record nahi hui. Mic button dabakar bolein aur phir stop karein.'
          );
          setSpeechState('error');
          return;
        }

        try {
          const base64 = await blobToBase64(blob);
          setRecordedAudio({ base64, mimeType: actualMime });
          setSpeechState('idle');
        } catch {
          setErrorMessage('Audio process karne mein samasya hui. Phir se bolein.');
          setSpeechState('error');
        }
      };

      recorder.onerror = () => {
        cleanupStream();
        setErrorMessage('Microphone recording mein dikkat aayi. Phir koshish karein.');
        setSpeechState('error');
      };

      recorder.start(250);
      setSpeechState('listening');

      // Auto-stop after 12 seconds so recording never runs forever
      maxTimerRef.current = setTimeout(() => {
        if (mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 12000);
    } catch (err) {
      cleanupStream();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setErrorMessage(
          'Microphone ki permission nahi mili. Browser mein mic allow karein ya neeche box mein type karein.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setErrorMessage(
          'Koi microphone nahi mila. Kripya mic connect karein ya neeche box mein type karein.'
        );
      } else {
        setErrorMessage(
          'Microphone shuru nahi ho saka. Aap neeche box mein seedhe likh ya Wispr Flow se bol sakte hain.'
        );
      }
      setSpeechState('error');
    }
  }, [isSupported, stopSpeaking, cleanupStream]);

  const clearRecordedAudio = useCallback(() => {
    setRecordedAudio(null);
  }, []);

  return {
    speechState,
    isSupported,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
    errorMessage,
    recordedAudio,
    clearRecordedAudio,
  };
}
