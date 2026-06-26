import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import React from 'react';
import { Icon, Label, NativeTabs, VectorIcon } from 'expo-router/unstable-native-tabs';

import { HOME_TABS } from '@/features/home/tabs-config';
import { useActiveCompanyForegroundRefresh } from '@/hooks/use-active-company-refresh';
import { useTheme } from '@/hooks/use-theme';
import { useI18n } from '@/i18n/i18n-provider';

export default function NativeTabLayout() {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <>
      <ActiveCompanyForegroundRefresh />
      <NativeTabs
        backgroundColor={theme.card}
        disableTransparentOnScrollEdge
        iconColor={{
          default: theme.mutedForeground,
          selected: theme.primary,
        }}
        indicatorColor={alphaColor(theme.primary, 0.14)}
        labelStyle={{
          default: {
            color: theme.mutedForeground,
            fontFamily: 'Spline Sans',
            fontSize: 12,
            fontWeight: '500',
          },
          selected: {
            color: theme.primary,
            fontFamily: 'Spline Sans',
            fontSize: 12,
            fontWeight: '600',
          },
        }}
        minimizeBehavior="never"
        tintColor={theme.primary}
      >
        {HOME_TABS.map((tab) => (
          <NativeTabs.Trigger key={tab.name} name={tab.name}>
            <Icon
              sf={tab.sfSymbol}
              androidSrc={
                <VectorIcon
                  family={MaterialIcons}
                  name={tab.materialIconName}
                />
              }
            />
            <Label>{t(`tabs.${tab.name}`)}</Label>
          </NativeTabs.Trigger>
        ))}
      </NativeTabs>
    </>
  );
}

function alphaColor(hexColor: string, alpha: number) {
  const normalized = hexColor.replace('#', '');
  if (normalized.length !== 6) {
    return hexColor;
  }
  const alphaHex = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `#${normalized}${alphaHex}`;
}

function ActiveCompanyForegroundRefresh() {
  useActiveCompanyForegroundRefresh();
  return null;
}
