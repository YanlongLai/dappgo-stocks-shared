import React, {
  createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from 'react';
import { Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NotedModal } from './NotedModal';
import {
  isCompleteEntry, type ExplainEvent, type GlossaryEntry, type HintStore,
} from '../../mobile/guide/explain';
import { useGuideTour } from './GuideTour';
import { cardShadow, type ShadowPlatform } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

/**
 * Indicator explanations (ⓘ), behind the app's 「顯示指標說明」 switch.
 *
 *   <ExplainProvider enabled={showExplanations} lookup={(id) => glossary[id]} labels={…} hints={hintStore} onEvent={track}>
 *     <SectionHeader kind="market" title="市場狀態" info="regime" />
 *     <SectionHint id="dashboard.market" text="…" />
 *   </ExplainProvider>
 *
 * With the switch off, or outside a provider, no ⓘ and no hint renders and
 * the layout is exactly as without them.
 */

export interface ExplainLabels {
  /** 「是什麼」. */
  what: string;
  /** 「怎麼看」. */
  how: string;
  /** 「注意」. */
  note: string;
  /** Close button of the sheet. */
  close: string;
  /** ⓘ for screen readers, `{term}` filled: 「{term}說明」. */
  open: string;
  /** 「不再顯示」 on a SectionHint. */
  dismiss: string;
}

export interface ExplainProviderProps {
  /** The 「顯示指標說明」 setting. */
  enabled: boolean;
  /** Translated entry for a term id; undefined when there is none. Keep it stable (useCallback / useMemo) per language. */
  lookup: (term: string) => GlossaryEntry | undefined;
  labels: ExplainLabels;
  /** Dismissed SectionHint ids (`createHintStore(storage)`); without it hints show until dismissed this session. */
  hints?: HintStore;
  onEvent?: (event: ExplainEvent) => void;
  /**
   * False holds every SectionHint back (default true), e.g. until the app
   * knows the first-run tour is done, skipped or not due. Per screen, use
   * `SectionHint ready`.
   */
  hintsReady?: boolean;
  children: ReactNode;
}

interface ExplainContextValue {
  enabled: boolean;
  entry: (term: string) => GlossaryEntry | null;
  open: (term: string, title?: string, source?: string) => void;
  labels: ExplainLabels | null;
  hintVisible: (id: string) => boolean;
  dismissHint: (id: string) => void;
  hintsReady: boolean;
}

const OFF: ExplainContextValue = {
  enabled: false, entry: () => null, open: () => {}, labels: null, hintVisible: () => false, dismissHint: () => {}, hintsReady: false,
};
const ExplainContext = createContext<ExplainContextValue>(OFF);

/** The term's entry when explanations are on and it has all three lines; otherwise null. */
export function useExplainEntry(term: string | null | undefined): GlossaryEntry | null {
  const ctx = useContext(ExplainContext);
  return term != null && ctx.enabled ? ctx.entry(term) : null;
}

export function ExplainProvider({ enabled, lookup, labels, hints, onEvent, hintsReady = true, children }: ExplainProviderProps) {
  const [shown, setShown] = useState<{ term: string; title: string; entry: GlossaryEntry } | null>(null);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const [dismissed, setDismissed] = useState<ReadonlySet<string> | null>(hints ? null : new Set());
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!hints || !enabled) return;
    let alive = true;
    void hints.load().then((ids) => { if (alive) setDismissed((cur) => new Set([...ids, ...(cur ?? [])])); });
    return () => { alive = false; };
  }, [hints, enabled]);

  // Switching explanations off closes an open sheet.
  useEffect(() => { if (!enabled) setShown(null); }, [enabled]);

  // `lookup` is a dependency: a new one (another language) re-renders every ⓘ. Memoize it in the app.
  const entry = useCallback((term: string) => {
    const e = lookup(term);
    return isCompleteEntry(e) ? e : null;
  }, [lookup]);

  const open = useCallback((term: string, title?: string, source?: string) => {
    if (shownRef.current) return; // a double tap opens (and reports) once
    const e = entry(term);
    if (!e) return;
    const next = { term, title: e.term ?? title ?? '', entry: e };
    shownRef.current = next;
    setShown(next);
    onEventRef.current?.(source != null ? { type: 'explain_opened', term, source } : { type: 'explain_opened', term });
  }, [entry]);

  const close = useCallback(() => { shownRef.current = null; setShown(null); }, []);

  const hintVisible = useCallback((id: string) => dismissed != null && !dismissed.has(id), [dismissed]);
  const dismissHint = useCallback((id: string) => {
    setDismissed((cur) => {
      if (cur?.has(id)) return cur;
      return new Set([...(cur ?? []), id]);
    });
    void hints?.dismiss(id);
    onEventRef.current?.({ type: 'hint_dismissed', hint: id });
  }, [hints]);

  const value = useMemo<ExplainContextValue>(
    () => (enabled ? { enabled, entry, open, labels, hintVisible, dismissHint, hintsReady } : OFF),
    [enabled, entry, open, labels, hintVisible, dismissHint, hintsReady],
  );

  return (
    <ExplainContext.Provider value={value}>
      {children}
      {enabled && shown ? <ExplainSheet title={shown.title} entry={shown.entry} labels={labels} onClose={close} /> : null}
    </ExplainContext.Provider>
  );
}

