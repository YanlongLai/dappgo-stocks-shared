import React, { Children, Fragment, isValidElement, memo, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { switchOffTrack } from '../settings/Settings';
import { infoCardShadow } from './info-card-style';
import { SECTION_GAP, type ShadowPlatform } from './styles';
import { TapRow, rowLabel, useRowStyles } from './TapRow';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : Platform.OS === 'ios' ? 'ios' : 'web';
const INSET = 14;
const RADIUS = 16;
/** On-track of a switch: a calm green, apart from the rise / fall colours and the accent. */
const SWITCH_ON = '#1f9d6b';

const useStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => ({
  outer: { marginBottom: SECTION_GAP },
  title: { fontSize: scaleSize(13, r), fontWeight: '600', color: colors.textMuted, marginBottom: 8, marginHorizontal: INSET },
  list: {
    borderRadius: RADIUS, borderWidth: 1, backgroundColor: colors.card,
    borderColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(20,24,60,0.05)', ...infoCardShadow(isDark, platform),
  },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: INSET, backgroundColor: colors.border },
  footer: { fontSize: scaleSize(12, r), lineHeight: scaleSize(17, r), color: colors.textMuted, marginTop: 8, marginHorizontal: INSET },
  switchRow: { paddingHorizontal: INSET },
  pressed: { opacity: 0.6 },
}) as const);

export interface SettingsGroupProps {
  title?: string;
  /** Small print under the card. */
  footer?: string;
  /** SettingsRow elements; empty slots are skipped, and a group without rows renders nothing. */
  children?: ReactNode;
  testID?: string;
}

/** A titled card of settings rows with hairlines between them. */
export const SettingsGroup = memo(function SettingsGroup({ title, footer, children, testID }: SettingsGroupProps) {
  const s = useStyles(useUITheme());
  const rows = Children.toArray(children);
  if (rows.length === 0) return null;
  return (
    <View style={s.outer} testID={testID}>
      {title ? <Text style={s.title} accessibilityRole="header">{title}</Text> : null}
      <View style={s.list}>
        {rows.map((row, i) => (
          <Fragment key={isValidElement(row) && row.key != null ? row.key : i}>
            {i > 0 ? <View style={s.divider} /> : null}
            {row}
          </Fragment>
        ))}
      </View>
      {footer ? <Text style={s.footer}>{footer}</Text> : null}
    </View>
  );
});

interface SettingsRowBase {
  title: string;
  subtitle?: string | null;
  /** Greyed and not pressable; still read out, as unavailable. */
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}

export type SettingsRowProps = SettingsRowBase & (
  /** Opens something; `value` is the current choice. Without `onPress` it only shows the value. */
  | { kind?: 'link'; value?: string | null; onPress?: () => void }
  /** The whole row toggles. */
  | { kind: 'switch'; value: boolean; onValueChange: (next: boolean) => void }
  /** e.g. 「刪除我的資料」: red, no chevron. */
  | { kind: 'destructive'; onPress: () => void }
);

function SwitchSettingsRow({ title, subtitle, disabled = false, accessibilityHint, testID, value, onValueChange }: SettingsRowBase & { value: boolean; onValueChange: (next: boolean) => void }) {
  const theme = useUITheme();
  const s = useStyles(theme);
  const row = useRowStyles(theme);
  const { colors } = theme;
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={rowLabel([title, subtitle])}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ checked: value, disabled }}
      style={({ pressed }) => [row.row, s.switchRow, pressed && s.pressed]}
      testID={testID}
    >
      <View style={row.texts}>
        <Text style={[row.title, disabled && { color: colors.textMuted }]}>{title}</Text>
        {subtitle ? <Text style={row.subtitle}>{subtitle}</Text> : null}
      </View>
      {/* Drawing only: the row is the control, so there is one target and one spoken element. */}
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
        <Switch
          value={value}
          disabled={disabled}
          trackColor={{ false: switchOffTrack(colors.textMuted), true: SWITCH_ON }}
          ios_backgroundColor={switchOffTrack(colors.textMuted)}
          thumbColor="#ffffff"
          {...(Platform.OS === 'web' ? { activeThumbColor: '#ffffff' } : null)}
        />
      </View>
    </Pressable>
  );
}

function SettingsRowImpl(props: SettingsRowProps) {
  if (props.kind === 'switch') return <SwitchSettingsRow {...props} />;
  const { title, subtitle, disabled, accessibilityHint, testID, onPress } = props;
  const link = props.kind !== 'destructive';
  return (
    <TapRow
      title={title}
      subtitle={subtitle}
      value={link ? props.value : undefined}
      valueTone="muted"
      onPress={onPress}
      disabled={disabled}
      tone={link ? 'default' : 'destructive'}
      inset={INSET}
      accessibilityHint={accessibilityHint}
      testID={testID}
    />
  );
}

export const SettingsRow = memo(SettingsRowImpl);
