import React from "react";
import { AppState, type AppStateStatus } from "react-native";
import { useFocusEffect } from "expo-router";

import type { CompanyMemberView } from "@/api/contracts";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

const directoryPageSize = 50;
const queryDebounceMs = 250;

type UseCompanyDirectoryParams = {
  companyId: string | null | undefined;
  projectId?: string | null | undefined;
  enabled?: boolean;
};

export function useCompanyDirectory({
  companyId,
  projectId,
  enabled = true,
}: UseCompanyDirectoryParams) {
  const { listCompanyMembers, listProjectCompanyMembers } = useKompleteFlow();
  const listCompanyMembersRef = React.useRef(listCompanyMembers);
  listCompanyMembersRef.current = listCompanyMembers;
  const listProjectCompanyMembersRef = React.useRef(listProjectCompanyMembers);
  listProjectCompanyMembersRef.current = listProjectCompanyMembers;
  const [members, setMembers] = React.useState<CompanyMemberView[]>([]);
  const [query, setQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [totalCount, setTotalCount] = React.useState(0);
  const [nextOffset, setNextOffset] = React.useState<number | undefined>();
  const [isLoading, setIsLoading] = React.useState(false);
  const [isRefreshing, setIsRefreshing] = React.useState(false);
  const [isLoadingMore, setIsLoadingMore] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const requestSequenceRef = React.useRef(0);
  const memberCountRef = React.useRef(0);
  const nextOffsetRef = React.useRef<number | undefined>(undefined);

  React.useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, queryDebounceMs);
    return () => {
      clearTimeout(timeout);
    };
  }, [query]);

  const loadPage = React.useCallback(
    async (mode: "replace" | "append") => {
      if ((!companyId && !projectId) || !enabled) {
        memberCountRef.current = 0;
        nextOffsetRef.current = undefined;
        setMembers([]);
        setTotalCount(0);
        setNextOffset(undefined);
        setError(null);
        return;
      }

      const requestId = requestSequenceRef.current + 1;
      requestSequenceRef.current = requestId;
      const offset =
        mode === "append"
          ? (nextOffsetRef.current ?? memberCountRef.current)
          : 0;

      if (mode === "append") {
        setIsLoadingMore(true);
      } else if (memberCountRef.current > 0) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        const page = projectId
          ? await listProjectCompanyMembersRef.current(projectId, {
              limit: directoryPageSize,
              offset,
              query: debouncedQuery || undefined,
            })
          : await listCompanyMembersRef.current(companyId ?? "", {
              limit: directoryPageSize,
              offset,
              query: debouncedQuery || undefined,
            });
        if (requestSequenceRef.current !== requestId) {
          return;
        }

        setMembers((current) => {
          const nextMembers =
            mode === "append"
              ? mergeDirectoryMembers(current, page.members)
              : page.members;
          memberCountRef.current = nextMembers.length;
          return nextMembers;
        });
        setTotalCount(page.total_count);
        nextOffsetRef.current = page.next_offset;
        setNextOffset(page.next_offset);
      } catch (nextError) {
        if (requestSequenceRef.current !== requestId) {
          return;
        }
        setError(
          nextError instanceof Error
            ? nextError.message
            : "Unable to load workspace teammates.",
        );
        if (mode !== "append") {
          memberCountRef.current = 0;
          nextOffsetRef.current = undefined;
          setMembers([]);
          setTotalCount(0);
          setNextOffset(undefined);
        }
      } finally {
        if (requestSequenceRef.current === requestId) {
          setIsLoading(false);
          setIsRefreshing(false);
          setIsLoadingMore(false);
        }
      }
    },
    [companyId, debouncedQuery, enabled, projectId],
  );

  const refresh = React.useCallback(async () => {
    await loadPage("replace");
  }, [loadPage]);

  const loadMore = React.useCallback(async () => {
    if (!nextOffset || isLoadingMore || isLoading || isRefreshing) {
      return;
    }
    await loadPage("append");
  }, [isLoading, isLoadingMore, isRefreshing, loadPage, nextOffset]);

  React.useEffect(() => {
    void loadPage("replace");
  }, [loadPage]);

  useFocusEffect(
    React.useCallback(() => {
      if ((!companyId && !projectId) || !enabled) {
        return undefined;
      }

      void refresh();
      const subscription = AppState.addEventListener(
        "change",
        (nextState: AppStateStatus) => {
          if (nextState === "active") {
            void refresh();
          }
        },
      );

      return () => {
        subscription.remove();
      };
    }, [companyId, enabled, projectId, refresh]),
  );

  const setMemberRole = React.useCallback(
    (userId: string, role: "admin" | "user") => {
      setMembers((current) =>
        current.map((member) =>
          member.user_id === userId ? { ...member, role } : member,
        ),
      );
    },
    [],
  );

  return {
    members,
    query,
    setQuery,
    totalCount,
    hasMore: typeof nextOffset === "number",
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    refresh,
    loadMore,
    setMemberRole,
  };
}

function mergeDirectoryMembers(
  current: CompanyMemberView[],
  next: CompanyMemberView[],
) {
  const byUserId = new Map(current.map((member) => [member.user_id, member]));
  for (const member of next) {
    byUserId.set(member.user_id, member);
  }
  return [...byUserId.values()];
}
