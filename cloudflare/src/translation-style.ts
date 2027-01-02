/**
 * Sohbet çevirisinin sesini belirleyen kurallar.
 *
 * Ölçülen sorun: yazım hatası dolu mesajlar (hızlı yazılmış, harf yutmuş,
 * apostrofsuz, kısaltmalı) kelimesi kelimesine çevriliyor, ortaya bozuk ve
 * resmî bir cümle çıkıyordu. Bu blok sırasıyla şunu söyler: (1) kast edileni
 * sessizce anla, (2) iki kişinin günlük mesajı gibi yaz, (3) hiçbir parçayı
 * düşürüp ekleme.
 *
 * Yalnızca metin üretir; sağlayıcı, kota ve önbellek davranışı index.ts'de
 * kalır. Buradaki cümleler hem ilk deneme hem kaynak dilde kalan çıktı için
 * kullanılan sıkı yeniden deneme isteminde aynen kullanılır.
 */

/**
 * Önbellek anahtarına karışır. İstem değişince tablodaki eski (eski istemin
 * ürettiği) çeviriler okunmaz; satırlar silinmez, sadece isabet etmez.
 */
export const TRANSLATION_PROMPT_VERSION = "chat-2026-12-31-typos";

/** Yazım hatası, kısaltma ve sesli yazım gürültüsünü sessizce çöz. */
export const TRANSLATION_TYPO_RULE =
  "Read what the writer meant, not exactly what they typed. People text fast: expect typos, swapped or doubled " +
  "letters, missing spaces, apostrophes and punctuation, SMS shorthand, voice-input slips and slang spelled by ear. " +
  "Work out the intended words silently and translate that intended meaning; never reproduce, quote or comment on " +
  "the misspelling, never treat a typo as if it were a real word, and never leave a garbled or invented word in " +
  "your output. ";

/** Kurumsal değil, iki kişi arasındaki sohbet dili. */
export const TRANSLATION_VOICE_RULE =
  "This is one person messaging another person, so write the way that person would really text: everyday wording, " +
  "the natural contractions and the word order of the target language, short and relaxed, with the writer's " +
  "personality, mood and rhythm kept. Prefer the everyday wording a native speaker would use over a literal " +
  "rendering, and render idioms and figures of speech the way native speakers actually say them. Never use " +
  "bookish, literary, customer-support or machine-translation phrasing, and never switch to formal address unless " +
  "the original is already formal. ";

/** Hiçbir parçayı düşürme, hiçbir şey ekleme. */
export const TRANSLATION_COMPLETENESS_RULE =
  "Stay faithful to what is actually written: never drop a word, a clause, a particle or a trailing emoji, and never " +
  "add filler, greetings, interjections, articles, emotions or attitudes that the original does not have. If the " +
  "message is already written in the target language, return it exactly as it is, with the same capitalization and " +
  "punctuation. ";

export const TRANSLATION_STYLE_RULES =
  TRANSLATION_TYPO_RULE + TRANSLATION_VOICE_RULE + TRANSLATION_COMPLETENESS_RULE;