const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : 'ios';

const useStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => ({
  info: { width: 24, height: 24, marginLeft: 4, alignItems: 'center', justifyContent: 'center' },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.4)' },
  sheet: {
    width: '100%', maxWidth: 420, padding: 20, borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceCard,
    ...cardShadow(isDark, platform),
  },
  sheetTitle: { fontSize: scaleSize(18, r), fontWeight: '700', marginBottom: 12, color: colors.textHeading },
  heading: { fontSize: scaleSize(12, r), fontWeight: '700', letterSpacing: 0.4, color: colors.textMuted, marginTop: 8 },
  body: { fontSize: scaleSize(15, r), lineHeight: scaleSize(22, r), color: colors.text, marginTop: 2 },
  closeBtn: { minHeight: 44, marginTop: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  closeText: { fontSize: scaleSize(15, r), fontWeight: '700', color: '#ffffff' },
  hint: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  hintText: { flex: 1, fontSize: scaleSize(13, r), lineHeight: scaleSize(19, r), color: colors.textMuted },
  hintDismiss: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  hintDismissText: { fontSize: scaleSize(13, r), fontWeight: '600', color: colors.accent },
}) as const);

/** The three-line explanation: 是什麼 / 怎麼看 / 注意. */
export const ExplainSheet = memo(function ExplainSheet({
  title, entry, labels, onClose,
}: { title: string; entry: GlossaryEntry; labels: ExplainLabels; onClose: () => void }) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const lines: Array<[string, string]> = [[labels.what, entry.what], [labels.how, entry.how], [labels.note, entry.note]];
  return (
    <NotedModal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={s.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={labels.close} testID="explain-backdrop" />
        <View style={s.sheet} accessibilityViewIsModal testID="explain-sheet">
          {title ? <Text style={s.sheetTitle} accessibilityRole="header">{title}</Text> : null}
          {lines.map(([heading, text]) => (
            <View key={heading} accessible accessibilityLabel={`${heading}: ${text}`}>
              <Text style={s.heading}>{heading}</Text>
              <Text style={s.body}>{text}</Text>
            </View>
          ))}
          <TouchableOpacity onPress={onClose} style={s.closeBtn} accessibilityRole="button" accessibilityLabel={labels.close} testID="explain-close">
            <Text style={s.closeText}>{labels.close}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </NotedModal>
  );
});

export interface InfoButtonProps {
  /** Glossary term id. */
  term: string;
  /** Sheet title / spoken name when the entry has no `term` (e.g. the section title). */
  title?: string;
  /** Where it was opened, for analytics (e.g. 'dashboard'). */
  source?: string;
  testID?: string;
}

/**
 * Small ⓘ next to a title (24 pt, 44 pt touch area). Renders nothing when
 * explanations are off or the term has no complete entry.
 */
export const InfoButton = memo(function InfoButton({ term, title, source, testID }: InfoButtonProps) {
  const ctx = useContext(ExplainContext);
  const theme = useUITheme();
  const s = useStyles(theme);
  const entry = ctx.enabled ? ctx.entry(term) : null;
  if (!entry || !ctx.labels) return null;
  const name = entry.term ?? title ?? '';
  return (
    <TouchableOpacity
      onPress={() => ctx.open(term, title, source)}
      activeOpacity={0.6}
      hitSlop={10}
      style={s.info}
      accessibilityRole="button"
      accessibilityLabel={ctx.labels.open.split('{term}').join(name)}
      testID={testID ?? `info-${term}`}
    >
      {theme.icon({ name: 'information-circle-outline', size: 17, color: theme.colors.textMuted })}
    </TouchableOpacity>
  );
});

export interface SectionHintProps {
  /** Stable id; 「不再顯示」 stores it. */
  id: string;
  text: string;
  /** The app's "first time here" condition (default true). */
  visible?: boolean;
  /**
   * False until this screen's tour is finished, skipped or not due (default
   * true). Hints never show while any tour is running.
   */
  ready?: boolean;
  testID?: string;
}

/**
 * One-line first-visit hint with 「不再顯示」. Renders nothing when
 * explanations are off, before the dismissed list is read, once dismissed,
 * while a guide tour runs, or before the screen says it is `ready` (and the
 * provider's `hintsReady`), so a hint never competes with the tour.
 */
export const SectionHint = memo(function SectionHint({ id, text, visible = true, ready = true, testID }: SectionHintProps) {
  const ctx = useContext(ExplainContext);
  const tourActive = useGuideTour().active;
  const theme = useUITheme();
  const s = useStyles(theme);
  if (!visible || !ready || tourActive || !ctx.enabled || !ctx.hintsReady || !ctx.labels || !ctx.hintVisible(id)) return null;
  return (
    <View style={s.hint} testID={testID ?? `hint-${id}`}>
      {theme.icon({ name: 'bulb-outline', size: 16, color: theme.colors.textMuted })}
      <Text style={s.hintText}>{text}</Text>
      <TouchableOpacity onPress={() => ctx.dismissHint(id)} style={s.hintDismiss} accessibilityRole="button" accessibilityLabel={ctx.labels.dismiss} testID={`${testID ?? `hint-${id}`}-dismiss`}>
        <Text style={s.hintDismissText}>{ctx.labels.dismiss}</Text>
      </TouchableOpacity>
    </View>
  );
});
