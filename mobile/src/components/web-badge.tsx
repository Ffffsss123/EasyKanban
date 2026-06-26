import { version } from 'expo/package.json';
import { Image } from 'expo-image';
import React from 'react';
import { useColorScheme, View, StyleSheet } from 'react-native';
import { Typography } from './ui/typography';
import { Spacing } from '@/constants/theme';

export function WebBadge() {
  const scheme = useColorScheme();

  return (
    <View style={styles.container}>
      <Typography variant="caption" className="text-foreground/60 font-mono text-center">
        v{version}
      </Typography>
      <Image
        source={
          scheme === 'dark'
            ? require('@/assets/images/expo-badge-white.png')
            : require('@/assets/images/expo-badge.png')
        }
        style={styles.badgeImage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Spacing.five,
    alignItems: 'center',
    gap: Spacing.two,
  },
  badgeImage: {
    width: 123,
    aspectRatio: 123 / 24,
  },
});
