import type { CSSProperties, ReactNode } from "react";

import { descriptionBlocksFromStored, type RichDescriptionBlock } from "../lib/rich-description";
import { translations, useWebI18n, type TranslationKey } from "../lib/i18n";
import type {
  SharedAttachment,
  SharedComment,
  SharedProjectStage,
  SharedTaskSummary,
} from "../lib/share-types";

const colors = {
  appBackground: "#dbe7fb",
  screenBackground: "#f8fafc",
  card: "#ffffff",
  border: "#e2e8f0",
  foreground: "#0f172a",
  mutedForeground: "#64748b",
  muted: "#f1f5f9",
  primary: "#2563eb",
  primarySoft: "rgba(37, 99, 235, 0.14)",
  warning: "#f59e0b",
  warningSoft: "rgba(245, 158, 11, 0.16)",
  success: "#10b981",
  successSoft: "rgba(16, 185, 129, 0.16)",
  danger: "#ef4444",
  dangerSoft: "rgba(239, 68, 68, 0.14)",
  label: "#94a3b8",
  shadow: "0 12px 30px rgba(15, 23, 42, 0.08)",
} as const;

export const shareScreenPaddingX = "clamp(20px, 3vw, 32px)";

const screenShellStyle: CSSProperties = {
  width: "min(100%, 1360px)",
  minHeight: "100vh",
  margin: "0 auto",
  padding: `calc(env(safe-area-inset-top, 0px) + 16px) ${shareScreenPaddingX} calc(env(safe-area-inset-bottom, 0px) + 28px)`,
  background: colors.screenBackground,
  color: colors.foreground,
};

const stackStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "clamp(18px, 2vw, 24px)",
};

const cardStyle: CSSProperties = {
  background: colors.card,
  border: `1px solid ${colors.border}`,
  borderRadius: 28,
  boxShadow: colors.shadow,
};

const sectionStyle: CSSProperties = {
  padding: 0,
};

export function ShareScreen({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <main style={screenShellStyle}>
      <div style={stackStyle}>{children}</div>
      <PublicFooter />
    </main>
  );
}

export function PublicFooter() {
  return (
    <footer
      style={{
        marginTop: "clamp(24px, 3vw, 36px)",
        padding: "18px 0 0",
        borderTop: `1px solid ${colors.border}`,
        color: colors.mutedForeground,
        fontSize: 13,
        lineHeight: 1.55,
      }}
    >
      <p
        style={{
          margin: 0,
          color: colors.foreground,
          fontWeight: 800,
        }}
      >
        Copyright MonkeyT3ch. All rights reserved.
      </p>
      <address
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "4px 12px",
          marginTop: 8,
          fontStyle: "normal",
        }}
      >
        <a href="mailto:rockxnz@gmail.com">rockxnz@gmail.com</a>
        <a href="tel:+64272822622">+64 0272822622</a>
      </address>
    </footer>
  );
}

export function SurfaceCard({
  children,
  padding = "clamp(20px, 2vw, 28px)",
}: {
  children: ReactNode;
  padding?: CSSProperties["padding"];
}) {
  return <section style={{ ...cardStyle, padding }}>{children}</section>;
}

export function ProjectHeaderCard({
  itemCount,
  keyPrefix,
  projectDescription,
  projectName,
}: {
  itemCount: number;
  keyPrefix: string;
  projectDescription: string;
  projectName: string;
}) {
  const { t } = useWebI18n();
  return (
    <SurfaceCard>
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "clamp(12px, 2vw, 32px)",
          flexWrap: "wrap",
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <p style={eyebrowStyle}>{keyPrefix}</p>
          <h1 style={titleStyle}>{projectName}</h1>
          <p style={copyStyle}>
            {projectDescription || t("share.noDescription")}
          </p>
        </div>
        <span style={countPillStyle}>{t("share.tasks", { count: itemCount })}</span>
      </div>
    </SurfaceCard>
  );
}

