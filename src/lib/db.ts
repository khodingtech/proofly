import { isSupabaseConfigured } from "./config";
import * as demo from "./store";
import type {
  AccountBehaviour,
  AppealStatus,
  Code,
  DashboardData,
  EvidenceStatus,
  InvestigationStatus,
  ModerationData,
  NewEvidenceInput,
  NewReviewInput,
  Profile,
  ReactionType,
  Report,
  ReportStatus,
  ReviewCard,
  ReviewDetail,
  ReviewQuery,
  Shop,
} from "./types";

/**
 * Data access façade.
 *
 * Demo mode (no Supabase env vars): seeded in-memory store, no login needed.
 * Supabase mode: wired through db-supabase.ts using the anon key + RLS.
 */

export { isSupabaseConfigured };

export async function getSessionProfile(): Promise<Profile | null> {
  if (!isSupabaseConfigured) return demo.demoSessionProfile();
  const { supabaseGetSessionProfile } = await import("./db-supabase");
  return supabaseGetSessionProfile();
}

export async function listShops(): Promise<Shop[]> {
  if (!isSupabaseConfigured) return demo.demoListShops();
  const { supabaseListShops } = await import("./db-supabase");
  return supabaseListShops();
}

export async function listProducts() {
  if (!isSupabaseConfigured) return demo.demoListProducts();
  const { supabaseListProducts } = await import("./db-supabase");
  return supabaseListProducts();
}

export async function listCategories(): Promise<string[]> {
  if (!isSupabaseConfigured) return demo.demoListCategories();
  const { supabaseListCategories } = await import("./db-supabase");
  return supabaseListCategories();
}

export async function listReviews(
  query: ReviewQuery,
  viewerId: string | null,
): Promise<ReviewCard[]> {
  if (!isSupabaseConfigured) return demo.demoListReviews(query, viewerId);
  const { supabaseListReviews } = await import("./db-supabase");
  return supabaseListReviews(query, viewerId);
}

export async function getReview(
  id: string,
  viewerId: string | null,
): Promise<ReviewDetail | null> {
  if (!isSupabaseConfigured) return demo.demoGetReview(id, viewerId);
  const { supabaseGetReview } = await import("./db-supabase");
  return supabaseGetReview(id, viewerId);
}

export async function getProductPage(slug: string, viewerId: string | null) {
  if (!isSupabaseConfigured) return demo.demoGetProductPage(slug, viewerId);
  const { supabaseGetProductPage } = await import("./db-supabase");
  return supabaseGetProductPage(slug, viewerId);
}

export async function listCodes(
  shopSlug: string | null,
  viewerId: string | null,
) {
  if (!isSupabaseConfigured) return demo.demoListCodes(shopSlug, viewerId);
  const { supabaseListCodes } = await import("./db-supabase");
  return supabaseListCodes(shopSlug, viewerId);
}

export async function getHomeData(viewerId: string | null) {
  if (!isSupabaseConfigured) return demo.demoHomeData(viewerId);
  const { supabaseGetHomeData } = await import("./db-supabase");
  return supabaseGetHomeData(viewerId);
}

export async function getDashboard(
  profileId: string,
): Promise<DashboardData | null> {
  if (!isSupabaseConfigured) return demo.demoDashboard(profileId);
  const { supabaseGetDashboard } = await import("./db-supabase");
  return supabaseGetDashboard(profileId);
}

export async function getModeration(): Promise<ModerationData> {
  if (!isSupabaseConfigured) return demo.demoModeration();
  const { supabaseGetModeration } = await import("./db-supabase");
  return supabaseGetModeration();
}

export async function createReview(
  input: NewReviewInput,
  userId: string,
): Promise<{ id: string; status: ReviewCard["status"] } | { error: string }> {
  if (!isSupabaseConfigured) return demo.demoCreateReview(input, userId);
  const { supabaseCreateReview } = await import("./db-supabase");
  return supabaseCreateReview(input, userId);
}

export async function toggleReaction(
  reviewId: string,
  type: ReactionType,
  userId: string,
) {
  if (!isSupabaseConfigured) return demo.demoToggleReaction(reviewId, type, userId);
  const { supabaseToggleReaction } = await import("./db-supabase");
  return supabaseToggleReaction(reviewId, type, userId);
}

export async function addComment(
  reviewId: string,
  body: string,
  userId: string,
) {
  if (!isSupabaseConfigured) return demo.demoAddComment(reviewId, body, userId);
  const { supabaseAddComment } = await import("./db-supabase");
  return supabaseAddComment(reviewId, body, userId);
}

export async function createCode(
  input: Omit<Code, "id" | "ownerId" | "createdAt">,
  userId: string,
): Promise<{ id: string } | { error: string }> {
  if (!isSupabaseConfigured) return demo.demoCreateCode(input, userId);
  const { supabaseCreateCode } = await import("./db-supabase");
  return supabaseCreateCode(input, userId);
}

