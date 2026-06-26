import { Pressable, Text, type PressableProps } from "react-native";
import { cn } from "@/lib/utils";

type SelectableChipProps = Omit<PressableProps, "children"> & {
  active: boolean;
  label: string;
  labelClassName?: string;
};

export function SelectableChip({
  active,
  accessibilityLabel,
  accessibilityState,
  className,
  disabled,
  label,
  labelClassName,
  ...props
}: SelectableChipProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{
        ...accessibilityState,
        disabled: Boolean(disabled),
        selected: active,
      }}
      className={cn(
        "h-11 flex-row items-center justify-center rounded-full border px-4",
        active ? "border-primary bg-primary" : "border-border bg-transparent",
        disabled && "opacity-60",
        className,
      )}
      disabled={disabled}
      {...props}
    >
      <Text
        allowFontScaling={false}
        className={cn(
          "text-center text-sm font-semibold",
          active ? "text-primary-foreground" : "text-foreground",
          labelClassName,
        )}
        numberOfLines={1}
        style={{
          includeFontPadding: false,
          fontSize: 14,
          lineHeight: 18,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
