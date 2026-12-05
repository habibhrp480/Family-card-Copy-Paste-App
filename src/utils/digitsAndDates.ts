const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  'জানু': 1,
  'জানুয়ারি': 1,
  'জানুয়ারি': 1,
  feb: 2,
  february: 2,
  'ফেব্রু': 2,
  'ফেব্রুয়ারি': 2,
  'ফেব্রুয়ারি': 2,
  mar: 3,
  march: 3,
  'মার্চ': 3,
  apr: 4,
  april: 4,
  'এপ্রিল': 4,
  may: 5,
  'মে': 5,
  jun: 6,
  june: 6,
  'জুন': 6,
  jul: 7,
  july: 7,
  'জুলাই': 7,
  aug: 8,
  august: 8,
  'আগস্ট': 8,
  'আগষ্ট': 8,
  sep: 9,
  sept: 9,
  september: 9,
  'সেপ্টেম্বর': 9,
  oct: 10,
  october: 10,
  'অক্টোবর': 10,
  nov: 11,
  november: 11,
  'নভেম্বর': 11,
  dec: 12,
  december: 12,
  'ডিসেম্বর': 12,
};

export function bengaliToEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (char) => BN_TO_EN_DIGITS[char] ?? char);
}

export function extractEnglishDigits(input: string): string {
  return bengaliToEnglishDigits(input).replace(/\D/g, '');
}

export function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) {
    return false;
  }
  if (year < 1880 || year > 2100) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;

  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= daysInMonth[month - 1];
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export interface DateNormalizationResult {
  formatted: string;
  isValid: boolean;
  isAmbiguous: boolean;
  reason?: string;
}

export function normalizeDateToDDMMYYYY(rawInput: string): DateNormalizationResult {
  const cleaned = bengaliToEnglishDigits(rawInput)
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return { formatted: '', isValid: false, isAmbiguous: false, reason: 'তারিখ পাওয়া যায়নি' };
  }

  // 1. Named month format: "15 Aug 1972", "15-Aug-1972", "15 August 1972", "১৫ আগস্ট ১৯৭২"
  const dayMonthNameYear = cleaned.match(
    /\b(\d{1,2})[\s./-]+([A-Za-z\u0980-\u09FF]+)[\s./-]+(\d{4})\b/
  );
  if (dayMonthNameYear) {
    const day = Number.parseInt(dayMonthNameYear[1], 10);
    const monthToken = dayMonthNameYear[2].toLowerCase();
    const year = Number.parseInt(dayMonthNameYear[3], 10);
    const month = MONTH_MAP[monthToken];

    if (month && isValidCalendarDate(day, month, year)) {
      return {
        formatted: `${pad2(day)}/${pad2(month)}/${year}`,
        isValid: true,
        isAmbiguous: false,
      };
    }
    if (month) {
      return {
        formatted: '',
        isValid: false,
        isAmbiguous: false,
        reason: 'ক্যালেন্ডার অনুযায়ী তারিখটি বৈধ নয়',
      };
    }
  }

  // 2. Month-first named format: "Aug 15 1972"
  const monthNameDayYear = cleaned.match(
    /\b([A-Za-z\u0980-\u09FF]+)[\s./-]+(\d{1,2})[\s./-]+(\d{4})\b/
  );
  if (monthNameDayYear) {
    const monthToken = monthNameDayYear[1].toLowerCase();
    const day = Number.parseInt(monthNameDayYear[2], 10);
    const year = Number.parseInt(monthNameDayYear[3], 10);
    const month = MONTH_MAP[monthToken];
    if (month) {
      if (isValidCalendarDate(day, month, year)) {
        return {
          formatted: `${pad2(day)}/${pad2(month)}/${year}`,
          isValid: true,
          isAmbiguous: false,
        };
      }
      return {
        formatted: '',
        isValid: false,
        isAmbiguous: false,
        reason: 'ক্যালেন্ডার অনুযায়ী তারিখটি বৈধ নয়',
      };
    }
  }

  // 3. ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = cleaned.match(/\b(\d{4})[./-](\d{1,2})[./-](\d{1,2})\b/);
  if (isoMatch) {
    const year = Number.parseInt(isoMatch[1], 10);
    const month = Number.parseInt(isoMatch[2], 10);
    const day = Number.parseInt(isoMatch[3], 10);
    if (isValidCalendarDate(day, month, year)) {
      const ambiguous = day <= 12 && month <= 12 && day !== month;
      return {
        formatted: `${pad2(day)}/${pad2(month)}/${year}`,
        isValid: true,
        isAmbiguous: ambiguous,
        reason: ambiguous ? 'দিন ও মাস (DD/MM) সঠিক কি না যাচাই করুন' : undefined,
      };
    }
    return {
      formatted: '',
      isValid: false,
      isAmbiguous: false,
      reason: 'ক্যালেন্ডার অনুযায়ী তারিখটি বৈধ নয়',
    };
  }

  // 4. Numeric DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY, DD MM YYYY
  const numericMatch = cleaned.match(/\b(\d{1,2})[\s./-]+(\d{1,2})[\s./-]+(\d{2,4})\b/);
  if (numericMatch) {
    const first = Number.parseInt(numericMatch[1], 10);
    const second = Number.parseInt(numericMatch[2], 10);
    const yearRaw = numericMatch[3];

    if (yearRaw.length === 2) {
      return {
        formatted: '',
        isValid: false,
        isAmbiguous: true,
        reason: 'বছরের ২-অঙ্কের ফরম্যাট অস্পষ্ট — হাতে লিখে যাচাই করুন',
      };
    }

    const year = Number.parseInt(yearRaw, 10);

    // Unambiguous DD/MM/YYYY
    if (isValidCalendarDate(first, second, year)) {
      const ambiguous = first <= 12 && second <= 12 && first !== second;
      return {
        formatted: `${pad2(first)}/${pad2(second)}/${year}`,
        isValid: true,
        isAmbiguous: ambiguous,
        reason: ambiguous ? 'দিন ও মাস উভয়ই ১২ বা তার কম — DD/MM ক্রম যাচাই করুন' : undefined,
      };
    }

    // Check if MM/DD/YYYY was accidentally used (second > 12 && first <= 12)
    if (first <= 12 && second > 12 && isValidCalendarDate(second, first, year)) {
      return {
        formatted: `${pad2(second)}/${pad2(first)}/${year}`,
        isValid: true,
        isAmbiguous: true,
        reason: 'MM/DD ফরম্যাট থেকে রূপান্তরিত — সঠিক তারিখ যাচাই করুন',
      };
    }

    return {
      formatted: '',
      isValid: false,
      isAmbiguous: false,
      reason: 'তারিখটি বৈধ ক্যালেন্ডার তারিখ নয়',
    };
  }

  return {
    formatted: '',
    isValid: false,
    isAmbiguous: true,
    reason: 'তারিখের ফরম্যাট স্পষ্টভাবে চেনা যায়নি',
  };
}
