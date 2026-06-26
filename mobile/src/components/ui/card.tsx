import { View, ViewProps } from 'react-native';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: ViewProps) {
  return (
    <View
      className={cn(
        'rounded-2xl bg-card p-4 shadow-card border border-border/40',
        className
      )}
      {...props}
    />
  );
}
