import React from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Button } from "@/components/ui/button";
import { ModalRoot } from "@/components/ui/modal-root";
import { Typography } from "@/components/ui/typography";
import { useI18n } from "@/i18n/i18n-provider";

type BottomSheetModalProps = React.PropsWithChildren<{
  visible: boolean;
  onClose: () => void;
  onCloseAction?: () => void;
  onDidClose?: () => void;
  title: string;
  showCloseAction?: boolean;
}>;

const androidFocusedKeyboardFallbackInset = 420;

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
  const dismissalPendingRef = React.useRef(false);
  const [androidKeyboardInset, setAndroidKeyboardInset] = React.useState(0);

  React.useEffect(() => {
    if (visible) {
      dismissalPendingRef.current = true;
      return;
    }
    if (
      dismissalPendingRef.current &&
      onDidClose &&
      (Platform.OS !== "ios" || process.env.NODE_ENV === "test")
    ) {
      dismissalPendingRef.current = false;
      onDidClose();
    }
  }, [visible, onDidClose]);

  React.useEffect(() => {
    if (Platform.OS !== "android" || !visible) {
      setAndroidKeyboardInset(0);
      return;
    }

    const applyKeyboardInset = (height: number | undefined) => {
      setAndroidKeyboardInset(
        height && height > 0 ? height : androidFocusedKeyboardFallbackInset,
      );
    };
    const keyboardMetrics = Keyboard.metrics();
    if (keyboardMetrics?.height) {
      applyKeyboardInset(keyboardMetrics.height);
    }

    const keyboardShowSubscription = Keyboard.addListener(
      "keyboardDidShow",
      (event) => {
        applyKeyboardInset(event.endCoordinates?.height);
      },
    );
    const keyboardHideSubscription = Keyboard.addListener(
      "keyboardDidHide",
      () => {
        setAndroidKeyboardInset(0);
      },
    );

    return () => {
      keyboardShowSubscription.remove();
      keyboardHideSubscription.remove();
    };
  }, [visible]);

  const keyboardLiftStyle =
    Platform.OS === "android" && androidKeyboardInset > 0
      ? { paddingBottom: androidKeyboardInset }
      : undefined;

  return (
    <Modal
      animationType="slide"
      transparent
      visible={visible}
      onDismiss={() => {
        if (dismissalPendingRef.current) {
          dismissalPendingRef.current = false;
          onDidClose?.();
        }
      }}
      onRequestClose={onClose}
    >
      <ModalRoot>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          className="flex-1"
          testID="bottom-sheet-keyboard-avoiding-view"
        >
          <View
            className="flex-1 justify-end bg-foreground/35"
            style={keyboardLiftStyle}
            testID="bottom-sheet-keyboard-lift"
          >
            <Pressable className="absolute inset-0" onPress={onClose} />
            <SafeAreaView
              edges={["bottom"]}
              style={{ maxHeight: "84%" }}
              className="rounded-t-[24px] bg-card px-5 pb-6 pt-5"
            >
              <View className="gap-4">
                <View className="flex-row items-center justify-between gap-3">
                  <Typography variant="h3" className="flex-1">
                    {title}
                  </Typography>
                  {showCloseAction ? (
                    <Button
                      accessibilityLabel={`${t("common.close")} ${title}`}
                      variant="secondary"
                      size="sm"
                      label={t("common.done")}
                      onPress={onCloseAction ?? onClose}
                    />
                  ) : null}
                </View>
                {children}
              </View>
            </SafeAreaView>
          </View>
        </KeyboardAvoidingView>
      </ModalRoot>
    </Modal>
  );
}
