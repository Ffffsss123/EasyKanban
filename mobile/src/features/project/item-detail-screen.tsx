import { Picker } from "@react-native-picker/picker";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import * as DocumentPicker from "expo-document-picker";
import { Stack } from "expo-router";
import { File } from "expo-file-system";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import {
  Archive,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Heading1,
  ImagePlus,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  MessageSquareQuote,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react-native";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Image,
  Keyboard,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  type LayoutChangeEvent,
  type TextInputSelectionChangeEvent,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type {
  ApiActivityEvent,
  ApiAttachment,
  ApiWorkItem,
  ProjectMemberView,
  UploadAttachmentInput,
  UpdateWorkItemInput,
} from "@/api/contracts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  HeaderIconButton,
  HeaderPillButton,
} from "@/components/ui/header-controls";
import { Input } from "@/components/ui/input";
import { Typography } from "@/components/ui/typography";
import {
  webContentFrameStyle,
  withWebContentFrame,
} from "@/components/ui/content-frame";
import { BottomSheetModal } from "@/features/project/bottom-sheet-modal";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useTheme } from "@/hooks/use-theme";
import { useI18n } from "@/i18n/i18n-provider";
import { formatHashtagLabel } from "@/lib/labels";
import {
  applyRichDescriptionImageEdit,
  applyRichDescriptionLinkEdit,
  applyRichDescriptionTemplateEdit,
  buildRichDescriptionFromMarkdown,
  descriptionDraftFromStored,
  type RichDescriptionBlock,
  type RichDescriptionSelection,
  type RichDescriptionTemplate,
} from "@/lib/rich-description";
import { getUserDisplayName } from "@/lib/user-identity";
import { useKompleteFlow } from "@/state/kompleteflow-provider";

type ItemDetailScreenProps = {
  projectId: string;
  itemId: string;
  onBack?: () => void;
};

type AttachmentUploadKind = "file" | "image";

const activityFilters = ["all", "workflow", "collaboration", "access"] as const;
const assigneeUnassignedValue = "__unassigned__";
const assigneeSelfValue = "__self__";
const assigneeDisplayValue = "__display__";
const priorityOptions = ["low", "medium", "high", "urgent"] as const;
const maxImageUploadBytes = 1000 * 1024;
const imageCompressionSteps = [0.82, 0.68, 0.54, 0.4, 0.28] as const;
const scrollContentBaseBottomPadding = 48;
const focusedInputScrollMargin = 24;
const androidFocusedKeyboardFallbackInset = 420;

type ItemDetailMode = "view" | "edit";

type AssigneeSelection = {
  assigneeUserId: string | null;
  assigneeDisplayName: string | null;
};

type ItemEditDraft = {
  title: string;
  descriptionDraft: string;
  stageId: string;
  assigneeUserId: string | null;
  assigneeDisplayName: string | null;
  startTime: string | null;
  endTime: string | null;
  priority: string;
  labelsText: string;
  estimatePointsText: string;
  blocked: boolean;
  blockedReason: string;
};

type DescriptionLinkDraft = {
  label: string;
  url: string;
};

type AttachmentSource = "camera" | "photos" | "files";

const emptyItemEditDraft: ItemEditDraft = {
  title: "",
  descriptionDraft: "",
  stageId: "",
  assigneeUserId: null,
  assigneeDisplayName: null,
  startTime: null,
  endTime: null,
  priority: "medium",
  labelsText: "",
  estimatePointsText: "",
  blocked: false,
  blockedReason: "",
};

const emptyDescriptionLinkDraft: DescriptionLinkDraft = {
  label: "",
  url: "",
};

