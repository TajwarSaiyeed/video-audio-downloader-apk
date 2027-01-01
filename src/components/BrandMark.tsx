import { Image } from 'expo-image';
import type React from 'react';
import { StyleSheet, View } from 'react-native';

const LOGO_SOURCE = require('../../assets/icon.png');

interface BrandMarkProps {
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 38 }) => (
  <View style={[styles.wrap, { width: size, height: size, borderRadius: Math.round(size * 0.26) }]}>
    <Image
      source={LOGO_SOURCE}
      style={styles.image}
      contentFit="cover"
      cachePolicy="memory"
      accessibilityLabel="VidSave logo"
    />
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
