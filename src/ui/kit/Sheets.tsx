/** The two sheets that explain before something outside the app appears: the system prompt and an ad. */
import React, { memo, useSyncExternalStore, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { CardText } from '../../mobile/i18n/card-text';
import type { PushCard } from '../../mobile/notifications/push-card';
import type { PushPrompt } from '../../mobile/notifications/push-prompt';
import { BottomSheet, useAfterClose } from './BottomSheet';
import { CardButton, QuietButton, usePartStyles, wellColor } from './card-parts';
import { InfoCard } from './InfoCard';
import { iconTileColors } from './info-card-style';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useLargeText } from './useLargeText';

const useStyles = createThemedStyles((theme) => {
  const { colors, readingScale: r } = theme;
  return {
    tile: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: scaleSize(20, r), lineHeight: scaleSize(27, r), fontWeight: '700', color: colors.textHeading, marginTop: 12, marginBottom: 6 },
    facts: { marginTop: 12 },
    fact: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
    factBelow: { flexDirection: 'column', gap: 2 },
    factName: { flexShrink: 1, fontSize: scaleSize(13, r), color: colors.textHeading },
    factValue: { flexShrink: 1, fontSize: scaleSize(13, r), color: colors.textMuted },
    factEnd: { textAlign: 'right' },
    main: { marginTop: 14 },
    close: { width: 44, height: 44, margin: -8, alignItems: 'center', justifyContent: 'center' },
    second: { marginTop: 4 },
    example: { flexDirection: 'row', gap: 10, marginTop: 14, padding: 12, borderRadius: 16, backgroundColor: wellColor(theme) },
    appIcon: { width: 34, height: 34, borderRadius: 9, backgroundColor: colors.accent, overflow: 'hidden' },
    exampleTexts: { flex: 1, minWidth: 0, gap: 2 },
    exampleHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    exampleApp: { flexShrink: 1, fontSize: scaleSize(12, r), color: colors.textMuted },
    exampleTitle: { fontSize: scaleSize(14, r), fontWeight: '700', color: colors.textHeading },
    exampleBody: { fontSize: scaleSize(13, r), lineHeight: scaleSize(19, r), color: colors.text },
  } as const;
});

export interface SheetFact { label: string; value: string }

