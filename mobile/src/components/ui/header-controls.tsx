import React from "react";
import {
  Pressable,
  Text,
  type ColorValue,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type HeaderControlBaseProps = Omit<PressableProps, "children" | "style"> & {
  backgroundColor: ColorValue;
  borderColor: ColorValue;
  hitSlop?: PressableProps["hitSlop"];
  style?: StyleProp<ViewStyle>;
};

type HeaderIconButtonProps = HeaderControlBaseProps & {
  children: React.ReactNode;
  size?: number;
};

export function HeaderIconButton({
  accessibilityRole = "button",
  backgroundColor,
  borderColor,
  children,
  disabled,
  hitSlop = 8,
  pointerEvents = "box-only",
  size = 48,
  style,
  ...props
}: HeaderIconButtonProps) {
  return (
    <Pressable
      {...props}
      accessible
      accessibilityRole={accessibilityRole}
      accessibilityState={{
        ...props.accessibilityState,
        disabled: Boolean(disabled),
      }}
      disabled={disabled}
      hitSlop={hitSlop}
      pointerEvents={pointerEvents}
      style={[
        {
          alignItems: "center",
          backgroundColor,
          borderColor,
          borderRadius: size / 2,
          borderWidth: 1,
          flexShrink: 0,
          height: size,
          justifyContent: "center",
          opacity: disabled ? 0.45 : 1,
          width: size,
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

type HeaderPillButtonProps = HeaderControlBaseProps & {
  icon?: React.ReactNode;
  label: string;
  width?: number;
  textColor: ColorValue;
};

export function HeaderPillButton({
  accessibilityLabel,
  accessibilityRole = "button",
  backgroundColor,
  borderColor,
  disabled,
  hitSlop = 8,
  icon,
  label,
  pointerEvents = "box-only",
  width = 116,
  style,
  textColor,
  ...props
}: HeaderPillButtonProps) {
  return (
    <Pressable
      {...props}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole={accessibilityRole}
      accessibilityState={{
        ...props.accessibilityState,
        disabled: Boolean(disabled),
      }}
      disabled={disabled}
      hitSlop={hitSlop}
      pointerEvents={pointerEvents}
      style={[
        {
          alignItems: "center",
          backgroundColor,
          borderColor,
          borderRadius: 24,
          borderWidth: 1,
          flexDirection: "row",
          flexShrink: 0,
          gap: 8,
          height: 48,
          justifyContent: "center",
          opacity: disabled ? 0.45 : 1,
          paddingHorizontal: 16,
          width,
        },
        style,
      ]}
    >
      {icon}
      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={{
          color: textColor,
          flexShrink: 0,
          fontSize: 17,
          fontWeight: "700",
          includeFontPadding: false,
          lineHeight: 22,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
