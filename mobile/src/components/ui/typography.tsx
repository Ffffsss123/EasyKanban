import { Text, TextProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const typographyVariants = cva('font-sans text-foreground', {
  variants: {
    variant: {
      h1: 'text-3xl font-bold tracking-tight',
      h2: 'text-2xl font-semibold tracking-tight',
      h3: 'text-xl font-semibold',
      subtitle: 'text-lg font-medium text-muted-foreground',
      body: 'text-base font-normal',
      caption: 'text-sm text-muted-foreground/80 font-medium',
      label: 'text-xs uppercase font-bold tracking-wider text-muted-foreground/60',
    },
  },
  defaultVariants: {
    variant: 'body',
  },
});

export interface TypographyProps
  extends TextProps,
    VariantProps<typeof typographyVariants> {}

export function Typography({
  className,
  variant,
  ...props
}: TypographyProps) {
  return (
    <Text
      className={cn(typographyVariants({ variant }), className)}
      style={[{ includeFontPadding: false }]}
      {...props}
    />
  );
}