export function DetailHeaderCard({
  descriptionJSON,
  descriptionText,
  projectName,
  taskKey,
  title,
}: {
  descriptionJSON?: string | null;
  descriptionText?: string | null;
  projectName: string;
  taskKey: string;
  title: string;
}) {
  const { t } = useWebI18n();
  const blocks = descriptionBlocksFromStored(descriptionJSON, descriptionText);

  return (
    <section style={sectionStyle}>
      <p style={eyebrowStyle}>
        {taskKey} · {projectName}
      </p>
      <h1 style={titleStyle}>{title}</h1>
      {blocks.length > 0 ? (
        <div style={{ marginTop: 16 }}>
          <RichDescriptionContent blocks={blocks} subdued />
        </div>
      ) : (
        <p style={copyStyle}>{t("share.noDescription")}</p>
      )}
    </section>
  );
}

export function AttachmentsCard({
  attachments,
}: {
  attachments: SharedAttachment[];
}) {
  const { t } = useWebI18n();
  const directAttachments = attachments.filter(
    (attachment) => attachment.source !== "description",
  );
  if (directAttachments.length === 0) {
    return null;
  }

  return (
    <SummaryCard title={t("share.attachments")}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
        }}
      >
        {directAttachments.map((attachment) => (
          <SharedAttachmentCard
            attachment={attachment}
            key={attachment.id}
          />
        ))}
      </div>
    </SummaryCard>
  );
}

function SharedAttachmentCard({
  attachment,
}: {
  attachment: SharedAttachment;
}) {
  const isImage = isImageAttachment(attachment);
  const href = attachment.download_url?.trim();
  const body = (
    <>
      {isImage && href ? (
        <img
          alt={attachment.file_name}
          src={href}
          style={{
            display: "block",
            width: "100%",
            height: 132,
            objectFit: "cover",
          }}
        />
      ) : null}
      <div style={{ padding: "12px 14px" }}>
        <div
          style={{
            color: colors.foreground,
            fontSize: 14,
            fontWeight: 800,
            lineHeight: 1.35,
            overflowWrap: "anywhere",
          }}
        >
          {attachment.file_name}
        </div>
        <div style={{ ...descriptionCaptionStyle(), marginTop: 4 }}>
          {formatAttachmentSize(attachment.size_bytes)}
          {attachment.content_type ? ` · ${attachment.content_type}` : ""}
        </div>
      </div>
    </>
  );
  const style: CSSProperties = {
    display: "block",
    overflow: "hidden",
    borderRadius: 18,
    border: `1px solid ${colors.border}`,
    background: "rgba(241, 245, 249, 0.3)",
    color: "inherit",
    textDecoration: "none",
  };

  if (!href) {
    return <div style={style}>{body}</div>;
  }

  return (
    <a href={href} rel="noreferrer" style={style} target="_blank">
      {body}
    </a>
  );
}

