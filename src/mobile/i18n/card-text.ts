/**
 * Wording of the 2.1.0 cards. The kit holds no prose: a card asks for a
 * message key with its numbers, the app answers with a finished sentence.
 * Pure rules (picks, levels, valuation, conditions) return a `CardMessage`.
 */

export type CardParams = Readonly<Record<string, string | number>>;

/** The app's translator for card keys. Params arrive formatted (strings). */
export type CardText = (key: string, params?: Readonly<Record<string, string>>) => string;

export interface CardMessage {
  key: string;
  params?: CardParams;
}

/** Number and date formats of the app's locale and market. */
export interface CardFormat {
  /** A price with its currency: "$616.00". */
  price: (value: number) => string;
  /** Percentage points (4.1 = 4.1%). `signed` shows + and −. */
  percent: (value: number, signed: boolean) => string;
  /** A share or weight (30 = 30%). Default `percent` without a sign, for an app whose changes have fixed decimals. */
  share?: (value: number) => string;
  /** A plain number with at most `digits` decimals. */
  number: (value: number, digits: number) => string;
  /** 'YYYY-MM-DD' as a short date: "12/14". */
  date: (isoDay: string) => string;
}

const trim = (value: number, digits: number) => String(Number(value.toFixed(digits)));

/** Neutral formats for tests, previews and an app that has not passed its own. */
export const DEFAULT_CARD_FORMAT: CardFormat = {
  price: (value) => `$${value.toFixed(2)}`,
  percent: (value, signed) => {
    const size = trim(Math.abs(value), 1);
    return `${!signed || size === '0' ? '' : value > 0 ? '+' : '−'}${size}%`;
  },
  number: trim,
  date: (isoDay) => {
    const m = /^\d{4}-(\d{2})-(\d{2})/.exec(isoDay);
    return m ? `${Number(m[1])}/${Number(m[2])}` : isoDay;
  },
};

/** "2.0", "1.4": with the decimal sign of the app's own number format. */
function oneDecimal(value: number, format: CardFormat): string {
  const text = format.number(value, 1);
  return Number.isInteger(Math.round(value * 10) / 10) ? `${text}${format.number(0.5, 1).replace(/\d/g, '') || '.'}0` : text;
}

/**
 * A rule's message as text. Numbers are formatted by the name of the param:
 * `ratio` always one decimal ("2.0"), `pct` signed percent, `absPct` plain percent, `price` a price, `date` a
 * date; any other number has at most one decimal.
 */
export function messageText(message: CardMessage, text: CardText, format: CardFormat = DEFAULT_CARD_FORMAT): string {
  if (!message.params) return text(message.key);
  const params: Record<string, string> = {};
  for (const [name, value] of Object.entries(message.params)) {
    if (typeof value === 'string') params[name] = name === 'date' ? format.date(value) : value;
    else if (name === 'pct' || name === 'absPct') params[name] = format.percent(value, name === 'pct');
    else if (name === 'ratio') params[name] = oneDecimal(value, format);
    else if (name === 'price') params[name] = format.price(value);
    else params[name] = format.number(value, 1);
  }
  return text(message.key, params);
}

/** A translator over a plain dictionary with `{name}` slots; an unknown key comes back as itself. */
export function dictionaryText(dictionary: Readonly<Record<string, string>>): CardText {
  return (key, params) => (dictionary[key] ?? key).replace(/\{(\w+)\}/g, (slot, name: string) => params?.[name] ?? slot);
}

const CJK = /^[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af\uff00-\uff60]$/;
const JOINER = '\u2060';

/**
 * Keeps the last `keep` characters of a Chinese or Japanese sentence on one line, so a wrapped sentence never
 * ends with a single character alone. Invisible; other text comes back as it is.
 */
export function keepLineEnd(sentence: string, keep = 4): string {
  const chars = [...sentence];
  if (chars.length <= keep * 2) return sentence;
  const tail = chars.slice(-keep);
  return tail.every((c) => CJK.test(c)) ? chars.slice(0, -keep).join('') + tail.join(JOINER) : sentence;
}

/** Before the open, during the session, or a finished session. */
export type DataState = 'pre' | 'open' | 'closed';

export interface DataStamp {
  /** 'YYYY-MM-DD' of the session the card describes. */
  date: string;
  state: DataState;
}

export const DATA_STAMP_KEYS = ['data.pre', 'data.open', 'data.closed'] as const;

/** 「12/14 收盤」: every card says which session it describes. */
export function stampMessage(stamp: DataStamp): CardMessage {
  return { key: `data.${stamp.state}`, params: { date: stamp.date } };
}

/** The parts that exist, as one line: 「12/14 收盤 · 看趨勢、上漲範圍、波動」. */
export function joinLine(parts: readonly (string | null | undefined)[]): string {
  return parts.filter((p): p is string => p != null && p !== '').join(' · ');
}
