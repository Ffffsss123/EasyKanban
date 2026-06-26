import { useCallback, useEffect, useRef, useState } from "react";

import type { ProjectShareLoadResult } from "../lib/api";
import { useWebI18n } from "../lib/i18n";
import type { ProjectShareView } from "../lib/share-types";
import { ProjectShareBoard } from "./project-share-board";
import {
  AttachmentsCard,
  CommentsCard,
  DetailHeaderCard,
  ProjectHeaderCard,
  ShareDetailBackRow,
  ShareScreen,
  SummaryCard,
  TaskSummaryTable,
  UnavailableShare,
} from "./share-view";

const SHARE_SOCKET_RECONNECT_DELAYS_MS = [500, 1000, 2000, 5000] as const;
export function ProjectShareBoardFromResult({
  result,
  token,
}: {
  result: ProjectShareLoadResult;
  token: string;
}) {
  const { t } = useWebI18n();
  if (result.status === "not_found") {
    return (
      <UnavailableShare
        copy={t("share.unavailableProjectCopy")}
        title={t("share.unavailableProjectTitle")}
      />
    );
  }

  if (result.status !== "ok") {
    return (
      <UnavailableShare
        copy={t("share.failedProjectCopy")}
        title={t("share.failedProjectTitle")}
      />
    );
  }

  return (
    <LiveProjectShareBoard
      initialShare={result.share}
      shareFetchURL={result.shareFetchURL}
      shareSocketURL={result.shareSocketURL}
      token={token}
    />
  );
}

export function ProjectShareItemDetailFromResult({
  itemId,
  result,
  token,
}: {
  itemId: string;
  result: ProjectShareLoadResult;
  token: string;
}) {
  const { t } = useWebI18n();
  if (result.status === "not_found") {
    return (
      <UnavailableShare
        copy={t("share.unavailableProjectCopy")}
        title={t("share.unavailableProjectTitle")}
      />
    );
  }

  if (result.status !== "ok") {
    return (
      <UnavailableShare
        copy={t("share.failedProjectCopy")}
        title={t("share.failedProjectTitle")}
      />
    );
  }

  const item = result.share.items.find((candidate) => candidate.item_id === itemId);
  if (!item) {
    return (
      <UnavailableShare
        copy={t("share.unavailableTaskCopy")}
        title={t("share.unavailableTaskTitle")}
      />
    );
  }

  return (
    <LiveProjectShareItemDetail
      initialShare={result.share}
      itemId={itemId}
      shareFetchURL={result.shareFetchURL}
      shareSocketURL={result.shareSocketURL}
      token={token}
    />
  );
}

export function LiveProjectShareBoard({
  initialShare,
  shareFetchURL,
  shareSocketURL,
  token,
}: {
  initialShare: ProjectShareView;
  shareFetchURL: string;
  shareSocketURL: string;
  token: string;
}) {
  const { t } = useWebI18n();
  const share = useLiveProjectShare({
    initialShare,
    shareFetchURL,
    shareSocketURL,
  });

  if (!share) {
    return (
      <UnavailableShare
        copy={t("share.unavailableProjectCopy")}
        title={t("share.unavailableProjectTitle")}
      />
    );
  }

  return (
    <ShareScreen>
      <ProjectHeaderCard
        itemCount={share.item_count}
        keyPrefix={share.key_prefix}
        projectDescription={share.project_description}
        projectName={share.project_name}
      />

      <ProjectShareBoard share={share} token={token} />
    </ShareScreen>
  );
}

export function LiveProjectShareItemDetail({
  initialShare,
  itemId,
  shareFetchURL,
  shareSocketURL,
  token,
}: {
  initialShare: ProjectShareView;
  itemId: string;
  shareFetchURL: string;
  shareSocketURL: string;
  token: string;
}) {
  const { t } = useWebI18n();
  const share = useLiveProjectShare({
    initialShare,
    shareFetchURL,
    shareSocketURL,
  });

  if (!share) {
    return (
      <UnavailableShare
        copy={t("share.unavailableProjectCopy")}
        title={t("share.unavailableProjectTitle")}
      />
    );
  }

  const item = share.items.find((candidate) => candidate.item_id === itemId);
  if (!item) {
    return (
      <UnavailableShare
        copy={t("share.unavailableTaskCopy")}
        title={t("share.unavailableTaskTitle")}
      />
    );
  }

  return (
    <ShareScreen>
      <ShareDetailBackRow href={`/shares/project/${encodeURIComponent(token)}`} />

      <DetailHeaderCard
        descriptionJSON={item.description_json}
        descriptionText={item.description_text}
        projectName={share.project_name}
        taskKey={item.item_key}
        title={item.title}
      />

      <AttachmentsCard attachments={item.attachments} />
      <CommentsCard comments={item.comments ?? []} />
      <SummaryCard title={t("share.taskSummary")}>
        <TaskSummaryTable item={item} />
      </SummaryCard>
    </ShareScreen>
  );
}