function isImageAttachment(attachment: SharedAttachment) {
  if (attachment.content_type.toLowerCase().startsWith("image/")) {
    return true;
  }
  const lowerName = attachment.file_name.toLowerCase();
  return [".png", ".jpg", ".jpeg", ".webp", ".heic", ".gif"].some((extension) =>
    lowerName.endsWith(extension),
  );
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

export function BoardControlsCard({
  onOpenControls,
  onSearchQueryChange,
  searchQuery,
  summary,
}: {
  onOpenControls?: () => void;
  onSearchQueryChange?: (value: string) => void;
  searchQuery?: string;
  summary: string;
}) {
  const { t } = useWebI18n();
  return (
    <section
      style={{
        ...cardStyle,
        padding: "clamp(14px, 1.5vw, 20px)",
        border: "0",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ position: "relative", flex: 1 }}>
          <input
            aria-label={t("share.searchWorkItems")}
            onChange={
              onSearchQueryChange
                ? (event) => onSearchQueryChange(event.currentTarget.value)
                : undefined
            }
            placeholder={t("share.searchPlaceholder")}
            style={{
              width: "100%",
              height: 44,
              borderRadius: 16,
              border: `1px solid ${colors.border}`,
              background: colors.card,
              color: colors.foreground,
              fontSize: 16,
              lineHeight: "44px",
              padding: `0 ${searchQuery?.trim() ? 44 : 16}px 0 16px`,
              outline: "none",
              boxShadow: "none",
            }}
            value={searchQuery ?? ""}
          />
          {searchQuery?.trim() ? (
            <button
              aria-label={t("share.clearSearch")}
              onClick={() => onSearchQueryChange?.("")}
              type="button"
              style={{
                position: "absolute",
                right: 12,
                top: "50%",
                width: 20,
                height: 20,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                transform: "translateY(-50%)",
                border: "0",
                background: "transparent",
                color: colors.mutedForeground,
                padding: 0,
                cursor: "pointer",
              }}
            >
              <CloseIcon />
            </button>
          ) : null}
        </div>
        <button
          aria-label={t("share.openControls")}
          onClick={onOpenControls}
          type="button"
          style={{
            width: 44,
            height: 44,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 14,
            border: `1px solid ${colors.border}`,
            background: colors.card,
            color: colors.mutedForeground,
            flexShrink: 0,
            cursor: "pointer",
          }}
        >
          <SlidersIcon />
        </button>
      </div>
      <p style={smallCopyStyle}>{summary}</p>
    </section>
  );
}

export function BoardStageCard({
  projectShareToken,
  itemCount,
  items,
  stage,
}: {
  projectShareToken: string;
  itemCount: number;
  items: SharedTaskSummary[];
  stage: SharedProjectStage;
}) {
  const { t } = useWebI18n();
  const isOverWIPLimit = Boolean(stage.wip_limit && itemCount > stage.wip_limit);
  return (
    <article
      style={{
        ...cardStyle,
        width: "100%",
        minWidth: 0,
        height: "100%",
        padding: 16,
        background: stageBackground(stage.category),
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: 22,
            lineHeight: 1.1,
            letterSpacing: "-0.03em",
            fontWeight: 800,
          }}
        >
          {stage.name}
        </h2>
        <span
          style={{
            minWidth: 32,
            height: 32,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "0 10px",
            borderRadius: 999,
            background: isOverWIPLimit
              ? colors.danger
              : "rgba(100, 116, 139, 0.45)",
            color: "#ffffff",
            fontSize: 13,
            fontWeight: 800,
          }}
        >
          {stage.wip_limit
            ? t("share.wipCount", {
                count: itemCount,
                limit: stage.wip_limit,
              })
            : itemCount}
        </span>
      </div>
      {stage.wip_limit ? (
        <p
          style={{
            margin: "0 0 14px",
            color: isOverWIPLimit ? colors.danger : colors.mutedForeground,
            fontSize: 13,
            lineHeight: 1.35,
            fontWeight: 800,
          }}
        >
          {isOverWIPLimit
            ? t("share.wipLimitExceeded")
            : t("share.wipLimit", { limit: stage.wip_limit })}
        </p>
      ) : null}

      {items.length === 0 ? (
        <p
          style={{
            margin: 0,
            padding: "18px 14px",
            borderRadius: 18,
            border: `1px dashed ${colors.border}`,
            background: "rgba(255, 255, 255, 0.6)",
            color: colors.mutedForeground,
            textAlign: "center",
            lineHeight: 1.45,
          }}
        >
          {t("share.noTasksInStage")}
        </p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {items.map((item) => (
            <SharedBoardTaskCard
              detailHref={`/shares/project/${encodeURIComponent(projectShareToken)}/items/${encodeURIComponent(item.item_id)}`}
              item={item}
              key={item.item_id}
              stage={stage}
            />
          ))}
        </div>
      )}
    </article>
  );
}

export function SharedBoardTaskCard({
  detailHref,
  item,
  stage,
}: {
  detailHref?: string;
  item: SharedTaskSummary;
  stage: SharedProjectStage;
}) {
  const { t } = useWebI18n();
  const priority = priorityMeta(item.priority);
  const countdown =
    stage.category === "done" ? null : formatDeadlineCountdown(item, t);
  const card = (
    <article
      style={{
        border: `1px solid ${colors.border}`,
        borderRadius: 22,
        background: colors.card,
        padding: 14,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
        <div style={{ minWidth: 0, flex: 1 }}>
          <p style={taskKeyStyle}>{item.item_key}</p>
          <h3 style={taskTitleStyle}>{item.title}</h3>
        </div>
        {item.assignee_name ? (
          <AssigneeAvatar
            avatarURL={item.assignee_avatar_url}
            label={item.assignee_name}
          />
        ) : null}
      </div>

      {item.labels.length > 0 ? (
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 8,
            marginTop: 12,
          }}
        >
          <SharedLabelPills labels={item.labels} />
        </div>
      ) : null}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: 8,
          marginTop: item.labels.length > 0 ? 10 : 14,
        }}
      >
        <span style={pillStyle(priority.tone)}>{priority.label}</span>
        {item.estimate_points ? (
          <span style={basePillStyle(colors.primary, colors.primarySoft)}>
            {formatEstimatePointsShort(item.estimate_points, t)}
          </span>
        ) : null}
        {countdown ? (
          <span style={deadlinePillStyle(countdown.color)}>{countdown.label}</span>
        ) : null}
        {item.blocked ? (
          <span style={basePillStyle(colors.danger, colors.dangerSoft)}>
            {formatBlockedSummary(item, t)}
          </span>
        ) : null}
      </div>
    </article>
  );

  if (!detailHref) {
    return card;
  }

  return (
    <a
      href={detailHref}
      style={{ color: "inherit", display: "block", textDecoration: "none" }}
    >
      {card}
    </a>
  );
}

