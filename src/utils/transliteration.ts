// Local deterministic Bengali-to-English phonetic transliteration for Bangladeshi names.
// Clearly marked as an unverified suggestion; never replaces printed official English spellings.

const WORD_OVERRIDES: Record<string, string> = {
  'মোঃ': 'Md.',
  'মো:': 'Md.',
  'মো.': 'Md.',
  'মোহাঃ': 'Moha.',
  'মোহাম্মদ': 'Mohammad',
  'মুহাম্মদ': 'Muhammad',
  'মোসাঃ': 'Mst.',
  'মোছাঃ': 'Mst.',
  'মোসাম্মৎ': 'Mst.',
  'মোছাম্মৎ': 'Mst.',
  'শেখ': 'Sheikh',
  'সৈয়দ': 'Syed',
  'সৈয়দ': 'Syed',
  'মীর': 'Mir',
  'খান': 'Khan',
  'চৌধুরী': 'Chowdhury',
  'বেগম': 'Begum',
  'খাতুন': 'Khatun',
  'আক্তার': 'Akter',
  'আখতার': 'Akhtar',
  'ইয়াসমিন': 'Yasmin',
  'ইয়াসমিন': 'Yasmin',
  'পারভীন': 'Parvin',
  'সুলতানা': 'Sultana',
  'রহমান': 'Rahman',
  'রহিম': 'Rahim',
  'করিম': 'Karim',
  'ইসলাম': 'Islam',
  'উদ্দিন': 'Uddin',
  'উদ্দীন': 'Uddin',
  'আহমেদ': 'Ahmed',
  'আহমদ': 'Ahmad',
  'হোসেন': 'Hossain',
  'হোসাইন': 'Hossain',
  'হাসান': 'Hasan',
  'হক': 'Haque',
  'আলী': 'Ali',
  'আলম': 'Alam',
  'সরকার': 'Sarker',
  'বিশ্বাস': 'Biswas',
  'মন্ডল': 'Mondal',
  'মণ্ডল': 'Mondal',
  'মজুমদার': 'Majumder',
  'তালুকদার': 'Talukder',
  'দাস': 'Das',
  'রায়': 'Roy',
  'রায়': 'Roy',
  'রানী': 'Rani',
  'রাণী': 'Rani',
  'মিয়া': 'Mia',
  'মিয়া': 'Mia',
  'মোল্লা': 'Molla',
  'ভুঁইয়া': 'Bhuiyan',
  'ভূঁইয়া': 'Bhuiyan',
  'পাটোয়ারী': 'Patwary',
  'পাটোয়ারী': 'Patwary',
  'কবির': 'Kabir',
  'ফারুক': 'Faruk',
  'জাহান': 'Jahan',
  'নূর': 'Noor',
  'নুর': 'Nur',
  'আমিন': 'Amin',
  'সিদ্দিকী': 'Siddiqui',
  'বশির': 'Bashir',
  'জামান': 'Zaman',
  'আব্দুল': 'Abdul',
  'আবদুল': 'Abdul',
  'আব্দুর': 'Abdur',
  'আবদুর': 'Abdur',
  'আবু': 'Abu',
  'কাজী': 'Kazi',
  'গাজী': 'Gazi',
  'মাহমুদ': 'Mahmud',
  'শহীদ': 'Shahid',
  'শহিদ': 'Shahid',
  'রশিদ': 'Rashid',
  'লতিফ': 'Latif',
  'হামিদ': 'Hamid',
  'মজিদ': 'Majid',
  'সালাম': 'Salam',
  'খলেক': 'Khalek',
  'খালেক': 'Khalek',
  'মান্নান': 'Mannan',
  'হান্নান': 'Hannan',
  'মোতালেব': 'Motaleb',
  'মতিউর': 'Matiur',
  'হাবিব': 'Habib',
  'হাবিবুর': 'Habibur',
  'সাইফুল': 'Saiful',
  'শফিকুল': 'Shafiqul',
  'রফিকুল': 'Rafiqul',
  'নজরুল': 'Nazrul',
  'আমিনুল': 'Aminul',
  'তৌহিদুল': 'Touhidul',
  'মমিনুল': 'Mominul',
  'জহিরুল': 'Zahirul',
  'জাহাঙ্গীর': 'Jahangir',
  'রেজাউল': 'Rezaul',
  'আনোয়ার': 'Anwar',
  'আনোয়ার': 'Anwar',
  'হালিমা': 'Halima',
  'ফাতেমা': 'Fatema',
  'আয়েশা': 'Ayesha',
  'আয়েশা': 'Ayesha',
  'মরিয়ম': 'Mariam',
  'মরিয়ম': 'Mariam',
  'রোকেয়া': 'Rokeya',
  'রোকেয়া': 'Rokeya',
  'সালমা': 'Salma',
  'নাসরিন': 'Nasrin',
  'শিরিন': 'Shirin',
  'তাসলিমা': 'Taslima',
  'রেহানা': 'Rehana',
  'মনোয়ারা': 'Monowara',
  'মনোয়ারা': 'Monowara',
  'রহিমা': 'Rahima',
  'কুলসুম': 'Kulsum',
  'শ্রী': 'Sri',
};

const INDEPENDENT_VOWELS: Record<string, string> = {
  'অ': 'a',
  'আ': 'a',
  'ই': 'i',
  'ঈ': 'i',
  'উ': 'u',
  'ঊ': 'u',
  'ঋ': 'ri',
  'এ': 'e',
  'ঐ': 'oi',
  'ও': 'o',
  'ঔ': 'ou',
};