export function ItemDetailScreen({
  projectId,
  itemId,
  onBack,
}: ItemDetailScreenProps) {
  const {
    addComment,
    currentUser,
    deleteAttachment,
    deleteItem,
    duplicateItem,
    getProject,
    isProjectLoading,
    loadProject,
    moveItem,
    updateItem,
    uploadAttachment,
  } = useKompleteFlow();
  const theme = useTheme();
  const { t } = useI18n();
  const colorScheme = useColorScheme() ?? "light";
  const itemDetailScrollRef = useRef<ScrollView | null>(null);
  const descriptionInputFocusedRef = useRef(false);
  const descriptionEditorYRef = useRef(0);
  const commentInputFocusedRef = useRef(false);
  const commentComposerYRef = useRef(0);
  const focusedKeyboardInsetRef = useRef(0);
  const focusedInputScrollTimeoutsRef = useRef<ReturnType<typeof setTimeout>[]>(
    [],
  );
  const project = getProject(projectId);
  const item = project?.items.find((candidate) => candidate.id === itemId);
  const loading = isProjectLoading(projectId);
  const itemEditDraftSignature = useMemo(
    () => (item ? buildItemEditDraftSignature(item) : null),
    [item],
  );

  const [mode, setMode] = useState<ItemDetailMode>("view");
  const [editDraft, setEditDraft] = useState<ItemEditDraft>(() =>
    item ? buildItemEditDraft(item) : emptyItemEditDraft,
  );
  const syncedEditDraftSignatureRef = useRef<string | null>(
    itemEditDraftSignature,
  );
  const [commentBody, setCommentBody] = useState("");
  const [isKeyboardSpaceActive, setIsKeyboardSpaceActive] = useState(false);
  const [focusedKeyboardInset, setFocusedKeyboardInset] = useState(0);
  const [activityFilter, setActivityFilter] =
    useState<(typeof activityFilters)[number]>("all");
  const [isSavingTask, setIsSavingTask] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [attachmentMessage, setAttachmentMessage] = useState<string | null>(
    null,
  );
  const [descriptionImageError, setDescriptionImageError] = useState<
    string | null
  >(null);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);
  const [attachmentUploadKind, setAttachmentUploadKind] =
    useState<AttachmentUploadKind | null>(null);
  const [isPickingDescriptionImage, setIsPickingDescriptionImage] =
    useState(false);
  const [isDescriptionLinkModalOpen, setIsDescriptionLinkModalOpen] =
    useState(false);
  const [descriptionLinkDraft, setDescriptionLinkDraft] =
    useState<DescriptionLinkDraft>(emptyDescriptionLinkDraft);
  const [descriptionLinkError, setDescriptionLinkError] = useState<
    string | null
  >(null);
  const [descriptionSelection, setDescriptionSelection] =
    useState<RichDescriptionSelection>({ start: 0, end: 0 });
  const [descriptionSelectionOverride, setDescriptionSelectionOverride] =
    useState<RichDescriptionSelection | null>(null);
  const [descriptionLinkSelection, setDescriptionLinkSelection] =
    useState<RichDescriptionSelection | null>(null);
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isArchiveConfirmOpen, setIsArchiveConfirmOpen] = useState(false);
  const [isDeletingItem, setIsDeletingItem] = useState(false);
  const [isDuplicatingItem, setIsDuplicatingItem] = useState(false);
  const [isArchivingItem, setIsArchivingItem] = useState(false);
  const [isQuickChangingStage, setIsQuickChangingStage] = useState(false);
  const [isQuickChangingPriority, setIsQuickChangingPriority] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [isStagePickerOpen, setIsStagePickerOpen] = useState(false);
  const [isAssigneeModalOpen, setIsAssigneeModalOpen] = useState(false);
  const [isQuickAssigning, setIsQuickAssigning] = useState(false);
  const [assigneeSearchQuery, setAssigneeSearchQuery] = useState("");
  const [isBlockedReasonTaskPickerOpen, setIsBlockedReasonTaskPickerOpen] =
    useState(false);
  const [blockedReasonTaskSearchQuery, setBlockedReasonTaskSearchQuery] =
    useState("");
  const [isPriorityPickerOpen, setIsPriorityPickerOpen] = useState(false);
  const [isAttachmentSheetOpen, setIsAttachmentSheetOpen] = useState(false);
  const [pendingAttachmentSource, setPendingAttachmentSource] =
    useState<AttachmentSource | null>(null);
  const [pendingDeleteAttachment, setPendingDeleteAttachment] =
    useState<ApiAttachment | null>(null);
  const [isDeletingAttachment, setIsDeletingAttachment] = useState(false);
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleDraftStart, setScheduleDraftStart] = useState<string | null>(
    null,
  );
  const [scheduleDraftEnd, setScheduleDraftEnd] = useState<string | null>(null);
  const [scheduleDraftError, setScheduleDraftError] = useState<string | null>(
    null,
  );
  const [schedulePickerTarget, setSchedulePickerTarget] = useState<
    "start" | "end" | null
  >(null);
  const [schedulePickerValue, setSchedulePickerValue] = useState<Date | null>(
    null,
  );

  const itemAttachments =
    project?.attachments.filter(
      (attachment) =>
        attachment.work_item_id === itemId && isDirectAttachment(attachment),
    ) ?? [];
  const hasDescriptionAttachments =
    project?.attachments.some(
      (attachment) =>
        attachment.work_item_id === itemId && !isDirectAttachment(attachment),
    ) ?? false;
  const itemComments =
    project?.comments.filter((comment) => comment.work_item_id === itemId) ??
    [];
  const itemActivity =
    project?.activity_events.filter((event) => event.work_item_id === itemId) ??
    [];

  useEffect(() => {
    void loadProject(projectId).catch(() => undefined);
    // loadProject comes from provider context and is intentionally excluded to avoid reload loops.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (!item || mode === "edit") {
      return;
    }
    if (syncedEditDraftSignatureRef.current === itemEditDraftSignature) {
      return;
    }
    syncedEditDraftSignatureRef.current = itemEditDraftSignature;
    setEditDraft(buildItemEditDraft(item));
  }, [item, itemEditDraftSignature, mode]);

  useEffect(() => {
    if (descriptionSelectionOverride) {
      setDescriptionSelectionOverride(null);
    }
  }, [descriptionSelectionOverride]);

  const clearScheduledFocusedInputScroll = useCallback(() => {
    focusedInputScrollTimeoutsRef.current.forEach((timeout) => {
      clearTimeout(timeout);
    });
    focusedInputScrollTimeoutsRef.current = [];
  }, []);

  const updateFocusedKeyboardInset = useCallback((inset: number) => {
    focusedKeyboardInsetRef.current = inset;
    setFocusedKeyboardInset(inset);
  }, []);

  const activateFocusedKeyboardSpace = useCallback(() => {
    setIsKeyboardSpaceActive(true);
    if (Platform.OS === "android") {
      updateFocusedKeyboardInset(
        Math.max(
          focusedKeyboardInsetRef.current,
          androidFocusedKeyboardFallbackInset,
        ),
      );
    }
  }, [updateFocusedKeyboardInset]);

  const scrollMeasuredInputIntoView = useCallback(
    (getY: () => number) => {
      clearScheduledFocusedInputScroll();
      focusedInputScrollTimeoutsRef.current = [0, 120, 320, 600].map((delay) =>
        setTimeout(() => {
          itemDetailScrollRef.current?.scrollTo({
            y: Math.max(0, getY() - focusedInputScrollMargin),
            animated: true,
          });
        }, delay),
      );
    },
    [clearScheduledFocusedInputScroll],
  );

  const scrollDescriptionInputIntoView = useCallback(() => {
    scrollMeasuredInputIntoView(() => descriptionEditorYRef.current);
  }, [scrollMeasuredInputIntoView]);

  const scrollCommentInputIntoView = useCallback(() => {
    scrollMeasuredInputIntoView(() => commentComposerYRef.current);
  }, [scrollMeasuredInputIntoView]);

  const scrollFocusedInputIntoView = useCallback(() => {
    if (descriptionInputFocusedRef.current) {
      scrollDescriptionInputIntoView();
      return;
    }
    if (commentInputFocusedRef.current) {
      scrollCommentInputIntoView();
    }
  }, [scrollCommentInputIntoView, scrollDescriptionInputIntoView]);

  useEffect(() => {
    const keyboardShowSubscription = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (event) => {
        if (Platform.OS === "android") {
          updateFocusedKeyboardInset(
            Math.max(
              event.endCoordinates?.height ?? 0,
              androidFocusedKeyboardFallbackInset,
            ),
          );
        }
        scrollFocusedInputIntoView();
      },
    );
    const keyboardHideSubscription = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => {
        setIsKeyboardSpaceActive(false);
        updateFocusedKeyboardInset(0);
      },
    );

    return () => {
      keyboardShowSubscription.remove();
      keyboardHideSubscription.remove();
      clearScheduledFocusedInputScroll();
    };
  }, [
    clearScheduledFocusedInputScroll,
    scrollFocusedInputIntoView,
    updateFocusedKeyboardInset,
  ]);

  if (!item && loading) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center bg-background"
        edges={["bottom"]}
      >
        <Typography variant="body">{t("task.loading")}</Typography>
      </SafeAreaView>
    );
  }

  if (!item || !project) {
    return (
      <SafeAreaView
        className="flex-1 items-center justify-center bg-background"
        edges={["bottom"]}
      >
        <Typography variant="body">{t("task.itemNotFound")}</Typography>
      </SafeAreaView>
    );
  }

  const currentItem = item;
  const isEditMode = mode === "edit";
  const scrollContentBottomPadding =
    scrollContentBaseBottomPadding +
    (Platform.OS === "android" && isKeyboardSpaceActive
      ? Math.max(focusedKeyboardInset, androidFocusedKeyboardFallbackInset)
      : 0);
  const webScreenRootStyle = process.env.EXPO_OS === "web"
    ? ({
        position: "relative",
      } as const)
    : undefined;
  const orderedStages = project.stages
    .slice()
    .sort((left, right) => left.order - right.order);
  const stage = orderedStages.find(
    (candidate) => candidate.id === currentItem.stage_id,
  );
  const draftStage = orderedStages.find(
    (candidate) => candidate.id === editDraft.stageId,
  );
  const preview = buildRichDescriptionFromMarkdown(editDraft.descriptionDraft);
  const previewBlocks = preview.blocks;
  const memberNameByUserID = new Map(
    project.members.map((member) => [
      member.user_id,
      getUserDisplayName(member, member.user_id),
    ]),
  );
  const assigneeName = workItemAssigneeName(
    currentItem,
    memberNameByUserID,
    t("common.unassigned"),
    t("common.unknownTeammate"),
  );
  const draftAssigneeName = editDraft.assigneeUserId
    ? (memberNameByUserID.get(editDraft.assigneeUserId) ??
      t("common.unknownTeammate"))
    : editDraft.assigneeDisplayName
      ? editDraft.assigneeDisplayName
      : t("common.unassigned");
  const assigneeModalUserId = isEditMode
    ? editDraft.assigneeUserId
    : (currentItem.assignee_user_id ?? null);
  const assigneeModalDisplayName = isEditMode
    ? editDraft.assigneeDisplayName
    : (currentItem.assignee_display_name ?? null);
  const visibleActivity = itemActivity
    .filter((event) => matchesActivityFilter(event, activityFilter))
    .sort(compareActivityByCreatedAtDesc);
  const imageAttachments = itemAttachments.filter(isImageAttachment);
  const fileAttachments = itemAttachments.filter(
    (attachment) => !isImageAttachment(attachment),
  );
  const filteredMembers = filterAssignees(
    project.members,
    assigneeSearchQuery,
  ).filter((member) => member.user_id !== currentUser?.id);
  const canUseAssigneeSearchAsDisplayName =
    assigneeSearchQuery.trim() !== "" &&
    filterAssignees(project.members, assigneeSearchQuery).length === 0;
  const selectedAssigneeValue = canUseAssigneeSearchAsDisplayName
    ? assigneeDisplayValue
    : (assigneeModalUserId ??
      (assigneeModalDisplayName
        ? assigneeDisplayValue
        : assigneeUnassignedValue));
  const filteredBlockedReasonTasks = filterBlockingTaskCandidates(
    project.items,
    currentItem.id,
    orderedStages,
    memberNameByUserID,
    blockedReasonTaskSearchQuery,
  );
  function updateDraft(updater: (draft: ItemEditDraft) => ItemEditDraft) {
    setEditDraft(updater);
    setEditError(null);
    setDescriptionImageError(null);
  }

  function handleCommentComposerLayout(event: LayoutChangeEvent) {
    commentComposerYRef.current = event.nativeEvent.layout.y;
  }

  function handleDescriptionEditorLayout(event: LayoutChangeEvent) {
    descriptionEditorYRef.current = event.nativeEvent.layout.y;
  }

  function applyControlledDescriptionSelection(
    selection: RichDescriptionSelection,
  ) {
    setDescriptionSelection(selection);
    setDescriptionSelectionOverride(selection);
  }

  function applyDescriptionTemplate(template: RichDescriptionTemplate) {
    const targetSelection = normalizeDescriptionSelection(
      editDraft.descriptionDraft,
      descriptionSelection,
    );
    const nextDescription = applyRichDescriptionTemplateEdit(
      editDraft.descriptionDraft,
      template,
      targetSelection,
    );

    applyControlledDescriptionSelection(nextDescription.selection);
    updateDraft((draft) => ({
      ...draft,
      descriptionDraft: nextDescription.value,
    }));
  }

  function handleDescriptionSelectionChange(
    event: TextInputSelectionChangeEvent,
  ) {
    setDescriptionSelectionOverride(null);
    setDescriptionSelection(
      normalizeDescriptionSelection(
        editDraft.descriptionDraft,
        event.nativeEvent.selection,
      ),
    );
  }

  function resetEditOverlays() {
    setIsStagePickerOpen(false);
    setIsPriorityPickerOpen(false);
    setIsAssigneeModalOpen(false);
    setIsDescriptionLinkModalOpen(false);
    setDescriptionLinkDraft(emptyDescriptionLinkDraft);
    setDescriptionLinkError(null);
    setDescriptionLinkSelection(null);
    setAssigneeSearchQuery("");
    setIsBlockedReasonTaskPickerOpen(false);
    setBlockedReasonTaskSearchQuery("");
    setIsScheduleModalOpen(false);
    setScheduleDraftStart(null);
    setScheduleDraftEnd(null);
    setScheduleDraftError(null);
    setSchedulePickerTarget(null);
    setSchedulePickerValue(null);
    setDescriptionImageError(null);
    setIsPickingDescriptionImage(false);
  }

  function closeAssigneeModal() {
    setIsAssigneeModalOpen(false);
    setAssigneeSearchQuery("");
  }

  function openAssigneeModal() {
    setEditError(null);
    setIsAssigneeModalOpen(true);
  }

  function openStagePicker() {
    setEditError(null);
    setIsStagePickerOpen(true);
  }

  function openPriorityPicker() {
    setEditError(null);
    setIsPriorityPickerOpen(true);
  }

  function closeBlockedReasonTaskPicker() {
    setIsBlockedReasonTaskPickerOpen(false);
    setBlockedReasonTaskSearchQuery("");
  }

  function openBlockedReasonTaskPicker() {
    setEditError(null);
    setIsBlockedReasonTaskPickerOpen(true);
  }

  function selectBlockedReasonTask(task: ApiWorkItem) {
    updateDraft((draft) => ({
      ...draft,
      blocked: true,
      blockedReason: blockedReasonFromTask(task, t),
    }));
    closeBlockedReasonTaskPicker();
  }

  function startEditing() {
    const nextDraft = buildItemEditDraft(currentItem);
    setEditDraft(nextDraft);
    setDescriptionSelection({
      start: nextDraft.descriptionDraft.length,
      end: nextDraft.descriptionDraft.length,
    });
    setEditError(null);
    resetEditOverlays();
    setMode("edit");
  }

  async function uploadDocumentAsset() {
    try {
      setAttachmentError(null);
      setAttachmentMessage(null);
      setAttachmentUploadKind("file");
      setIsUploadingAttachment(true);

      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      await uploadAttachment(projectId, itemId, {
        file_name: asset.name,
        content_type: asset.mimeType ?? "application/octet-stream",
        size_bytes: asset.size ?? 0,
        file_uri: asset.uri,
        source: "direct",
      });
      setAttachmentMessage(t("task.uploaded", { name: asset.name }));
    } catch (error) {
      setAttachmentError(
        error instanceof Error ? error.message : t("task.fileUploadFailed"),
      );
    } finally {
      setAttachmentUploadKind(null);
      setIsUploadingAttachment(false);
    }
  }

  async function uploadPhotoAssets() {
    try {
      setAttachmentError(null);
      setAttachmentMessage(null);
      setAttachmentUploadKind("image");
      setIsUploadingAttachment(true);

      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setAttachmentError(t("task.uploadPhotosPermission"));
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: true,
        mediaTypes: ["images"],
        orderedSelection: true,
        quality: 1,
        selectionLimit: 0,
      });
      if (result.canceled || result.assets.length === 0) {
        return;
      }

      for (const asset of result.assets) {
        await uploadPickedImage(
          projectId,
          itemId,
          asset,
          uploadAttachment,
          "direct",
        );
      }

      const uploadedCount = result.assets.length;
      setAttachmentMessage(
        uploadedCount === 1
          ? t("task.photoUploaded")
          : t("task.photosUploaded", { count: uploadedCount }),
      );
    } catch (error) {
      setAttachmentError(
        error instanceof Error ? error.message : t("task.photosUploadFailed"),
      );
    } finally {
      setAttachmentUploadKind(null);
      setIsUploadingAttachment(false);
    }
  }

  async function capturePhoto() {
    try {
      setAttachmentError(null);
      setAttachmentMessage(null);
      setAttachmentUploadKind("image");
      setIsUploadingAttachment(true);

      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setAttachmentError(t("task.cameraPermission"));
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        quality: 1,
      });
      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      await uploadPickedImage(
        projectId,
        itemId,
        asset,
        uploadAttachment,
        "direct",
      );
      setAttachmentMessage(
        t("task.uploaded", { name: resolveImageAssetName(asset) }),
      );
    } catch (error) {
      setAttachmentError(
        error instanceof Error ? error.message : t("task.photoUploadFailed"),
      );
    } finally {
      setAttachmentUploadKind(null);
      setIsUploadingAttachment(false);
    }
  }

  function queueAttachmentSource(source: AttachmentSource) {
    setPendingAttachmentSource(source);
    setIsAttachmentSheetOpen(false);
  }

  function runPendingAttachmentSource(source: AttachmentSource) {
    switch (source) {
      case "camera":
        void capturePhoto();
        return;
      case "photos":
        void uploadPhotoAssets();
        return;
      case "files":
        void uploadDocumentAsset();
        return;
    }
  }

  async function insertDescriptionImage() {
    const targetSelection = normalizeDescriptionSelection(
      editDraft.descriptionDraft,
      descriptionSelection,
    );
    const selectedAlt = selectedDescriptionText(
      editDraft.descriptionDraft,
      targetSelection,
    )
      .replace(/\s+/g, " ")
      .trim();

    try {
      setDescriptionImageError(null);
      setIsPickingDescriptionImage(true);

      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setDescriptionImageError(t("task.addImagePermission"));
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        allowsMultipleSelection: false,
        mediaTypes: ["images"],
        quality: 1,
        selectionLimit: 1,
      });
      if (result.canceled || result.assets.length === 0) {
        return;
      }

      const asset = result.assets[0];
      const attachment = await uploadPickedImage(
        projectId,
        itemId,
        asset,
        uploadAttachment,
        "description",
      );
      if (!attachment.download_url) {
        throw new Error(t("task.imageNoPreview"));
      }
      const uploadedImageURL = attachment.download_url;

      const nextDescription = applyRichDescriptionImageEdit(
        editDraft.descriptionDraft,
        uploadedImageURL,
        selectedAlt ||
          descriptionImageAlt(attachment.file_name, t("common.image")),
        targetSelection,
      );
      applyControlledDescriptionSelection(nextDescription.selection);
      updateDraft((draft) => ({
        ...draft,
        descriptionDraft: nextDescription.value,
      }));
    } catch (error) {
      setDescriptionImageError(
        error instanceof Error ? error.message : t("task.addImageFailed"),
      );
    } finally {
      setIsPickingDescriptionImage(false);
    }
  }

  function openDescriptionLinkModal() {
    const targetSelection = normalizeDescriptionSelection(
      editDraft.descriptionDraft,
      descriptionSelection,
    );
    const selectedLabel = selectedDescriptionText(
      editDraft.descriptionDraft,
      targetSelection,
    )
      .replace(/\s+/g, " ")
      .trim();

    setDescriptionLinkDraft({
      ...emptyDescriptionLinkDraft,
      label: selectedLabel,
    });
    setDescriptionLinkSelection(targetSelection);
    setDescriptionLinkError(null);
    setIsDescriptionLinkModalOpen(true);
  }

  function closeDescriptionLinkModal() {
    setIsDescriptionLinkModalOpen(false);
    setDescriptionLinkError(null);
    setDescriptionLinkSelection(null);
  }

  function submitDescriptionLink() {
    const label = descriptionLinkDraft.label.trim();
    const url = descriptionLinkDraft.url.trim();

    if (!label) {
      setDescriptionLinkError(t("task.linkTextRequired"));
      return;
    }

    if (!url) {
      setDescriptionLinkError(t("task.linkUrlRequired"));
      return;
    }

    let normalizedURL: string;
    try {
      const parsedURL = new URL(url);
      if (parsedURL.protocol !== "http:" && parsedURL.protocol !== "https:") {
        throw new Error("unsupported protocol");
      }
      normalizedURL = parsedURL.toString();
    } catch {
      setDescriptionLinkError(t("task.invalidUrl"));
      return;
    }

    const nextDescription = applyRichDescriptionLinkEdit(
      editDraft.descriptionDraft,
      label,
      normalizedURL,
      descriptionLinkSelection ?? descriptionSelection,
    );
    applyControlledDescriptionSelection(nextDescription.selection);
    updateDraft((draft) => ({
      ...draft,
      descriptionDraft: nextDescription.value,
    }));
    setDescriptionLinkDraft(emptyDescriptionLinkDraft);
    setDescriptionLinkError(null);
    setDescriptionLinkSelection(null);
    setIsDescriptionLinkModalOpen(false);
  }

  function handleAttachmentLongPress(attachment: ApiAttachment) {
    if (!isDirectAttachment(attachment)) {
      return;
    }

    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [t("task.deleteAttachment"), t("common.cancel")],
          destructiveButtonIndex: 0,
          cancelButtonIndex: 1,
          title: attachment.file_name,
        },
        (buttonIndex) => {
          if (buttonIndex === 0) {
            void confirmDeleteAttachment(attachment);
          }
        },
      );
      return;
    }

    setPendingDeleteAttachment(attachment);
  }

  async function confirmDeleteAttachment(attachment: ApiAttachment) {
    try {
      setAttachmentError(null);
      setAttachmentMessage(null);
      setIsDeletingAttachment(true);
      await deleteAttachment(projectId, itemId, attachment.id);
      setPendingDeleteAttachment(null);
      setAttachmentMessage(
        t("task.attachmentDeleted", { name: attachment.file_name }),
      );
    } catch (error) {
      setAttachmentError(
        error instanceof Error
          ? error.message
          : t("task.deleteAttachmentFailed"),
      );
    } finally {
      setIsDeletingAttachment(false);
    }
  }

  function cancelEditing() {
    const nextDraft = buildItemEditDraft(currentItem);
    setEditDraft(nextDraft);
    setDescriptionSelection({
      start: nextDraft.descriptionDraft.length,
      end: nextDraft.descriptionDraft.length,
    });
    setEditError(null);
    resetEditOverlays();
    setMode("view");
  }

  async function submitComment() {
    const trimmedComment = commentBody.trim();
    if (!trimmedComment) {
      return;
    }

    try {
      setIsPostingComment(true);
      await addComment(projectId, itemId, trimmedComment);
      setCommentBody("");
    } finally {
      setIsPostingComment(false);
    }
  }

  function openScheduleModal() {
    setScheduleDraftStart(editDraft.startTime);
    setScheduleDraftEnd(editDraft.endTime);
    setScheduleDraftError(null);
    setSchedulePickerTarget(null);
    setSchedulePickerValue(null);
    setIsScheduleModalOpen(true);
  }

  function applyPickedScheduleDate(target: "start" | "end", value: Date) {
    if (target === "start") {
      setScheduleDraftStart(normalizePickedDate(value, "start"));
    } else {
      setScheduleDraftEnd(normalizePickedDate(value, "end"));
    }
    setScheduleDraftError(null);
  }

  function openSchedulePicker(target: "start" | "end") {
    setScheduleDraftError(null);
    const nextValue = pickerValueForStoredDate(
      target === "start" ? scheduleDraftStart : scheduleDraftEnd,
    );

    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        mode: "date",
        value: nextValue,
        onChange: (event, value) => {
          if (event.type === "dismissed" || !value) {
            return;
          }
          applyPickedScheduleDate(target, value);
        },
      });
      return;
    }

    setSchedulePickerValue(nextValue);
    setSchedulePickerTarget(target);
  }

  function submitSchedule() {
    const validationError = dateRangeValidationError(
      scheduleDraftStart,
      scheduleDraftEnd,
      {
        invalid: t("task.invalidSchedule"),
        endAfterStart: t("task.scheduleEndAfterStart"),
      },
    );
    if (validationError) {
      setScheduleDraftError(validationError);
      return;
    }

    setScheduleDraftError(null);
    updateDraft((draft) => ({
      ...draft,
      startTime: scheduleDraftStart,
      endTime: scheduleDraftEnd,
    }));
    setSchedulePickerValue(null);
    setIsScheduleModalOpen(false);
  }

  function resolveAssigneeSelection(
    value: string,
  ): AssigneeSelection | undefined {
    if (value === assigneeSelfValue) {
      if (!currentUser?.id) {
        return undefined;
      }
      return {
        assigneeUserId: currentUser.id,
        assigneeDisplayName: null,
      };
    }
    if (value === assigneeUnassignedValue) {
      return {
        assigneeUserId: null,
        assigneeDisplayName: null,
      };
    }
    return {
      assigneeUserId: value,
      assigneeDisplayName: null,
    };
  }

  function typedAssigneeSelection(): AssigneeSelection | null {
    const displayName = assigneeSearchQuery.trim();
    if (!displayName || !canUseAssigneeSearchAsDisplayName) {
      return null;
    }
    return {
      assigneeUserId: null,
      assigneeDisplayName: displayName,
    };
  }

  function sameAssigneeSelection(
    selection: AssigneeSelection,
    current: AssigneeSelection,
  ) {
    return (
      selection.assigneeUserId === current.assigneeUserId &&
      selection.assigneeDisplayName === current.assigneeDisplayName
    );
  }

  function selectDraftAssignee(value: string) {
    const selection = resolveAssigneeSelection(value);
    if (!selection) {
      return;
    }
    closeAssigneeModal();
    if (
      !sameAssigneeSelection(selection, {
        assigneeUserId: editDraft.assigneeUserId,
        assigneeDisplayName: editDraft.assigneeDisplayName,
      })
    ) {
      updateDraft((draft) => ({
        ...draft,
        assigneeUserId: selection.assigneeUserId,
        assigneeDisplayName: selection.assigneeDisplayName,
      }));
    }
  }

  function selectDraftTypedAssignee() {
    const selection = typedAssigneeSelection();
    if (!selection) {
      closeAssigneeModal();
      return;
    }
    closeAssigneeModal();
    if (
      !sameAssigneeSelection(selection, {
        assigneeUserId: editDraft.assigneeUserId,
        assigneeDisplayName: editDraft.assigneeDisplayName,
      })
    ) {
      updateDraft((draft) => ({
        ...draft,
        assigneeUserId: selection.assigneeUserId,
        assigneeDisplayName: selection.assigneeDisplayName,
      }));
    }
  }

  async function quickAssignSelection(selection: AssigneeSelection) {
    if (isQuickAssigning) {
      return;
    }
    const currentSelection = {
      assigneeUserId: currentItem.assignee_user_id ?? null,
      assigneeDisplayName: currentItem.assignee_display_name ?? null,
    };
    if (sameAssigneeSelection(selection, currentSelection)) {
      closeAssigneeModal();
      return;
    }

    try {
      setIsQuickAssigning(true);
      setEditError(null);
      await updateItem(projectId, itemId, {
        assignee_user_id: selection.assigneeUserId,
        assignee_display_name: selection.assigneeDisplayName,
      });
      closeAssigneeModal();
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : t("task.assignFailed"),
      );
    } finally {
      setIsQuickAssigning(false);
    }
  }

  async function quickAssignAssignee(value: string) {
    const selection = resolveAssigneeSelection(value);
    if (!selection) {
      return;
    }
    await quickAssignSelection(selection);
  }

  async function quickAssignTypedAssignee() {
    const selection = typedAssigneeSelection();
    if (!selection) {
      closeAssigneeModal();
      return;
    }
    await quickAssignSelection(selection);
  }

  function commitAssigneeSearchOrClose() {
    if (isQuickAssigning) {
      return;
    }
    void (isEditMode ? selectDraftTypedAssignee() : quickAssignTypedAssignee());
  }

  async function quickChangeStage(nextStageId: string) {
    if (isQuickChangingStage) {
      return;
    }

    if (nextStageId === currentItem.stage_id) {
      setIsStagePickerOpen(false);
      return;
    }

    try {
      setIsQuickChangingStage(true);
      setEditError(null);
      await moveItem(projectId, itemId, nextStageId);
      setIsStagePickerOpen(false);
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : t("task.updateFailed"),
      );
    } finally {
      setIsQuickChangingStage(false);
    }
  }

  async function quickChangePriority(nextPriority: string) {
    if (isQuickChangingPriority) {
      return;
    }

    if (nextPriority === currentItem.priority) {
      setIsPriorityPickerOpen(false);
      return;
    }

    try {
      setIsQuickChangingPriority(true);
      setEditError(null);
      await updateItem(projectId, itemId, { priority: nextPriority });
      setIsPriorityPickerOpen(false);
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : t("task.updateFailed"),
      );
    } finally {
      setIsQuickChangingPriority(false);
    }
  }

  async function submitTaskEdits() {
    const validationError = dateRangeValidationError(
      editDraft.startTime,
      editDraft.endTime,
      {
        invalid: t("task.invalidSchedule"),
        endAfterStart: t("task.scheduleEndAfterStart"),
      },
    );
    if (validationError) {
      setEditError(validationError);
      return;
    }

    try {
      setIsSavingTask(true);
      setEditError(null);
      const nextDescription = buildRichDescriptionFromMarkdown(
        editDraft.descriptionDraft,
      );
      const patch: UpdateWorkItemInput = {};
      const currentAssignee = currentItem.assignee_user_id ?? null;
      const currentAssigneeDisplayName =
        currentItem.assignee_display_name ?? null;
      const currentStartTime = currentItem.start_time ?? null;
      const currentEndTime = currentItem.end_time ?? null;
      const descriptionChanged =
        nextDescription.descriptionJSON !== currentItem.description_json ||
        nextDescription.descriptionText !== currentItem.description_text;
      const shouldSubmitDescription =
        descriptionChanged || hasDescriptionAttachments;

      if (editDraft.title !== currentItem.title) {
        patch.title = editDraft.title;
      }
      if (shouldSubmitDescription) {
        patch.description_json = nextDescription.descriptionJSON;
        patch.description_text = nextDescription.descriptionText;
      }
      if (editDraft.assigneeUserId !== currentAssignee) {
        patch.assignee_user_id = editDraft.assigneeUserId;
      }
      if (editDraft.assigneeDisplayName !== currentAssigneeDisplayName) {
        patch.assignee_display_name = editDraft.assigneeDisplayName;
      }
      if (editDraft.startTime !== currentStartTime) {
        patch.start_time = editDraft.startTime;
      }
      if (editDraft.endTime !== currentEndTime) {
        patch.end_time = editDraft.endTime;
      }
      if (editDraft.priority !== currentItem.priority) {
        patch.priority = editDraft.priority;
      }
      const nextLabels = parseLabelDraft(editDraft.labelsText);
      if (!labelsEqual(nextLabels, currentItem.labels)) {
        patch.labels = nextLabels;
      }
      const nextEstimatePoints = parseEstimatePointsDraft(
        editDraft.estimatePointsText,
      );
      if (nextEstimatePoints.error) {
        setEditError(t("task.invalidEstimatePoints"));
        return;
      }
      const currentEstimatePoints = currentItem.estimate_points ?? null;
      if (nextEstimatePoints.value !== currentEstimatePoints) {
        patch.estimate_points = nextEstimatePoints.value;
      }
      const nextBlockedReason = editDraft.blocked
        ? editDraft.blockedReason.trim()
        : "";
      const currentBlockedReason = currentItem.blocked
        ? currentItem.blocked_reason
        : "";
      if (editDraft.blocked !== currentItem.blocked) {
        patch.blocked = editDraft.blocked;
      }
      if (nextBlockedReason !== currentBlockedReason) {
        patch.blocked_reason = nextBlockedReason;
      }

      const shouldMoveStage = editDraft.stageId !== currentItem.stage_id;
      const hasPatch = Object.keys(patch).length > 0;

      if (!hasPatch && !shouldMoveStage) {
        cancelEditing();
        return;
      }

      if (hasPatch) {
        await updateItem(projectId, itemId, patch);
      }
      if (shouldMoveStage) {
        await moveItem(projectId, itemId, editDraft.stageId);
      }
      resetEditOverlays();
      setMode("view");
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : t("task.updateFailed"),
      );
    } finally {
      setIsSavingTask(false);
    }
  }

  async function confirmDeleteItem() {
    if (isDeletingItem) {
      return;
    }

    try {
      setIsDeletingItem(true);
      setEditError(null);
      await deleteItem(projectId, itemId);
      setIsDeleteConfirmOpen(false);
      onBack?.();
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : t("task.deleteFailed"),
      );
      setIsDeleteConfirmOpen(false);
    } finally {
      setIsDeletingItem(false);
    }
  }

  async function toggleArchiveItem() {
    if (isArchivingItem) {
      return;
    }

    const shouldArchive = !currentItem.archived_at;
    try {
      setIsArchivingItem(true);
      setEditError(null);
      await updateArchiveState(shouldArchive);
      setIsArchiveConfirmOpen(false);
      if (shouldArchive) {
        onBack?.();
      }
    } catch {
      setEditError(
        shouldArchive ? t("task.archiveFailed") : t("task.restoreFailed"),
      );
      setIsArchiveConfirmOpen(false);
    } finally {
      setIsArchivingItem(false);
    }
  }

  async function updateArchiveState(archived: boolean) {
    try {
      await updateItem(projectId, itemId, { archived });
    } catch (error) {
      if (!archived && isRecoverableNetworkError(error)) {
        await updateItem(projectId, itemId, { archived });
        return;
      }
      throw error;
    }
  }

  async function duplicateCurrentItem() {
    if (isDuplicatingItem) {
      return;
    }

    try {
      setIsDuplicatingItem(true);
      setEditError(null);
      await duplicateItem(projectId, itemId);
      onBack?.();
    } catch (error) {
      setEditError(
        error instanceof Error ? error.message : t("task.duplicateFailed"),
      );
    } finally {
      setIsDuplicatingItem(false);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: isEditMode ? t("task.edit") : "",
        }}
      />
      <SafeAreaView
        className="flex-1 bg-background"
        edges={["top", "bottom"]}
        style={webScreenRootStyle}
      >
        <View
          className="h-16 flex-row items-center justify-between px-5"
          style={webContentFrameStyle}
        >
          {isEditMode ? (
            <HeaderPillButton
              accessibilityLabel="Cancel task edits"
              backgroundColor={theme.card}
              borderColor={theme.border}
              label={t("common.cancel")}
              onPress={cancelEditing}
              textColor={theme.foreground}
              width={104}
            />
          ) : (
            <HeaderIconButton
              accessibilityLabel={t("common.back")}
              backgroundColor={theme.card}
              borderColor={theme.border}
              onPress={onBack}
            >
              <ChevronLeft
                color={theme.foreground}
                size={30}
                strokeWidth={2.4}
              />
            </HeaderIconButton>
          )}

          {!isEditMode ? (
            <View className="flex-row items-center gap-2">
              <HeaderIconButton
                accessibilityLabel={
                  currentItem.archived_at
                    ? t("task.restore")
                    : t("task.archive")
                }
                backgroundColor={theme.card}
                borderColor={theme.border}
                disabled={isArchivingItem}
                onPress={() => {
                  if (currentItem.archived_at) {
                    void toggleArchiveItem();
                    return;
                  }
                  setIsArchiveConfirmOpen(true);
                }}
              >
                {currentItem.archived_at ? (
                  <RotateCcw
                    color={theme.foreground}
                    size={20}
                    strokeWidth={2.1}
                  />
                ) : (
                  <Archive
                    color={theme.foreground}
                    size={20}
                    strokeWidth={2.1}
                  />
                )}
              </HeaderIconButton>
              <HeaderIconButton
                accessibilityLabel={t("task.duplicate")}
                backgroundColor={theme.card}
                borderColor={theme.border}
                disabled={isDuplicatingItem}
                onPress={() => {
                  void duplicateCurrentItem();
                }}
              >
                <Copy color={theme.foreground} size={20} strokeWidth={2.1} />
              </HeaderIconButton>
              <HeaderIconButton
                accessibilityLabel={t("task.delete")}
                backgroundColor={theme.card}
                borderColor={theme.border}
                disabled={isDeletingItem}
                onPress={() => setIsDeleteConfirmOpen(true)}
              >
                <Trash2 color={theme.destructive} size={20} strokeWidth={2.1} />
              </HeaderIconButton>
              <HeaderIconButton
                accessibilityLabel={t("task.edit")}
                backgroundColor={theme.card}
                borderColor={theme.border}
                onPress={startEditing}
              >
                <Pencil color={theme.foreground} size={20} strokeWidth={2.1} />
              </HeaderIconButton>
            </View>
          ) : (
            <HeaderPillButton
              accessibilityLabel="Save task changes"
              backgroundColor={theme.primary}
              borderColor={theme.primary}
              disabled={isSavingTask}
              label={isSavingTask ? t("common.saving") : t("common.save")}
              onPress={() => {
                void submitTaskEdits();
              }}
              textColor="#FFFFFF"
              width={104}
            />
          )}
        </View>
        <ScrollView
          automaticallyAdjustKeyboardInsets
          className="flex-1"
          ref={itemDetailScrollRef}
          testID="item-detail-scroll"
          contentContainerClassName="gap-5 px-5 pt-4"
          contentContainerStyle={withWebContentFrame({
            paddingBottom: scrollContentBottomPadding,
          })}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
        >
          {currentItem.archived_at ? (
            <Card className="border-border/70 bg-muted/30 p-4">
              <Typography variant="label" className="text-muted-foreground">
                {t("task.archived")}
              </Typography>
              <Typography variant="body" className="mt-1 text-muted-foreground">
                {t("task.archivedCopy")}
              </Typography>
            </Card>
          ) : null}

          {isEditMode ? (
            <Card className="gap-5 p-5">
              <View className="gap-1">
                <Typography variant="label">
                  {currentItem.key} · {project.project.name}
                </Typography>
                <Typography variant="h3">{t("task.edit")}</Typography>
              </View>

              <Input
                accessibilityLabel={t("task.titleInput")}
                label={t("task.title")}
                onChangeText={(value) => {
                  updateDraft((draft) => ({ ...draft, title: value }));
                }}
                placeholder={t("task.titlePlaceholder")}
                value={editDraft.title}
              />

              <View
                className="gap-3"
                onLayout={handleDescriptionEditorLayout}
                testID="task-description-editor"
              >
                <Typography
                  variant="caption"
                  className="font-bold text-muted-foreground"
                >
                  {t("task.description")}
                </Typography>
                <View className="flex-row flex-wrap items-center gap-0.5">
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionHeading")}
                    icon={
                      <Heading1
                        color={theme.foreground}
                        size={16}
                        strokeWidth={2.1}
                      />
                    }
                    onPress={() => applyDescriptionTemplate("heading")}
                  />
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionBullets")}
                    icon={
                      <List
                        color={theme.foreground}
                        size={16}
                        strokeWidth={2.1}
                      />
                    }
                    onPress={() => applyDescriptionTemplate("bullet_list")}
                  />
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionNumbered")}
                    icon={
                      <ListOrdered
                        color={theme.foreground}
                        size={16}
                        strokeWidth={2.1}
                      />
                    }
                    onPress={() => applyDescriptionTemplate("ordered_list")}
                  />
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionChecklist")}
                    icon={
                      <ListChecks
                        color={theme.foreground}
                        size={16}
                        strokeWidth={2.1}
                      />
                    }
                    onPress={() => applyDescriptionTemplate("checklist")}
                  />
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionCallout")}
                    icon={
                      <MessageSquareQuote
                        color={theme.foreground}
                        size={16}
                        strokeWidth={2.1}
                      />
                    }
                    onPress={() => applyDescriptionTemplate("callout")}
                  />
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionLink")}
                    icon={
                      <Link2
                        color={theme.foreground}
                        size={16}
                        strokeWidth={2.1}
                      />
                    }
                    onPress={openDescriptionLinkModal}
                  />
                  <DescriptionToolButton
                    accessibilityLabel={t("task.descriptionImage")}
                    disabled={isPickingDescriptionImage || isSavingTask}
                    icon={
                      isPickingDescriptionImage ? (
                        <ActivityIndicator
                          color={theme.foreground}
                          size="small"
                        />
                      ) : (
                        <ImagePlus
                          color={theme.foreground}
                          size={16}
                          strokeWidth={2.1}
                        />
                      )
                    }
                    onPress={() => {
                      void insertDescriptionImage();
                    }}
                  />
                </View>
                <Input
                  accessibilityLabel={t("task.descriptionInput")}
                  multiline
                  onChangeText={(value) => {
                    const previousDescription = editDraft.descriptionDraft;
                    setDescriptionSelectionOverride(null);
                    setDescriptionSelection((selection) =>
                      inferDescriptionSelectionAfterTextChange(
                        previousDescription,
                        value,
                        selection,
                      ),
                    );
                    updateDraft((draft) => ({
                      ...draft,
                      descriptionDraft: value,
                    }));
                  }}
                  onBlur={() => {
                    descriptionInputFocusedRef.current = false;
                    setIsKeyboardSpaceActive(false);
                    updateFocusedKeyboardInset(0);
                    clearScheduledFocusedInputScroll();
                  }}
                  onFocus={() => {
                    descriptionInputFocusedRef.current = true;
                    activateFocusedKeyboardSpace();
                    scrollDescriptionInputIntoView();
                  }}
                  onSelectionChange={handleDescriptionSelectionChange}
                  placeholder={t("task.descriptionPlaceholder")}
                  selection={descriptionSelectionOverride ?? undefined}
                  style={{ height: 180, paddingTop: 16, paddingBottom: 16 }}
                  value={editDraft.descriptionDraft}
                />
                {isPickingDescriptionImage ? (
                  <View
                    accessibilityLabel={t("task.uploadingImage")}
                    className="flex-row items-center gap-2"
                  >
                    <ActivityIndicator color={theme.primary} size="small" />
                    <Typography
                      variant="caption"
                      className="text-muted-foreground"
                    >
                      {t("task.uploadingImage")}
                    </Typography>
                  </View>
                ) : null}
                {descriptionImageError ? (
                  <Typography variant="caption" className="text-destructive">
                    {descriptionImageError}
                  </Typography>
                ) : null}
              </View>

              <View className="gap-3 rounded-2xl border border-border bg-muted/10 p-4">
                <Typography
                  variant="caption"
                  className="font-bold text-muted-foreground"
                >
                  {t("task.preview")}
                </Typography>
                {previewBlocks.length === 0 ? (
                  <Typography variant="body" className="text-muted-foreground">
                    {t("task.previewEmpty")}
                  </Typography>
                ) : (
                  <RichDescriptionPreview blocks={previewBlocks} />
                )}
              </View>

              <PlanningDropdownField
                label={t("project.stage")}
                value={draftStage?.name ?? t("task.selectStage")}
                isOpen={isStagePickerOpen}
                onToggle={() => setIsStagePickerOpen((value) => !value)}
              >
                <Picker
                  accessibilityLabel={t("task.stagePicker")}
                  selectedValue={editDraft.stageId}
                  onValueChange={(value) => {
                    if (
                      typeof value !== "string" ||
                      value === editDraft.stageId
                    ) {
                      return;
                    }
                    setIsStagePickerOpen(false);
                    updateDraft((draft) => ({ ...draft, stageId: value }));
                  }}
                  mode={Platform.OS === "android" ? "dropdown" : undefined}
                  testID="stage-picker"
                  style={pickerStyle(theme.foreground)}
                >
                  {orderedStages.map((candidateStage) => (
                    <Picker.Item
                      key={candidateStage.id}
                      label={candidateStage.name}
                      value={candidateStage.id}
                      color={theme.foreground}
                    />
                  ))}
                </Picker>
              </PlanningDropdownField>

              <PlanningDropdownField
                label={t("project.priority")}
                value={formatPriorityLabel(editDraft.priority, t)}
                isOpen={isPriorityPickerOpen}
                onToggle={() => setIsPriorityPickerOpen((value) => !value)}
              >
                <Picker
                  accessibilityLabel={`${t("project.priority")} picker`}
                  selectedValue={editDraft.priority}
                  onValueChange={(value) => {
                    if (
                      typeof value !== "string" ||
                      value === editDraft.priority
                    ) {
                      return;
                    }
                    setIsPriorityPickerOpen(false);
                    updateDraft((draft) => ({ ...draft, priority: value }));
                  }}
                  mode={Platform.OS === "android" ? "dropdown" : undefined}
                  testID="priority-picker"
                  style={pickerStyle(theme.foreground)}
                >
                  {priorityOptions.map((priority) => (
                    <Picker.Item
                      key={priority}
                      label={formatPriorityLabel(priority, t)}
                      value={priority}
                      color={priorityAccent(priority, theme)}
                    />
                  ))}
                </Picker>
              </PlanningDropdownField>

              <View className="gap-2">
                <Input
                  accessibilityLabel={t("task.estimatePointsInput")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="number-pad"
                  label={t("task.storyPoints")}
                  onChangeText={(value) => {
                    updateDraft((draft) => ({
                      ...draft,
                      estimatePointsText: value,
                    }));
                  }}
                  placeholder={t("task.storyPointsPlaceholder")}
                  value={editDraft.estimatePointsText}
                />
                <Typography variant="caption" className="text-muted-foreground">
                  {t("task.storyPointsHelp")}
                </Typography>
              </View>

              <View className="gap-2">
                <Input
                  accessibilityLabel={t("task.labelsInput")}
                  autoCapitalize="none"
                  autoCorrect={false}
                  label={t("project.labels")}
                  onChangeText={(value) => {
                    updateDraft((draft) => ({ ...draft, labelsText: value }));
                  }}
                  placeholder={t("task.labelsPlaceholder")}
                  value={editDraft.labelsText}
                />
                <Typography variant="caption" className="text-muted-foreground">
                  {t("task.labelsHelp")}
                </Typography>
              </View>

              <View className="gap-2">
                <Typography
                  variant="caption"
                  className="font-bold text-muted-foreground"
                >
                  {t("task.blockedStatus")}
                </Typography>
                <View className="flex-row gap-2">
                  <Button
                    accessibilityLabel={t("task.notBlocked")}
                    className="flex-1"
                    label={t("task.notBlocked")}
                    onPress={() =>
                      updateDraft((draft) => ({
                        ...draft,
                        blocked: false,
                        blockedReason: "",
                      }))
                    }
                    size="sm"
                    variant={editDraft.blocked ? "secondary" : "primary"}
                  />
                  <Button
                    accessibilityLabel={t("task.blocked")}
                    className="flex-1"
                    label={t("task.blocked")}
                    onPress={() =>
                      updateDraft((draft) => ({ ...draft, blocked: true }))
                    }
                    size="sm"
                    variant={editDraft.blocked ? "destructive" : "secondary"}
                  />
                </View>
                {editDraft.blocked ? (
                  <View className="gap-2">
                    <View className="flex-row items-center justify-between gap-3">
                      <Typography
                        variant="caption"
                        className="font-bold text-muted-foreground"
                      >
                        {t("task.blockedReason")}
                      </Typography>
                      <Button
                        accessibilityLabel={t("task.selectBlockingTask")}
                        className="rounded-full px-3"
                        label={t("task.selectTask")}
                        onPress={openBlockedReasonTaskPicker}
                        size="sm"
                        variant="secondary"
                      />
                    </View>
                    <Input
                      accessibilityLabel={t("task.blockedReasonInput")}
                      onChangeText={(value) => {
                        updateDraft((draft) => ({
                          ...draft,
                          blockedReason: value,
                        }));
                      }}
                      placeholder={t("task.blockedReasonPlaceholder")}
                      value={editDraft.blockedReason}
                    />
                  </View>
                ) : null}
              </View>

              <SearchField
                label={t("project.assignee")}
                value={draftAssigneeName}
                actionLabel={t("common.search")}
                accessibilityLabel={`${t("project.assignee")} selector`}
                onPress={openAssigneeModal}
              />

              <SearchField
                label={t("project.schedule")}
                value={formatScheduleSummary(
                  editDraft.startTime,
                  editDraft.endTime,
                  {
                    noSchedule: t("project.noSchedule"),
                    to: (start, end) => t("project.to", { start, end }),
                    starts: (date) => t("project.starts", { date }),
                    ends: (date) => t("project.ends", { date }),
                  },
                )}
                actionLabel={t("common.edit")}
                accessibilityLabel={`${t("project.schedule")} selector`}
                onPress={openScheduleModal}
              />

              {editError ? (
                <Typography variant="caption" className="text-destructive">
                  {editError}
                </Typography>
              ) : null}
            </Card>
          ) : (
            <>
              <View className="gap-4">
                <View className="gap-2">
                  <Typography variant="label">
                    {currentItem.key} · {project.project.name}
                  </Typography>
                  <Typography variant="h1">{currentItem.title}</Typography>
                </View>

                {previewBlocks.length > 0 ? (
                  <View className="gap-3 pt-1">
                    <RichDescriptionPreview blocks={previewBlocks} subdued />
                  </View>
                ) : (
                  <Typography variant="body" className="text-muted-foreground">
                    {t("task.addRichDescription")}
                  </Typography>
                )}

                {editError ? (
                  <Typography variant="caption" className="text-destructive">
                    {editError}
                  </Typography>
                ) : null}
                {currentItem.blocked ? (
                  <View
                    className="gap-1 rounded-2xl border px-4 py-3"
                    style={{
                      backgroundColor: withAlpha(theme.destructive, 0.08),
                      borderColor: withAlpha(theme.destructive, 0.28),
                    }}
                  >
                    <Typography
                      variant="label"
                      className="font-semibold"
                      style={{ color: theme.destructive }}
                    >
                      {t("task.blocked")}
                    </Typography>
                    {currentItem.blocked_reason ? (
                      <Typography variant="body" className="text-foreground/80">
                        {currentItem.blocked_reason}
                      </Typography>
                    ) : null}
                  </View>
                ) : null}
              </View>

            </>
          )}

          {!isEditMode ? (
            <>
              <View className="gap-4" testID="task-attachments-section">
                <View className="flex-row flex-wrap items-center justify-between gap-3">
                  <Typography variant="h3">{t("task.attachments")}</Typography>
                  <Button
                    accessibilityLabel={t("task.addAttachment")}
                    disabled={isUploadingAttachment}
                    icon={
                      isUploadingAttachment ? (
                        <ActivityIndicator
                          color={theme.foreground}
                          size="small"
                        />
                      ) : (
                        <Plus
                          color={theme.foreground}
                          size={18}
                          strokeWidth={2.4}
                        />
                      )
                    }
                    onPress={() => setIsAttachmentSheetOpen(true)}
                    size="icon"
                    variant="secondary"
                  />
                </View>

                {isUploadingAttachment ? (
                  <View
                    accessibilityLabel={
                      attachmentUploadKind === "file"
                        ? t("task.uploadingFile")
                        : t("task.uploadingImage")
                    }
                    className="flex-row items-center gap-2 rounded-2xl border border-border bg-muted/10 px-4 py-3"
                  >
                    <ActivityIndicator color={theme.primary} size="small" />
                    <Typography
                      variant="caption"
                      className="text-muted-foreground"
                    >
                      {attachmentUploadKind === "file"
                        ? t("task.uploadingFile")
                        : t("task.uploadingImage")}
                    </Typography>
                  </View>
                ) : null}

                {imageAttachments.length > 0 ? (
                  <View className="flex-row flex-wrap gap-3">
                    {imageAttachments.map((attachment) => (
                      <Pressable
                        key={attachment.id}
                        accessibilityLabel={`Attachment ${attachment.file_name}`}
                        className="w-[47%] overflow-hidden rounded-2xl border border-border bg-muted/10 active:opacity-80"
                        onPress={() => {
                          if (attachment.download_url) {
                            void Linking.openURL(attachment.download_url);
                          }
                        }}
                        onLongPress={
                          isDirectAttachment(attachment)
                            ? () => handleAttachmentLongPress(attachment)
                            : undefined
                        }
                      >
                        <Image
                          source={{ uri: attachment.download_url ?? undefined }}
                          className="h-32 w-full bg-muted/30"
                          resizeMode="cover"
                        />
                        <View className="gap-1 px-3 py-3">
                          <Typography
                            variant="body"
                            className="font-semibold"
                            numberOfLines={1}
                          >
                            {attachment.file_name}
                          </Typography>
                          <Typography variant="caption">
                            {formatAttachmentSize(attachment.size_bytes)}
                          </Typography>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                <View className="gap-3">
                  {fileAttachments.map((attachment) => (
                    <Button
                      key={attachment.id}
                      accessibilityLabel={`Attachment ${attachment.file_name}`}
                      variant="secondary"
                      className="items-start justify-start p-4"
                      onPress={() => {
                        if (attachment.download_url) {
                          void Linking.openURL(attachment.download_url);
                        }
                      }}
                      onLongPress={
                        isDirectAttachment(attachment)
                          ? () => handleAttachmentLongPress(attachment)
                          : undefined
                      }
                    >
                      <Typography variant="body" className="font-semibold">
                        {attachment.file_name}
                      </Typography>
                      <Typography variant="caption" className="mt-1">
                        {formatAttachmentSize(attachment.size_bytes)} ·{" "}
                        {attachment.content_type}
                      </Typography>
                    </Button>
                  ))}
                  {itemAttachments.length === 0 ? (
                    <View className="rounded-2xl border border-dashed border-border bg-muted/5 px-4 py-5">
                      <Typography
                        variant="body"
                        className="text-center text-muted-foreground"
                      >
                        {t("task.noAttachments")}
                      </Typography>
                    </View>
                  ) : null}
                </View>

                {attachmentError ? (
                  <Typography variant="caption" className="text-destructive">
                    {attachmentError}
                  </Typography>
                ) : null}
                {attachmentMessage ? (
                  <Typography variant="caption" className="text-primary">
                    {attachmentMessage}
                  </Typography>
                ) : null}
              </View>

              <View
                className="gap-4"
                onLayout={handleCommentComposerLayout}
                testID="task-comment-composer"
              >
                <Typography variant="h3">{t("task.comments")}</Typography>
                <View className="flex-row items-center gap-3">
                  <Input
                    accessibilityLabel={t("task.commentBody")}
                    containerClassName="flex-1"
                    onBlur={() => {
                      commentInputFocusedRef.current = false;
                      setIsKeyboardSpaceActive(false);
                      updateFocusedKeyboardInset(0);
                      clearScheduledFocusedInputScroll();
                    }}
                    onChangeText={setCommentBody}
                    onFocus={() => {
                      commentInputFocusedRef.current = true;
                      activateFocusedKeyboardSpace();
                      scrollCommentInputIntoView();
                    }}
                    placeholder={t("task.addComment")}
                    style={{ height: 48 }}
                    value={commentBody}
                  />
                  <Button
                    disabled={isPostingComment || !commentBody.trim()}
                    onPress={() => {
                      void submitComment();
                    }}
                    label={
                      isPostingComment ? t("task.posting") : t("task.post")
                    }
                    variant="secondary"
                    className="self-center rounded-xl"
                  />
                </View>

                <View className="gap-3">
                  {itemComments.length === 0 ? (
                    <View className="rounded-2xl border border-dashed border-border bg-muted/5 px-4 py-5">
                      <Typography
                        variant="body"
                        className="text-center text-muted-foreground"
                      >
                        {t("task.noComments")}
                      </Typography>
                    </View>
                  ) : (
                    itemComments.map((comment) => (
                      <View
                        key={comment.id}
                        className="rounded-2xl border border-border bg-muted/10 px-4 py-3"
                      >
                        <View className="flex-row items-center justify-between gap-3">
                          <Typography variant="body" className="font-semibold">
                            {memberNameByUserID.get(comment.author_id) ??
                              t("common.unknownTeammate")}
                          </Typography>
                          <Typography variant="caption">
                            {formatDateTime(comment.created_at)}
                          </Typography>
                        </View>
                        <Typography
                          variant="body"
                          className="mt-1 text-foreground/80"
                        >
                          {comment.body}
                        </Typography>
                      </View>
                    ))
                  )}
                </View>
              </View>

              <View className="gap-4" testID="task-summary-section">
                <Typography variant="h3">{t("task.summary")}</Typography>
                <View className="overflow-hidden rounded-2xl border border-border bg-muted/10">
                  <SummaryFieldRow
                    label={t("project.stage")}
                    value={stage?.name ?? t("common.unknown")}
                    onPress={openStagePicker}
                    accessibilityLabel={t("task.quickChangeStage")}
                  />
                  <SummaryFieldRow
                    label={t("project.assignee")}
                    value={assigneeName}
                    onPress={openAssigneeModal}
                    accessibilityLabel={t("task.quickAssign")}
                  />
                  <SummaryFieldRow
                    label={t("project.priority")}
                    value={formatPriorityLabel(currentItem.priority, t)}
                    accent={priorityAccent(currentItem.priority, theme)}
                    onPress={openPriorityPicker}
                    accessibilityLabel={t("task.quickChangePriority")}
                  />
                  <SummaryFieldRow
                    label={t("task.storyPoints")}
                    value={formatEstimatePoints(currentItem.estimate_points, t)}
                  />
                  <SummaryLabelsRow
                    label={t("project.labels")}
                    labels={currentItem.labels}
                    emptyLabel={t("task.noLabels")}
                  />
                  <SummaryFieldRow
                    label={t("task.blockedStatus")}
                    value={formatBlockedSummary(currentItem, t)}
                    accent={currentItem.blocked ? theme.destructive : undefined}
                  />
                  <SummaryFieldRow
                    label={t("project.schedule")}
                    value={formatScheduleSummary(
                      currentItem.start_time,
                      currentItem.end_time,
                      {
                        noSchedule: t("project.noSchedule"),
                        to: (start, end) => t("project.to", { start, end }),
                        starts: (date) => t("project.starts", { date }),
                        ends: (date) => t("project.ends", { date }),
                      },
                    )}
                  />
                  <SummaryFieldRow
                    label={t("project.progress")}
                    value={`${currentItem.progress}%`}
                    isLast
                  />
                </View>
              </View>

              <View className="gap-4">
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isActivityOpen }}
                  className="flex-row items-center justify-between gap-3 active:opacity-70"
                  onPress={() => setIsActivityOpen((value) => !value)}
                >
                  <Typography variant="h3">{t("task.activity")}</Typography>
                  {isActivityOpen ? (
                    <ChevronDown
                      color={theme.mutedForeground}
                      size={24}
                      strokeWidth={2.4}
                    />
                  ) : (
                    <ChevronRight
                      color={theme.mutedForeground}
                      size={24}
                      strokeWidth={2.4}
                    />
                  )}
                </Pressable>
                {isActivityOpen ? (
                  <View className="gap-4">
                    <View className="flex-row flex-wrap gap-2">
                      {activityFilters.map((filter) => (
                        <Button
                          key={filter}
                          accessibilityLabel={t("task.activityFilter", {
                            filter,
                          })}
                          variant={
                            activityFilter === filter ? "primary" : "secondary"
                          }
                          size="sm"
                          onPress={() => setActivityFilter(filter)}
                          label={filter}
                          className="rounded-full"
                          labelClassName="capitalize"
                        />
                      ))}
                    </View>
                    <View className="gap-3">
                      {visibleActivity.length === 0 ? (
                        <View className="rounded-2xl border border-dashed border-border bg-muted/5 px-4 py-5">
                          <Typography
                            variant="body"
                            className="text-center text-muted-foreground"
                          >
                            {t("task.noActivity")}
                          </Typography>
                        </View>
                      ) : (
                        visibleActivity.map((event) => {
                          const activityDescription = describeActivity(
                            event,
                            project.members,
                            project.stages,
                            t,
                          );

                          return (
                            <View
                              key={event.id}
                              className="rounded-2xl border border-border bg-muted/10 px-4 py-3"
                            >
                              <View className="flex-row items-center justify-between gap-3">
                                <Typography
                                  variant="body"
                                  className="flex-1 font-semibold"
                                >
                                  {activityDescription.title}
                                </Typography>
                                <Typography variant="caption">
                                  {formatDateTime(event.created_at)}
                                </Typography>
                              </View>
                              {activityDescription.details.length > 0 ? (
                                <View className="mt-2 gap-1">
                                  {activityDescription.details.map(
                                    (detail, index) => (
                                      <Typography
                                        key={`${detail}-${index}`}
                                        variant="caption"
                                        className="text-muted-foreground"
                                      >
                                        {detail}
                                      </Typography>
                                    ),
                                  )}
                                </View>
                              ) : null}
                              <Typography
                                variant="label"
                                className="mt-2 text-[10px]"
                              >
                                {event.kind}
                              </Typography>
                            </View>
                          );
                        })
                      )}
                    </View>
                  </View>
                ) : null}
              </View>
            </>
          ) : null}
        </ScrollView>

        <BottomSheetModal
          visible={isAssigneeModalOpen}
          onClose={() => {
            if (isQuickAssigning) {
              return;
            }
            closeAssigneeModal();
          }}
          onCloseAction={commitAssigneeSearchOrClose}
          title={t("task.assignTask")}
          showCloseAction={!isQuickAssigning}
        >
          <View className="gap-4">
            <Input
              accessibilityLabel={`${t("project.assignee")} ${t("common.search")}`}
              placeholder={t("task.searchTeammates")}
              value={assigneeSearchQuery}
              onChangeText={setAssigneeSearchQuery}
            />
            <View className="flex-row gap-2">
              <QuickChoiceButton
                accessibilityLabel={t("task.assignUnassigned")}
                label={t("common.unassigned")}
                active={selectedAssigneeValue === assigneeUnassignedValue}
                disabled={isQuickAssigning}
                onPress={() =>
                  void (isEditMode
                    ? selectDraftAssignee(assigneeUnassignedValue)
                    : quickAssignAssignee(assigneeUnassignedValue))
                }
              />
              <QuickChoiceButton
                accessibilityLabel={t("task.assignToMe")}
                label={t("task.assignMe")}
                active={currentUser?.id === selectedAssigneeValue}
                disabled={isQuickAssigning}
                onPress={() =>
                  void (isEditMode
                    ? selectDraftAssignee(assigneeSelfValue)
                    : quickAssignAssignee(assigneeSelfValue))
                }
              />
            </View>
            <ScrollView
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 320 }}
            >
              <View className="gap-2 pb-2">
                {filteredMembers.length === 0 ? (
                  <View className="rounded-2xl border border-dashed border-border bg-muted/5 px-4 py-5">
                    <Typography
                      variant="body"
                      className="text-center text-muted-foreground"
                    >
                      {t("task.noTeammates")}
                    </Typography>
                  </View>
                ) : (
                  filteredMembers.map((member) => (
                    <ChooserRow
                      key={member.user_id}
                      accessibilityLabel={`Assign ${getUserDisplayName(member, member.user_id)}`}
                      title={getUserDisplayName(member, member.user_id)}
                      subtitle={member.email ?? member.role}
                      active={member.user_id === selectedAssigneeValue}
                      disabled={isQuickAssigning}
                      onPress={() =>
                        void (isEditMode
                          ? selectDraftAssignee(member.user_id)
                          : quickAssignAssignee(member.user_id))
                      }
                    />
                  ))
                )}
              </View>
            </ScrollView>
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={isEditMode && isBlockedReasonTaskPickerOpen}
          onClose={closeBlockedReasonTaskPicker}
          title={t("task.selectBlockingTask")}
        >
          <View className="gap-4">
            <Input
              accessibilityLabel={t("task.blockingTaskSearch")}
              placeholder={t("task.searchTasks")}
              value={blockedReasonTaskSearchQuery}
              onChangeText={setBlockedReasonTaskSearchQuery}
            />
            <ScrollView
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 360 }}
            >
              <View className="gap-2 pb-2">
                {filteredBlockedReasonTasks.length === 0 ? (
                  <View className="rounded-2xl border border-dashed border-border bg-muted/5 px-4 py-5">
                    <Typography
                      variant="body"
                      className="text-center text-muted-foreground"
                    >
                      {t("task.noBlockingTasks")}
                    </Typography>
                  </View>
                ) : (
                  filteredBlockedReasonTasks.map((candidate) => (
                    <ChooserRow
                      key={candidate.id}
                      accessibilityLabel={t("task.selectBlockingTaskNamed", {
                        task: `${candidate.key}: ${candidate.title}`,
                      })}
                      title={`${candidate.key} · ${candidate.title}`}
                      subtitle={blockingTaskSubtitle(
                        candidate,
                        orderedStages,
                        memberNameByUserID,
                        t,
                      )}
                      onPress={() => selectBlockedReasonTask(candidate)}
                    />
                  ))
                )}
              </View>
            </ScrollView>
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={!isEditMode && isStagePickerOpen}
          onClose={() => {
            if (!isQuickChangingStage) {
              setIsStagePickerOpen(false);
            }
          }}
          title={t("task.changeStage")}
          showCloseAction={!isQuickChangingStage}
        >
          <ScrollView
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={{ maxHeight: 360 }}
          >
            <View className="gap-2 pb-2">
              {orderedStages.map((candidateStage) => (
                <ChooserRow
                  key={candidateStage.id}
                  accessibilityLabel={t("task.changeStageTo", {
                    stage: candidateStage.name,
                  })}
                  title={candidateStage.name}
                  active={candidateStage.id === currentItem.stage_id}
                  disabled={isQuickChangingStage}
                  onPress={() => {
                    void quickChangeStage(candidateStage.id);
                  }}
                />
              ))}
            </View>
          </ScrollView>
        </BottomSheetModal>

        <BottomSheetModal
          visible={!isEditMode && isPriorityPickerOpen}
          onClose={() => {
            if (!isQuickChangingPriority) {
              setIsPriorityPickerOpen(false);
            }
          }}
          title={t("task.changePriority")}
          showCloseAction={!isQuickChangingPriority}
        >
          <View className="gap-2">
            {priorityOptions.map((priority) => {
              const priorityLabel = formatPriorityLabel(priority, t);
              return (
                <ChooserRow
                  key={priority}
                  accessibilityLabel={t("task.changePriorityTo", {
                    priority: priorityLabel,
                  })}
                  title={priorityLabel}
                  active={priority === currentItem.priority}
                  disabled={isQuickChangingPriority}
                  onPress={() => {
                    void quickChangePriority(priority);
                  }}
                />
              );
            })}
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={isArchiveConfirmOpen}
          onClose={() => {
            if (!isArchivingItem) {
              setIsArchiveConfirmOpen(false);
            }
          }}
          title={t("task.archiveTitle")}
          showCloseAction={false}
        >
          <View className="gap-4">
            <Typography variant="body" className="text-muted-foreground">
              {t("task.archiveCopy", { key: currentItem.key })}
            </Typography>
            <View className="flex-row gap-3">
              <Button
                accessibilityLabel={t("task.cancelArchive")}
                className="flex-1"
                disabled={isArchivingItem}
                label={t("common.cancel")}
                onPress={() => setIsArchiveConfirmOpen(false)}
                variant="secondary"
              />
              <Button
                accessibilityLabel={t("task.confirmArchive")}
                className="flex-1"
                disabled={isArchivingItem}
                label={
                  isArchivingItem ? t("common.updating") : t("task.archive")
                }
                onPress={() => {
                  void toggleArchiveItem();
                }}
              />
            </View>
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={isDeleteConfirmOpen}
          onClose={() => {
            if (!isDeletingItem) {
              setIsDeleteConfirmOpen(false);
            }
          }}
          title={t("task.deleteTitle")}
          showCloseAction={false}
        >
          <View className="gap-4">
            <Typography variant="body" className="text-muted-foreground">
              {t("task.deleteCopy", { key: currentItem.key })}
            </Typography>
            <View className="flex-row gap-3">
              <Button
                accessibilityLabel={t("task.cancelDelete")}
                className="flex-1"
                disabled={isDeletingItem}
                label={t("common.cancel")}
                onPress={() => setIsDeleteConfirmOpen(false)}
                variant="secondary"
              />
              <Button
                accessibilityLabel={t("task.confirmDelete")}
                className="flex-1"
                disabled={isDeletingItem}
                label={isDeletingItem ? t("task.deleting") : t("task.delete")}
                onPress={() => {
                  void confirmDeleteItem();
                }}
                variant="destructive"
              />
            </View>
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={isScheduleModalOpen}
          onClose={() => {
            setSchedulePickerTarget(null);
            setSchedulePickerValue(null);
            setIsScheduleModalOpen(false);
          }}
          title={t("project.editSchedule")}
          showCloseAction={false}
        >
          <View className="relative gap-4">
            <Typography variant="caption" className="text-muted-foreground">
              {t("task.pickDates")}
            </Typography>
            <DateField
              label={t("project.startDate")}
              accessibilityLabel={`${t("project.startDate")} field`}
              value={formatStoredDate(scheduleDraftStart, t("common.notSet"))}
              actionLabel={
                scheduleDraftStart ? t("common.change") : t("common.select")
              }
              onPress={() => openSchedulePicker("start")}
              onClear={() => {
                setScheduleDraftStart(null);
                setScheduleDraftError(null);
              }}
              clearLabel={t("task.clearStartDate")}
              clearActionLabel={t("common.clear")}
              canClear={Boolean(scheduleDraftStart)}
            />
            <DateField
              label={t("project.endDate")}
              accessibilityLabel={`${t("project.endDate")} field`}
              value={formatStoredDate(scheduleDraftEnd, t("common.notSet"))}
              actionLabel={
                scheduleDraftEnd ? t("common.change") : t("common.select")
              }
              onPress={() => openSchedulePicker("end")}
              onClear={() => {
                setScheduleDraftEnd(null);
                setScheduleDraftError(null);
              }}
              clearLabel={t("task.clearEndDate")}
              clearActionLabel={t("common.clear")}
              canClear={Boolean(scheduleDraftEnd)}
            />
            {scheduleDraftError ? (
              <Typography variant="caption" className="text-destructive">
                {scheduleDraftError}
              </Typography>
            ) : null}
            <View className="flex-row gap-3">
              <Button
                accessibilityLabel="Cancel schedule changes"
                label={t("common.cancel")}
                variant="secondary"
                className="flex-1"
                onPress={() => {
                  setSchedulePickerTarget(null);
                  setSchedulePickerValue(null);
                  setIsScheduleModalOpen(false);
                }}
              />
              <Button
                accessibilityLabel={t("task.saveSchedule")}
                label={t("common.save")}
                className="flex-1"
                onPress={() => {
                  void submitSchedule();
                }}
              />
            </View>

            {Platform.OS === "ios" && schedulePickerTarget ? (
              <View className="absolute inset-0 z-10 justify-end px-1 pb-1">
                <Pressable
                  accessibilityLabel={`${t("common.close")} date picker`}
                  className="absolute inset-0 bg-foreground/12"
                  onPress={() => {
                    setSchedulePickerTarget(null);
                    setSchedulePickerValue(null);
                  }}
                />
                <View className="gap-4 rounded-[24px] border border-border bg-card p-4">
                  <Typography variant="body" className="font-semibold">
                    {schedulePickerTarget === "start"
                      ? t("task.pickStartDate")
                      : t("task.pickEndDate")}
                  </Typography>
                  <View className="overflow-hidden rounded-2xl border border-border bg-card px-3 py-3">
                    <DateTimePicker
                      accessibilityLabel={
                        schedulePickerTarget === "start"
                          ? `${t("project.startDate")} picker`
                          : `${t("project.endDate")} picker`
                      }
                      display="spinner"
                      mode="date"
                      textColor={theme.foreground}
                      testID={
                        schedulePickerTarget === "start"
                          ? "start-date-picker"
                          : "end-date-picker"
                      }
                      themeVariant={colorScheme === "dark" ? "dark" : "light"}
                      value={
                        schedulePickerValue ??
                        pickerValueForStoredDate(
                          schedulePickerTarget === "start"
                            ? scheduleDraftStart
                            : scheduleDraftEnd,
                        )
                      }
                      onChange={(event, value) => {
                        if (
                          event.type === "dismissed" ||
                          !value ||
                          !schedulePickerTarget
                        ) {
                          return;
                        }
                        setSchedulePickerValue(value);
                      }}
                    />
                  </View>
                  <Button
                    accessibilityLabel={t("task.donePickingDate")}
                    label={t("common.done")}
                    variant="secondary"
                    onPress={() => {
                      if (schedulePickerTarget && schedulePickerValue) {
                        applyPickedScheduleDate(
                          schedulePickerTarget,
                          schedulePickerValue,
                        );
                      }
                      setSchedulePickerTarget(null);
                      setSchedulePickerValue(null);
                    }}
                  />
                </View>
              </View>
            ) : null}
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={isDescriptionLinkModalOpen}
          onClose={closeDescriptionLinkModal}
          onDidClose={() => {
            setDescriptionLinkDraft(emptyDescriptionLinkDraft);
            setDescriptionLinkError(null);
            setDescriptionLinkSelection(null);
          }}
          title={t("task.insertLink")}
          showCloseAction={false}
        >
          <View className="gap-4">
            <Input
              accessibilityLabel={t("task.linkLabel")}
              autoCorrect={false}
              label={t("task.linkText")}
              onChangeText={(value) => {
                setDescriptionLinkDraft((draft) => ({
                  ...draft,
                  label: value,
                }));
                setDescriptionLinkError(null);
              }}
              placeholder="e.g. Release checklist"
              value={descriptionLinkDraft.label}
            />
            <Input
              accessibilityLabel="Link URL"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              label={t("task.externalUrl")}
              onChangeText={(value) => {
                setDescriptionLinkDraft((draft) => ({ ...draft, url: value }));
                setDescriptionLinkError(null);
              }}
              placeholder="https://example.com"
              value={descriptionLinkDraft.url}
            />
            {descriptionLinkError ? (
              <Typography variant="caption" className="text-destructive">
                {descriptionLinkError}
              </Typography>
            ) : null}
            <View className="flex-row gap-3">
              <Button
                accessibilityLabel="Cancel inserting description link"
                className="flex-1"
                label={t("common.cancel")}
                onPress={closeDescriptionLinkModal}
                variant="secondary"
              />
              <Button
                accessibilityLabel="Insert description link into task"
                className="flex-1"
                label={t("task.insertLink")}
                onPress={submitDescriptionLink}
              />
            </View>
          </View>
        </BottomSheetModal>

        <BottomSheetModal
          visible={isAttachmentSheetOpen}
          onClose={() => setIsAttachmentSheetOpen(false)}
          onDidClose={() => {
            if (!pendingAttachmentSource) {
              return;
            }
            const source = pendingAttachmentSource;
            setPendingAttachmentSource(null);
            runPendingAttachmentSource(source);
          }}
          title={t("task.addAttachment")}
        >
          <View className="gap-3">
            <ChooserRow
              accessibilityLabel={t("task.chooseCamera")}
              title={t("task.camera")}
              subtitle={t("task.cameraCopy")}
              onPress={() => {
                queueAttachmentSource("camera");
              }}
            />
            <ChooserRow
              accessibilityLabel={t("task.choosePhoto")}
              title={t("task.photo")}
              subtitle={t("task.photoCopy")}
              onPress={() => {
                queueAttachmentSource("photos");
              }}
            />
            <ChooserRow
              accessibilityLabel={t("task.chooseFile")}
              title={t("task.file")}
              subtitle={t("task.fileCopy")}
              onPress={() => {
                queueAttachmentSource("files");
              }}
            />
          </View>
        </BottomSheetModal>
        <BottomSheetModal
          visible={Boolean(pendingDeleteAttachment)}
          onClose={() => {
            if (!isDeletingAttachment) {
              setPendingDeleteAttachment(null);
            }
          }}
          title={t("task.deleteAttachmentTitle")}
          showCloseAction={!isDeletingAttachment}
        >
          {pendingDeleteAttachment ? (
            <View className="gap-4">
              <Typography variant="body" className="text-muted-foreground">
                {t("task.deleteAttachmentCopy", {
                  name: pendingDeleteAttachment.file_name,
                })}
              </Typography>
              <View className="flex-row gap-3">
                <Button
                  accessibilityLabel={t("task.cancelDeleteAttachment")}
                  className="flex-1"
                  disabled={isDeletingAttachment}
                  label={t("common.cancel")}
                  onPress={() => setPendingDeleteAttachment(null)}
                  variant="secondary"
                />
                <Button
                  accessibilityLabel={t("task.deleteAttachment")}
                  className="flex-1"
                  disabled={isDeletingAttachment}
                  label={
                    isDeletingAttachment
                      ? t("task.deletingAttachment")
                      : t("task.deleteAttachment")
                  }
                  onPress={() => {
                    void confirmDeleteAttachment(pendingDeleteAttachment);
                  }}
                  variant="destructive"
                />
              </View>
            </View>
          ) : null}
        </BottomSheetModal>
      </SafeAreaView>
    </>
  );
}

