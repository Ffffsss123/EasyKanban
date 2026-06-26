import React, { type ReactNode } from "react";
import { View, StyleSheet } from "react-native";
import { Typography } from "./ui/typography";

type HintRowProps = {
  title?: string;
  hint?: ReactNode;
};

export function HintRow({
  title = "Try editing",
  hint = "app/index.tsx",
}: HintRowProps) {
  return (
    <View style={styles.stepRow}>
      <Typography variant="caption">{title}</Typography>
      <View className="bg-muted/40 rounded-lg px-2 py-0.5">
        <Typography variant="body" className="text-foreground/60">
          {hint}
        </Typography>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stepRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
});
