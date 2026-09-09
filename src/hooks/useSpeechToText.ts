"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type BrowserSpeechRecognition,
  formatSpeechRecognitionError,
  getDefaultSpeechLanguage,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  type SpeechRecognitionErrorEvent,
  type SpeechRecognitionEvent,
} from "@/lib/speech-recognition";

export interface UseSpeechToTextOptions {
  /** Called with finalized and interim transcript chunks during dictation. */
  onTranscript: (text: string, isFinal: boolean) => void;
  onListeningChange?: (listening: boolean) => void;
  onError?: (message: string) => void;
  lang?: string;
}

export interface UseSpeechToTextResult {
  isListening: boolean;
  isSupported: boolean;
  language: string;
  start: () => void;
  stop: () => void;
  toggle: () => void;
}

export function useSpeechToText(options: UseSpeechToTextOptions): UseSpeechToTextResult {
  const [isListening, setIsListening] = useState(false);
  const [isSupported, setIsSupported] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const shouldRestartRef = useRef(false);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const language = options.lang ?? getDefaultSpeechLanguage();

  const stop = useCallback(() => {
    shouldRestartRef.current = false;
    recognitionRef.current?.stop();
    setIsListening(false);
    optionsRef.current.onListeningChange?.(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      optionsRef.current.onError?.(
        "Voice input is not supported in this browser. Try Chrome, Edge, or Safari."
      );
      return;
    }

    if (recognitionRef.current && isListening) {
      return;
    }

    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = optionsRef.current.lang ?? getDefaultSpeechLanguage();
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
      optionsRef.current.onListeningChange?.(true);
    };

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = "";
      let finalText = "";

      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript ?? "";
        if (!transcript) {
          continue;
        }
        if (result.isFinal) {
          finalText += transcript;
        } else {
          interim += transcript;
        }
      }

      if (finalText) {
        optionsRef.current.onTranscript(finalText, true);
      }
      if (interim) {
        optionsRef.current.onTranscript(interim, false);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      const message = formatSpeechRecognitionError(event.error);
      if (message) {
        optionsRef.current.onError?.(message);
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        shouldRestartRef.current = false;
      }
    };

    recognition.onend = () => {
      if (shouldRestartRef.current) {
        try {
          recognition.start();
          return;
        } catch {
          shouldRestartRef.current = false;
        }
      }

      recognitionRef.current = null;
      setIsListening(false);
      optionsRef.current.onListeningChange?.(false);
    };

    shouldRestartRef.current = true;
    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch {
      shouldRestartRef.current = false;
      recognitionRef.current = null;
      optionsRef.current.onError?.("Could not start voice recognition. Try again.");
    }
  }, [isListening]);

  const toggle = useCallback(() => {
    if (isListening) {
      stop();
    } else {
      start();
    }
  }, [isListening, start, stop]);

  useEffect(() => {
    setIsSupported(isSpeechRecognitionSupported());
    return () => {
      shouldRestartRef.current = false;
      recognitionRef.current?.abort();
      recognitionRef.current = null;
    };
  }, []);

  return {
    isListening,
    isSupported,
    language,
    start,
    stop,
    toggle,
  };
}