function SummaryFieldRow({
  label,
  value,
  accent,
  isLast = false,
  onPress,
  accessibilityLabel,
}: {
  label: string;
  value: string;
  accent?: string;
  isLast?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const content = (
    <View
      className={`flex-row items-center justify-between gap-4 px-4 py-4 ${isLast ? "" : "border-b border-border"}`}
    >
      <Typography
        variant="caption"
        className="self-center text-sm font-bold uppercase tracking-[0.18em] text-muted-foreground/70"
      >
        {label}
      </Typography>
      {accent ? (
        <View className="flex-row items-center gap-1.5">
          <View
            className="rounded-full px-3 py-1"
            style={{ backgroundColor: withAlpha(accent, 0.16) }}
          >
            <Typography
              variant="body"
              className="font-semibold"
              style={{ color: accent }}
            >
              {value}
            </Typography>
          </View>
          {onPress ? (
            <ChevronRight
              color={withAlpha(theme.foreground, 0.6)}
              size={16}
              strokeWidth={2.4}
            />
          ) : null}
        </View>
      ) : (
        <View className="max-w-[70%] items-end gap-1">
          <View className="flex-row items-center gap-1.5">
            <Typography
              variant="body"
              className="text-right font-semibold text-foreground/85"
            >
              {value}
            </Typography>
            {onPress ? (
              <ChevronRight
                color={withAlpha(theme.foreground, 0.6)}
                size={16}
                strokeWidth={2.4}
              />
            ) : null}
          </View>
        </View>
      )}
    </View>
  );

  if (!onPress) {
    return content;
  }

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      className="active:opacity-80"
      onPress={onPress}
    >
      {content}
    </Pressable>
  );
}

