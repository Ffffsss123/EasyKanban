import { ChevronRight } from 'lucide-react-native';
import { PropsWithChildren, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { cn } from '@/lib/utils';
import { Typography } from './typography';
import { useTheme } from '@/hooks/use-theme';

export function Collapsible({
  children,
  title,
  contentClassName,
}: PropsWithChildren & { title: string; contentClassName?: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const theme = useTheme();

  return (
    <View>
      <Pressable
        className="flex-row items-center gap-2 active:opacity-70"
        onPress={() => setIsOpen((value) => !value)}>
        <View className="h-6 w-6 items-center justify-center rounded-lg bg-muted/30">
          <ChevronRight
            size={14}
            strokeWidth={2.5}
            color={theme.foreground}
            style={{ transform: [{ rotate: isOpen ? '-90deg' : '90deg' }] }}
          />
        </View>

        <Typography variant="body" className="font-semibold">{title}</Typography>
      </Pressable>
      {isOpen && (
        <Animated.View entering={FadeIn.duration(200)}>
          <View className={cn('ml-8 mt-4 rounded-2xl bg-muted/20 p-4', contentClassName)}>
            {children}
          </View>
        </Animated.View>
      )}
    </View>
  );
}
