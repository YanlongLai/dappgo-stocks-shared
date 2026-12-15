import React, { useCallback, useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { NotedModal } from './NotedModal';
import { Chip } from './Chip';
import { scaleSize } from './styles';
import { useUITheme } from './theme';

/**
 * "Tell me when it goes above / below X" form, shared by every app: a stock price (US, TW, Options),
 * a contract's credit, any watched number. A view only: the app supplies the wording, validates the
 * number and saves the alert in `onSubmit`. It never asks for notification permission.
 */
export type ThresholdAlertDraft = { direction: 'above' | 'below'; thresholdText: string; note: string };

export interface ThresholdAlertSheetLabels {
  title: string;
  condition: string;
  above: string;
  below: string;
  threshold: string;
  thresholdPlaceholder: string;
  thresholdA11y: string;
  /** Leave out to hide the note field. */
  note?: string;
  notePlaceholder?: string;
  noteA11y?: string;
  cancel: string;
  confirm: string;
  confirmA11y?: string;
}

export interface ThresholdAlertSheetProps {
  visible: boolean;
  labels: ThresholdAlertSheetLabels;
  /** Prefilled number, e.g. the current price. */
  initialThreshold?: number | null;
  /** Centered card instead of a bottom sheet. */
  tablet?: boolean;
  onClose: () => void;
  /** Return false to keep the sheet open (invalid number, limit reached). */
  onSubmit: (draft: ThresholdAlertDraft) => boolean | void;
  /** Safe area under the sheet (home indicator, Android's system buttons). */
  bottomInset?: number;
  testID?: string;
}

/** Android reports the closed keyboard as still as high as the system buttons, so there the sheet only makes room while one is open. */
function useKeyboardRoom(): boolean {
  const [open, setOpen] = useState(Platform.OS === 'ios');
  useEffect(() => {
    if (Platform.OS === 'ios') return undefined;
    const shown = Keyboard.addListener('keyboardDidShow', () => setOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setOpen(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);
  return open;
}

export function ThresholdAlertSheet({ visible, labels, initialThreshold, tablet = false, onClose, onSubmit, bottomInset = 0, testID = 'threshold-alert-sheet' }: ThresholdAlertSheetProps) {
  const { colors, readingScale: r } = useUITheme();
  const initial = initialThreshold != null && Number.isFinite(initialThreshold) && initialThreshold > 0 ? String(initialThreshold) : '';
  const [direction, setDirection] = useState<'above' | 'below'>('above');
  const [thresholdText, setThresholdText] = useState(initial);
  const [note, setNote] = useState('');

  const reset = useCallback(() => { setDirection('above'); setThresholdText(initial); setNote(''); }, [initial]);
  const close = useCallback(() => { reset(); onClose(); }, [reset, onClose]);
  const confirm = useCallback(() => {
    if (onSubmit({ direction, thresholdText, note: note.trim() }) === false) return;
    reset();
    onClose();
  }, [direction, thresholdText, note, onSubmit, reset, onClose]);

  const label = { fontSize: scaleSize(12, r), fontWeight: '600' as const, letterSpacing: 0.4, color: colors.textMuted, marginTop: 8 };
  const input = [styles.input, { fontSize: scaleSize(16, r), color: colors.textHeading, borderColor: colors.border, backgroundColor: colors.background }];

  const makeRoom = useKeyboardRoom();
  return (
    <NotedModal visible={visible} transparent animationType="slide" onRequestClose={close}>
      {/* Android too: edge to edge, the keyboard no longer makes the window smaller and covered the price field. */}
      <KeyboardAvoidingView style={[styles.overlay, tablet && styles.overlayTablet]} behavior="padding" enabled={makeRoom}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={close} accessibilityLabel={labels.cancel} />
        <View testID={testID} style={[styles.sheet, tablet && styles.sheetTablet, { backgroundColor: colors.backgroundAlt, borderColor: colors.border, paddingBottom: 24 + (tablet ? 0 : bottomInset) }]}>
          <Text accessibilityRole="header" style={{ fontSize: scaleSize(18, r), fontWeight: '700', color: colors.textHeading, marginBottom: 8 }}>{labels.title}</Text>

          <Text style={label}>{labels.condition}</Text>
          <View style={styles.dirRow}>
            {(['above', 'below'] as const).map((dir) => (
              <Chip key={dir} label={dir === 'above' ? labels.above : labels.below} selected={direction === dir}
                onPress={() => setDirection(dir)} accessibilityRole="button" />
            ))}
          </View>

          <Text style={label}>{labels.threshold}</Text>
          <TextInput testID={`${testID}-threshold`} style={input} keyboardType="decimal-pad" placeholder={labels.thresholdPlaceholder}
            placeholderTextColor={colors.textMuted} value={thresholdText} onChangeText={setThresholdText} accessibilityLabel={labels.thresholdA11y} />

          {labels.note ? (
            <>
              <Text style={label}>{labels.note}</Text>
              <TextInput testID={`${testID}-note`} style={input} placeholder={labels.notePlaceholder} placeholderTextColor={colors.textMuted}
                value={note} onChangeText={setNote} maxLength={80} accessibilityLabel={labels.noteA11y ?? labels.note} />
            </>
          ) : null}

          <View style={styles.actionRow}>
            <TouchableOpacity testID={`${testID}-cancel`} onPress={close} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={labels.cancel}
              style={[styles.cancelBtn, { borderColor: colors.border }]}>
              <Text style={{ fontWeight: '600', fontSize: scaleSize(15, r), color: colors.textMuted }}>{labels.cancel}</Text>
            </TouchableOpacity>
            <TouchableOpacity testID={`${testID}-confirm`} onPress={confirm} activeOpacity={0.7} accessibilityRole="button"
              accessibilityLabel={labels.confirmA11y ?? labels.confirm} style={[styles.confirmBtn, { backgroundColor: colors.accent }]}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: scaleSize(15, r) }}>{labels.confirm}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </NotedModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  // On tablet, center the card instead of anchoring it to the bottom edge.
  overlayTablet: { justifyContent: 'center', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  sheet: { borderTopLeftRadius: 14, borderTopRightRadius: 14, borderTopWidth: 1, borderLeftWidth: 1, borderRightWidth: 1, padding: 24, gap: 8 },
  sheetTablet: { borderRadius: 16, borderWidth: 1, maxWidth: 480, width: '90%' },
  dirRow: { flexDirection: 'row', gap: 8 },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, minHeight: 44 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  cancelBtn: { flex: 1, paddingVertical: 13, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  confirmBtn: { flex: 2, paddingVertical: 13, borderRadius: 8, alignItems: 'center' },
});
