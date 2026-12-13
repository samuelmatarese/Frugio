// Speech input (Phase 5, Nr. 2, 9, 17). Two variants, chosen in the menu:
// - B «device»: speech recognition of the phone via expo-speech-recognition, language de-CH.
//   No audio file is kept (persist is off).
// - A «apertus»: recording with expo-audio, audio to the AI action `transcribe`.
//   The recording is deleted in a finally block, also on errors.

import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
} from 'expo-audio';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useRef, useState } from 'react';
import { Platform } from 'react-native';

import { getAi } from './ai';
import type { SpeechVariant } from './devSettings';
import { readBase64, withTemporaryFiles } from './media';

const PREFERRED_LOCALE = 'de-CH';
// ASSUMPTION: if de-CH is missing on the phone, Standard German is the closest fallback.
const FALLBACK_LOCALE = 'de-DE';

export type SpeechState = 'idle' | 'listening' | 'transcribing';
export type SpeechProblem = 'permissionDenied' | 'unavailable' | 'notUnderstood' | 'ai';

export interface SpeechCapture {
  state: SpeechState;
  /** Live (variant B) or final text. */
  transcript: string;
  problem: SpeechProblem | null;
  aiError: unknown;
  /** True if de-CH was not available and de-DE is used instead. */
  usedFallbackLocale: boolean;
  start(): Promise<void>;
  /** Stops listening; resolves with the final text ('' if nothing was understood). */
  stop(): Promise<string>;
  setTranscript(text: string): void;
}

async function chooseLocale(): Promise<{ locale: string; fallback: boolean }> {
  // browsers do not list their languages (the module would only warn and return nothing): simply try de-CH
  if (Platform.OS === 'web') return { locale: PREFERRED_LOCALE, fallback: false };
  try {
    const { locales } = await ExpoSpeechRecognitionModule.getSupportedLocales({});
    // Android 12 and lower return an empty list: then simply try de-CH.
    if (locales.length === 0 || locales.includes(PREFERRED_LOCALE)) return { locale: PREFERRED_LOCALE, fallback: false };
    return { locale: FALLBACK_LOCALE, fallback: true };
  } catch {
    return { locale: PREFERRED_LOCALE, fallback: false };
  }
}

export function useSpeechCapture(variant: SpeechVariant): SpeechCapture {
  const [state, setState] = useState<SpeechState>('idle');
  const [transcript, setTranscript] = useState('');
  const [problem, setProblem] = useState<SpeechProblem | null>(null);
  const [aiError, setAiError] = useState<unknown>(null);
  const [usedFallbackLocale, setUsedFallbackLocale] = useState(false);
  const finalText = useRef('');
  const stopResolver = useRef<((text: string) => void) | null>(null);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  // Variant B events
  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript ?? '';
    if (event.isFinal) {
      finalText.current = `${finalText.current} ${text}`.trim();
      setTranscript(finalText.current);
    } else {
      setTranscript(`${finalText.current} ${text}`.trim());
    }
  });
  useSpeechRecognitionEvent('error', (event) => {
    if (event.error === 'no-speech' || event.error === 'speech-timeout') setProblem('notUnderstood');
    else if (event.error === 'not-allowed') setProblem('permissionDenied');
    else if (event.error !== 'aborted') setProblem('unavailable');
  });
  useSpeechRecognitionEvent('end', () => {
    setState('idle');
    stopResolver.current?.(finalText.current);
    stopResolver.current = null;
  });

  const start = async () => {
    setProblem(null);
    setAiError(null);
    finalText.current = '';
    setTranscript('');

    if (variant === 'device') {
      if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) return setProblem('unavailable');
      // in the browser the microphone prompt comes with start() itself; the module would only warn here
      if (Platform.OS !== 'web') {
        const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!permission.granted) return setProblem('permissionDenied');
      }
      const { locale, fallback } = await chooseLocale();
      setUsedFallbackLocale(fallback);
      ExpoSpeechRecognitionModule.start({ lang: locale, interimResults: true, continuous: true });
      setState('listening');
      return;
    }

    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) return setProblem('permissionDenied');
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setState('listening');
  };

  const stop = async (): Promise<string> => {
    if (variant === 'device') {
      const done = new Promise<string>((resolve) => {
        stopResolver.current = resolve;
        // ASSUMPTION: the recognizer ends within 4 s after stop(); otherwise continue with what we have.
        setTimeout(() => {
          if (stopResolver.current === resolve) {
            stopResolver.current = null;
            setState('idle');
            resolve(finalText.current);
          }
        }, 4000);
      });
      ExpoSpeechRecognitionModule.stop();
      const text = await done;
      if (!text) setProblem((p) => p ?? 'notUnderstood');
      return text;
    }

    setState('transcribing');
    let uri: string | null = null;
    try {
      await recorder.stop();
      uri = recorder.uri;
      await setAudioModeAsync({ allowsRecording: false });
      const recordedUri = uri;
      if (!recordedUri) throw new Error('no recording');
      const text = await withTemporaryFiles([recordedUri], async () => getAi().transcribe(await readBase64(recordedUri), 'm4a'));
      finalText.current = text.trim();
      setTranscript(finalText.current);
      if (!finalText.current) setProblem('notUnderstood');
      return finalText.current;
    } catch (error) {
      setAiError(error);
      setProblem('ai');
      return '';
    } finally {
      setState('idle');
    }
  };

  return { state, transcript, problem, aiError, usedFallbackLocale, start, stop, setTranscript };
}
