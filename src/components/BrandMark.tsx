import { Image } from 'expo-image';
import type React from 'react';
import { StyleSheet, View } from 'react-native';

const LOGO_SOURCE = require('../../assets/logo-transparent.png');

interface BrandMarkProps {
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 34 }) => (
  <View style={[styles.wrap, { width: size, height: size }]}>
    <Image
      source={LOGO_SOURCE}
      style={styles.image}
      contentFit="contain"
      cachePolicy="memory"
      accessibilityLabel="VidSave logo"
    />
  </View>
);

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});
