export type Tier =
  | "new"
  | "contributor"
  | "trusted"
  | "verified"
  | "exceptional";
export type Role = "user" | "moderator" | "admin" | "brand";
export type Outcome = "worked" | "partly" | "didnt_work" | "looks_fake";
export type ReactionType = "helpful" | "suspicious";
export type ReviewStatus = "published" | "pending" | "removed";
export type ReportStatus = "open" | "resolved" | "dismissed";
export type ReportTarget = "review" | "comment" | "code";

export interface Profile {
  id: string;
  displayName: string;
  handle: string;
  role: Role;
  bio: string;
  joinedAt: string;
  avatarUrl?: string | null;
  humanApproved?: boolean;
  trustScore: number;
  tier: Tier;
}

export interface Shop {
  id: string;
  slug: string;
  name: string;
  affiliate: boolean;
}

export interface Brand {
  id: string;
  name: string;
  verified: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  category: string;
  brandId: string;
  shopId: string;
  imageUrl?: string | null;
}

export interface Media {
  id: string;
  reviewId: string;
  type: "image" | "video";
  url: string;
}

export interface Review {
  id: string;
  userId: string;
  productId: string;
  shopId: string;
  rating: number;
  outcome: Outcome;
  title: string;
  body: string;
  durationUsed: string | null;
  pricePaid: string | null;
  deliveryDays: number | null;
  deliveryCondition: string | null;
  productUrl: string | null;
  disclosure: boolean;
  status: ReviewStatus;
  createdAt: string;
  media: Media[];
  helpfulCount: number;
  suspiciousCount: number;
  commentCount: number;
}

export interface ReviewCard extends Review {
  author: Profile;
  product: Product;
  brand: Brand;
  shop: Shop;
  viewerReaction: ReactionType | null;
  rank: number;
}

export interface Comment {
  id: string;
  reviewId: string;
  userId: string;
  body: string;
  status: "published" | "removed";
  createdAt: string;
}

export interface CommentView extends Comment {
  author: Profile;
}

export interface Reaction {
  id: string;
  reviewId: string;
  userId: string;
  type: ReactionType;
  createdAt?: string;
}

export interface Code {
  id: string;
  shopId: string;
  productId: string | null;
  code: string;
  discount: string;
  expiresAt: string | null;
  sponsored: boolean;
  ownerId: string | null;
  createdAt: string;
  notes?: string | null;
}

export interface CodeWithStats extends Code {
  shop: Shop;
  product: Product | null;
  owner: Profile | null;
  worked: number;
  failed: number;
  expired: boolean;
  viewerVote: boolean | null;
}

export interface CodeVote {
  id: string;
  codeId: string;
  userId: string;
  worked: boolean;
  createdAt: string;
}

export interface Report {
  id: string;
  reporterId: string;
  targetType: ReportTarget;
  targetId: string;
  reason: string;
  detail: string;
  status: ReportStatus;
  createdAt: string;
  resolvedAt?: string | null;
  resolutionNote?: string | null;
  moderatorId?: string | null;
}

export interface ReportView extends Report {
  reporter: Profile;
  targetLabel: string;
  targetUrl: string | null;
}

export interface ReviewDetail extends ReviewCard {
  comments: CommentView[];
  codes: CodeWithStats[];
}

