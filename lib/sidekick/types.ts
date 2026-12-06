export type ShipStatus = "pending" | "pending_hq" | "approved" | "rejected";

export interface ReviewFieldDefinition {
  name: string;
  label: string;
  type: "string" | "integer" | "boolean" | "markdown" | "select";
  required?: boolean;
  placeholder?: string;
  defaultValue?: string | number | boolean;
  options?: { value: string; label: string; description?: string; group?: string; imageUrl?: string }[];
}

export type ReviewDecision = "approved" | "rejected";

/** One reviewer's vote on a ship. Only the native review system records these. */
export interface ReviewVote {
  reviewerId: string;
  reviewerName?: string;
  decision: ReviewDecision;
  feedback: string;
  hoursAssigned?: number;
  at: string; // ISO 8601
}

export interface Ship {
  id: string;
  hoursSubmitted: number;
  submittedAt: string; // ISO 8601
  status: ShipStatus;
  approveFields?: ReviewFieldDefinition[]; // detail endpoint only
  rejectFields?: ReviewFieldDefinition[];  // detail endpoint only
  supportsRewardedOverride?: boolean;
  votes?: ReviewVote[];   // native review system only
  decidedAt?: string;     // native review system only
}

export interface Project {
  id: string;
  title: string;
  description: string;
  codeUrl: string;
  demoUrl?: string;
  screenshotUrl?: string;
  authorId: string;
  hackatimeProjectKeys: string[];
  hackatimeStartDate?: string;
  platformUrl?: string;
  tags?: { label: string; color?: string }[];
  ships: Ship[];
  metadata?: Record<string, unknown>;
  /** Where the project lives. Sidekick projects omit it. */
  source?: "sidekick" | "native";
  authorSlackId?: string; // native only
  authorEmail?: string;   // native only
}

export type TimelineEvent =
  | { type: "ship"; shipId: string; actorId: string; hoursSubmitted: number; timestamp: string;
      changes?: { field: string; label: string; oldValue: string; newValue: string; diffType: "text" | "url" | "image" }[];
      displayFields?: { label: string; value: string; isInternal?: boolean }[] }
  | { type: "approval"; shipId: string; actorId: string; hoursAssigned: number; feedbackMessage: string;
      justification: string; fields?: Record<string, unknown>; rewardedHoursOverride?: number; timestamp: string }
  | { type: "rejection"; shipId: string; actorId: string; feedbackMessage: string;
      internalMessage?: string; fields?: Record<string, unknown>; timestamp: string }
  | { type: "comment"; actorId: string; message: string; isInternal: boolean; timestamp: string };