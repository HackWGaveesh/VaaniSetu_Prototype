/**
 * Amazon Polly voice configuration per language.
 * Uses Neural voices where available for natural speech.
 */

export interface PollyVoiceConfig {
  voiceId: string;
  languageCode: string;
  engine: 'neural' | 'standard';
}

export const POLLY_VOICES: Record<string, PollyVoiceConfig> = {
  hi: { voiceId: 'Kajal', languageCode: 'hi-IN', engine: 'neural' },   // Hindi neural
  en: { voiceId: 'Aditi', languageCode: 'en-IN', engine: 'standard' }, // Indian English
  ta: { voiceId: 'Aditi', languageCode: 'en-IN', engine: 'standard' }, // No native Tamil Polly voice
  te: { voiceId: 'Aditi', languageCode: 'en-IN', engine: 'standard' }, // No native Telugu Polly voice
  kn: { voiceId: 'Aditi', languageCode: 'en-IN', engine: 'standard' }, // No native Kannada Polly voice
  mr: { voiceId: 'Aditi', languageCode: 'en-IN', engine: 'standard' }, // No native Marathi Polly voice
};

/**
 * Wraps text in SSML for natural Polly output.
 * Adds pauses between sentences for better comprehension.
 */
export function buildSsml(text: string, lang: string): string {
  if (!text) return '<speak></speak>';
  // Clean the text — remove any existing XML tags
  const clean = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const voice = POLLY_VOICES[lang] || POLLY_VOICES['hi'];
  // Add a natural pause after each sentence
  const withPauses = clean
    .replace(/\. /g, '. <break time="400ms"/>')
    .replace(/। /g, '। <break time="400ms"/>');

  return `<speak><prosody rate="90%">${withPauses}</prosody></speak>`;
}
