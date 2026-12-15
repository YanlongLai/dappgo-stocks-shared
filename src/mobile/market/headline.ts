/** A card's headline: one sentence with an emphasised word and, optionally, an underlined word. Pure. */

export type HeadlineTone = 'up' | 'down' | 'neutral' | 'low' | 'mid' | 'high';

export interface HeadlinePart {
  text: string;
  /** The emphasised word. up / down: the app's price colours. low / mid / high: the valuation zones. */
  tone?: HeadlineTone;
  /** The underlined word. */
  link?: boolean;
}

export type HeadlineSlot = HeadlinePart;

/**
 * Fills a translated sentence, so each language keeps its own word order:
 * `headlineParts('大盤{word}，但{link}短線過熱', { word: { text: '偏多', tone: 'up' }, link: { text: '科技股', link: true } })`.
 * A slot without a value is dropped.
 */
export function headlineParts(template: string, slots: Readonly<Record<string, HeadlineSlot | undefined>>): HeadlinePart[] {
  const out: HeadlinePart[] = [];
  for (const piece of template.split(/(\{\w+\})/)) {
    if (piece === '') continue;
    const name = /^\{(\w+)\}$/.exec(piece)?.[1];
    if (name == null) out.push({ text: piece });
    else if (slots[name]?.text) out.push({ ...slots[name]! });
  }
  return out;
}

export function headlineText(headline: string | readonly HeadlinePart[]): string {
  return typeof headline === 'string' ? headline : headline.map((p) => p.text).join('');
}
