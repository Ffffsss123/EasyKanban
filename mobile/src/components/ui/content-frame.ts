import type { StyleProp, ViewStyle } from "react-native";

export const WEB_CONTENT_MAX_WIDTH = 1040;

export const isWebSurface = process.env.EXPO_OS === "web";

const webContentFrameBaseStyle = {
  alignSelf: "center",
  maxWidth: WEB_CONTENT_MAX_WIDTH,
  width: "100%",
} satisfies ViewStyle;

export const webContentFrameStyle: ViewStyle | undefined = isWebSurface
  ? webContentFrameBaseStyle
  : undefined;

export function withWebContentFrame(
  style?: StyleProp<ViewStyle>,
): StyleProp<ViewStyle> {
  if (!isWebSurface) {
    return style;
  }
  return style ? [style, webContentFrameBaseStyle] : webContentFrameBaseStyle;
}
