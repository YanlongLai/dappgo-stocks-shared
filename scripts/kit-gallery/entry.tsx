// Standalone web entry for the kit gallery (built by build.mjs; not part of the package API).
import React from 'react';
import { AppRegistry, Text } from 'react-native';
import { KitGallery } from '../../src/ui/kit/gallery/KitGallery';
import type { UIIconRenderer } from '../../src/ui/kit/theme';
// Ionicons glyph map from the app's @expo/vector-icons (resolved through nodePaths).
import glyphs from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';

const map = glyphs as Record<string, number>;
const icon: UIIconRenderer = ({ name, size, color }) => (
  <Text accessible={false} style={{ fontFamily: 'Ionicons', fontSize: size, color, lineHeight: size }}>
    {map[name] != null ? String.fromCodePoint(map[name]) : '?'}
  </Text>
);

function App() {
  // index.html#base, #cards, #market: only that part of 2.1.0; #reward, #permission: that sheet, open. Add -indigo for the 2.1.0 accent in US and TW.
  const [part, accent] = window.location.hash.slice(1).split('-');
  const only = part === 'base' || part === 'cards' || part === 'market' ? part : undefined;
  return <KitGallery icon={icon} only={only} sheet={part === 'reward' || part === 'permission' ? part : undefined} indigo={accent === 'indigo'} />;
}

AppRegistry.registerComponent('KitGallery', () => App);
AppRegistry.runApplication('KitGallery', { rootTag: document.getElementById('root') });