export interface AuditEvent {
  id: string;
  actorId: string;
  action: string;
  targetType: ReportTarget | "user" | "evidence" | "investigation" | "appeal";
  targetId: string;
  note: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Trust Intelligence Engine
// ---------------------------------------------------------------------------

export type TrustDimensionKey =
  | "identity"
  | "evidence"
  | "reliability"
  | "community"
  | "compliance";

export type TrustStatus = "provisional" | "established" | "insufficient_data";

export type DimensionStatus = "strong" | "fair" | "limited" | "insufficient";

export interface TrustDimension {
  key: TrustDimensionKey;
  label: string;
  shortLabel: string;
  weight: number;
  score: number;
  explanation: string;
  signals: string[];
  status: DimensionStatus;
  dataPoints: number;
}

export interface TrustAdjustment {
  id: string;
  label: string;
  points: number;
  reason: string;
  kind: "positive" | "negative" | "neutral";
  dimension?: TrustDimensionKey;
  source: "calculated" | "manual";
  createdAt?: string;
}

export interface TrustRequirement {
  label: string;
  met: boolean;
  detail: string;
}

export interface TrustNextTier {
  tier: Tier;
  label: string;
  requirements: TrustRequirement[];
}

export interface TrustBreakdown {
  total: number;
  tier: Tier;
  status: TrustStatus;
  confidence: number;
  summary: string;
  dimensions: TrustDimension[];
  adjustments: TrustAdjustment[];
  positivePoints: number;
  negativePoints: number;
  manualAdjustment: number;
  recommendations: string[];
  nextTier: TrustNextTier | null;
  violations: number;
  verifiedEvidenceCount: number;
  pendingEvidenceCount: number;
  rejectedEvidenceCount: number;
  // Legacy fields kept for existing surfaces (dashboard, review detail, badges).
  helpfulness: number;
  evidence: number;
  volume: number;
  age: number;
  consistency: number;
  disclosure: number;
  penalty: number;
  reviewCount: number;
  evidenceCount: number;
  helpful: number;
  suspicious: number;
  accountAgeDays: number;
}

// ---------------------------------------------------------------------------
// Evidence verification
// ---------------------------------------------------------------------------

export type EvidenceCategory =
  | "receipt"
  | "order_confirmation"
  | "delivery_confirmation"
  | "transaction_reference"
  | "product_photo"
  | "service_document"
  | "other";

export type EvidenceStatus =
  | "submitted"
  | "under_review"
  | "verified"
  | "rejected"
  | "needs_info";

export type VerificationSource =
  | "manual_moderator"
  | "provider_interface"
  | "self_reported"
  | "system_check";

export interface EvidenceAuditEntry {
  id: string;
  actorId: string;
  action: string;
  note: string;
  createdAt: string;
}

export interface EvidenceRecord {
  id: string;
  userId: string;
  reviewId: string;
  category: EvidenceCategory;
  title: string;
  /** Private reference (masked in UI). Never rendered on public pages. */
  reference: string;
  notes: string;
  fileName?: string | null;
  /** Short-lived signed URL, generated only for the owner or a moderator. */
  fileUrl?: string | null;
  status: EvidenceStatus;
  verificationSource: VerificationSource;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  audit: EvidenceAuditEntry[];
}

export interface EvidenceView extends EvidenceRecord {
  user: Profile;
  reviewTitle: string;
  productName: string;
  shopName: string;
}

export interface NewEvidenceInput {
  reviewId: string;
  category: EvidenceCategory;
  title: string;
  reference: string;
  notes: string;
  file?: File | null;
}

// ---------------------------------------------------------------------------
// Anti-manipulation and investigations
// ---------------------------------------------------------------------------

export type RiskLevel = "low" | "medium" | "high" | "critical";

export type RiskSignalType =
  | "related_accounts"
  | "coordinated_voting"
  | "unusual_frequency"
  | "duplicate_content"
  | "suspicious_interactions"
  | "repeated_promotion";

export interface RiskSignal {
  id: string;
  type: RiskSignalType;
  label: string;
  detail: string;
  weight: number;
  evidenceRefs: string[];
  createdAt: string;
}

export type InvestigationStatus =
  | "open"
  | "reviewing"
  | "resolved"
  | "dismissed";

export interface InvestigationNote {
  id: string;
  actorId: string;
  note: string;
  createdAt: string;
}

export interface Investigation {
  id: string;
  subjectId: string;
  riskLevel: RiskLevel;
  status: InvestigationStatus;
  summary: string;
  signals: RiskSignal[];
  notes: InvestigationNote[];
  assignedTo?: string | null;
  outcome?: string | null;
  appealId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvestigationView extends Investigation {
  subject: Profile;
  reviewCount: number;
  evidenceCount: number;
  lastActive: string;
  appeal: AppealView | null;
}

export type AppealStatus = "open" | "upheld" | "overturned" | "needs_info";

export interface Appeal {
  id: string;
  investigationId: string;
  userId: string;
  message: string;
  status: AppealStatus;
  response?: string | null;
  moderatorId?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
}

export interface AppealView extends Appeal {
  user: Profile;
  investigationSummary: string;
  riskLevel: RiskLevel;
}

export interface ManipulationAlert {
  id: string;
  subjectId: string;
  subject: Profile;
  riskLevel: RiskLevel;
  signalType: RiskSignalType;
  label: string;
  detail: string;
  investigationId: string;
  createdAt: string;
  status: InvestigationStatus;
}

export interface AccountBehaviour {
  profile: Profile;
  reviewCount: number;
  evidenceCount: number;
  verifiedEvidenceCount: number;
  reactionCount: number;
  codeCount: number;
  riskLevel: RiskLevel | null;
  openInvestigations: number;
  lastActive: string;
  trustStatus: TrustStatus;
  recentReviews: Array<{
    id: string;
    title: string;
    status: ReviewStatus;
    createdAt: string;
  }>;
}

// ---------------------------------------------------------------------------
// Score history and manual adjustments
// ---------------------------------------------------------------------------

export interface ScoreSnapshot {
  id: string;
  userId: string;
  score: number;
  tier: Tier;
  status: TrustStatus;
  reason: string;
  kind: "calculated" | "manual" | "event";
  delta: number;
  createdAt: string;
}

export interface ScoreAdjustmentRecord {
  id: string;
  userId: string;
  user: Profile;
  moderatorId: string;
  moderator: Profile;
  points: number;
  reason: string;
  scoreBefore: number;
  scoreAfter: number;
  createdAt: string;
}

export interface Badge {
  id: string;
  label: string;
  description: string;
  earnedAt: string;
}

export interface DashboardData {
  profile: Profile;
  breakdown: TrustBreakdown;
  reviews: ReviewCard[];
  codes: CodeWithStats[];
  badges: Badge[];
  evidence: EvidenceView[];
  investigations: InvestigationView[];
  appeals: AppealView[];
  scoreHistory: ScoreSnapshot[];
  scoreAdjustments: ScoreAdjustmentRecord[];
}

export interface ModerationData {
  pending: ReviewCard[];
  reports: ReportView[];
  audit: AuditEvent[];
  evidenceQueue: EvidenceView[];
  investigations: InvestigationView[];
  appeals: AppealView[];
  alerts: ManipulationAlert[];
  scoreAdjustments: ScoreAdjustmentRecord[];
  accounts: AccountBehaviour[];
  actionHistory: AuditEvent[];
}

export interface ReviewQuery {
  q?: string;
  shop?: string;
  category?: string;
  outcome?: string;
  sort?: string;
  limit?: number;
}

export interface NewReviewInput {
  productId: string;
  shopId: string;
  rating: number;
  outcome: Outcome;
  title: string;
  body: string;
  durationUsed?: string;
  pricePaid?: string;
  deliveryDays?: number | null;
  deliveryCondition?: string;
  productUrl?: string;
  disclosure: boolean;
  imageUrls: string[];
  code?: {
    code: string;
    discount: string;
    expiresAt?: string;
    sponsored: boolean;
  } | null;
}
