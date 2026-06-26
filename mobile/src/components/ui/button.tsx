import React from "react";
import {
  Text,
  TouchableOpacity,
  type TouchableOpacityProps,
} from "react-native";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "flex flex-row items-center justify-center rounded-xl active:opacity-70",
  {
    variants: {
      variant: {
        primary: "bg-primary",
        secondary: "bg-transparent border border-border",
        ghost: "bg-transparent",
        destructive: "bg-destructive",
      },
      size: {
        default: "h-12 px-6",
        sm: "h-11 px-4 rounded-lg",
        xs: "h-8 px-3 rounded-lg",
        lg: "h-14 px-8 rounded-2xl",
        icon: "h-12 w-12 rounded-full p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

const buttonTextVariants = cva("font-semibold text-center", {
  variants: {
    variant: {
      primary: "text-primary-foreground",
      secondary: "text-foreground",
      ghost: "text-foreground",
      destructive: "text-destructive-foreground",
    },
  },
  defaultVariants: {
    variant: "primary",
  },
});

const buttonLabelMetrics = {
  default: {
    fontSize: 16,
    lineHeight: 20,
  },
  sm: {
    fontSize: 14,
    lineHeight: 18,
  },
  xs: {
    fontSize: 12,
    lineHeight: 16,
  },
  lg: {
    fontSize: 18,
    lineHeight: 22,
  },
  icon: {
    fontSize: 16,
    lineHeight: 20,
  },
} as const;

export interface ButtonProps
  extends
    Omit<TouchableOpacityProps, "children">,
    VariantProps<typeof buttonVariants> {
  className?: string;
  label?: string;
  labelClassName?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}

export function Button({
  accessibilityLabel,
  accessibilityRole = "button",
  accessibilityState,
  className,
  disabled,
  variant,
  size,
  label,
  labelClassName,
  icon,
  children,
  hitSlop,
  pressRetentionOffset,
  ...props
}: ButtonProps) {
  const resolvedSize = size ?? "default";
  const compactHitSlop =
    resolvedSize === "icon"
      ? 12
      : resolvedSize === "sm" || resolvedSize === "xs"
        ? 8
        : undefined;
  const compactPressRetentionOffset =
    resolvedSize === "icon" || resolvedSize === "sm" || resolvedSize === "xs"
      ? 24
      : undefined;

  return (
    <TouchableOpacity
      {...props}
      activeOpacity={0.72}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={accessibilityRole}
      accessibilityState={{
        ...accessibilityState,
        disabled: Boolean(disabled),
      }}
      className={cn(
        buttonVariants({ variant, size }),
        "flex-row items-center justify-center gap-2",
        disabled && "opacity-60",
        className,
      )}
      disabled={disabled}
      hitSlop={hitSlop ?? compactHitSlop}
      pressRetentionOffset={pressRetentionOffset ?? compactPressRetentionOffset}
    >
      {icon ? renderButtonIcon(icon) : null}
      {label && (
        <Text
          allowFontScaling={false}
          className={cn(buttonTextVariants({ variant }), labelClassName)}
          numberOfLines={1}
          style={[
            {
              includeFontPadding: false,
            },
            buttonLabelMetrics[resolvedSize],
          ]}
        >
          {label}
        </Text>
      )}
      {children ? children : null}
    </TouchableOpacity>
  );
}

type ButtonIconProps = {
  accessibilityElementsHidden?: boolean;
  accessible?: boolean;
  importantForAccessibility?: "auto" | "yes" | "no" | "no-hide-descendants";
  pointerEvents?: "auto" | "none" | "box-none" | "box-only";
};

function renderButtonIcon(icon: React.ReactNode) {
  if (!React.isValidElement<ButtonIconProps>(icon)) {
    return icon;
  }

  return React.cloneElement(icon, {
    accessibilityElementsHidden: true,
    accessible: false,
    importantForAccessibility: "no-hide-descendants",
    pointerEvents: "none",
  });
}
