"use client";

import { Mic, MicOff } from "lucide-react";

interface VoiceInputButtonProps {
  isListening: boolean;
  isSupported: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export function VoiceInputButton({
  isListening,
  isSupported,
  disabled = false,
  onToggle,
}: VoiceInputButtonProps) {
  if (!isSupported) {
    return (
      <button
        type="button"
        disabled
        title="Voice input requires Chrome, Edge, or Safari"
        className="flex-shrink-0 w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-600 flex items-center justify-center cursor-not-allowed"
        aria-label="Voice input not supported in this browser"
      >
        <MicOff className="w-5 h-5" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      title={isListening ? "Stop dictation" : "Dictate with microphone"}
      aria-label={isListening ? "Stop dictation" : "Start voice dictation"}
      aria-pressed={isListening}
      className={`relative flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        isListening
          ? "bg-red-500 text-white hover:bg-red-600 shadow-lg shadow-red-500/30"
          : "border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
      }`}
    >
      {isListening ? (
        <>
          <span className="absolute inset-0 rounded-xl bg-red-500 animate-ping opacity-25" />
          <Mic className="w-5 h-5 relative" />
        </>
      ) : (
        <Mic className="w-5 h-5" />
      )}
    </button>
  );
}