function SheetHead({ icon, title, body }: { icon: string; title: string; body: string }) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const tile = iconTileColors(theme.colors, theme.isDark, 1, true);
  return (
    <>
      <View style={[s.tile, { backgroundColor: tile.to, borderColor: tile.border ?? tile.to }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        {theme.icon({ name: icon, size: 19, color: tile.icon })}
      </View>
      <Text style={s.title} accessibilityRole="header">{title}</Text>
      <Text style={p.lead}>{body}</Text>
    </>
  );
}

function SheetFacts({ facts }: { facts: readonly SheetFact[] }) {
  const s = useStyles(useUITheme());
  const large = useLargeText();
  if (facts.length === 0) return null;
  return (
    <View style={s.facts}>
      {facts.map((f) => (
        <View key={f.label} style={[s.fact, large && s.factBelow]} accessible accessibilityLabel={`${f.label}, ${f.value}`}>
          <Text style={s.factName}>{f.label}</Text>
          <Text style={[s.factValue, !large && s.factEnd]}>{f.value}</Text>
        </View>
      ))}
    </View>
  );
}

// ── Reward ──────────────────────────────────────────────────────────────────

export interface RewardOfferContent {
  /** What unlocks, short: 「3 個原因 · 1 個風險 · 關鍵價位」. */
  unlocks: string;
  /** How long the ad is: 「約 15–30 秒」. */
  duration: string;
  /** Until when it stays open: 「今天整天」. Must be what the app really does. */
  until: string;
}

export const REWARD_SHEET_KEYS = [
  'reward.title', 'reward.body', 'reward.unlocks', 'reward.until', 'reward.watch', 'reward.subscribe', 'reward.cancel',
] as const;

export interface RewardSheetProps {
  visible: boolean;
  offer: RewardOfferContent;
  text: CardText;
  /** Closed without a choice. */
  onClose: () => void;
  /** Start the ad. Runs after the sheet is gone. */
  onWatch: () => void;
  /** Open the subscription page. Leave it out when purchases are off. */
  onSubscribe?: () => void;
  bottomInset?: number;
  testID?: string;
}

/** Before a rewarded ad: how long it takes, what it opens, until when, and the way without ads. */
export const RewardSheet = memo(function RewardSheet({ visible, offer, text, onClose, onWatch, onSubscribe, bottomInset, testID = 'reward-sheet' }: RewardSheetProps) {
  const s = useStyles(useUITheme());
  const { closeThen, onDismiss } = useAfterClose(visible, onClose);
  return (
    <BottomSheet visible={visible} onClose={onClose} onDismiss={onDismiss} closeLabel={text('reward.cancel')} bottomInset={bottomInset} testID={testID}>
      <SheetHead icon="lock-open-outline" title={text('reward.title')} body={text('reward.body', { duration: offer.duration, until: offer.until })} />
      <SheetFacts facts={[{ label: text('reward.unlocks'), value: offer.unlocks }, { label: text('reward.until'), value: offer.until }]} />
      <CardButton label={text('reward.watch')} icon="play-circle-outline" onPress={() => closeThen(onWatch)} style={s.main} testID={`${testID}-watch`} />
      {onSubscribe ? <QuietButton label={text('reward.subscribe')} onPress={() => closeThen(onSubscribe)} style={s.second} testID={`${testID}-subscribe`} /> : null}
    </BottomSheet>
  );
});

// ── Permission ──────────────────────────────────────────────────────────────

export interface NotificationExample { appName: string; title: string; body: string; /** The app's icon; default a plain tile in the accent colour. */ icon?: ReactNode }

/** What a notification would look like, as one screen-reader element. */
function Example({ example, text, testID }: { example: NotificationExample; text: CardText; testID: string }) {
  const s = useStyles(useUITheme());
  return (
    <View style={s.example} accessible accessibilityLabel={`${text('permission.example')}: ${example.appName}, ${example.title}, ${example.body}`} testID={testID}>
      <View style={s.appIcon}>{example.icon}</View>
      <View style={s.exampleTexts}>
        <View style={s.exampleHead}>
          <Text style={s.exampleApp}>{example.appName}</Text>
          <Text style={s.exampleApp}>{text('permission.now')}</Text>
        </View>
        <Text style={s.exampleTitle}>{example.title}</Text>
        <Text style={s.exampleBody}>{example.body}</Text>
      </View>
    </View>
  );
}

export const PERMISSION_SHEET_KEYS = ['permission.title', 'permission.body', 'permission.now', 'permission.example', 'permission.enable', 'permission.later'] as const;

export interface PermissionSheetProps {
  visible: boolean;
  example: NotificationExample;
  /** What is sent and how often: 「每日重點 / 開盤前 1 則」. Only kinds the app really sends. */
  facts?: readonly SheetFact[];
  text: CardText;
  /** Hide the sheet. Runs for every answer. */
  onClose: () => void;
  /** Yes. Runs after the sheet is gone; this is where the system asks. */
  onEnable: () => void;
  /** No: 「先不要」, the backdrop or the back button. */
  onLater?: () => void;
  bottomInset?: number;
  testID?: string;
}

/** Before the system's notification prompt: an example of what would arrive, and how often. */
export const PermissionSheet = memo(function PermissionSheet({ visible, example, facts = [], text, onClose, onEnable, onLater, bottomInset, testID = 'permission-sheet' }: PermissionSheetProps) {
  const s = useStyles(useUITheme());
  const { closeThen, onDismiss } = useAfterClose(visible, onClose);
  const later = () => { onLater?.(); onClose(); };
  return (
    <BottomSheet visible={visible} onClose={later} onDismiss={onDismiss} bottomInset={bottomInset} testID={testID}>
      <SheetHead icon="notifications-outline" title={text('permission.title')} body={text('permission.body')} />
      <Example example={example} text={text} testID={`${testID}-example`} />
      <SheetFacts facts={facts} />
      <CardButton label={text('permission.enable')} onPress={() => closeThen(onEnable)} style={s.main} testID={`${testID}-enable`} />
      <QuietButton label={text('permission.later')} onPress={later} style={s.second} testID={`${testID}-later`} />
    </BottomSheet>
  );
});

/**
 * Mount once at the app root with the prompt whose `ask` went into
 * `createPushOptIn`: the opt-in decides when to ask (at most twice, 7 days
 * apart) and its `onEnable` shows the system prompt.
 */
export function PermissionSheetHost({ prompt, ...sheet }: { prompt: PushPrompt } & Omit<PermissionSheetProps, 'visible' | 'onClose' | 'onEnable' | 'onLater'>) {
  const choice = useSyncExternalStore(prompt.subscribe, prompt.getSnapshot, prompt.getSnapshot);
  return (
    <PermissionSheet
      {...sheet}
      visible={choice != null}
      onClose={prompt.close}
      onEnable={() => { void choice?.onEnable(); }}
      onLater={choice?.onLater}
    />
  );
}

// ── Inline notification card ────────────────────────────────────────────────

export const NOTIFICATION_CARD_KEYS = ['permission.cardTitle', 'permission.body', 'permission.now', 'permission.example', 'permission.enable', 'permission.close'] as const;

export interface NotificationCardProps {
  /** `createPushCard` (mobile/notifications/push-card): it decides when the card shows. */
  card: Pick<PushCard, 'getSnapshot' | 'subscribe' | 'dismiss' | 'enable'>;
  example: NotificationExample;
  text: CardText;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** On the page after the first watchlist stock. Never a pop-up; ✕ closes it. Renders nothing when not due. */
export const NotificationCard = memo(function NotificationCard({ card, example, text, style, testID = 'notification-card' }: NotificationCardProps) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const p = usePartStyles(theme);
  const visible = useSyncExternalStore(card.subscribe, card.getSnapshot, card.getSnapshot);
  if (!visible) return null;
  return (
    <InfoCard
      icon="notifications-outline" title={text('permission.cardTitle')} rightIsIcon style={style} testID={testID}
      right={(
        <Pressable onPress={() => { void card.dismiss(); }} style={s.close} accessibilityRole="button" accessibilityLabel={text('permission.close')} testID={`${testID}-close`}>
          {theme.icon({ name: 'close', size: 18, color: theme.colors.textMuted })}
        </Pressable>
      )}
    >
      <Text style={p.lead}>{text('permission.body')}</Text>
      <Example example={example} text={text} testID={`${testID}-example`} />
      <CardButton label={text('permission.enable')} onPress={() => { void card.enable(); }} style={s.main} testID={`${testID}-enable`} />
    </InfoCard>
  );
});