export function SummaryCard({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) {
  return (
    <section style={sectionStyle}>
      <h2
        style={{
          margin: 0,
          fontSize: 22,
          lineHeight: 1.15,
          letterSpacing: "-0.03em",
          fontWeight: 800,
        }}
      >
        {title}
      </h2>
      <div style={{ marginTop: 16 }}>{children}</div>
    </section>
  );
}

export function TaskSummaryTable({
  item,
}: {
  item: SharedTaskSummary;
}) {
  const { t } = useWebI18n();
  const priority = priorityMeta(item.priority);

  return (
    <div
      style={{
        overflow: "hidden",
        borderRadius: 22,
        border: `1px solid ${colors.border}`,
        background: "rgba(241, 245, 249, 0.44)",
      }}
    >
      <SummaryRow label={t("share.stage")} value={item.stage_name} />
      <SummaryRow label={t("share.assignee")} value={item.assignee_name ?? t("share.unassigned")} />
      <SummaryRow accentTone={priority.tone} label={t("share.priority")} value={priority.label} />
      <SummaryRow
        label={t("share.storyPoints")}
        value={formatEstimatePoints(item.estimate_points, t)}
      />
      <SummaryLabelsRow
        emptyLabel={t("share.noLabels")}
        label={t("share.labels")}
        labels={item.labels}
      />
      <SummaryRow
        accentTone={item.blocked ? "urgent" : undefined}
        label={t("share.blocked")}
        value={formatBlockedSummary(item, t)}
      />
      <SummaryRow
        label={t("share.schedule")}
        value={formatScheduleSummary(item.start_time, item.end_time, t)}
      />
      <SummaryRow isLast label={t("share.progress")} value={`${item.progress}%`} />
    </div>
  );
}

export function CommentsCard({
  comments,
}: {
  comments: SharedComment[];
}) {
  const { t } = useWebI18n();

  return (
    <SummaryCard title={t("share.comments")}>
      {comments.length === 0 ? (
        <p style={{ ...copyStyle, margin: 0 }}>{t("share.noComments")}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {comments.map((comment) => {
            const authorName = comment.author_name?.trim() || t("share.unknownAuthor");
            return (
              <article
                key={comment.id}
                style={{
                  borderRadius: 18,
                  border: `1px solid ${colors.border}`,
                  background: "rgba(241, 245, 249, 0.44)",
                  padding: 14,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >
                  <AssigneeAvatar
                    avatarURL={comment.author_avatar_url}
                    label={authorName}
                  />
                  <div style={{ minWidth: 0 }}>
                    <p
                      style={{
                        margin: 0,
                        color: colors.foreground,
                        fontSize: 14,
                        lineHeight: 1.3,
                        fontWeight: 800,
                      }}
                    >
                      {authorName}
                    </p>
                    <p style={{ ...descriptionCaptionStyle(), marginTop: 2 }}>
                      {formatStoredDate(comment.created_at)}
                    </p>
                  </div>
                </div>
                <p
                  style={{
                    margin: "10px 0 0",
                    color: colors.foreground,
                    fontSize: 15,
                    lineHeight: 1.55,
                    whiteSpace: "pre-wrap",
                  }}
                >
                  {comment.body}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </SummaryCard>
  );
}

export function UnavailableShare({
  copy,
  title,
}: {
  copy: string;
  title: string;
}) {
  const { t } = useWebI18n();
  return (
    <ShareScreen>
      <SurfaceCard>
        <p style={eyebrowStyle}>{t("share.shareUnavailable")}</p>
        <h1 style={titleStyle}>{title}</h1>
        <p style={copyStyle}>{copy}</p>
      </SurfaceCard>
    </ShareScreen>
  );
}

export function ShareDetailBackRow({
  href,
}: {
  href: string;
}) {
  const { t } = useWebI18n();
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 20,
      }}
    >
      <a
        aria-label={t("share.backToBoard")}
        href={href}
        style={{
          width: 48,
          height: 48,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 999,
          border: `1px solid ${colors.border}`,
          background: colors.card,
          color: colors.foreground,
          boxShadow: "0 6px 16px rgba(15, 23, 42, 0.06)",
          textDecoration: "none",
        }}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="18"
          viewBox="0 0 24 24"
          width="18"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M14.5 6.5 9 12l5.5 5.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.4"
          />
        </svg>
      </a>
      <div style={{ width: 48, height: 48 }} />
    </div>
  );
}

function SummaryRow({
  accentTone,
  isLast = false,
  label,
  value,
}: {
  accentTone?: PriorityTone;
  isLast?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 16,
        padding: 16,
        borderBottom: isLast ? "0" : `1px solid ${colors.border}`,
      }}
    >
      <span
        style={{
          color: colors.label,
          textTransform: "uppercase",
          letterSpacing: "0.18em",
          fontSize: 14,
          fontWeight: 800,
        }}
      >
        {label}
      </span>
      {accentTone ? (
        <span style={pillStyle(accentTone)}>{value}</span>
      ) : (
        <span
          style={{
            maxWidth: "68%",
            color: colors.foreground,
            textAlign: "right",
            fontSize: 16,
            lineHeight: 1.45,
            fontWeight: 700,
          }}
        >
          {value}
        </span>
      )}
    </div>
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
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 16,
        padding: 16,
        borderBottom: isLast ? "0" : `1px solid ${colors.border}`,
      }}
    >
      <span
        style={{
          color: colors.label,
          textTransform: "uppercase",
          letterSpacing: "0.18em",
          fontSize: 14,
          fontWeight: 800,
        }}
      >
        {label}
      </span>
      {labels.length === 0 ? (
        <span
          style={{
            maxWidth: "68%",
            color: colors.foreground,
            textAlign: "right",
            fontSize: 16,
            lineHeight: 1.45,
            fontWeight: 700,
          }}
        >
          {emptyLabel}
        </span>
      ) : (
        <span
          style={{
            maxWidth: "68%",
            display: "flex",
            flexWrap: "wrap",
            justifyContent: "flex-end",
            gap: 8,
          }}
        >
          <SharedLabelPills labels={labels} />
        </span>
      )}
    </div>
  );
}

function SharedLabelPills({ labels }: { labels: string[] }) {
  if (labels.length === 0) {
    return null;
  }

  const visibleLabels = labels.slice(0, 3);
  const overflowCount = labels.length - visibleLabels.length;
  return (
    <>
      {visibleLabels.map((label) => (
        <span key={label} style={labelPillStyle}>
          {formatHashtagLabel(label)}
        </span>
      ))}
      {overflowCount > 0 ? (
        <span style={labelPillStyle}>+{overflowCount}</span>
      ) : null}
    </>
  );
}

function RichDescriptionContent({
  blocks,
  subdued = false,
}: {
  blocks: RichDescriptionBlock[];
  subdued?: boolean;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {blocks.map((block, index) => {
        const key = `${block.type}-${index}`;
        switch (block.type) {
          case "heading":
            return (
              <div
                key={key}
                style={{
                  color: subdued ? colors.mutedForeground : colors.foreground,
                  fontSize: block.level === 1 ? 22 : 17,
                  lineHeight: block.level === 1 ? 1.15 : 1.45,
                  fontWeight: block.level === 1 ? 800 : 700,
                  letterSpacing: block.level === 1 ? "-0.03em" : undefined,
                }}
              >
                {block.text}
              </div>
            );
          case "paragraph":
            return (
              <p key={key} style={descriptionParagraphStyle(subdued)}>
                {block.text}
              </p>
            );
          case "bullet_list":
            return (
              <div key={key} style={richListStyle}>
                {block.items.map((item, itemIndex) => (
                  <div key={`${key}-${itemIndex}`} style={richListRowStyle}>
                    <span style={listMarkerStyle(subdued)}>&bull;</span>
                    <span style={listTextStyle(subdued)}>{item}</span>
                  </div>
                ))}
              </div>
            );
          case "ordered_list":
            return (
              <div key={key} style={richListStyle}>
                {block.items.map((item, itemIndex) => (
                  <div key={`${key}-${itemIndex}`} style={richListRowStyle}>
                    <span style={listMarkerStyle(subdued)}>{itemIndex + 1}.</span>
                    <span style={listTextStyle(subdued)}>{item}</span>
                  </div>
                ))}
              </div>
            );
          case "checklist":
            return (
              <div key={key} style={richListStyle}>
                {block.items.map((item, itemIndex) => (
                  <div key={`${key}-${itemIndex}`} style={richListRowStyle}>
                    <span style={listMarkerStyle(subdued)}>
                      {item.checked ? "☑" : "☐"}
                    </span>
                    <span style={listTextStyle(subdued)}>{item.text}</span>
                  </div>
                ))}
              </div>
            );
          case "callout":
            return (
              <div
                key={key}
                style={{
                  borderRadius: 18,
                  border: `1px solid ${subdued ? colors.border : "rgba(37, 99, 235, 0.2)"}`,
                  background: subdued ? "rgba(241, 245, 249, 0.55)" : "rgba(37, 99, 235, 0.05)",
                  padding: "12px 14px",
                }}
              >
                <p style={descriptionParagraphStyle(subdued)}>{block.text}</p>
              </div>
            );
          case "link":
            return (
              <a
                href={block.url}
                key={key}
                rel="noreferrer"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 4,
                  borderRadius: 18,
                  border: `1px solid ${colors.border}`,
                  background: "rgba(241, 245, 249, 0.3)",
                  padding: "12px 14px",
                  textDecoration: "none",
                }}
                target="_blank"
              >
                <span
                  style={{
                    color: subdued ? colors.mutedForeground : colors.primary,
                    fontSize: 15,
                    fontWeight: 700,
                    lineHeight: 1.45,
                  }}
                >
                  {block.label}
                </span>
                <span style={descriptionCaptionStyle()}>{block.url}</span>
              </a>
            );
          case "image":
            return (
              <div
                key={key}
                style={{
                  overflow: "hidden",
                  borderRadius: 18,
                  border: `1px solid ${colors.border}`,
                  background: "rgba(241, 245, 249, 0.3)",
                }}
              >
                <img
                  alt={block.alt ?? "Description image"}
                  src={block.url}
                  style={{
                    display: "block",
                    width: "100%",
                    height: 208,
                    objectFit: "cover",
                  }}
                />
              </div>
            );
        }
      })}
    </div>
  );
}

