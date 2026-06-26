import type { ComponentProps } from "react";
import { View } from "react-native";

type ModalRootProps = ComponentProps<typeof View>;

export function ModalRoot({ style, ...props }: ModalRootProps) {
  return <View style={[{ flex: 1 }, style]} {...props} />;
}
