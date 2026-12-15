/**
 * Word lists for Akshar Varsha, one per level. Each level adds one thing the
 * GIST display logic had to get right:
 *  1. letters with the inherent vowel and vowel signs that sit where they are typed;
 *  2. vowel signs drawn before the letter they follow (ि) and nasal dots;
 *  3. conjuncts, where a virama byte folds two consonants into one akshara;
 *  4. Roman words among the Devanagari, so the operator must switch scripts.
 */
export interface Word {
  text: string;
  gloss: string;
}

export const LEVELS: readonly (readonly Word[])[] = [
  [
    { text: 'घर', gloss: 'house' }, { text: 'कमल', gloss: 'lotus' }, { text: 'नमक', gloss: 'salt' },
    { text: 'जल', gloss: 'water' }, { text: 'फल', gloss: 'fruit' }, { text: 'नल', gloss: 'tap' },
    { text: 'बस', gloss: 'bus' }, { text: 'रथ', gloss: 'chariot' }, { text: 'तार', gloss: 'telegram' },
    { text: 'डाक', gloss: 'post' }, { text: 'रेल', gloss: 'train' }, { text: 'गाना', gloss: 'song' },
    { text: 'मेला', gloss: 'fair' }, { text: 'सूरज', gloss: 'sun' }, { text: 'मोर', gloss: 'peacock' },
  ],
  [
    { text: 'दिन', gloss: 'day' }, { text: 'किताब', gloss: 'book' }, { text: 'बिजली', gloss: 'electricity' },
    { text: 'पानी', gloss: 'water' }, { text: 'दीपक', gloss: 'lamp' }, { text: 'मोती', gloss: 'pearl' },
    { text: 'हिंदी', gloss: 'Hindi' }, { text: 'लिपि', gloss: 'script' }, { text: 'कुरसी', gloss: 'chair' },
    { text: 'गिनती', gloss: 'counting' }, { text: 'चिमनी', gloss: 'chimney' }, { text: 'सिनेमा', gloss: 'cinema' },
    { text: 'पंखा', gloss: 'fan' }, { text: 'रंग', gloss: 'colour' }, { text: 'गेंद', gloss: 'ball' },
  ],
  [
    { text: 'अक्षर', gloss: 'letter' }, { text: 'क्षमा', gloss: 'forgiveness' }, { text: 'विद्या', gloss: 'learning' },
    { text: 'प्रश्न', gloss: 'question' }, { text: 'पत्र', gloss: 'letter (post)' }, { text: 'मित्र', gloss: 'friend' },
    { text: 'ज्ञान', gloss: 'knowledge' }, { text: 'स्कूल', gloss: 'school' }, { text: 'यंत्र', gloss: 'machine' },
    { text: 'स्टेशन', gloss: 'station' }, { text: 'द्वार', gloss: 'door' }, { text: 'श्रम', gloss: 'labour' },
    { text: 'कंप्यूटर', gloss: 'computer' }, { text: 'राष्ट्र', gloss: 'nation' }, { text: 'चक्र', gloss: 'wheel' },
  ],
  [
    { text: 'GIST', gloss: 'roman' }, { text: 'ISCII', gloss: 'roman' }, { text: 'BANK', gloss: 'roman' },
    { text: 'RADIO', gloss: 'roman' }, { text: 'VIDEO', gloss: 'roman' }, { text: 'DELHI', gloss: 'roman' },
    { text: 'टिकट', gloss: 'ticket' }, { text: 'कार्ड', gloss: 'card' }, { text: 'प्रिंटर', gloss: 'printer' },
    { text: 'टेलीफ़ोन', gloss: 'telephone' }, { text: 'अख़बार', gloss: 'newspaper' }, { text: 'स्क्रीन', gloss: 'screen' },
  ],
];

/** True for a word typed in Roman mode. */
export const isRoman = (w: Word) => /^[A-Z -]+$/.test(w.text);