function AssigneeAvatar({
  avatarURL,
  label,
}: {
  avatarURL?: string | null;
  label: string;
}) {
  const normalizedAvatarURL = typeof avatarURL === "string" ? avatarURL.trim() : "";
  const fallbackInitial = Array.from(label.trim())[0]?.toUpperCase() ?? "?";

  return (
    <div
      aria-label={`Assignee ${label}`}
      style={{
        width: 28,
        height: 28,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        borderRadius: 999,
        background: colors.primarySoft,
        flexShrink: 0,
      }}
    >
      {normalizedAvatarURL ? (
        <img
          alt={`${label} avatar`}
          src={normalizedAvatarURL}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          style={{
            color: colors.primary,
            fontSize: 13,
            lineHeight: 1,
            fontWeight: 800,
            textTransform: "uppercase",
          }}
        >
          {fallbackInitial}
        </span>
      )}
    </div>
  );
}

function SlidersIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="18"
      viewBox="0 0 24 24"
      width="18"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M5 7h14M5 12h14M5 17h14"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.9"
      />
      <circle cx="9" cy="7" fill="currentColor" r="1.7" />
      <circle cx="15" cy="12" fill="currentColor" r="1.7" />
      <circle cx="11" cy="17" fill="currentColor" r="1.7" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="14"
      viewBox="0 0 24 24"
      width="14"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="m7 7 10 10M17 7 7 17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
    </svg>
  );
}

