import React, { useCallback, useMemo } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { MODAL_MAX_WIDTH, cardShadow, modalActionColors, modalToneColor, type ModalTone, type ShadowPlatform } from './styles';
import { createThemedStyles, scaleSize, useUITheme } from './theme';
import { useDappGoModalStore, type DappGoModalAction, type DappGoModalConfig } from './modal-store';

const DEFAULT_ICON: Record<ModalTone, string> = {
  info: 'information-circle-outline',
  success: 'checkmark-circle-outline',
  warning: 'warning-outline',
  error: 'warning-outline',
};

const useModalStyles = createThemedStyles(({ colors, readingScale: r }) => ({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  card: {
    width: '100%', maxWidth: MODAL_MAX_WIDTH, maxHeight: '80%', padding: 20, borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.surfaceCard,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  iconCircle: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: scaleSize(18, r), lineHeight: scaleSize(24, r), fontWeight: '700', color: colors.textHeading },
  messageScroll: { maxHeight: 300 },
  messageContent: { paddingBottom: 16 },
  message: { fontSize: scaleSize(14, r), lineHeight: scaleSize(20, r), color: colors.text },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: scaleSize(15, r), fontWeight: '700', textAlign: 'center' },
  loading: { marginTop: 8 },
}) as const);

export interface DappGoModalProps extends DappGoModalConfig {
  visible: boolean;
  onClose: () => void;
}

/**
 * Centred card for confirmations and feedback: tone icon, title, scrolling
 * message, and up to a few buttons. Use showDappGoModal() from actions; mount
 * DappGoModalHost once at the app root.
 */
export function DappGoModal({
  visible, title, message, onClose, actions, tone = 'info', icon, loading = false, closeOnBackdrop = true, testID,
}: DappGoModalProps) {
  const theme = useUITheme();
  const { colors, isDark, t } = theme;
  const s = useModalStyles(theme);
  const toneColor = modalToneColor(tone, colors, isDark);
  const canDismiss = closeOnBackdrop && !loading;

  // The default Close button closes through its own onPress, so it must not also dismiss (onClose ran twice).
  const resolved = useMemo<DappGoModalAction[]>(
    () => (actions?.length ? actions : [{ label: t('common.close'), onPress: onClose, variant: 'primary', dismissOnPress: false }]),
    [actions, onClose, t],
  );
  const press = useCallback((action: DappGoModalAction) => {
    if (action.dismissOnPress !== false) onClose();
    void action.onPress();
  }, [onClose]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={loading ? undefined : onClose} statusBarTranslucent>
      <View style={[s.backdrop, { backgroundColor: isDark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.4)' }]}>
        {/* Behind the card, not around it: a scroll view inside a pressable does not scroll on iOS. */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={canDismiss ? onClose : undefined}
          accessible={canDismiss}
          accessibilityRole={canDismiss ? 'button' : undefined}
          accessibilityLabel={canDismiss ? t('common.close') : undefined}
          testID="dappgo-modal-backdrop"
        />
        <View style={[s.card, cardShadow(isDark, Platform.OS as ShadowPlatform)]} accessibilityViewIsModal testID={testID}>
          <View style={s.header}>
            <View style={[s.iconCircle, { backgroundColor: `${toneColor}1A` }]}>
              {theme.icon({ name: icon ?? DEFAULT_ICON[tone], size: 22, color: toneColor })}
            </View>
            <Text style={s.title} accessibilityRole="header">{title}</Text>
          </View>
          {message ? (
            <ScrollView style={s.messageScroll} contentContainerStyle={s.messageContent} showsVerticalScrollIndicator={false}>
              <Text style={s.message}>{message}</Text>
            </ScrollView>
          ) : null}
          {loading ? (
            <ActivityIndicator size="small" color={colors.accent} style={s.loading} accessibilityLabel={t('common.loading')} />
          ) : (
            <View style={s.actions}>
              {resolved.map((action) => {
                const c = modalActionColors(action.variant ?? 'primary', colors);
                return (
                  <TouchableOpacity
                    key={action.label}
                    onPress={() => press(action)}
                    activeOpacity={0.7}
                    disabled={action.disabled}
                    accessibilityRole="button"
                    accessibilityLabel={action.label}
                    accessibilityState={{ disabled: !!action.disabled }}
                    style={[s.action, { backgroundColor: c.fill, borderColor: c.border, opacity: action.disabled ? 0.5 : 1 }]}
                  >
                    <Text style={[s.actionText, { color: c.label }]}>{action.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** Mount once at the app root so feedback survives screen changes. */
export function DappGoModalHost() {
  const modal = useDappGoModalStore((st) => st.modal);
  const closeModal = useDappGoModalStore((st) => st.closeModal);
  if (modal == null) return null;
  return <DappGoModal visible {...modal} onClose={closeModal} />;
}