function SummaryLabelsRow({
  emptyLabel,
  isLast = false,
  label,
  labels,
}: {
  emptyLabel: string;
  isLast?: boolean;
  label: string;
  labels: string[];
}) {
  const theme = useTheme();
  return (
    <View
      className={`flex-row items-start justify-between gap-4 px-4 py-4 ${isLast ? "" : "border-b border-border"}`}
    >
      <Typography
        variant="caption"
        className="pt-1 text-sm font-bold uppercase tracking-[0.18em] text-muted-foreground/70"
      >
        {label}
      </Typography>
      {labels.length === 0 ? (
        <Typography
          variant="body"
          className="max-w-[70%] text-right font-semibold text-foreground/85"
        >
          {emptyLabel}
        </Typography>
      ) : (
        <View className="max-w-[70%] flex-row flex-wrap justify-end gap-2">
          {labels.map((taskLabel) => (
            <Typography
              key={taskLabel}
              variant="caption"
              className="font-semibold"
              style={{ color: theme.primary }}
            >
              {formatHashtagLabel(taskLabel)}
            </Typography>
          ))}
        </View>
      )}
    </View>
  );
}

function PlanningDropdownField({
  label,
  value,
  isOpen,
  onToggle,
  children,
}: React.PropsWithChildren<{
  label: string;
  value: string;
  isOpen: boolean;
  onToggle: () => void;
}>) {
  const { t } = useI18n();

  return (
    <View className="gap-2">
      <Typography variant="caption" className="font-bold text-muted-foreground">
        {label}
      </Typography>
      <Pressable
        accessibilityLabel={`${label} selector`}
        className="rounded-2xl border border-border bg-card px-4 py-4 active:opacity-80"
        onPress={onToggle}
      >
        <View className="flex-row items-center justify-between gap-3">
          <Typography variant="body" className="font-semibold">
            {value}
          </Typography>
          <Typography variant="body" className="text-muted-foreground">
            {isOpen ? t("common.hide") : t("common.select")}
          </Typography>
        </View>
      </Pressable>
      {isOpen ? (
        <View className="overflow-hidden rounded-2xl border border-border bg-card">
          {children}
        </View>
      ) : null}
    </View>
  );
}

