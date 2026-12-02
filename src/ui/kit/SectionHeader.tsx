import React, { memo, useCallback, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { cardShadow, eyebrowText, type ShadowPlatform } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

export interface SectionHeaderAction {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

/** An explanation shown from the (?) button next to the title. */
export interface SectionHeaderHelp {
  term: string;
  definition: string;
}

export interface SectionHeaderProps {
  title: string;
  /** Smaller trailing text inside the title line, e.g. an "Updated 2h ago". */
  titleSuffix?: string;
  titleSuffixColor?: string;
  /** Small caps line above the title; hidden when it repeats the title. */
  eyebrow?: string;
  subtitle?: string;
  /** "See all ›" style link on the right. */
  action?: SectionHeaderAction;
  /** Icon name passed to the app's icon renderer. */
  icon?: string;
  iconColor?: string;
  /** Hairline above the header. */
  rule?: boolean;
  help?: SectionHeaderHelp;
  testID?: string;
}

const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : 'ios';

const useHeaderStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => ({
  container: { marginBottom: 8 },
  rule: { height: StyleSheet.hairlineWidth, marginBottom: 8, backgroundColor: colors.border + '55' },
  eyebrow: { fontSize: scaleSize(11, r), fontWeight: '700', letterSpacing: 0.8, marginBottom: 3, color: colors.textMuted },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  leftGroup: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  icon: { marginRight: 6 },
  title: { fontSize: scaleSize(18, r), fontWeight: '700', letterSpacing: -0.3, flexShrink: 1, color: colors.textHeading },
  suffix: { fontSize: scaleSize(12, r), fontWeight: '500', color: colors.textMuted },
  helpBtn: { marginLeft: 4, padding: 8, alignItems: 'center', justifyContent: 'center' },
  subtitle: { fontSize: scaleSize(13, r), lineHeight: scaleSize(19, r), marginTop: 2, color: colors.textMuted },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 2 },
  actionLabel: { fontSize: scaleSize(15, r), fontWeight: '600', color: colors.accent },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.4)' },
  modalCard: {
    width: '100%', maxWidth: 420, padding: 24, borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceCard,
    ...cardShadow(isDark, platform),
  },
  modalTitle: { fontSize: scaleSize(20, r), fontWeight: '700', letterSpacing: -0.3, marginBottom: 12, color: colors.textHeading },
  modalBody: { fontSize: scaleSize(14, r), lineHeight: scaleSize(21, r), marginBottom: 24, color: colors.text },
  closeBtn: { minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  closeText: { fontSize: scaleSize(15, r), fontWeight: '700', color: '#ffffff' },
}));

function SectionHeaderImpl({
  title,
  titleSuffix,
  titleSuffixColor,
  eyebrow,
  subtitle,
  action,
  icon,
  iconColor,
  rule = false,
  help,
  testID,
}: SectionHeaderProps) {
  const theme = useUITheme();
  const s = useHeaderStyles(theme);
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);
  const eyebrowLine = eyebrowText(eyebrow, title);
  const close = theme.t('common.close');

  return (
    <View testID={testID} style={s.container}>
      {rule ? <View style={s.rule} /> : null}
      {eyebrowLine != null ? <Text style={s.eyebrow}>{eyebrowLine}</Text> : null}
      <View style={s.titleRow}>
        <View style={s.leftGroup}>
          {icon != null ? (
            <View style={s.icon}>{theme.icon({ name: icon, size: 18, color: iconColor ?? theme.colors.textMuted })}</View>
          ) : null}
          <Text style={s.title} accessibilityRole="header">
            {title}
            {titleSuffix != null ? (
              <Text style={[s.suffix, titleSuffixColor != null && { color: titleSuffixColor }]}>{titleSuffix}</Text>
            ) : null}
          </Text>
          {help != null ? (
            <TouchableOpacity
              onPress={openHelp}
              activeOpacity={0.6}
              hitSlop={12}
              style={s.helpBtn}
              accessibilityRole="button"
              accessibilityLabel={`${theme.t('common.showExplanation')}: ${help.term}`}
            >
              {theme.icon({ name: 'help-circle-outline', size: 16, color: theme.colors.textMuted })}
            </TouchableOpacity>
          ) : null}
        </View>
        {action != null ? (
          <TouchableOpacity
            onPress={action.onPress}
            activeOpacity={0.7}
            hitSlop={12}
            style={s.action}
            accessibilityRole="button"
            accessibilityLabel={action.accessibilityLabel ?? action.label}
            accessibilityHint={action.accessibilityHint}
          >
            <Text style={s.actionLabel}>{action.label}</Text>
            {theme.icon({ name: 'chevron-forward', size: 14, color: theme.colors.textMuted })}
          </TouchableOpacity>
        ) : null}
      </View>
      {subtitle != null ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      {help != null ? (
        <Modal visible={helpOpen} transparent animationType="fade" onRequestClose={closeHelp} statusBarTranslucent>
          <TouchableOpacity activeOpacity={1} onPress={closeHelp} style={s.backdrop} accessibilityRole="button" accessibilityLabel={close}>
            <TouchableOpacity activeOpacity={1} onPress={() => undefined} accessible={false}>
              <View style={s.modalCard} accessibilityViewIsModal testID="section-help-modal-card">
                <Text style={s.modalTitle} accessibilityRole="header">{help.term}</Text>
                <Text style={s.modalBody}>{help.definition}</Text>
                <TouchableOpacity onPress={closeHelp} activeOpacity={0.7} style={s.closeBtn} accessibilityRole="button" accessibilityLabel={close}>
                  <Text style={s.closeText}>{close}</Text>
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>
      ) : null}
    </View>
  );
}

/** Section title row with optional eyebrow, subtitle, help and "see all" link. */
export const SectionHeader = memo(SectionHeaderImpl);