export async function voteCode(
  codeId: string,
  worked: boolean,
  userId: string,
) {
  if (!isSupabaseConfigured) return demo.demoVoteCode(codeId, worked, userId);
  const { supabaseVoteCode } = await import("./db-supabase");
  return supabaseVoteCode(codeId, worked, userId);
}

export async function moderateReview(
  reviewId: string,
  action: "publish" | "remove",
  moderatorId: string,
  note: string,
) {
  if (!isSupabaseConfigured)
    return demo.demoModerateReview(reviewId, action, moderatorId, note);
  const { supabaseModerateReview } = await import("./db-supabase");
  return supabaseModerateReview(reviewId, action, moderatorId, note);
}

export async function resolveReport(
  reportId: string,
  status: Exclude<ReportStatus, "open">,
  moderatorId: string,
  note: string,
  removeTarget = false,
) {
  if (!isSupabaseConfigured)
    return demo.demoResolveReport(reportId, status, moderatorId, note, removeTarget);
  const { supabaseResolveReport } = await import("./db-supabase");
  return supabaseResolveReport(reportId, status, moderatorId, note, removeTarget);
}

export async function createReport(
  input: {
    targetType: Report["targetType"];
    targetId: string;
    reason: string;
    detail: string;
  },
  userId: string,
) {
  if (!isSupabaseConfigured) return demo.demoCreateReport(input, userId);
  const { supabaseCreateReport } = await import("./db-supabase");
  return supabaseCreateReport(input, userId);
}

export function canModerate(profile: Profile | null): boolean {
  return demo.demoIsModerator(profile);
}

// ---------------------------------------------------------------------------
// Phase 2: evidence verification, investigations, appeals, score adjustments
// ---------------------------------------------------------------------------

export async function submitEvidence(
  input: NewEvidenceInput,
  userId: string,
): Promise<{ id: string } | { error: string }> {
  if (!isSupabaseConfigured) return demo.demoSubmitEvidence(input, userId);
  const { supabaseSubmitEvidence } = await import("./db-supabase");
  return supabaseSubmitEvidence(input, userId);
}

export async function reviewEvidence(
  evidenceId: string,
  action: "verify" | "reject" | "needs_info" | "under_review",
  moderatorId: string,
  note: string,
) {
  if (!isSupabaseConfigured)
    return demo.demoReviewEvidence(evidenceId, action, moderatorId, note);
  const { supabaseReviewEvidence } = await import("./db-supabase");
  return supabaseReviewEvidence(evidenceId, action, moderatorId, note);
}

export async function updateInvestigation(
  investigationId: string,
  status: InvestigationStatus,
  moderatorId: string,
  note: string,
  outcome?: string,
) {
  if (!isSupabaseConfigured)
    return demo.demoUpdateInvestigation(
      investigationId,
      status,
      moderatorId,
      note,
      outcome,
    );
  const { supabaseUpdateInvestigation } = await import("./db-supabase");
  return supabaseUpdateInvestigation(
    investigationId,
    status,
    moderatorId,
    note,
    outcome,
  );
}

export async function submitAppeal(
  investigationId: string,
  message: string,
  userId: string,
) {
  if (!isSupabaseConfigured)
    return demo.demoSubmitAppeal(investigationId, message, userId);
  const { supabaseSubmitAppeal } = await import("./db-supabase");
  return supabaseSubmitAppeal(investigationId, message, userId);
}

export async function resolveAppeal(
  appealId: string,
  status: Exclude<AppealStatus, "open">,
  moderatorId: string,
  response: string,
) {
  if (!isSupabaseConfigured)
    return demo.demoResolveAppeal(appealId, status, moderatorId, response);
  const { supabaseResolveAppeal } = await import("./db-supabase");
  return supabaseResolveAppeal(appealId, status, moderatorId, response);
}

export async function adjustScore(
  userId: string,
  points: number,
  reason: string,
  moderatorId: string,
) {
  if (!isSupabaseConfigured)
    return demo.demoAdjustScore(userId, points, reason, moderatorId);
  const { supabaseAdjustScore } = await import("./db-supabase");
  return supabaseAdjustScore(userId, points, reason, moderatorId);
}

export async function getAccountBehaviour(
  userId: string,
): Promise<AccountBehaviour | null> {
  if (!isSupabaseConfigured) return demo.demoGetAccountBehaviour(userId);
  const { supabaseGetAccountBehaviour } = await import("./db-supabase");
  return supabaseGetAccountBehaviour(userId);
}

export async function runManipulationScan(): Promise<
  { count: number } | { error: string }
> {
  if (!isSupabaseConfigured) return demo.demoRunManipulationScan();
  const { supabaseRunManipulationScan } = await import("./db-supabase");
  return supabaseRunManipulationScan();
}