function SearchField({
  label,
  value,
  actionLabel,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  value: string;
  actionLabel: string;
  accessibilityLabel: string;
  onPress: () => void;
}) {
  return (
    <View className="gap-2">
      <Typography variant="caption" className="font-bold text-muted-foreground">
        {label}
      </Typography>
      <Pressable
        accessibilityLabel={accessibilityLabel}
        className="rounded-2xl border border-border bg-card px-4 py-4 active:opacity-80"
        onPress={onPress}
      >
        <View className="flex-row items-center justify-between gap-3">
          <Typography variant="body" className="font-semibold">
            {value}
          </Typography>
          <Typography variant="body" className="text-muted-foreground">
            {actionLabel}
          </Typography>
        </View>
      </Pressable>
    </View>
  );
}

function DateField({
  label,
  accessibilityLabel,
  value,
  actionLabel,
  onPress,
  onClear,
  clearLabel,
  clearActionLabel,
  canClear,
}: {
  label: string;
  accessibilityLabel: string;
  value: string;
  actionLabel: string;
  onPress: () => void;
  onClear: () => void;
  clearLabel: string;
  clearActionLabel: string;
  canClear: boolean;
}) {
  const theme = useTheme();

  return (
    <View className="gap-2">
      <Typography variant="caption" className="font-bold text-muted-foreground">
        {label}
      </Typography>
      <View className="flex-row items-stretch gap-2">
        <Pressable
          accessibilityLabel={accessibilityLabel}
          className="min-h-14 flex-1 justify-center rounded-2xl border border-border bg-card px-4 py-4 active:opacity-80"
          onPress={onPress}
        >
          <View className="flex-row items-center justify-between gap-3">
            <Typography
              variant="body"
              className={
                canClear
                  ? "font-semibold"
                  : "font-semibold text-muted-foreground"
              }
            >
              {value}
            </Typography>
            <View className="flex-row items-center gap-2">
              <CalendarDays size={18} color={theme.mutedForeground} />
              <Typography
                variant="caption"
                className="font-semibold text-muted-foreground"
              >
                {actionLabel}
              </Typography>
            </View>
          </View>
        </Pressable>
        {canClear ? (
          <Button
            accessibilityLabel={clearLabel}
            label={clearActionLabel}
            onPress={onClear}
            variant="secondary"
            className="min-h-14 self-stretch rounded-2xl px-5"
          />
        ) : null}
      </View>
    </View>
  );
}

