import React, { memo, useCallback, type ReactNode } from 'react';
import { Text, TouchableOpacity, View, type StyleProp, type ViewStyle } from 'react-native';
import { chipColors } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  /** Share the row equally (segmented rows); otherwise size to the label. */
  fill?: boolean;
  /** Icon name passed to the app's icon renderer. */
  icon?: string;
  /** Colour for an unselected icon, e.g. a verdict tint. */
  iconColor?: string;
  /** Trailing content such as a count or a clear "×". */
  trailing?: ReactNode;
  accessibilityRole?: 'button' | 'tab' | 'radio';
  accessibilityLabel?: string;
  accessibilityHint?: string;
  disabled?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const useChipStyles = createThemedStyles(({ colors, readingScale }) => {
  const on = chipColors(true, colors);
  const off = chipColors(false, colors);
  return {
    chip: {
      alignItems: 'center', justifyContent: 'center', minHeight: 44,
      paddingHorizontal: 16, paddingVertical: 11, borderRadius: 8, borderWidth: 1,
    },
    on: { backgroundColor: on.background, borderColor: on.border },
    off: { backgroundColor: off.background, borderColor: off.border },
    disabled: { opacity: 0.5 },
    fill: { flex: 1, paddingHorizontal: 8 },
    content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    label: { fontSize: scaleSize(14, readingScale), fontWeight: '600', flexShrink: 1 },
    labelOn: { color: on.label },
    labelOff: { color: off.label },
    fillLabel: { textAlign: 'center' },
    row: { flexDirection: 'row', gap: 8 },
    wrap: { flexWrap: 'wrap' },
    segmented: { marginBottom: 16 },
  } as const;
});

function ChipImpl({
  label,
  selected = false,
  onPress,
  fill = false,
  icon,
  iconColor,
  trailing,
  accessibilityRole = 'button',
  accessibilityLabel,
  accessibilityHint,
  disabled = false,
  testID,
  style,
}: ChipProps) {
  const theme = useUITheme();
  const s = useChipStyles(theme);
  const fg = selected ? chipColors(true, theme.colors).label : iconColor ?? theme.colors.textMuted;
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ selected, disabled }}
      testID={testID}
      style={[s.chip, selected ? s.on : s.off, fill && s.fill, disabled && s.disabled, style]}
    >
      <View style={s.content}>
        {icon != null ? theme.icon({ name: icon, size: 16, color: fg }) : null}
        <Text style={[s.label, selected ? s.labelOn : s.labelOff, fill && s.fillLabel]} numberOfLines={fill ? 2 : 1}>
          {label}
        </Text>
        {trailing}
      </View>
    </TouchableOpacity>
  );
}

/** The one filter / category / option button for every app. */
export const Chip = memo(ChipImpl);

/** Row of chips with the standard 8 pt gap; wraps by default. */
export function ChipRow({ children, wrap = true, style }: { children: ReactNode; wrap?: boolean; style?: StyleProp<ViewStyle> }) {
  const s = useChipStyles(useUITheme());
  return <View style={[s.row, wrap && s.wrap, style]}>{children}</View>;
}

export interface SegmentedControlProps {
  segments: string[];
  selectedIndex: number;
  onChange: (index: number) => void;
  style?: StyleProp<ViewStyle>;
}

const Segment = memo(function Segment({ label, index, selected, onChange }: { label: string; index: number; selected: boolean; onChange: (i: number) => void }) {
  const press = useCallback(() => onChange(index), [onChange, index]);
  return <Chip label={label} selected={selected} onPress={press} fill accessibilityRole="tab" />;
});

/** Equal-width chips; exactly one selected. */
export function SegmentedControl({ segments, selectedIndex, onChange, style }: SegmentedControlProps) {
  const s = useChipStyles(useUITheme());
  return (
    <View style={[s.row, s.segmented, style]} accessibilityRole="tablist">
      {segments.map((label, i) => (
        <Segment key={label} label={label} index={i} selected={i === selectedIndex} onChange={onChange} />
      ))}
    </View>
  );
}
