import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WEB_CONTENT_MAX_WIDTH } from '@/components/ui/content-frame';
import { HOME_TABS } from '@/features/home/tabs-config';
import { useActiveCompanyForegroundRefresh } from '@/hooks/use-active-company-refresh';
import { useTheme } from '@/hooks/use-theme';

const WEB_TAB_BAR_CONTENT_HEIGHT = 56;
const WEB_TAB_BAR_PADDING_TOP = 8;
const WEB_TAB_BAR_MIN_PADDING_BOTTOM = 14;
// Extra spacing below the tab content in addition to the browser safe-area inset.
const WEB_TAB_BAR_SAFE_AREA_EXTRA_PADDING_BOTTOM = 10;

export default function WebTabLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const tabBarPaddingBottom = Math.max(
    WEB_TAB_BAR_MIN_PADDING_BOTTOM,
    insets.bottom + WEB_TAB_BAR_SAFE_AREA_EXTRA_PADDING_BOTTOM,
  );
  const tabBarHeight =
    WEB_TAB_BAR_CONTENT_HEIGHT +
    WEB_TAB_BAR_PADDING_TOP +
    tabBarPaddingBottom;

  return (
    <>
      <ActiveCompanyForegroundRefresh />
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: theme.primary,
          tabBarInactiveTintColor: theme.mutedForeground,
          tabBarLabelStyle: {
            fontFamily: 'Spline Sans',
            fontSize: 12,
            fontWeight: '600',
            lineHeight: 16,
          },
          tabBarStyle: {
            alignSelf: 'center',
            backgroundColor: theme.card,
            borderTopColor: theme.border,
            height: tabBarHeight,
            maxWidth: WEB_CONTENT_MAX_WIDTH,
            paddingBottom: tabBarPaddingBottom,
            paddingTop: WEB_TAB_BAR_PADDING_TOP,
            width: '100%',
          },
        }}
      >
        {HOME_TABS.map((tab) => (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            options={{
              title: tab.title,
              tabBarIcon: ({ color, size }) => (
                <MaterialIcons
                  color={color}
                  name={tab.materialIconName}
                  size={size}
                />
              ),
            }}
          />
        ))}
      </Tabs>
    </>
  );
}

function ActiveCompanyForegroundRefresh() {
  useActiveCompanyForegroundRefresh();
  return null;
}