function DescriptionToolButton({
  onPress,
  icon,
  accessibilityLabel,
  disabled = false,
}: {
  onPress: () => void;
  icon: React.ReactNode;
  accessibilityLabel: string;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={onPress}
      pressRetentionOffset={12}
      pointerEvents="box-only"
      className="h-11 w-11 items-center justify-center rounded-xl active:bg-muted/40 active:opacity-70"
    >
      <View style={disabled ? { opacity: 0.4 } : undefined}>{icon}</View>
    </Pressable>
  );
}

function ChooserRow({
  title,
  subtitle,
  onPress,
  active = false,
  disabled = false,
  accessibilityLabel,
}: {
  title: string;
  subtitle?: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      className={`rounded-2xl border px-4 py-4 ${disabled ? "opacity-60" : "active:opacity-80"} ${active ? "border-primary bg-primary/5" : "border-border bg-card"}`}
      onPress={onPress}
    >
      <Typography variant="body" className="font-semibold">
        {title}
      </Typography>
      {subtitle ? (
        <Typography variant="caption" className="mt-1">
          {subtitle}
        </Typography>
      ) : null}
    </Pressable>
  );
}

function QuickChoiceButton({
  label,
  onPress,
  active = false,
  disabled = false,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  active?: boolean;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      className={`min-h-11 flex-1 items-center justify-center rounded-xl border px-3 py-3 ${
        disabled ? "opacity-60" : "active:opacity-80"
      } ${active ? "border-primary bg-primary/5" : "border-border bg-card"}`}
      onPress={onPress}
    >
      <Typography
        variant="caption"
        className={
          active
            ? "font-semibold text-primary"
            : "font-semibold text-foreground"
        }
      >
        {label}
      </Typography>
    </Pressable>
  );
}

