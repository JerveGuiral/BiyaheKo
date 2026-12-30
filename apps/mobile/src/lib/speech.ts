import * as Speech from 'expo-speech';
import type { Lang } from './i18n';

/**
 * Reads a short line out loud. Phones have a Filipino voice but rarely a Cebuano one, so Bisaya
 * text uses the Filipino voice, which pronounces it well. Without a voice installed nothing plays;
 * the same message is always on screen and vibrates.
 */
export function speak(text: string, lang: Lang): void {
  // Quotes, emoji and dashes are read out loud by some engines.
  const clean = text.replace(/[“”"„]|\p{Extended_Pictographic}/gu, '').replace(/\s[–—]\s/g, ', ');
  void Speech.stop();
  Speech.speak(clean, { language: lang === 'en' ? 'en-US' : 'fil-PH', rate: 0.95 });
}

export function stopSpeaking(): void {
  void Speech.stop();
}
