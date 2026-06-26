import { View, ViewProps } from 'react-native';
import { cn } from '@/lib/utils';
import { Typography } from './typography';
import { cva, type VariantProps } from 'class-variance-authority';

const metricVariants = cva('flex-1 rounded-2xl p-4', {
  variants: {
    variant: {
      default: 'bg-muted/30 border border-border/20',
      success: 'bg-success/10 border border-success/20',
      warning: 'bg-warning/10 border border-warning/20',
      danger: 'bg-destructive/10 border border-destructive/20',
      primary: 'bg-primary/10 border border-primary/20',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const labelVariants = cva('mb-1 font-bold uppercase tracking-wider', {
  variants: {
    variant: {
      default: 'text-muted-foreground/60',
      success: 'text-success/60',
      warning: 'text-warning/60',
      danger: 'text-destructive/60',
      primary: 'text-primary/60',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const valueVariants = cva('font-bold', {
  variants: {
    variant: {
      default: 'text-foreground',
      success: 'text-success',
      warning: 'text-warning',
      danger: 'text-destructive',
      primary: 'text-primary',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export interface MetricProps
  extends ViewProps,
    VariantProps<typeof metricVariants> {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
}

export function Metric({
  label,
  value,
  variant,
  className,
  icon,
  ...props
}: MetricProps) {
  return (
    <View className={cn(metricVariants({ variant }), className)} {...props}>
      <View className="flex-row items-center justify-between">
        <Typography variant="label" className={cn(labelVariants({ variant }))}>
          {label}
        </Typography>
        {icon}
      </View>
      <Typography variant="h2" className={cn(valueVariants({ variant }))}>
        {value}
      </Typography>
    </View>
  );
}