function RichDescriptionPreview({
  blocks,
  subdued = false,
}: {
  blocks: RichDescriptionBlock[];
  subdued?: boolean;
}) {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <View className="gap-3">
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case "heading":
            return (
              <Typography
                key={key}
                variant={block.level === 1 ? "h3" : "body"}
                className={block.level === 2 ? "font-semibold" : undefined}
                style={subdued ? { color: "#64748B" } : undefined}
              >
                {block.text}
              </Typography>
            );
          case "paragraph":
            return (
              <Typography
                key={key}
                variant="body"
                className={
                  subdued ? "text-muted-foreground" : "text-foreground/85"
                }
              >
                {block.text}
              </Typography>
            );
          case "bullet_list":
            return (
              <View key={key} className="gap-2">
                {block.items.map((item, itemIndex) => (
                  <View key={`${key}-${itemIndex}`} className="flex-row gap-2">
                    <Typography
                      variant="body"
                      className={subdued ? "text-muted-foreground" : undefined}
                    >
                      {"\u2022"}
                    </Typography>
                    <Typography
                      variant="body"
                      className={
                        subdued
                          ? "flex-1 text-muted-foreground"
                          : "flex-1 text-foreground/85"
                      }
                    >
                      {item}
                    </Typography>
                  </View>
                ))}
              </View>
            );
          case "ordered_list":
            return (
              <View key={key} className="gap-2">
                {block.items.map((item, itemIndex) => (
                  <View key={`${key}-${itemIndex}`} className="flex-row gap-2">
                    <Typography
                      variant="body"
                      className={subdued ? "text-muted-foreground" : undefined}
                    >
                      {`${itemIndex + 1}.`}
                    </Typography>
                    <Typography
                      variant="body"
                      className={
                        subdued
                          ? "flex-1 text-muted-foreground"
                          : "flex-1 text-foreground/85"
                      }
                    >
                      {item}
                    </Typography>
                  </View>
                ))}
              </View>
            );
          case "checklist":
            return (
              <View key={key} className="gap-2">
                {block.items.map((item, itemIndex) => (
                  <View key={`${key}-${itemIndex}`} className="flex-row gap-2">
                    <Typography
                      variant="body"
                      className={subdued ? "text-muted-foreground" : undefined}
                    >
                      {item.checked ? "☑" : "☐"}
                    </Typography>
                    <Typography
                      variant="body"
                      className={
                        subdued
                          ? "flex-1 text-muted-foreground"
                          : "flex-1 text-foreground/85"
                      }
                    >
                      {item.text}
                    </Typography>
                  </View>
                ))}
              </View>
            );
          case "callout":
            return (
              <View
                key={key}
                className={
                  subdued
                    ? "rounded-2xl border border-border bg-muted/20 px-4 py-3"
                    : "rounded-2xl border border-primary/20 bg-primary/5 px-4 py-3"
                }
              >
                <Typography
                  variant="body"
                  className={
                    subdued ? "text-muted-foreground" : "text-foreground/85"
                  }
                >
                  {block.text}
                </Typography>
              </View>
            );
          case "link":
            return (
              <Pressable
                key={key}
                accessibilityLabel={`Open external link ${block.label}`}
                accessibilityRole="link"
                className="flex-row items-start gap-3 rounded-2xl border border-border bg-muted/5 px-4 py-3 active:opacity-70"
                onPress={() => {
                  void Linking.openURL(block.url);
                }}
              >
                <ExternalLink
                  color={subdued ? theme.mutedForeground : theme.primary}
                  size={16}
                  strokeWidth={2.1}
                  style={{ marginTop: 2 }}
                />
                <View className="flex-1 gap-0.5">
                  <Typography
                    variant="body"
                    className={
                      subdued
                        ? "font-semibold text-muted-foreground"
                        : "font-semibold text-primary"
                    }
                  >
                    {block.label}
                  </Typography>
                  <Typography
                    variant="caption"
                    className={
                      subdued
                        ? "text-muted-foreground"
                        : "text-muted-foreground"
                    }
                  >
                    {block.url}
                  </Typography>
                </View>
              </Pressable>
            );
          case "image":
            return (
              <View
                key={key}
                className="overflow-hidden rounded-2xl border border-border bg-muted/10"
              >
                <Image
                  accessibilityLabel={
                    block.alt
                      ? t("task.descriptionImageNamed", { alt: block.alt })
                      : t("task.descriptionImage")
                  }
                  source={{ uri: block.url }}
                  className="h-52 w-full bg-muted/20"
                  resizeMode="cover"
                />
              </View>
            );
        }
      })}
    </View>
  );
}

function buildItemEditDraft(item: {
  title: string;
  description_json: string;
  description_text: string;
  stage_id: string;
  assignee_user_id?: string | null;
  assignee_display_name?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  priority: string;
  labels: string[];
  estimate_points?: number | null;
  blocked: boolean;
  blocked_reason: string;
}): ItemEditDraft {
  return {
    title: item.title,
    descriptionDraft: descriptionDraftFromStored(
      item.description_json,
      item.description_text,
    ),
    stageId: item.stage_id,
    assigneeUserId: item.assignee_user_id ?? null,
    assigneeDisplayName: item.assignee_display_name ?? null,
    startTime: item.start_time ?? null,
    endTime: item.end_time ?? null,
    priority: item.priority,
    labelsText: item.labels.join(", "),
    estimatePointsText: item.estimate_points
      ? String(item.estimate_points)
      : "",
    blocked: item.blocked,
    blockedReason: item.blocked_reason,
  };
}

function buildItemEditDraftSignature(item: {
  id: string;
  title: string;
  description_json: string;
  description_text: string;
  stage_id: string;
  assignee_user_id?: string | null;
  assignee_display_name?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  priority: string;
  labels: string[];
  estimate_points?: number | null;
  blocked: boolean;
  blocked_reason: string;
}) {
  return JSON.stringify([
    item.id,
    item.title,
    item.description_json,
    item.description_text,
    item.stage_id,
    item.assignee_user_id ?? null,
    item.assignee_display_name ?? null,
    item.start_time ?? null,
    item.end_time ?? null,
    item.priority,
    item.labels,
    item.estimate_points ?? null,
    item.blocked,
    item.blocked_reason,
  ]);
}

function blockedReasonFromTask(
  task: ApiWorkItem,
  t: ReturnType<typeof useI18n>["t"],
) {
  return t("task.blockedReasonFromTask", {
    key: task.key,
    title: task.title,
  });
}

function filterBlockingTaskCandidates(
  items: ApiWorkItem[],
  currentItemId: string,
  stages: { id: string; name: string }[],
  memberNameByUserID: Map<string, string>,
  query: string,
) {
  const normalizedQuery = query.trim().toLowerCase();
  return items.filter((candidate) => {
    if (candidate.id === currentItemId || candidate.archived_at) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }

    const stageName =
      stages.find((stage) => stage.id === candidate.stage_id)?.name ?? "";
    const assigneeName = workItemAssigneeName(
      candidate,
      memberNameByUserID,
      "",
      "",
    );
    return [
      candidate.key,
      candidate.title,
      stageName,
      assigneeName,
      candidate.priority,
      ...candidate.labels,
    ]
      .join(" ")
      .toLowerCase()
      .includes(normalizedQuery);
  });
}

function blockingTaskSubtitle(
  item: ApiWorkItem,
  stages: { id: string; name: string }[],
  memberNameByUserID: Map<string, string>,
  t: ReturnType<typeof useI18n>["t"],
) {
  const stageName =
    stages.find((stage) => stage.id === item.stage_id)?.name ??
    t("common.unknown");
  const assigneeName = workItemAssigneeName(
    item,
    memberNameByUserID,
    t("common.unassigned"),
    t("common.unknownTeammate"),
  );
  return `${stageName} · ${assigneeName}`;
}

function normalizeDescriptionSelection(
  value: string,
  selection: RichDescriptionSelection,
): RichDescriptionSelection {
  const start = Math.max(0, Math.min(selection.start, value.length));
  const end = Math.max(0, Math.min(selection.end, value.length));
  return start <= end ? { start, end } : { start: end, end: start };
}

function inferDescriptionSelectionAfterTextChange(
  previousValue: string,
  nextValue: string,
  previousSelection: RichDescriptionSelection,
): RichDescriptionSelection {
  const range = normalizeDescriptionSelection(previousValue, previousSelection);
  const beforeSelection = previousValue.slice(0, range.start);
  const afterSelection = previousValue.slice(range.end);

  if (
    nextValue.startsWith(beforeSelection) &&
    nextValue.endsWith(afterSelection) &&
    nextValue.length >= beforeSelection.length + afterSelection.length
  ) {
    const cursor = nextValue.length - afterSelection.length;
    return { start: cursor, end: cursor };
  }

  return normalizeDescriptionSelection(nextValue, previousSelection);
}

function selectedDescriptionText(
  value: string,
  selection: RichDescriptionSelection,
) {
  const range = normalizeDescriptionSelection(value, selection);
  return value.slice(range.start, range.end);
}

function parseLabelDraft(value: string) {
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const rawLabel of value.split(/[,，]+/)) {
    const label = rawLabel.trim();
    if (!label || seen.has(label)) {
      continue;
    }
    seen.add(label);
    labels.push(label);
  }
  return labels;
}

function labelsEqual(left: string[], right: string[]) {
  if (left.length !== right.length) {
    return false;
  }
  return left.every((label, index) => label === right[index]);
}

function parseEstimatePointsDraft(value: string): {
  value: number | null;
  error: boolean;
} {
  const trimmed = value.trim();
  if (trimmed === "") {
    return { value: null, error: false };
  }
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: true };
  }
  const points = Number(trimmed);
  if (!Number.isSafeInteger(points) || points <= 0) {
    return { value: null, error: true };
  }
  return { value: points, error: false };
}

async function uploadPickedImage(
  projectId: string,
  itemId: string,
  asset: ImagePicker.ImagePickerAsset,
  uploadAttachment: (
    projectId: string,
    itemId: string,
    input: UploadAttachmentInput,
  ) => Promise<ApiAttachment>,
  source: NonNullable<UploadAttachmentInput["source"]> = "direct",
) {
  return uploadAttachment(
    projectId,
    itemId,
    await compressImageUploadIfNeeded({
      file_name: resolveImageAssetName(asset),
      content_type: asset.mimeType ?? "image/jpeg",
      size_bytes: asset.fileSize ?? 0,
      file_uri: asset.uri,
      source,
    }),
  );
}

function resolveImageAssetName(asset: ImagePicker.ImagePickerAsset) {
  const trimmed = asset.fileName?.trim();
  if (trimmed) {
    return trimmed;
  }

  const extension = inferImageExtension(
    asset.mimeType ?? "",
    asset.type ?? "image",
  );
  return `attachment-${Date.now()}.${extension}`;
}

function descriptionImageAlt(fileName: string, fallback: string) {
  const withoutExtension = fileName.replace(/\.[^.]+$/, "");
  const normalized = withoutExtension.replace(/[-_]+/g, " ").trim();
  return normalized || fallback;
}

function inferImageExtension(contentType: string, assetType: string | null) {
  if (contentType.includes("png")) {
    return "png";
  }
  if (contentType.includes("webp")) {
    return "webp";
  }
  if (contentType.includes("heic") || contentType.includes("heif")) {
    return "heic";
  }
  if (assetType === "video" || contentType.includes("mp4")) {
    return "mp4";
  }
  return "jpg";
}