const VOWEL_SIGNS: Record<string, string> = {
  'া': 'a',
  'ি': 'i',
  'ী': 'i',
  'ু': 'u',
  'ূ': 'u',
  'ৃ': 'ri',
  'ে': 'e',
  'ৈ': 'oi',
  'ো': 'o',
  'ৌ': 'ou',
};

const CONSONANTS: Record<string, string> = {
  'ক': 'k',
  'খ': 'kh',
  'গ': 'g',
  'ঘ': 'gh',
  'ঙ': 'ng',
  'চ': 'ch',
  'ছ': 'chh',
  'জ': 'j',
  'ঝ': 'jh',
  'ঞ': 'n',
  'ট': 't',
  'ঠ': 'th',
  'ড': 'd',
  'ঢ': 'dh',
  'ণ': 'n',
  'ত': 't',
  'থ': 'th',
  'দ': 'd',
  'ধ': 'dh',
  'ন': 'n',
  'প': 'p',
  'ফ': 'f',
  'ব': 'b',
  'ভ': 'bh',
  'ম': 'm',
  'য': 'j',
  'র': 'r',
  'ল': 'l',
  'শ': 'sh',
  'ষ': 'sh',
  'স': 's',
  'হ': 'h',
  'ড়': 'r',
  'ড়': 'r',
  'ঢ়': 'rh',
  'ঢ়': 'rh',
  'য়': 'y',
  'য়': 'y',
  'ৎ': 't',
};

const SPECIAL_CONJUNCTS: Record<string, string> = {
  'ক্ষ': 'ksh',
  'জ্ঞ': 'gg',
  'হ্ম': 'hm',
  'ঞ্চ': 'nch',
  'ঞ্জ': 'nj',
  'ঙ্ক': 'nk',
  'ঙ্গ': 'ng',
};

const HASANT = '্';

function capitalizeWord(word: string): string {
  if (!word) return '';
  if (word.endsWith('.') && word.length <= 5) {
    return word.charAt(0).toUpperCase() + word.slice(1);
  }
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
}

function transliterateWord(rawWord: string): string {
  const trimmed = rawWord.trim();
  if (!trimmed) return '';

  // Check exact dictionary match first
  if (WORD_OVERRIDES[trimmed]) {
    return WORD_OVERRIDES[trimmed];
  }

  // If word is already ASCII/English
  if (/^[A-Za-z.'-]+$/.test(trimmed)) {
    return trimmed;
  }

  const chars = Array.from(trimmed);
  let out = '';
  let i = 0;

  while (i < chars.length) {
    const ch = chars[i];

    // Check 3-char conjunct (C1 + hasant + C2)
    if (i + 2 < chars.length && chars[i + 1] === HASANT) {
      const triple = chars[i] + chars[i + 1] + chars[i + 2];
      if (SPECIAL_CONJUNCTS[triple]) {
        out += SPECIAL_CONJUNCTS[triple];
        i += 3;
        const next = chars[i];
        if (next && VOWEL_SIGNS[next]) {
          out += VOWEL_SIGNS[next];
          i += 1;
        } else if (next && CONSONANTS[next] && i < chars.length - 1) {
          out += 'a';
        }
        continue;
      }
    }

    if (INDEPENDENT_VOWELS[ch]) {
      out += INDEPENDENT_VOWELS[ch];
      i += 1;
      continue;
    }

    if (CONSONANTS[ch]) {
      const base = CONSONANTS[ch];
      const next = chars[i + 1];

      if (next === HASANT) {
        // Consonant cluster without inherent vowel
        // Special handling for য-ফলা (্য) and ব-ফলা (্ব)
        const afterHasant = chars[i + 2];
        if (afterHasant === 'য') {
          out += base + 'y';
          i += 3;
          if (chars[i] && VOWEL_SIGNS[chars[i]]) {
            out += VOWEL_SIGNS[chars[i]];
            i += 1;
          }
          continue;
        }
        out += base;
        i += 2;
        continue;
      }

      if (next && VOWEL_SIGNS[next]) {
        out += base + VOWEL_SIGNS[next];
        i += 2;
        continue;
      }

      // Inherent vowel 'a' only in initial/medial position when followed by another consonant (not final)
      const isLast = i === chars.length - 1;
      const nextIsModifier = next === 'ং' || next === 'ঃ' || next === 'ঁ';
      if (!isLast && !nextIsModifier && (CONSONANTS[next] || INDEPENDENT_VOWELS[next])) {
        out += base + (ch === 'অ' ? 'o' : 'a');
      } else {
        out += base;
      }
      i += 1;
      continue;
    }

    if (VOWEL_SIGNS[ch]) {
      out += VOWEL_SIGNS[ch];
      i += 1;
      continue;
    }

    if (ch === 'ং') {
      out += 'ng';
      i += 1;
      continue;
    }

    if (ch === 'ঃ') {
      out += 'h';
      i += 1;
      continue;
    }

    if (ch === 'ঁ' || ch === '।') {
      i += 1;
      continue;
    }

    if (/[A-Za-z0-9.'-]/.test(ch)) {
      out += ch;
    }
    i += 1;
  }

  return capitalizeWord(out);
}

export function transliterateBengaliName(bengaliText: string): string {
  const normalized = bengaliText.replace(/\s+/g, ' ').trim();
  if (!normalized) return '';

  const tokens = normalized.split(' ');
  const result = tokens.map(transliterateWord).filter(Boolean);
  return result.join(' ').trim();
}
