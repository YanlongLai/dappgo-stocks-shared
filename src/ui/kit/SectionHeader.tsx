import React, { memo, useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { NotedModal } from './NotedModal';
import { InfoButton, useExplainEntry } from './Explain';
import { sectionIcon, type SectionKind } from './section-icons';
import { cardShadow, eyebrowText, SECTION_HEADER_GAP, type ShadowPlatform } from './styles';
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

/** A section that folds: the whole title row toggles it. */
export interface SectionHeaderCollapse {
  collapsed: boolean;
  onToggle: () => void;
}

interface SectionHeaderBase {
  title: string;
  /** Smaller trailing text inside the title line, e.g. an "Updated 2h ago". */
  titleSuffix?: string;
  titleSuffixColor?: string;
  /** Small caps line above the title; hidden when it repeats the title. */
  eyebrow?: string;
  subtitle?: string;
  /** "See all ›" style link on the right. */
  action?: SectionHeaderAction;
  /**
   * Small elements on the right of the title row, before `action`, e.g. a
   * 「1/3」 count and a ✕ button (DailyStepsCard). Keep them 44 pt touch
   * targets with their own accessibility labels.
   */
  trailing?: React.ReactNode;
  iconColor?: string;
  /** Hairline above the header. */
  rule?: boolean;
  help?: SectionHeaderHelp;
  /**
   * Glossary term id: shows the ⓘ (three-line explanation) when an
   * ExplainProvider is enabled and has the term. Absent or off: nothing
   * renders and the row is unchanged. When it shows, it replaces `help`.
   */
  info?: string;
  /** Analytics source for the ⓘ (e.g. 'dashboard'). */
  infoSource?: string;
  /** Makes the title row a toggle with a chevron; the app keeps the state. */
  collapse?: SectionHeaderCollapse;
  testID?: string;
}

/**
 * Every section shows an icon and a title (DappGo rule, 2.0.7). Name the
 * section's `kind` (icon from SECTION_ICONS, the same in every app); pass a
 * raw `icon` only for a one-off the table does not cover.
 */
export type SectionHeaderIcon = { kind: SectionKind; icon?: never } | { icon: string; kind?: never };
export type SectionHeaderProps = SectionHeaderBase & SectionHeaderIcon;
/** For app wrappers: the props without the icon choice, e.g. `Omit<SectionHeaderBaseProps, 'help'> & SectionHeaderIcon`. */
export type SectionHeaderBaseProps = SectionHeaderBase;

const platform: ShadowPlatform = Platform.OS === 'android' ? 'android' : 'ios';

const useHeaderStyles = createThemedStyles(({ colors, isDark, readingScale: r }) => ({
  container: { marginBottom: SECTION_HEADER_GAP },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rule: { height: StyleSheet.hairlineWidth, marginBottom: 8, backgroundColor: colors.border + '55' },
  eyebrow: { fontSize: scaleSize(11, r), fontWeight: '700', letterSpacing: 0.8, marginBottom: 3, color: colors.textMuted },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  leftGroup: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  icon: { marginRight: 6 },
  titleToggle: { flexDirection: 'row', alignItems: 'center', flexShrink: 1, minHeight: 44 },
  title: { fontSize: scaleSize(18, r), fontWeight: '700', letterSpacing: -0.3, flexShrink: 1, color: colors.textHeading },
  suffix: { fontSize: scaleSize(12, r), fontWeight: '500', color: colors.textMuted },
  helpBtn: { marginLeft: 4, padding: 8, alignItems: 'center', justifyContent: 'center' },
  chevron: { width: 32, height: 32, marginLeft: 8, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.backgroundAlt, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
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
  trailing,
  kind,
  icon: iconName,
  iconColor,
  rule = false,
  help,
  info,
  infoSource,
  collapse,
  testID,
}: SectionHeaderProps) {
  const explained = useExplainEntry(info) != null;
  const icon = kind != null ? sectionIcon(kind) : iconName;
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
          <TitleToggle collapse={collapse} label={titleSuffix != null ? `${title} ${titleSuffix}` : title} style={s.titleToggle}>
            {icon != null ? (
              <View style={s.icon}>{theme.icon({ name: icon, size: 18, color: iconColor ?? theme.colors.textMuted })}</View>
            ) : null}
            <Text style={s.title} accessibilityRole="header">
              {title}
              {titleSuffix != null ? (
                <Text style={[s.suffix, titleSuffixColor != null && { color: titleSuffixColor }]}>{titleSuffix}</Text>
              ) : null}
            </Text>
          </TitleToggle>
          {explained && info != null ? (
            <InfoButton term={info} title={title} source={infoSource} testID={testID ? `${testID}-info` : undefined} />
          ) : null}
          {help != null && !explained ? (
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
        {trailing != null ? <View style={s.trailing}>{trailing}</View> : null}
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
        {collapse != null ? (
          // Same toggle as the title, a bigger target; screen readers use the title.
          <TouchableOpacity
            onPress={collapse.onToggle}
            activeOpacity={0.7}
            style={s.chevron}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            testID={testID ? `${testID}-chevron` : undefined}
          >
            {theme.icon({ name: collapse.collapsed ? 'chevron-down' : 'chevron-up', size: 18, color: theme.colors.textHeading })}
          </TouchableOpacity>
        ) : null}
      </View>
      {subtitle != null ? <Text style={s.subtitle}>{subtitle}</Text> : null}
      {help != null && !explained ? (
        <NotedModal visible={helpOpen} transparent animationType="fade" onRequestClose={closeHelp} statusBarTranslucent>
          <View style={s.backdrop}>
            <Pressable style={StyleSheet.absoluteFill} onPress={closeHelp} accessibilityRole="button" accessibilityLabel={close} />
            <View style={s.modalCard} accessibilityViewIsModal testID="section-help-modal-card">
              <Text style={s.modalTitle} accessibilityRole="header">{help.term}</Text>
              <Text style={s.modalBody}>{help.definition}</Text>
              <TouchableOpacity onPress={closeHelp} activeOpacity={0.7} style={s.closeBtn} accessibilityRole="button" accessibilityLabel={close}>
                <Text style={s.closeText}>{close}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </NotedModal>
      ) : null}
    </View>
  );
}

function TitleToggle({
  collapse, label, style, children,
}: { collapse?: SectionHeaderCollapse; label: string; style: object; children: React.ReactNode }) {
  if (collapse == null) return <>{children}</>;
  return (
    <TouchableOpacity
      onPress={collapse.onToggle}
      activeOpacity={0.7}
      style={style}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: !collapse.collapsed }}
    >
      {children}
    </TouchableOpacity>
  );
}

/** Section title row: icon and title, with optional eyebrow, subtitle, help, "see all" link or fold. */
export const SectionHeader = memo(SectionHeaderImpl);
