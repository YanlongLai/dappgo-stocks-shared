import React, { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { getFollowLinks, type FollowLink, type FollowVariant } from '../../mobile/links/follow-links';
import { switchOffTrack } from '../settings/Settings';
import { Card } from './Card';
import { SectionHeader } from './SectionHeader';
import { showDappGoModal } from './modal-store';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

/** Puts text on the clipboard (the app passes expo-clipboard's setStringAsync). */
export type CopyText = (text: string) => Promise<unknown>;

const useStyles = createThemedStyles(({ readingScale: r }) => ({
  idLine: { alignItems: 'center', marginTop: 16, marginBottom: 8, gap: 4, paddingHorizontal: 16 },
  idLineText: { fontSize: 11, textAlign: 'center', fontVariant: ['tabular-nums'] },
  idLineButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, minHeight: 24 },
  idLineButtonText: { fontSize: 11, fontWeight: '600' },
  idRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, minHeight: 44 },
  idRowTexts: { flex: 1, minWidth: 0, alignItems: 'center' },
  idRowCaption: { fontSize: 12, fontWeight: '600', letterSpacing: 0.4 },
  idRowValue: { fontVariant: ['tabular-nums'], fontSize: 12, marginTop: 2, textAlign: 'center' },
  followHeader: { marginTop: 12, marginLeft: 4 },
  followDivider: { height: 1, marginLeft: 32, marginVertical: 4 },
  followRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, minHeight: 44 },
  followLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  followLabel: { fontSize: scaleSize(14, r), fontWeight: '500' },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, minHeight: 44 },
  switchLabel: { flex: 1, fontSize: scaleSize(15, r) },
}));

/**
 * The analytics instance id at the very bottom of About, in small text with a
 * copy button, so internal test devices can be listed and excluded from the
 * metrics. Renders nothing until the id is known.
 */
export function AnalyticsIdLine({ loadId, copy }: { loadId: () => Promise<string | null>; copy: CopyText }) {
  const theme = useUITheme();
  const { colors, t, icon } = theme;
  const s = useStyles(theme);
  const [id, setId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(loadId).then((v) => { if (alive) setId(v); }, () => undefined);
    return () => { alive = false; if (timer.current) clearTimeout(timer.current); };
  }, [loadId]);
  if (!id) return null;

  const onCopy = async () => {
    try {
      await copy(id);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // The id stays visible and selectable.
    }
  };

  return (
    <View style={s.idLine} testID="about-analytics-id-row">
      <Text selectable style={[s.idLineText, { color: colors.textMuted }]} testID="about-analytics-id">
        {t('about.analyticsId').replace('{id}', id)}
      </Text>
      <TouchableOpacity
        onPress={onCopy}
        accessibilityRole="button"
        accessibilityLabel={t('about.analyticsIdCopy')}
        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        style={s.idLineButton}
        testID="about-analytics-id-copy"
      >
        {icon({ name: copied ? 'checkmark' : 'copy-outline', size: 13, color: colors.textMuted })}
        <Text style={[s.idLineButtonText, { color: colors.textMuted }]}>
          {copied ? t('about.analyticsIdCopied') : t('about.analyticsIdCopy')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

/** The purchases App User ID at the end of Settings, for support and purchase checks; tap to copy. */
export function AppUserIdRow({ loadId, copy }: { loadId: () => Promise<string | null>; copy: CopyText }) {
  const theme = useUITheme();
  const { colors, t, icon } = theme;
  const s = useStyles(theme);
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void Promise.resolve().then(loadId).then((next) => { if (alive) setId(next); }, () => { if (alive) setId(null); });
    return () => { alive = false; };
  }, [loadId]);

  const onCopy = async () => {
    if (!id) return;
    try {
      await copy(id);
      showDappGoModal({ title: t('settings.appUserIdCopiedTitle'), message: t('settings.appUserIdCopied'), tone: 'success' });
    } catch {
      // Copy is a convenience; the ID stays visible and selectable.
    }
  };

  const value = id === undefined ? '…' : id ?? t('settings.appUserIdUnavailable');
  return (
    <TouchableOpacity
      testID="settings-app-user-id"
      onPress={onCopy}
      disabled={!id}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${t('settings.appUserId')}: ${value}`}
      accessibilityHint={id ? t('settings.appUserIdCopyHint') : undefined}
      style={s.idRow}
    >
      <View style={s.idRowTexts}>
        <Text style={[s.idRowCaption, { color: colors.textMuted }]}>{t('settings.appUserId')}</Text>
        <Text selectable style={[s.idRowValue, { color: colors.textMuted }]} numberOfLines={2}>{value}</Text>
      </View>
      {id ? icon({ name: 'copy-outline', size: 16, color: colors.textMuted }) : null}
    </TouchableOpacity>
  );
}

/** "Follow DappGo" links (Threads, Instagram, …) in Settings. The app opens the link and logs the tap. */
export const FollowDappGoCard = memo(function FollowDappGoCard({ variant, onOpen }: { variant: FollowVariant; onOpen: (link: FollowLink) => void }) {
  const theme = useUITheme();
  const { colors, t, icon } = theme;
  const s = useStyles(theme);
  const links = getFollowLinks(variant);
  return (
    <View testID="follow-dappgo-section">
      <View style={s.followHeader}>
        <SectionHeader title={t('settings.follow')} icon="heart-outline" />
      </View>
      <Card>
        {links.map((link, idx) => (
          <View key={link.network}>
            {idx > 0 ? <View style={[s.followDivider, { backgroundColor: colors.border }]} /> : null}
            <TouchableOpacity
              onPress={() => onOpen(link)}
              activeOpacity={0.7}
              accessibilityRole="link"
              accessibilityLabel={t('settings.followA11y').replace('{network}', link.label)}
              style={s.followRow}
              testID={`follow-${link.network}`}
            >
              <View style={s.followLeft}>
                {icon({ name: link.icon, size: 16, color: colors.accent })}
                <Text style={[s.followLabel, { color: colors.textMuted }]}>{link.label}</Text>
              </View>
              {icon({ name: 'open-outline', size: 16, color: colors.textMuted })}
            </TouchableOpacity>
          </View>
        ))}
      </Card>
    </View>
  );
});

/** A labelled switch row (push-notification settings). */
export const SwitchRow = memo(function SwitchRow({ label, value, disabled = false, onToggle, testID }: {
  label: string; value: boolean; disabled?: boolean; onToggle: () => void; testID?: string;
}) {
  const theme = useUITheme();
  const { colors } = theme;
  const s = useStyles(theme);
  return (
    <View style={s.switchRow} testID={testID}>
      <Text style={[s.switchLabel, { color: disabled ? colors.textMuted : colors.textHeading }]}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onToggle}
        disabled={disabled}
        trackColor={{ false: switchOffTrack(colors.textMuted), true: /^#[0-9a-f]{6}$/i.test(colors.accent) ? `${colors.accent}80` : colors.accent }}
        ios_backgroundColor={switchOffTrack(colors.textMuted)}
        thumbColor={value && !disabled ? colors.accent : colors.border}
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
      />
    </View>
  );
});
