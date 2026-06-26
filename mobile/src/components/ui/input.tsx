import { Platform, Pressable, TextInput, TextInputProps, View } from 'react-native';
import { X } from 'lucide-react-native';

import { cn } from '@/lib/utils';
import { useTheme } from '@/hooks/use-theme';
import { Typography } from './typography';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  containerClassName?: string;
  clearable?: boolean;
  clearAccessibilityLabel?: string;
}

export function Input({
  label,
  error,
  clearable = false,
  clearAccessibilityLabel = 'Clear input',
  className,
  containerClassName,
  style,
  ...props
}: InputProps) {
  const theme = useTheme();
  const hasValue = typeof props.value === 'string' && props.value.length > 0;

  return (
    <View className={cn('gap-2', containerClassName)}>
      {label && (
        <Typography variant="caption" className="font-bold text-muted-foreground">
          {label}
        </Typography>
      )}
      <View className="relative justify-center">
        <TextInput
          accessibilityLabel={props.accessibilityLabel ?? label ?? props.placeholder}
          placeholderTextColor="#64748B"
          className={cn(
            'w-full rounded-xl border border-border bg-card px-4 text-base text-foreground focus:border-primary',
            error && 'border-destructive',
            className
          )}
          style={[
            {
              height: 56,
              fontSize: 16,
              paddingRight: clearable && hasValue ? 44 : 16,
            },
            Platform.OS === 'android'
              ? {
                  textAlignVertical: props.multiline ? 'top' : 'center',
                }
              : undefined,
            style,
          ]}
          {...props}
        />
        {clearable && hasValue ? (
          <Pressable
            accessibilityLabel={clearAccessibilityLabel}
            className="absolute right-3 h-6 w-6 items-center justify-center rounded-full active:opacity-80"
            hitSlop={8}
            onPress={() => props.onChangeText?.('')}
            pointerEvents="box-only"
          >
            <X color={theme.mutedForeground} size={16} strokeWidth={2} />
          </Pressable>
        ) : null}
      </View>
      {error && (
        <Typography variant="caption" className="text-destructive">
          {error}
        </Typography>
      )}
    </View>
  );
}