async function compressImageUploadIfNeeded(
  input: UploadAttachmentInput,
): Promise<UploadAttachmentInput> {
  if (input.size_bytes > 0 && input.size_bytes <= maxImageUploadBytes) {
    return input;
  }

  const initialSize =
    input.size_bytes > 0 ? input.size_bytes : new File(input.file_uri).size;
  if (initialSize <= maxImageUploadBytes) {
    return {
      ...input,
      size_bytes: initialSize,
    };
  }

  let workingUri = input.file_uri;
  let workingSize = initialSize;

  for (const compress of imageCompressionSteps) {
    const result = await manipulateAsync(workingUri, [], {
      compress,
      format: SaveFormat.JPEG,
    });
    workingUri = result.uri;
    workingSize = new File(result.uri).size;

    if (workingSize <= maxImageUploadBytes) {
      break;
    }
  }

  return {
    ...input,
    file_name: renameImageFileToJpeg(input.file_name),
    content_type: "image/jpeg",
    size_bytes: workingSize,
    file_uri: workingUri,
  };
}

function renameImageFileToJpeg(fileName: string) {
  const trimmed = fileName.trim();
  if (!trimmed) {
    return `attachment-${Date.now()}.jpg`;
  }
  return trimmed.replace(/\.[^.]+$/, "") + ".jpg";
}

function pickerValueForStoredDate(value?: string | null) {
  const parsed = parseStoredDate(value);
  if (!parsed) {
    return new Date();
  }
  return new Date(
    parsed.getUTCFullYear(),
    parsed.getUTCMonth(),
    parsed.getUTCDate(),
  );
}

function normalizePickedDate(value: Date, boundary: "start" | "end") {
  const utcValue =
    boundary === "start"
      ? Date.UTC(
          value.getFullYear(),
          value.getMonth(),
          value.getDate(),
          0,
          0,
          0,
          0,
        )
      : Date.UTC(
          value.getFullYear(),
          value.getMonth(),
          value.getDate(),
          23,
          59,
          59,
          999,
        );
  return new Date(utcValue).toISOString();
}

function dateRangeValidationError(
  startTime?: string | null,
  endTime?: string | null,
  labels = {
    invalid: "Invalid schedule.",
    endAfterStart: "End date must be after start date.",
  },
) {
  if (!startTime || !endTime) {
    return null;
  }
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return labels.invalid;
  }
  if (end.getTime() < start.getTime()) {
    return labels.endAfterStart;
  }
  return null;
}

function formatStoredDate(value?: string | null, emptyLabel = "Not set") {
  const parsed = parseStoredDate(value);
  if (!parsed) {
    return emptyLabel;
  }
  return parsed.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatScheduleSummary(
  startTime?: string | null,
  endTime?: string | null,
  labels = {
    noSchedule: "No schedule set",
    to: (start: string, end: string) => `${start} to ${end}`,
    starts: (date: string) => `Starts ${date}`,
    ends: (date: string) => `Ends ${date}`,
  },
) {
  if (!startTime && !endTime) {
    return labels.noSchedule;
  }
  if (startTime && endTime) {
    return labels.to(formatStoredDate(startTime), formatStoredDate(endTime));
  }
  return startTime
    ? labels.starts(formatStoredDate(startTime))
    : labels.ends(formatStoredDate(endTime));
}

function parseStoredDate(value?: string | null) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function filterAssignees(members: ProjectMemberView[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return members;
  }
  return members.filter((member) => {
    const haystack = [
      member.display_name ?? "",
      member.username,
      member.email ?? "",
      member.role,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

function workItemAssigneeName(
  item: {
    assignee_user_id?: string | null;
    assignee_display_name?: string | null;
  },
  memberNameByUserID: Map<string, string>,
  unassignedLabel: string,
  unknownTeammateLabel: string,
) {
  if (item.assignee_user_id) {
    return (
      memberNameByUserID.get(item.assignee_user_id) ?? unknownTeammateLabel
    );
  }
  return item.assignee_display_name?.trim() || unassignedLabel;
}

function pickerStyle(color: string) {
  return {
    color,
    minHeight: Platform.OS === "ios" ? 180 : 56,
  } as const;
}

function isImageAttachment(attachment: ApiAttachment) {
  if (attachment.content_type.toLowerCase().startsWith("image/")) {
    return true;
  }
  const lowerName = attachment.file_name.toLowerCase();
  return [".png", ".jpg", ".jpeg", ".webp", ".heic", ".gif"].some((extension) =>
    lowerName.endsWith(extension),
  );
}

function isDirectAttachment(attachment: ApiAttachment) {
  return attachment.source !== "description";
}

function formatAttachmentSize(sizeBytes: number) {
  if (sizeBytes < 1024) {
    return `${sizeBytes} B`;
  }
  if (sizeBytes < 1024 * 1024) {
    return `${Math.round(sizeBytes / 1024)} KB`;
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function matchesActivityFilter(
  event: ApiActivityEvent,
  filter: (typeof activityFilters)[number],
) {
  if (filter === "all") {
    return true;
  }
  if (filter === "workflow") {
    return ["item.created", "item.updated", "item.moved"].includes(event.kind);
  }
  if (filter === "collaboration") {
    return ["comment.created", "attachment.uploaded"].includes(event.kind);
  }
  return [
    "project.member.added",
    "project.member.removed",
    "share.created",
  ].includes(event.kind);
}

function compareActivityByCreatedAtDesc(
  left: ApiActivityEvent,
  right: ApiActivityEvent,
) {
  const leftTime = Date.parse(left.created_at);
  const rightTime = Date.parse(right.created_at);
  const leftSortTime = Number.isNaN(leftTime) ? 0 : leftTime;
  const rightSortTime = Number.isNaN(rightTime) ? 0 : rightTime;

  if (rightSortTime !== leftSortTime) {
    return rightSortTime - leftSortTime;
  }

  return right.id.localeCompare(left.id);
}

function isRecoverableNetworkError(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }
  const message = error.message.toLowerCase();
  return (
    message.includes("network request failed") ||
    message.includes("failed to fetch")
  );
}

type ActivityDescription = {
  title: string;
  details: string[];
};

type ActivityChange = {
  field: string;
  from: unknown;
  to: unknown;
};

function describeActivity(
  event: ApiActivityEvent,
  members: ProjectMemberView[],
  stages: { id: string; name: string }[],
  t: ReturnType<typeof useI18n>["t"],
): ActivityDescription {
  const actorName = getUserDisplayName(
    members.find((member) => member.user_id === event.actor_id),
    t("common.unknownTeammate"),
  );
  const payload = (event.payload as Record<string, unknown>) ?? {};
  const getStageName = (stageID: string) =>
    stages.find((stage) => stage.id === stageID)?.name ?? stageID;
  const getMemberName = (userID: string) =>
    getUserDisplayName(
      members.find((member) => member.user_id === userID),
      userID || t("common.unknownTeammate"),
    );

  switch (event.kind) {
    case "item.created":
      return {
        title: t("task.activityCreated", { actor: actorName }),
        details: [],
      };
    case "item.updated":
      return describeItemUpdatedActivity(
        actorName,
        payload,
        members,
        stages,
        t,
      );
    case "item.moved":
      return {
        title: t("task.activityMoved", {
          actor: actorName,
          stage: getStageName(readString(payload.stage_id)),
        }),
        details: [],
      };
    case "comment.created":
      return {
        title: t("task.activityComment", { actor: actorName }),
        details: [],
      };
    case "attachment.uploaded":
      return {
        title: t("task.activityAttachment", {
          actor: actorName,
          file:
            readString(payload.file_name) ||
            t("task.activityAttachmentFallback"),
        }),
        details: [],
      };
    case "project.member.added":
      return {
        title: t("task.activityProjectMemberAdded", {
          actor: actorName,
          member: getMemberName(readString(payload.user_id)),
        }),
        details: [],
      };
    case "project.member.removed":
      return {
        title: t("task.activityProjectMemberRemoved", {
          actor: actorName,
          member: getMemberName(readString(payload.user_id)),
        }),
        details: [],
      };
    case "share.created":
      return {
        title: t("task.activityExternalShare", { actor: actorName }),
        details: [],
      };
    default:
      return { title: event.kind.replaceAll(".", " "), details: [] };
  }
}

function describeItemUpdatedActivity(
  actorName: string,
  payload: Record<string, unknown>,
  members: ProjectMemberView[],
  stages: { id: string; name: string }[],
  t: ReturnType<typeof useI18n>["t"],
): ActivityDescription {
  const changes = readActivityChanges(payload);
  if (changes.length === 0) {
    return {
      title: t("task.activityUpdated", { actor: actorName }),
      details: [],
    };
  }

  if (changes.length === 1) {
    const change = changes[0];
    if (!change) {
      return {
        title: t("task.activityUpdated", { actor: actorName }),
        details: [],
      };
    }
    return {
      title: t("task.activityChangedField", {
        actor: actorName,
        field: formatActivityFieldLabel(change.field, t),
      }),
      details: [formatActivityChangeDetail(change, members, stages, t)],
    };
  }

  return {
    title: t("task.activityUpdatedFields", {
      actor: actorName,
      count: changes.length,
    }),
    details: changes.map((change) =>
      formatActivityChangeDetail(change, members, stages, t),
    ),
  };
}

function readActivityChanges(payload: Record<string, unknown>) {
  const changes = payload.changes;
  if (!Array.isArray(changes)) {
    return [];
  }

  return changes.flatMap((change): ActivityChange[] => {
    if (!isRecord(change)) {
      return [];
    }
    const field = readString(change.field);
    if (!field) {
      return [];
    }
    return [
      {
        field,
        from: change.from,
        to: change.to,
      },
    ];
  });
}

function formatActivityChangeDetail(
  change: ActivityChange,
  members: ProjectMemberView[],
  stages: { id: string; name: string }[],
  t: ReturnType<typeof useI18n>["t"],
) {
  const field = formatActivityFieldLabel(change.field, t);
  if (change.field === "description") {
    return t("task.activityChangeChanged", { field });
  }

  return t("task.activityChangeFromTo", {
    field,
    from: formatActivityValue(change.field, change.from, members, stages, t),
    to: formatActivityValue(change.field, change.to, members, stages, t),
  });
}

function formatActivityFieldLabel(
  field: string,
  t: ReturnType<typeof useI18n>["t"],
) {
  switch (field) {
    case "title":
      return t("task.title");
    case "description":
      return t("task.description");
    case "stage_id":
      return t("project.stage");
    case "assignee_user_id":
      return t("project.assignee");
    case "schedule":
      return t("project.schedule");
    case "priority":
      return t("project.priority");
    case "labels":
      return t("project.labels");
    case "estimate_points":
      return t("task.storyPoints");
    case "blocked":
      return t("task.blockedStatus");
    case "blocked_reason":
      return t("task.blockedReason");
    case "archived":
      return t("task.archiveState");
    default:
      return field.replaceAll("_", " ");
  }
}

function formatActivityValue(
  field: string,
  value: unknown,
  members: ProjectMemberView[],
  stages: { id: string; name: string }[],
  t: ReturnType<typeof useI18n>["t"],
) {
  switch (field) {
    case "stage_id": {
      const stageID = readString(value);
      return (
        stages.find((stage) => stage.id === stageID)?.name ||
        stageID ||
        t("common.unknown")
      );
    }
    case "assignee_user_id": {
      const userID = readString(value);
      if (!userID) {
        return t("common.unassigned");
      }
      return getUserDisplayName(
        members.find((member) => member.user_id === userID),
        userID,
      );
    }
    case "schedule": {
      const schedule = readActivitySchedule(value);
      return formatScheduleSummary(schedule.startTime, schedule.endTime, {
        noSchedule: t("project.noSchedule"),
        to: (start, end) => t("project.to", { start, end }),
        starts: (date) => t("project.starts", { date }),
        ends: (date) => t("project.ends", { date }),
      });
    }
    case "priority": {
      const priority = readString(value);
      return priority ? formatPriorityLabel(priority, t) : t("common.notSet");
    }
    case "labels": {
      const labels = readStringArray(value);
      return labels.length > 0 ? labels.join(", ") : t("task.noLabels");
    }
    case "estimate_points": {
      const points = readNumber(value);
      return points ? formatEstimatePoints(points, t) : t("task.noStoryPoints");
    }
    case "blocked":
      return readBoolean(value) ? t("task.blocked") : t("task.notBlocked");
    case "blocked_reason":
    case "title": {
      const text = readString(value);
      return text || t("common.notSet");
    }
    case "archived":
      return readBoolean(value) ? t("task.archived") : t("task.active");
    default: {
      const text = readString(value);
      return text || t("common.notSet");
    }
  }
}

function readActivitySchedule(value: unknown) {
  if (!isRecord(value)) {
    return { startTime: null, endTime: null };
  }
  return {
    startTime: readString(value.start_time) || null,
    endTime: readString(value.end_time) || null,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(value: unknown) {
  return typeof value === "string" ? value : "";
}

function readStringArray(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((entry): entry is string => typeof entry === "string");
}

function readNumber(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readBoolean(value: unknown) {
  return typeof value === "boolean" ? value : false;
}

function capitalize(value: string) {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatPriorityLabel(
  priority: string,
  t: ReturnType<typeof useI18n>["t"],
) {
  switch (priority) {
    case "low":
      return t("priority.low");
    case "medium":
      return t("priority.medium");
    case "high":
      return t("priority.high");
    case "urgent":
      return t("priority.urgent");
    default:
      return capitalize(priority);
  }
}

function formatBlockedSummary(
  item: { blocked: boolean },
  t: ReturnType<typeof useI18n>["t"],
) {
  return item.blocked ? t("task.blocked") : t("task.notBlocked");
}

function formatEstimatePoints(
  points: number | null | undefined,
  t: ReturnType<typeof useI18n>["t"],
) {
  return points
    ? t("task.storyPointsValue", { count: points })
    : t("task.noStoryPoints");
}

function priorityAccent(priority: string, theme: ReturnType<typeof useTheme>) {
  switch (priority) {
    case "low":
      return theme.secondary;
    case "medium":
      return theme.primary;
    case "high":
      return theme.warning;
    case "urgent":
      return theme.destructive;
    default:
      return theme.foreground;
  }
}

function withAlpha(hex: string, alpha: number) {
  const normalized = hex.replace("#", "");
  if (normalized.length !== 6) {
    return hex;
  }
  const opacity = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, "0");
  return `#${normalized}${opacity}`;
}
