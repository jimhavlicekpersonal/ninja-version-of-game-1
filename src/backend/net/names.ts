/**
 * Player names (roadmap step 59, design in docs/backend/PVP_ROADMAP.md 5.2).
 * One unique name per player, used everywhere and typed to find them, after
 * the classic online-game precedent (Xbox gamertags, PSN ids, RuneScape):
 *
 * - 2–24 display units: Unicode letters, digits, emoji and name punctuation;
 *   starts with a letter; no separator at either end and no two in a row.
 * - The same name ignoring case, and with space, `_` and `-` interchangeable:
 *   `Silent Crane`, `silent_crane` and `SILENT-CRANE` are one name.
 *   Digits and letters stay different (`S1lent Crane` is another name).
 * - Reserved words are blocked, and so are their digit look-alikes
 *   (`adm1n`, `kag3mura`, `m0d`), so nobody poses as staff.
 *
 * Pure (shared by the game, for instant hints, and the server, which decides).
 */

import { NAME_MIN_WIDTH, NAME_MAX_WIDTH, NAME_ERROR_TEXT, checkName, nameWidth, sanitizeName } from '../../gameplay/sim/social/names';
import { foldLookalikes } from '../../gameplay/sim/social/contactFilter';

export const NAME_MIN = NAME_MIN_WIDTH;
export const NAME_MAX = NAME_MAX_WIDTH;
/** One free change per this many days (RuneScape-style). */
export const NAME_CHANGE_DAYS = 28;
/** A released name stays with its previous owner this long. */
export const NAME_HOLD_DAYS = 35;

/** Spaces trimmed and runs of spaces made one (what a player meant to type). */
export function tidyName(raw: unknown): string {
  return sanitizeName(raw, Number.POSITIVE_INFINITY);
}

/** Why a name breaks the shape rules, or null. Words and availability are the server's call. */
export function nameShapeProblem(name: string): string | null {
  if (nameWidth(name) > NAME_MAX) return `A name can have at most ${NAME_MAX} display units.`;
  const checked = checkName(name);
  if (checked.error) return NAME_ERROR_TEXT[checked.error];
  if (!/^\p{L}/u.test(name)) return 'A name starts with a letter.';
  if (/[ _-]$/.test(name)) return 'A name cannot end with a space, _ or -.';
  if (/[ _-]{2}/.test(name)) return 'Use one space, _ or - at a time.';
  if (checked.name !== name) return 'Use letters, digits and name punctuation without hidden characters.';
  return null;
}

/** The key that makes a name unique: lower case, every separator the same. */
export function nameKey(name: string): string {
  return tidyName(name).toLowerCase().normalize('NFC').replace(/[ _-]/g, '_');
}

/**
 * Beast Mode SEC-06 (security audit S5, open part): the skeleton two names may not share. A name written only in
 * scripts that imitate Latin letters (Latin, Cyrillic, Greek, Armenian, Georgian, Cherokee) is read through the
 * look-alike folds and digit folds ("Јоhn" in Cyrillic and "John" share one); any other name keeps its key as it
 * is, because the folds drop combining marks, and Indic vowel signs are marks.
 */
export function nameSkeleton(name: string): string {
  return skeletonOfKey(nameKey(name));
}

/** `nameSkeleton` from a stored name key. */
export function skeletonOfKey(key: string): string {
  return /^[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Armenian}\p{Script=Georgian}\p{Script=Cherokee}\p{M}\p{N}\p{Cf} _'.-]*$/u.test(key) ? lookalike(key) : key;
}

/** Digits read as the letters they imitate, separators removed (the reserved-word check and name skeletons). */
function lookalike(name: string): string {
  return foldLookalikes(name)
    .replace(/[ _-]/g, '')
    .replace(/0/g, 'o')
    .replace(/[1|]/g, 'i')
    .replace(/l/g, 'i')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/7/g, 't')
    .replace(/8/g, 'b')
    .replace(/9/g, 'g');
}

