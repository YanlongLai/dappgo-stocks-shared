import React from 'react';
import { Text, View } from 'react-native';
import { createThemedStyles, scaleSize, useUITheme } from './theme';

const useStyles = createThemedStyles(({ colors, readingScale }) => ({
  container: { alignItems: 'center', paddingVertical: 24 },
  row: { fontSize: scaleSize(13, readingScale) },
  powered: { fontSize: scaleSize(13, readingScale), color: colors.textMuted },
  brand: { fontSize: scaleSize(14, readingScale), fontWeight: '700' as const, color: colors.gold },
  sub: { fontSize: scaleSize(11, readingScale), marginTop: 2, color: colors.textMuted },
}));

/** Small centred "Powered by DappGo · AI Automation" footer. */
export function PoweredByDappGo({ testID = 'powered-by-dappgo' }: { testID?: string }) {
  const theme = useUITheme();
  const { t } = theme;
  const s = useStyles(theme);
  return (
    <View style={s.container} testID={testID}>
      <Text style={s.row}>
        <Text style={s.powered}>{t('brand.poweredBy')}{' '}</Text>
        <Text style={s.brand}>{t('brand.dappgo')}</Text>
      </Text>
      <Text style={s.sub}>{t('brand.aiAutomation')}</Text>
    </View>
  );
}
