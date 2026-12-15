import React, { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, StatusBar, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { NotedModal } from './NotedModal';
import { FavoriteToggle } from '../favorites/FavoriteToggle';
import { tapHaptic } from '../tiles/PressableCard';
import { TILE_RADIUS } from './styles';
import { useTileText } from './Tiles';
import { useUITheme } from './theme';

export interface HeaderMenuItem {
  key: string;
  label: string;
  /** Icon name for the app's icon renderer. */
  icon: string;
  onPress: () => void;
  /** The action is already on for this item (an alert is set, the stock is in the comparison): a dot after the label. */
  active?: boolean;
  /** Read after the label by screen readers when `active`, e.g. 「已設定」. */
  activeLabel?: string;
}

export interface HeaderActionsProps {
  /** The one action that stays a single tap: the favorite star. Leave out for a menu only. */
  favorite?: { on: boolean; onToggle: () => void; accessibilityLabel: string } | null;
  /** Occasional actions, behind the 「⋯」 button. Empty hides the button. */
  items: readonly HeaderMenuItem[];
  /** Accessibility label of the 「⋯」 button, e.g. 「更多功能」. */
  moreLabel: string;
  /** Icon of the 「⋯」 button. */
  moreIcon?: string;
  testID?: string;
}

const BUTTON = 44;
const MENU_WIDTH = 220;
/** A little longer than the Modal's fade. */
const MENU_CLOSE_MS = 320;

/**
 * A detail page's header actions, the same in every app: the favorite star
 * stays one tap (favorites feed the dashboard's "my stocks"), and the
 * occasional actions sit behind one 「⋯」 button, so no bar at the bottom of
 * the page is needed. A dot on the button says one of the hidden actions is
 * already on, without opening the menu.
 */
export function HeaderActions({ favorite, items, moreLabel, moreIcon = 'ellipsis-horizontal', testID = 'header-actions' }: HeaderActionsProps) {
  const { colors, icon } = useUITheme();
  const text = useTileText();
  const window = useWindowDimensions();
  const anchor = useRef<View>(null);
  const [menu, setMenu] = useState<{ top: number; right: number } | null>(null);
  const anyActive = items.some((item) => item.active);

  const open = useCallback(() => {
    tapHaptic();
    // Open at once at a sensible place, then move under the button when its position is known.
    setMenu({ top: BUTTON + 52, right: 12 });
    anchor.current?.measureInWindow?.((x, y, width, height) => {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !(width > 0) || !(height > 0)) return;
      // The menu's Modal draws under the status bar on Android, but the measured position starts below it.
      const statusBar = Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0;
      setMenu((current) => (current ? { top: y + height + 4 + statusBar, right: Math.max(8, window.width - (x + width)) } : current));
    });
  }, [window.width]);
  const close = useCallback(() => setMenu(null), []);
  const choose = useCallback((action: () => void) => {
    setMenu(null);
    // iOS drops a sheet or alert presented while this Modal is still fading out, so the action waits for it.
    if (Platform.OS === 'ios') setTimeout(action, MENU_CLOSE_MS);
    else action();
  }, []);

  return (
    <View style={styles.row} testID={testID}>
      {favorite ? (
        <FavoriteToggle
          on={favorite.on}
          onToggle={favorite.onToggle}
          accessibilityLabel={favorite.accessibilityLabel}
          accent={colors.accent}
          muted={colors.textMuted}
          testID={`${testID}-favorite`}
        />
      ) : null}
      {items.length > 0 ? (
        <View ref={anchor} collapsable={false}>
          <Pressable
            onPress={open}
            accessibilityRole="button"
            accessibilityLabel={moreLabel}
            accessibilityState={{ expanded: menu !== null }}
            hitSlop={4}
            style={({ pressed }) => [styles.button, pressed ? styles.pressed : null]}
            testID={`${testID}-more`}
          >
            {icon({ name: moreIcon, size: 22, color: colors.textHeading })}
            {anyActive ? <View style={[styles.badge, { backgroundColor: colors.accent, borderColor: colors.background }]} testID={`${testID}-badge`} /> : null}
          </Pressable>
        </View>
      ) : null}

      <NotedModal
        visible={menu !== null}
        transparent
        animationType="fade"
        onRequestClose={close}
        statusBarTranslucent
        supportedOrientations={['portrait', 'portrait-upside-down', 'landscape', 'landscape-left', 'landscape-right']}
      >
        {/* Not an accessibility element itself, or iOS would read the whole menu as one button; the escape gesture and the back button close it. */}
        <Pressable style={styles.backdrop} onPress={close} accessible={false} testID={`${testID}-backdrop`}>
          {menu ? (
            <View
              style={[styles.menu, { top: menu.top, right: menu.right, backgroundColor: colors.cardElevated, borderColor: colors.border }]}
              accessibilityRole="menu"
              accessibilityViewIsModal
              onAccessibilityEscape={close}
              // Taps inside the menu must not fall through to the backdrop.
              onStartShouldSetResponder={() => true}
              testID={`${testID}-menu`}
            >
              {items.map((item, index) => (
                <Pressable
                  key={item.key}
                  onPress={() => choose(item.onPress)}
                  accessibilityRole="menuitem"
                  accessibilityLabel={item.active && item.activeLabel ? `${item.label}, ${item.activeLabel}` : item.label}
                  style={({ pressed }) => [
                    styles.item,
                    index > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border } : null,
                    pressed ? styles.pressed : null,
                  ]}
                  testID={`${testID}-item-${item.key}`}
                >
                  {icon({ name: item.icon, size: 20, color: colors.textHeading })}
                  <Text style={[text.rowTitle, styles.flex, { color: colors.textHeading }]} numberOfLines={2}>{item.label}</Text>
                  {item.active ? <View style={[styles.dot, { backgroundColor: colors.accent }]} testID={`${testID}-item-${item.key}-active`} /> : null}
                </Pressable>
              ))}
            </View>
          ) : null}
        </Pressable>
      </NotedModal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  button: { width: BUTTON, height: BUTTON, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
  badge: { position: 'absolute', top: 9, right: 8, width: 9, height: 9, borderRadius: 4.5, borderWidth: 1.5 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.14)' },
  menu: { position: 'absolute', width: MENU_WIDTH, borderRadius: TILE_RADIUS, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 14, paddingVertical: 6 },
  flex: { flex: 1, minWidth: 0 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