/**
 * Words only staff and the game itself may use, matched anywhere in a name, per shipped language. Release audit
 * 2026-12-06 SEC-06: every language in `locales/languages.json` has its own entry (a test holds this). The lists
 * beyond en, es, pt, ru, zh and ja/ko (security audit 2026-11-20, S5) are machine-written and await native review
 * (OWN-26). Each word is folded like a name (marks, case and look-alikes), so one spelling covers its accented forms,
 * and a Latin word already covers the languages that share it ("admin" in "Administrateur", "oficial" in "Oficiální").
 */
export const RESERVED_BY_LANGUAGE: Readonly<Record<string, readonly string[]>> = {
  // Exploit audit 2026-12-20 (EXP-15 / SOC-5): staff-sounding stems ("Moderation Team", "Game Master", "Helpdesk").
  // Separators are removed before the match, so a stem may span words. New names and renames only.
  en: ['admin', 'kagemura', 'moderator', 'support', 'official', 'staff', 'toadstool', 'moderat', 'gamemaster', 'develop', 'devteam', 'modteam', 'helpdesk', 'customercare', 'customerservice', 'communitymanag', 'securityteam', 'trustandsafety', 'trustsafety', 'gamepolice', 'banteam', 'teamkage', 'sysmessage', 'sysmsg'],
  es: ['moderador', 'soporte', 'oficial', 'administrador'],
  pt: ['suporte', 'oficial', 'moderador'],
  fr: ['moderateur', 'officiel', 'assistance'],
  de: ['offiziell', 'kundendienst'],
  ar: ['مشرف', 'مدير', 'الدعم', 'رسمي', 'كاجيمورا', 'أدمن'],
  'zh-Hans': ['管理员', '运营', '客服', '官方'],
  'zh-Hant': ['管理員', '運營', '客服', '官方'],
  ja: ['運営', 'カゲムラ', 'かげむら', '運営チーム', '管理者'],
  ko: ['관리자', '운영자', '운영팀', '카게무라'],
  id: ['dukungan', 'pengelola'],
  ru: ['админ', 'модератор', 'поддержк', 'администрац', 'кагемура'],
  hi: ['एडमिन', 'प्रशासक', 'मॉडरेटर', 'आधिकारिक', 'कागेमुरा'],
  tr: ['yonetici', 'destekekibi', 'resmihesap'],
  vi: ['quantrivien', 'chinhthuc', 'hotrokhachhang'],
  th: ['แอดมิน', 'ผู้ดูแลระบบ', 'ฝ่ายสนับสนุน', 'คาเงมูระ'],
  it: ['moderatore', 'ufficiale', 'assistenza'],
  pl: ['oficjaln', 'wsparcie'],
  uk: ['адмін', 'модератор', 'підтримк', 'офіційн', 'кагемура'],
  nl: ['officieel', 'beheerder'],
  ms: ['pentadbir', 'sokongan'],
  bn: ['অ্যাডমিন', 'মডারেটর', 'অফিসিয়াল', 'কাগেমুরা'],
  ur: ['ایڈمن', 'منتظم', 'سپورٹ', 'آفیشل', 'کاگیمورا'],
  sw: ['msimamizi', 'rasmi'],
  ha: ['maigudanarwa', 'maaikata'],
  yo: ['alabojuto', 'awonosise'],
  am: ['አስተዳዳሪ', 'አወያይ', 'ካጌሙራ'],
  zu: ['umlawuli', 'usekelo'],
  ig: ['onyenchikwa', 'ndinchikwa'],
  mr: ['एडमिन', 'प्रशासक', 'मॉडरेटर', 'अधिकृत', 'कागेमुरा'],
  te: ['అడ్మిన్', 'నిర్వాహకుడు', 'కగేమురా'],
  ta: ['அட்மின்', 'நிர்வாகி', 'ககேமுரா'],
  gu: ['એડમિન', 'સંચાલક', 'કાગેમુરા'],
  kn: ['ಅಡ್ಮಿನ್', 'ನಿರ್ವಾಹಕ', 'ಕಗೆಮುರಾ'],
  ml: ['അഡ്മിൻ', 'കഗെമുര'],
  pa: ['ਐਡਮਿਨ', 'ਪ੍ਰਬੰਧਕ', 'ਕਾਗੇਮੁਰਾ'],
  ro: ['suport', 'asistenta'],
  cs: ['podpora', 'spravce'],
  el: ['διαχειριστ', 'συντονιστ', 'υποστηριξ', 'επισημ', 'καγκεμουρα'],
  he: ['מנהל', 'תמיכה', 'רשמי', 'אדמין', 'קגמורה'],
  hu: ['hivatalos', 'tamogatas'],
  sv: ['officiell'],
  ca: ['suport', 'oficial'],
  hr: ['podrska', 'sluzben'],
  da: ['officiel'],
  fi: ['yllapitaja', 'virallinen'],
  nb: ['offisiell', 'kundestotte'],
  sk: ['podpora', 'spravca'],
  sl: ['podpora', 'uradni'],
  or: ['ଆଡମିନ', 'ପରିଚାଳକ', 'କାଗେମୁରା'],
};
/** Short words blocked only as a whole word of the name ("Mod Bob", not "Modest"). */
const RESERVED_WORDS = ['mod', 'mods', 'gm', 'gms', 'dev', 'devs', 'system', 'systems', 'sys', 'server', 'ruler', 'staf'];
/** EXP-15: dots, apostrophes and middle dots a name may carry between letters ("S.t.a.f.f", "G.M", "Mod.Team"). */
const NAME_DOTS = /[.'\u2019\u02BC\u00B7\u2027\u30FB]/g;

/**
 * The folded lists, made on first use: only the server checks reserved names, and a list built when the module loads
 * would keep every language's words in the game's first download (release audit 2026-12-06 SEC-06, STB-10 budget).
 */
let reserved: { anywhere: string[]; words: Set<string> } | null = null;
function reservedLists(): { anywhere: string[]; words: Set<string> } {
  reserved ??= {
    anywhere: [...new Set(Object.values(RESERVED_BY_LANGUAGE).flat())].map(lookalike),
    words: new Set(RESERVED_WORDS.map(lookalike)),
  };
  return reserved;
}

/** Is the name (or a digit look-alike of it) reserved? */
export function isReservedName(name: string): boolean {
  const { anywhere, words } = reservedLists();
  // EXP-15: dots and apostrophes are folded away for the anywhere match and split words for the word match (the
  // name skeleton, `lookalike`, is unchanged so stored skeletons stay valid).
  const whole = lookalike(name.replace(NAME_DOTS, ''));
  if (anywhere.some((w) => whole.includes(w))) return true;
  const parts = tidyName(name).split(/[ _-]+/);
  const dotted = tidyName(name).replace(NAME_DOTS, ' ').split(/[ _-]+/);
  // "G.M" is the word "gm" once its dots go; "Mod.Team" holds the word "mod".
  return [...parts, ...dotted, ...parts.map((p) => p.replace(NAME_DOTS, ''))].some((part) => part && words.has(lookalike(part)));
}

/** Who may find a player by typing their name. Friend codes always work. */
export type Findable = 'everyone' | 'friends_of_friends' | 'nobody';
export const FINDABLE: readonly Findable[] = ['everyone', 'friends_of_friends', 'nobody'];

/** Friend codes: "KAGE-" and 6 characters without look-alikes (no 0, O, 1, I, L). */
export const FRIEND_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** A typed or pasted friend code as stored ("kage 7q4m2k", "7Q4M-2K" → "KAGE-7Q4M2K"), or null. */
export function normalizeFriendCode(raw: unknown): string | null {
  let s = String(raw ?? '')
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '');
  if (s.startsWith('KAGE')) s = s.slice(4);
  if (s.length !== 6 || [...s].some((c) => !FRIEND_CODE_ALPHABET.includes(c))) return null;
  return `KAGE-${s}`;
}
