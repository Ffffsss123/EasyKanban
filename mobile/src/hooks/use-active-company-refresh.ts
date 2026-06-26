import React from "react";
import { AppState, type AppStateStatus } from "react-native";

import { useKompleteFlow } from "@/state/kompleteflow-provider";

export function useActiveCompanyRefresh() {
  const { refreshActiveCompany } = useKompleteFlow();
  const [refreshing, setRefreshing] = React.useState(false);

  const onRefresh = React.useCallback(() => {
    const refresh = async () => {
      setRefreshing(true);
      try {
        await refreshActiveCompany({ force: true });
      } finally {
        setRefreshing(false);
      }
    };

    void refresh().catch(() => undefined);
  }, [refreshActiveCompany]);

  return {
    refreshing,
    onRefresh,
  };
}

export function useActiveCompanyForegroundRefresh() {
  const { activeCompanyId, refreshActiveCompany } = useKompleteFlow();
  const refreshActiveCompanyRef = React.useRef(refreshActiveCompany);

  React.useEffect(() => {
    refreshActiveCompanyRef.current = refreshActiveCompany;
  }, [refreshActiveCompany]);

  React.useEffect(() => {
    if (!activeCompanyId) {
      return undefined;
    }

    let scheduledRefresh: ReturnType<typeof scheduleAutomaticRefresh> | null =
      null;

    const subscription = AppState.addEventListener(
      "change",
      (nextState: AppStateStatus) => {
        if (nextState === "active") {
          scheduledRefresh?.cancel();
          scheduledRefresh = scheduleAutomaticRefresh(() => {
            void refreshActiveCompanyRef
              .current({ silent: true })
              .catch(() => undefined);
          });
        }
      },
    );

    return () => {
      scheduledRefresh?.cancel();
      subscription.remove();
    };
  }, [activeCompanyId]);
}

const AUTO_REFRESH_IDLE_TIMEOUT_MS = 1_000;

function scheduleAutomaticRefresh(refreshCompany: () => void) {
  let canceled = false;
  const runRefresh = () => {
    if (!canceled) {
      refreshCompany();
    }
  };

  if (typeof globalThis.requestIdleCallback === "function") {
    const handle = globalThis.requestIdleCallback(runRefresh, {
      timeout: AUTO_REFRESH_IDLE_TIMEOUT_MS,
    });
    return {
      cancel() {
        canceled = true;
        if (typeof globalThis.cancelIdleCallback === "function") {
          globalThis.cancelIdleCallback(handle);
        }
      },
    };
  }

  const handle = setTimeout(runRefresh, 0);
  return {
    cancel() {
      canceled = true;
      clearTimeout(handle);
    },
  };
}
