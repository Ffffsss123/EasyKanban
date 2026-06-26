import React from "react";
import {
  Pressable,
  ScrollView,
  View,
  type ViewStyle,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { Typography } from "@/components/ui/typography";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";

type BottomSheetModalProps = React.PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  onCloseAction?: () => void;
  onDidClose?: () => void;
  title: string;
  showCloseAction?: boolean;
}>;

const viewportOverlayStyle = {
  bottom: 0,
  display: "flex",
  height: "100vh",
  left: 0,
  position: "fixed",
  right: 0,
  top: 0,
  width: "100vw",
  zIndex: 1000,
} as unknown as ViewStyle;

export function BottomSheetModal({
  visible,
  onClose,
  onCloseAction,
  onDidClose,
  title,
  showCloseAction = true,
  children,
}: BottomSheetModalProps) {
  const { t } = useI18n();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const dismissalPendingRef = React.useRef(false);

  React.useEffect(() => {
    if (visible) {
      dismissalPendingRef.current = true;
      return;
    }
    if (dismissalPendingRef.current && onDidClose) {
      dismissalPendingRef.current = false;
      onDidClose();
    }
  }, [visible, onDidClose]);

  if (!visible) {
    return null;
  }

  return (
    <View
      style={[
        viewportOverlayStyle,
        {
          alignItems: "center",
          backgroundColor: "rgba(15, 23, 42, 0.35)",
          justifyContent: isWide ? "center" : "flex-end",
          paddingBottom: isWide ? 24 : 16,
          paddingLeft: 16,
          paddingRight: 16,
          paddingTop: 24,
        },
      ]}
      testID="bottom-sheet-keyboard-lift"
    >
      <Pressable
        onPress={onClose}
        style={{
          bottom: 0,
          left: 0,
          position: "absolute",
          right: 0,
          top: 0,
        }}
      />
      <SafeAreaView
        edges={["bottom"]}
        style={{
          backgroundColor: theme.card,
          borderColor: theme.border,
          borderRadius: isWide ? 20 : 24,
          borderWidth: 1,
          boxShadow: "0 20px 60px rgba(15, 23, 42, 0.24)",
          maxHeight: "86%",
          maxWidth: isWide ? 560 : 640,
          overflow: "hidden",
          width: "100%",
          zIndex: 1,
        }}
      >
        <View
          style={{
            alignItems: "center",
            backgroundColor: theme.card,
            borderBottomColor: theme.border,
            borderBottomWidth: 1,
            flexDirection: "row",
            gap: 16,
            paddingBottom: 16,
            paddingLeft: 20,
            paddingRight: 20,
            paddingTop: 16,
          }}
        >
          <Typography
            variant="h3"
            className="min-w-0 flex-1"
            numberOfLines={2}
          >
            {title}
          </Typography>
          {showCloseAction ? (
            <View style={{ flexShrink: 0 }}>
              <Button
                accessibilityLabel={`${t("common.close")} ${title}`}
                variant="secondary"
                size="sm"
                label={t("common.done")}
                onPress={onCloseAction ?? onClose}
              />
            </View>
          ) : null}
        </View>
        <ScrollView
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={{
            paddingBottom: 20,
            paddingLeft: 20,
            paddingRight: 20,
            paddingTop: 20,
          }}
        >
          {children}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}