const eyebrowStyle: CSSProperties = {
  margin: 0,
  color: colors.label,
  textTransform: "uppercase",
  letterSpacing: "0.12em",
  fontSize: 14,
  fontWeight: 800,
};

const titleStyle: CSSProperties = {
  margin: "14px 0 0",
  color: colors.foreground,
  fontSize: "clamp(2.4rem, 8vw, 3.2rem)",
  lineHeight: 0.98,
  letterSpacing: "-0.05em",
  fontWeight: 800,
};

const copyStyle: CSSProperties = {
  margin: "16px 0 0",
  color: colors.mutedForeground,
  fontSize: 18,
  lineHeight: 1.55,
  whiteSpace: "pre-wrap",
};

const countPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  minHeight: 40,
  padding: "0 14px",
  borderRadius: 16,
  background: colors.muted,
  color: colors.foreground,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  fontSize: 12,
  fontWeight: 800,
  flexShrink: 0,
};

const smallCopyStyle: CSSProperties = {
  margin: "6px 0 0",
  color: colors.mutedForeground,
  fontSize: 16,
  lineHeight: 1.45,
};

const taskKeyStyle: CSSProperties = {
  margin: 0,
  color: colors.mutedForeground,
  textTransform: "uppercase",
  letterSpacing: "0.08em",
  fontSize: 13,
  fontWeight: 800,
};

