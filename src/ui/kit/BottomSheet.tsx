import React, { useCallback, useEffect, useRef, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { IconButton } from './IconButton';
import { mixColors } from './contrast';
import { noteSheetOpen } from './sheet-activity';
import { createThemedStyles, useUITheme } from './theme';
import { useReduceMotion } from './useReduceMotion';
import { useIsTablet, useKitViewport } from './viewport';

/** iOS reports a closed sheet with `onDismiss`; if that never comes, the follow-up still runs. */
export const SHEET_DISMISS_FALLBACK_MS = 700;

const useStyles = createThemedStyles(({ colors }) => ({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  overlayTablet: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(10,12,24,0.5)' },
  sheet: { width: '100%', borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: colors.card },
  sheetTablet: { maxWidth: 480, borderRadius: 24 },
  grab: { alignSelf: 'center', width: 38, height: 4, borderRadius: 2, marginTop: 10, backgroundColor: mixColors(colors.card, colors.textMuted, 0.35) },
  content: { padding: 20, paddingTop: 14 },
  close: { position: 'absolute', top: 12, right: 12 },
}) as const);

/**
 * Runs an action only after the sheet is really gone. iOS presents one view
 * controller at a time: a full-screen ad, a system prompt or another Modal
 * started while the sheet is still closing is lost, or leaves a dead layer.
 */
export function useAfterClose(visible: boolean, onClose: () => void): { closeThen: (action: () => void) => void; onDismiss: () => void } {
  const next = useRef<(() => void) | null>(null);
  const run = useCallback(() => {
    const action = next.current;
    next.current = null;
    action?.();
  }, []);
  const closeThen = useCallback((action: () => void) => {
    if (next.current) return; // a second tap while closing
    next.current = action;
    onClose();
    // Not cleared on unmount: an app may drop the sheet as soon as it closes.
    if (Platform.OS === 'ios') setTimeout(run, SHEET_DISMISS_FALLBACK_MS);
    else setTimeout(run, 0);
  }, [onClose, run]);
  // Shown again before the follow-up ran: drop it.
  useEffect(() => { if (visible) next.current = null; }, [visible]);
  return { closeThen, onDismiss: run };
}

export interface BottomSheetProps {
  visible: boolean;
  /** Back button, backdrop, ✕ and the screen reader's escape gesture. */
  onClose: () => void;
  onDismiss?: () => void;
  /** Spoken name of the ✕. Leave it out when the content has its own "not now" button. */
  closeLabel?: string;
  /** Safe-area inset at the bottom. */
  bottomInset?: number;
  children: ReactNode;
  testID?: string;
}

/** A panel from the bottom edge (a centred card on tablets) that scrolls when its text is large. */
export function BottomSheet({ visible, onClose, onDismiss, closeLabel, bottomInset = 0, children, testID = 'sheet' }: BottomSheetProps) {
  const s = useStyles(useUITheme());
  const tablet = useIsTablet();
  const { height } = useKitViewport();
  const reduceMotion = useReduceMotion();
  useEffect(() => (visible ? noteSheetOpen() : undefined), [visible]);
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType={reduceMotion || tablet ? 'fade' : 'slide'} onRequestClose={onClose} onDismiss={onDismiss}>
      <View style={[s.overlay, tablet && s.overlayTablet]}>
        {/* Touch only: for a screen reader the sheet is modal and has its own close. */}
        <Pressable style={s.backdrop} onPress={onClose} accessible={false} importantForAccessibility="no" focusable={false} testID={`${testID}-backdrop`} />
        <View
          style={[s.sheet, { maxHeight: height * 0.9 }, tablet && s.sheetTablet]}
          accessibilityViewIsModal onAccessibilityEscape={onClose} testID={testID}
        >
          {tablet ? null : <View style={s.grab} />}
          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { paddingBottom: 20 + (tablet ? 0 : bottomInset) }]}>
            {children}
          </ScrollView>
          {closeLabel ? <View style={s.close}><IconButton icon="close" variant="tonal" accessibilityLabel={closeLabel} onPress={onClose} testID={`${testID}-close`} /></View> : null}
        </View>
      </View>
    </Modal>
  );
}
