import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, FlatList, Text, TouchableOpacity, View, useWindowDimensions,
  type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import type { GuideEvent } from '../../mobile/guide/guide-state';
import { sectionIcon, type SectionKind } from './section-icons';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

/**
 * The first-run welcome: up to three pages of icon, title and one sentence,
 * skippable at any time. Every app passes its own pages and labels; the last
 * page can end with a primary action (e.g. "Pick a few stocks") and a
 * secondary one ("Look around first").
 *
 *   <WelcomePager guide="welcome" pages={pages}
 *     labels={{ next: 'Next', skip: 'Skip', primary: 'Pick a few stocks', secondary: 'Look around first' }}
 *     footnote="Research information, not investment advice." onFinish={finish} />
 */

export interface WelcomePage {
  key: string;
  kind: SectionKind;
  title: string;
  body: string;
}

export interface WelcomePagerLabels {
  next: string;
  skip: string;
  primary: string;
  secondary?: string;
  /** Spoken position, e.g. "Page {value}". */
  page?: string;
}

export type WelcomeResult = 'primary' | 'secondary' | 'skipped';

export interface WelcomePagerProps {
  /** Guide id for analytics. */
  guide: string;
  pages: readonly WelcomePage[];
  labels: WelcomePagerLabels;
  footnote?: string;
  onFinish: (result: WelcomeResult) => void;
  onEvent?: (event: GuideEvent) => void;
  testID?: string;
}

const useStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  skipRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingTop: 8 },
  skip: { minHeight: 44, minWidth: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  skipText: { fontSize: scaleSize(15, r), fontWeight: '600', color: colors.textMuted },
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  iconWrap: {
    width: 88, height: 88, borderRadius: 44, marginBottom: 28, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.backgroundAlt,
  },
  title: { fontSize: scaleSize(26, r), lineHeight: scaleSize(32, r), fontWeight: '700', textAlign: 'center', color: colors.textHeading },
  body: { marginTop: 12, fontSize: scaleSize(16, r), lineHeight: scaleSize(24, r), textAlign: 'center', color: colors.text, maxWidth: 420 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 20 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotOn: { width: 22, backgroundColor: colors.accent },
  footer: { paddingHorizontal: 24, paddingBottom: 24, gap: 10 },
  primary: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  primaryText: { fontSize: scaleSize(17, r), fontWeight: '700', color: '#ffffff' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontSize: scaleSize(15, r), fontWeight: '600', color: colors.accent },
  footnote: { marginTop: 4, fontSize: scaleSize(12, r), textAlign: 'center', color: colors.textMuted },
}) as const);

function WelcomePagerImpl({ guide, pages, labels, footnote, onFinish, onEvent, testID = 'welcome' }: WelcomePagerProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const { width } = useWindowDimensions();
  const list = useRef<FlatList<WelcomePage>>(null);
  const [index, setIndex] = useState(0);
  const indexRef = useRef(0);
  const done = useRef(false);
  const last = index >= pages.length - 1;

  const enter = useCallback((next: number) => {
    indexRef.current = next;
    setIndex(next);
    onEvent?.({ type: 'guide_step', guide, step: next + 1 });
    const page = pages[next];
    if (page) AccessibilityInfo.announceForAccessibility?.(`${page.title}. ${page.body}`);
  }, [guide, onEvent, pages]);

  useEffect(() => {
    onEvent?.({ type: 'guide_started', guide, steps: pages.length });
    onEvent?.({ type: 'guide_step', guide, step: 1 });
    // started once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rotation / resize: keep the current page aligned to the new width.
  useEffect(() => {
    if (width > 0) list.current?.scrollToOffset({ offset: indexRef.current * width, animated: false });
  }, [width]);

  const go = useCallback(() => {
    // From the index we are on now, never from a stale render (double tap).
    const next = Math.min(pages.length - 1, indexRef.current + 1);
    if (next === indexRef.current) return;
    enter(next);
    list.current?.scrollToOffset({ offset: next * width, animated: true });
  }, [enter, pages.length, width]);

  const onScrollEnd = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const next = Math.max(0, Math.min(pages.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (next !== indexRef.current) enter(next);
  }, [enter, pages.length, width]);

  const finish = useCallback((result: WelcomeResult) => {
    if (done.current) return; // a double tap finishes once
    done.current = true;
    onEvent?.(result === 'skipped'
      ? { type: 'guide_skipped', guide, step: indexRef.current + 1 }
      : { type: 'guide_completed', guide, steps: pages.length, result });
    onFinish(result);
  }, [guide, onEvent, onFinish, pages.length]);

  return (
    <View style={s.root} testID={testID}>
      <View style={s.skipRow}>
        {!last ? (
          <TouchableOpacity style={s.skip} onPress={() => finish('skipped')} accessibilityRole="button" accessibilityLabel={labels.skip} testID={`${testID}-skip`}>
            <Text style={s.skipText}>{labels.skip}</Text>
          </TouchableOpacity>
        ) : <View style={s.skip} />}
      </View>
      <FlatList
        ref={list}
        data={pages as WelcomePage[]}
        keyExtractor={(p) => p.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScrollEnd}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        renderItem={({ item, index: i }) => (
          <View style={[s.page, { width }]} testID={`${testID}-page-${i + 1}`} accessibilityHint={labels.page?.replace('{value}', `${i + 1}/${pages.length}`)}>
            <View style={s.iconWrap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{theme.icon({ name: sectionIcon(item.kind), size: 40, color: theme.colors.accent })}</View>
            <Text style={s.title} accessibilityRole="header">{item.title}</Text>
            <Text style={s.body}>{item.body}</Text>
          </View>
        )}
      />
      <View style={s.dots} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {pages.map((p, i) => <View key={p.key} style={[s.dot, i === index && s.dotOn]} />)}
      </View>
      <View style={s.footer}>
        <TouchableOpacity
          style={s.primary}
          onPress={() => (indexRef.current >= pages.length - 1 ? finish('primary') : go())}
          accessibilityRole="button"
          accessibilityLabel={last ? labels.primary : labels.next}
          testID={`${testID}-primary`}
        >
          <Text style={s.primaryText}>{last ? labels.primary : labels.next}</Text>
        </TouchableOpacity>
        {last && labels.secondary ? (
          <TouchableOpacity style={s.secondary} onPress={() => finish('secondary')} accessibilityRole="button" accessibilityLabel={labels.secondary} testID={`${testID}-secondary`}>
            <Text style={s.secondaryText}>{labels.secondary}</Text>
          </TouchableOpacity>
        ) : null}
        {footnote ? <Text style={s.footnote}>{footnote}</Text> : null}
      </View>
    </View>
  );
}

/** The one first-run welcome for every DappGo app. */
export const WelcomePager = memo(WelcomePagerImpl);