const taskTitleStyle: CSSProperties = {
  margin: "8px 0 0",
  color: colors.foreground,
  fontSize: 18,
  lineHeight: 1.24,
  letterSpacing: "-0.02em",
  fontWeight: 800,
};

const richListStyle: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 8,
};

const richListRowStyle: CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  gap: 8,
};

type PriorityTone = "default" | "low" | "medium" | "high" | "urgent";

function priorityMeta(priority: string): {
  label: string;
  tone: PriorityTone;
} {
  switch (priority) {
    case "urgent":
      return { label: "Urgent", tone: "urgent" };
    case "high":
      return { label: "High", tone: "high" };
    case "medium":
      return { label: "Medium", tone: "medium" };
    case "low":
      return { label: "Low", tone: "low" };
    default:
      return { label: capitalize(priority), tone: "default" };
  }
}

function formatBlockedSummary(
  item: SharedTaskSummary,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  return item.blocked ? t("share.blocked") : t("share.notBlocked");
}

function formatEstimatePoints(
  points: number | null | undefined,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  return points ? t("share.storyPointsValue", { count: points }) : t("share.noEstimate");
}

function formatEstimatePointsShort(
  points: number,
  t: ReturnType<typeof useWebI18n>["t"],
) {
  return t("share.storyPointsShort", { count: points });
}

function pillStyle(tone: PriorityTone): CSSProperties {
  switch (tone) {
    case "low":
      return basePillStyle("#475569", "rgba(100, 116, 139, 0.15)");
    case "medium":
      return basePillStyle(colors.primary, colors.primarySoft);
    case "high":
      return basePillStyle(colors.warning, colors.warningSoft);
    case "urgent":
      return basePillStyle(colors.danger, colors.dangerSoft);
    default:
      return basePillStyle(colors.foreground, "rgba(100, 116, 139, 0.15)");
  }
}

function basePillStyle(color: string, background: string): CSSProperties {
  return {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 36,
    padding: "0 16px",
    borderRadius: 999,
    color,
    background,
    fontSize: 16,
    fontWeight: 700,
  };
}

const labelPillStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  color: colors.primary,
  fontSize: 14,
  fontWeight: 800,
};

export function formatHashtagLabel(label: string) {
  const trimmed = label.trim();
  return trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
}

function deadlinePillStyle(color: string): CSSProperties {
  return {
    ...basePillStyle(color, alphaColor(color, 0.14)),
    fontSize: 13,
  };
}