function useLiveProjectShare({
  initialShare,
  shareFetchURL,
  shareSocketURL,
}: {
  initialShare: ProjectShareView;
  shareFetchURL: string;
  shareSocketURL: string;
}) {
  const [share, setShare] = useState<ProjectShareView | null>(initialShare);
  const stopLiveUpdatesRef = useRef<() => void>(() => undefined);
  const latestRefreshIDRef = useRef(0);

  useEffect(() => {
    setShare(initialShare);
    latestRefreshIDRef.current = 0;
  }, [initialShare]);

  const refreshShare = useCallback(async () => {
    const refreshID = latestRefreshIDRef.current + 1;
    latestRefreshIDRef.current = refreshID;

    let response: Response;
    try {
      response = await fetch(shareFetchURL, {
        cache: "no-store",
      });
    } catch {
      return;
    }

    if (response.status === 401 || response.status === 404) {
      if (refreshID === latestRefreshIDRef.current) {
        setShare(null);
        stopLiveUpdatesRef.current();
      }
      return;
    }
    if (!response.ok) {
      return;
    }

    const refreshedShare = (await response.json()) as ProjectShareView;
    if (refreshID === latestRefreshIDRef.current) {
      setShare(refreshedShare);
    }
  }, [shareFetchURL]);

  useEffect(() => {
    setShare(initialShare);
    latestRefreshIDRef.current = 0;

    if (typeof WebSocket !== "function") {
      stopLiveUpdatesRef.current = () => undefined;
      return;
    }

    let isActive = true;
    let socket: WebSocket | null = null;
    let reconnectTimeout: ReturnType<typeof setTimeout> | null = null;
    let reconnectAttempt = 0;

    const clearReconnectTimeout = () => {
      if (reconnectTimeout !== null) {
        clearTimeout(reconnectTimeout);
        reconnectTimeout = null;
      }
    };

    const disconnectSocket = () => {
      if (!socket) {
        return;
      }

      const currentSocket = socket;
      socket = null;
      currentSocket.onopen = null;
      currentSocket.onmessage = null;
      currentSocket.onerror = null;
      currentSocket.onclose = null;

      if (
        currentSocket.readyState === WebSocket.CONNECTING ||
        currentSocket.readyState === WebSocket.OPEN
      ) {
        currentSocket.close();
      }
    };

    const stopLiveUpdates = () => {
      isActive = false;
      clearReconnectTimeout();
      disconnectSocket();
    };

    const scheduleReconnect = () => {
      if (!isActive || reconnectTimeout !== null) {
        return;
      }

      const delay =
        SHARE_SOCKET_RECONNECT_DELAYS_MS[
          Math.min(
            reconnectAttempt,
            SHARE_SOCKET_RECONNECT_DELAYS_MS.length - 1,
          )
        ];
      reconnectAttempt += 1;
      reconnectTimeout = setTimeout(() => {
        reconnectTimeout = null;
        connect();
      }, delay);
    };

    const connect = () => {
      if (!isActive) {
        return;
      }

      let candidateSocket: WebSocket;
      try {
        candidateSocket = new WebSocket(shareSocketURL);
      } catch {
        scheduleReconnect();
        return;
      }

      socket = candidateSocket;

      candidateSocket.onopen = () => {
        if (!isActive || socket !== candidateSocket) {
          return;
        }
        reconnectAttempt = 0;
      };

      candidateSocket.onmessage = () => {
        if (!isActive || socket !== candidateSocket) {
          return;
        }
        void refreshShare();
      };

      candidateSocket.onerror = () => {
        if (!isActive || socket !== candidateSocket) {
          return;
        }
        candidateSocket.close();
      };

      candidateSocket.onclose = () => {
        if (socket === candidateSocket) {
          socket = null;
        }
        if (!isActive) {
          return;
        }
        scheduleReconnect();
      };
    };

    stopLiveUpdatesRef.current = stopLiveUpdates;
    connect();

    return () => {
      stopLiveUpdates();
      stopLiveUpdatesRef.current = () => undefined;
    };
  }, [initialShare, refreshShare, shareSocketURL]);

  return share;
}