function descriptionParagraphStyle(subdued: boolean): CSSProperties {
  return {
    margin: 0,
    color: subdued ? colors.mutedForeground : "rgba(15, 23, 42, 0.85)",
    fontSize: 15,
    lineHeight: 1.55,
    whiteSpace: "pre-wrap",
  };
}

function descriptionCaptionStyle(): CSSProperties {
  return {
    color: colors.mutedForeground,
    fontSize: 13,
    lineHeight: 1.45,
    wordBreak: "break-word",
  };
}

function listMarkerStyle(subdued: boolean): CSSProperties {
  return {
    minWidth: 22,
    color: subdued ? colors.mutedForeground : colors.foreground,
    fontSize: 15,
    lineHeight: 1.55,
  };
}

function listTextStyle(subdued: boolean): CSSProperties {
  return {
    flex: 1,
    color: subdued ? colors.mutedForeground : "rgba(15, 23, 42, 0.85)",
    fontSize: 15,
    lineHeight: 1.55,
  };
}

function formatDeadlineCountdown(
  item: SharedTaskSummary,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string,
) {
  const deadline = parseItemDate(item.end_time ?? item.start_time);
  if (!deadline) {
    return null;
  }

  const today = startOfDay(new Date());
  const deadlineDay = startOfDay(deadline);
  const daysRemaining = daysBetween(today, deadlineDay);

  if (daysRemaining < 0) {
    const overdueDays = Math.abs(daysRemaining);
    return {
      label: t("share.xDaysOverdue", { days: overdueDays }),
      color: colors.danger,
    };
  }
  if (daysRemaining === 0) {
    return {
      label: t("share.dueToday"),
      color: colors.danger,
    };
  }
  if (daysRemaining <= 3) {
    return {
      label: t("share.xDaysLeft", { days: daysRemaining }),
      color: colors.primary,
    };
  }
  return {
    label: t("share.xDaysLeft", { days: daysRemaining }),
    color: colors.success,
  };
}

function stageBackground(category: SharedProjectStage["category"]) {
  switch (category) {
    case "backlog":
      return "rgba(100, 116, 139, 0.07)";
    case "todo":
      return "rgba(245, 158, 11, 0.08)";
    case "in_progress":
      return "rgba(37, 99, 235, 0.08)";
    case "done":
      return "rgba(16, 185, 129, 0.09)";
    default:
      return colors.card;
  }
}

export function formatScheduleSummary(
  startTime?: string | null,
  endTime?: string | null,
  t: (key: TranslationKey, params?: Record<string, string | number>) => string = (
    key,
    params,
  ) =>
    translations.en[key].replace(/\{(\w+)\}/g, (match, name) =>
      params && Object.prototype.hasOwnProperty.call(params, name)
        ? String(params[name])
        : match,
    ),
) {
  if (!startTime && !endTime) {
    return t("share.noSchedule");
  }
  if (startTime && endTime) {
    return t("share.to", {
      start: formatStoredDate(startTime),
      end: formatStoredDate(endTime),
    });
  }
  return startTime
    ? t("share.starts", { date: formatStoredDate(startTime) })
    : t("share.ends", { date: formatStoredDate(endTime) });
}

function formatStoredDate(value?: string | null) {
  if (!value) {
    return "";
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function parseItemDate(value?: string | null) {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function startOfDay(value: Date) {
  return new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()),
  );
}

function daysBetween(start: Date, end: Date) {
  return Math.round(
    (startOfDay(end).getTime() - startOfDay(start).getTime()) /
      (24 * 60 * 60 * 1000),
  );
}

function alphaColor(hexColor: string, alpha: number) {
  const normalized = hexColor.replace("#", "");
  if (normalized.length !== 6) {
    return hexColor;
  }

  const red = Number.parseInt(normalized.slice(0, 2), 16);
  const green = Number.parseInt(normalized.slice(2, 4), 16);
  const blue = Number.parseInt(normalized.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function capitalize(value: string) {
  if (!value) {
    return value;
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export const appBodyStyle = {
  minHeight: "100vh",
  margin: 0,
  background: `linear-gradient(180deg, #edf4ff 0%, ${colors.appBackground} 100%)`,
} satisfies CSSProperties;
