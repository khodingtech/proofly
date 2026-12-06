"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import * as db from "@/lib/db";
import { isSupabaseConfigured, SITE_URL } from "@/lib/config";
import { tierRank } from "@/lib/trust";
import { validateEvidenceFile } from "@/lib/evidence";
import { rateLimit, retryMessage } from "@/lib/rate-limit";
import { safeInternalPath } from "@/lib/redirect";
import { logServerError } from "@/lib/log";
import type { Outcome, ReactionType, ReportStatus } from "@/lib/types";

export type ActionState = {
  error?: string;
  message?: string;
  ok?: boolean;
};

function field(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function safePath(value: string) {
  return safeInternalPath(value, "/");
}

/**
 * Best-effort, per-process rate limits. A distributed limiter should sit in
 * front of production traffic as well; see src/lib/rate-limit.ts.
 */
const LIMITS = {
  review: { limit: 5, windowMs: 10 * 60_000 },
  reaction: { limit: 60, windowMs: 60_000 },
  comment: { limit: 10, windowMs: 5 * 60_000 },
  code: { limit: 10, windowMs: 60 * 60_000 },
  vote: { limit: 60, windowMs: 60_000 },
  report: { limit: 10, windowMs: 60 * 60_000 },
  evidence: { limit: 20, windowMs: 60 * 60_000 },
  appeal: { limit: 5, windowMs: 60 * 60_000 },
  moderation: { limit: 120, windowMs: 60 * 60_000 },
  signIn: { limit: 5, windowMs: 15 * 60_000 },
} as const;

function rateLimitMessage(
  action: keyof typeof LIMITS,
  subject: string,
): string | null {
  const { limit, windowMs } = LIMITS[action];
  const result = rateLimit(`${action}:${subject}`, limit, windowMs);
  return result.ok ? null : retryMessage(result.retryAfterSeconds);
}

function validUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

const OUTCOMES = ["worked", "partly", "didnt_work", "looks_fake"] as const;

const reviewSchema = z.object({
  productId: z.string().min(1, "Choose a product."),
  shopId: z.string().min(1, "Choose a shop."),
  rating: z.coerce
    .number()
    .int()
    .min(1, "Choose a star rating.")
    .max(5, "Choose a star rating."),
  outcome: z.enum(OUTCOMES),
  title: z
    .string()
    .trim()
    .min(8, "Give the review a clear title (at least 8 characters).")
    .max(120, "Keep the title under 120 characters."),
  body: z
    .string()
    .trim()
    .min(40, "Add at least 40 characters of real detail so it is useful.")
    .max(6000, "That review is too long. Keep it under 6,000 characters."),
  durationUsed: z.string().trim().max(40).optional(),
  pricePaid: z.string().trim().max(30).optional(),
  deliveryCondition: z.string().trim().max(120).optional(),
  productUrl: z.string().trim().max(500).optional(),
});

export async function postReviewAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await db.getSessionProfile();
  if (!profile) return { error: "Sign in before posting a review." };
  const limited = rateLimitMessage("review", profile.id);
  if (limited) return { error: limited };

  const parsed = reviewSchema.safeParse({
    productId: field(formData, "productId"),
    shopId: field(formData, "shopId"),
    rating: field(formData, "rating"),
    outcome: field(formData, "outcome"),
    title: field(formData, "title"),
    body: field(formData, "body"),
    durationUsed: field(formData, "durationUsed"),
    pricePaid: field(formData, "pricePaid"),
    deliveryCondition: field(formData, "deliveryCondition"),
    productUrl: field(formData, "productUrl"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  const data = parsed.data;
  if (data.productUrl && !validUrl(data.productUrl)) {
    return { error: "The product link must start with http:// or https://." };
  }

  const deliveryRaw = field(formData, "deliveryDays");
  const deliveryDays = deliveryRaw ? Number(deliveryRaw) : null;
  if (deliveryDays !== null && (!Number.isFinite(deliveryDays) || deliveryDays < 0 || deliveryDays > 365)) {
    return { error: "Delivery days must be a number between 0 and 365." };
  }

  const imageUrls = field(formData, "imageUrls")
    .split(/[\n,]+/)
    .map((url) => url.trim())
    .filter(Boolean);

  if (imageUrls.length > 4) {
    return { error: "Add up to 4 photo or video links at launch." };
  }
  if (imageUrls.some((url) => url.length > 500)) {
    return { error: "Keep each media link under 500 characters." };
  }
  const badImage = imageUrls.find((url) => !validUrl(url));
  if (badImage) {
    return { error: `That media link is not valid: ${badImage}` };
  }

  const codeText = field(formData, "codeText").slice(0, 40).toUpperCase();
  const codeDiscount = field(formData, "codeDiscount").slice(0, 100);
  const codeExpiry = field(formData, "codeExpiry");

  if (codeText && !codeDiscount) {
    return { error: "Add what the code gives you (for example 15% off)." };
  }
  if (codeExpiry && Number.isNaN(Date.parse(codeExpiry))) {
    return { error: "Enter a valid expiry date for the code." };
  }

  const result = await db.createReview(
    {
      productId: data.productId,
      shopId: data.shopId,
      rating: data.rating,
      outcome: data.outcome as Outcome,
      title: data.title,
      body: data.body,
      durationUsed: data.durationUsed,
      pricePaid: data.pricePaid,
      deliveryDays: deliveryDays !== null ? Math.round(deliveryDays) : null,
      deliveryCondition: data.deliveryCondition,
      productUrl: data.productUrl,
      disclosure: formData.get("disclosure") === "on",
      imageUrls,
      code:
        codeText && tierRank(profile.tier) >= 1
          ? {
              code: codeText,
              discount: codeDiscount,
              expiresAt: codeExpiry || undefined,
              sponsored: false,
            }
          : null,
    },
    profile.id,
  );

  if ("error" in result) return { error: result.error };

  revalidatePath("/", "layout");

  if (result.status === "pending") {
    redirect("/dashboard?pending=1");
  }
  redirect(`/reviews/${result.id}?posted=1`);
}

export async function toggleReactionAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile) redirect("/login");
  if (rateLimitMessage("reaction", profile.id)) return;

  const reviewId = field(formData, "reviewId");
  const type = field(formData, "type") as ReactionType;
  if (!reviewId || !["helpful", "suspicious"].includes(type)) return;

  await db.toggleReaction(reviewId, type, profile.id);
  revalidatePath(`/reviews/${reviewId}`);
  revalidatePath("/reviews");
  revalidatePath("/dashboard");
}

export async function postCommentAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile) redirect("/login");
  if (rateLimitMessage("comment", profile.id)) return;

  const reviewId = field(formData, "reviewId");
  const body = field(formData, "body");
  if (!reviewId || body.length < 2) return;

  await db.addComment(reviewId, body.slice(0, 2000), profile.id);
  revalidatePath(`/reviews/${reviewId}`);
  redirect(`/reviews/${reviewId}#comments`);
}

const codeSchema = z.object({
  shopId: z.string().min(1, "Choose a shop."),
  code: z.string().trim().min(2, "Add the code text.").max(40),
  discount: z.string().trim().min(3, "Describe the discount.").max(100),
});

export async function createCodeAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const profile = await db.getSessionProfile();
  if (!profile) return { error: "Sign in to share a code." };
  const limited = rateLimitMessage("code", profile.id);
  if (limited) return { error: limited };

  const parsed = codeSchema.safeParse({
    shopId: field(formData, "shopId"),
    code: field(formData, "code"),
    discount: field(formData, "discount"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  }

  const result = await db.createCode(
    {
      shopId: parsed.data.shopId,
      productId: field(formData, "productId") || null,
      code: parsed.data.code,
      discount: parsed.data.discount,
      expiresAt: field(formData, "expiresAt") || null,
      sponsored: false,
      notes: field(formData, "notes"),
    },
    profile.id,
  );

  if ("error" in result) return { error: result.error };

  revalidatePath("/codes");
  revalidatePath("/", "layout");
  return { ok: true, message: "Code added to the board. Thanks for sharing it." };
}

export async function voteCodeAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile) redirect("/login");
  if (rateLimitMessage("vote", profile.id)) return;

  const codeId = field(formData, "codeId");
  const worked = field(formData, "worked") === "true";
  if (!codeId) return;

  await db.voteCode(codeId, worked, profile.id);
  revalidatePath("/codes");
  revalidatePath("/");
}

export async function moderateReviewAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) redirect(`/moderation?error=${encodeURIComponent(limited)}`);

  const reviewId = field(formData, "reviewId");
  const action = field(formData, "action");
  if (!reviewId || !["publish", "remove"].includes(action)) return;

  try {
    await db.moderateReview(
      reviewId,
      action as "publish" | "remove",
      profile.id,
      field(formData, "note"),
    );
  } catch (error) {
    logServerError("moderate.review.action", error);
    redirect(
      `/moderation?error=${encodeURIComponent("Could not update that review. Please try again.")}`,
    );
  }

  revalidatePath("/moderation");
  revalidatePath("/", "layout");
}

export async function resolveReportAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) redirect(`/moderation?error=${encodeURIComponent(limited)}`);

  const reportId = field(formData, "reportId");
  const status = field(formData, "status") as Exclude<ReportStatus, "open">;
  if (!reportId || !["resolved", "dismissed"].includes(status)) return;

  try {
    await db.resolveReport(
      reportId,
      status,
      profile.id,
      field(formData, "note"),
      formData.get("removeTarget") === "on",
    );
  } catch (error) {
    logServerError("moderate.report.action", error);
    redirect(
      `/moderation?error=${encodeURIComponent("Could not resolve that report. Please try again.")}`,
    );
  }

  revalidatePath("/moderation");
  revalidatePath("/", "layout");
}

export async function reportAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile) redirect("/login");

  const targetType = field(formData, "targetType") as "review" | "comment" | "code";
  const targetId = field(formData, "targetId");
  const reason = field(formData, "reason");
  const detail = field(formData, "detail");
  const path = safePath(field(formData, "path"));

  if (!["review", "comment", "code"].includes(targetType) || !targetId || !reason) {
    redirect(`${path}?reportError=1`);
  }

  const limited = rateLimitMessage("report", profile.id);
  if (limited) redirect(`${path}?reportError=1`);

  await db.createReport(
    { targetType, targetId, reason: reason.slice(0, 80), detail: detail.slice(0, 1000) },
    profile.id,
  );

  revalidatePath("/moderation");
  redirect(`${path}?reported=1`);
}

// ---------------------------------------------------------------------------
// Phase 2: evidence, investigations, appeals and score adjustments
// ---------------------------------------------------------------------------

const EVIDENCE_CATEGORIES = [
  "receipt",
  "order_confirmation",
  "delivery_confirmation",
  "transaction_reference",
  "product_photo",
  "service_document",
  "other",
] as const;

export async function submitEvidenceAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile) redirect("/login?next=/dashboard");
  const limited = rateLimitMessage("evidence", profile.id);
  if (limited) {
    redirect(`/dashboard?evidenceError=${encodeURIComponent(limited)}#evidence`);
  }

  const reviewId = field(formData, "reviewId");
  const category = field(formData, "category");
  const title = field(formData, "title");
  const reference = field(formData, "reference");
  const notes = field(formData, "notes");

  if (
    !reviewId ||
    !(EVIDENCE_CATEGORIES as readonly string[]).includes(category)
  ) {
    redirect("/dashboard?evidenceError=Choose+a+review+and+evidence+category#evidence");
  }
  if (title.length < 3) {
    redirect("/dashboard?evidenceError=Give+the+evidence+a+short+title#evidence");
  }

  const fileValue = formData.get("file");
  const file =
    fileValue instanceof File && fileValue.size > 0 ? fileValue : null;

  if (file) {
    const check = await validateEvidenceFile(file);
    if (!check.ok) {
      redirect(
        `/dashboard?evidenceError=${encodeURIComponent(check.error)}#evidence`,
      );
    }
  }

  const result = await db.submitEvidence(
    {
      reviewId,
      category: category as (typeof EVIDENCE_CATEGORIES)[number],
      title: title.slice(0, 120),
      reference: reference.slice(0, 300),
      notes: notes.slice(0, 1000),
      file,
    },
    profile.id,
  );

  if ("error" in result) {
    redirect(
      `/dashboard?evidenceError=${encodeURIComponent(result.error)}#evidence`,
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/moderation");
  redirect("/dashboard?evidence=1#evidence");
}

export async function reviewEvidenceAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login?next=/moderation");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) {
    redirect(`/moderation?tab=evidence&error=${encodeURIComponent(limited)}`);
  }

  const evidenceId = field(formData, "evidenceId");
  const action = field(formData, "action");
  if (
    !evidenceId ||
    !["verify", "reject", "needs_info", "under_review"].includes(action)
  ) {
    return;
  }

  const result = await db.reviewEvidence(
    evidenceId,
    action as "verify" | "reject" | "needs_info" | "under_review",
    profile.id,
    field(formData, "note"),
  );

  revalidatePath("/moderation");
  revalidatePath("/dashboard");
  redirect(
    result.error
      ? `/moderation?tab=evidence&error=${encodeURIComponent(result.error)}`
      : `/moderation?tab=evidence&done=1`,
  );
}

export async function updateInvestigationAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login?next=/moderation");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) {
    redirect(`/moderation?tab=investigations&error=${encodeURIComponent(limited)}`);
  }

  const investigationId = field(formData, "investigationId");
  const status = field(formData, "status");
  if (
    !investigationId ||
    !["open", "reviewing", "resolved", "dismissed"].includes(status)
  ) {
    return;
  }

  const result = await db.updateInvestigation(
    investigationId,
    status as "open" | "reviewing" | "resolved" | "dismissed",
    profile.id,
    field(formData, "note"),
    field(formData, "outcome") || undefined,
  );

  revalidatePath("/moderation");
  revalidatePath("/dashboard");
  redirect(
    result.error
      ? `/moderation?tab=investigations&error=${encodeURIComponent(result.error)}`
      : `/moderation?tab=investigations&done=1`,
  );
}

export async function submitAppealAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile) redirect("/login?next=/dashboard");
  const limited = rateLimitMessage("appeal", profile.id);
  if (limited) {
    redirect(`/dashboard?appealError=${encodeURIComponent(limited)}#appeals`);
  }

  const investigationId = field(formData, "investigationId");
  const message = field(formData, "message").slice(0, 2000);
  if (!investigationId || message.length < 20) {
    redirect("/dashboard?appealError=Explain+your+appeal+in+at+least+20+characters#appeals");
  }

  const result = await db.submitAppeal(investigationId, message, profile.id);
  if ("error" in result) {
    redirect(
      `/dashboard?appealError=${encodeURIComponent(result.error)}#appeals`,
    );
  }

  revalidatePath("/dashboard");
  revalidatePath("/moderation");
  redirect("/dashboard?appeal=1#appeals");
}

export async function resolveAppealAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login?next=/moderation");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) {
    redirect(`/moderation?tab=appeals&error=${encodeURIComponent(limited)}`);
  }

  const appealId = field(formData, "appealId");
  const status = field(formData, "status");
  if (!appealId || !["upheld", "overturned", "needs_info"].includes(status)) {
    return;
  }

  const result = await db.resolveAppeal(
    appealId,
    status as "upheld" | "overturned" | "needs_info",
    profile.id,
    field(formData, "response"),
  );

  revalidatePath("/moderation");
  revalidatePath("/dashboard");
  redirect(
    result.error
      ? `/moderation?tab=appeals&error=${encodeURIComponent(result.error)}`
      : `/moderation?tab=appeals&done=1`,
  );
}

export async function adjustScoreAction(formData: FormData) {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login?next=/moderation");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) {
    redirect(`/moderation?tab=adjustments&error=${encodeURIComponent(limited)}`);
  }

  const userId = field(formData, "userId");
  const points = Number(field(formData, "points"));
  const reason = field(formData, "reason").slice(0, 500);

  if (!userId || !Number.isInteger(points) || points === 0 || Math.abs(points) > 10) {
    redirect(
      `/moderation?tab=adjustments&error=${encodeURIComponent("Enter a whole number between -10 and +10.")}`,
    );
  }
  if (reason.length < 8) {
    redirect(
      `/moderation?tab=adjustments&error=${encodeURIComponent("Add a clear reason of at least 8 characters.")}`,
    );
  }

  const result = await db.adjustScore(userId, points, reason, profile.id);
  revalidatePath("/moderation");
  revalidatePath("/dashboard");

  redirect(
    result.error
      ? `/moderation?tab=adjustments&error=${encodeURIComponent(result.error)}`
      : `/moderation?tab=adjustments&done=1`,
  );
}

export async function runManipulationScanAction() {
  const profile = await db.getSessionProfile();
  if (!profile || !db.canModerate(profile)) redirect("/login?next=/moderation");
  const limited = rateLimitMessage("moderation", profile.id);
  if (limited) redirect(`/moderation?error=${encodeURIComponent(limited)}`);

  const result = await db.runManipulationScan();
  revalidatePath("/moderation");

  redirect(
    "error" in result
      ? `/moderation?error=${encodeURIComponent(result.error)}`
      : `/moderation?scan=${result.count}`,
  );
}

export async function signInAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const email = field(formData, "email").toLowerCase();
  if (!z.string().email().safeParse(email).success) {
    return { error: "Enter a valid email address." };
  }

  if (!isSupabaseConfigured) {
    return {
      error:
        "Supabase is not configured. The scaffold is already signed in with a demo account.",
    };
  }

  const limited = rateLimitMessage("signIn", email);
  if (limited) return { error: limited };

  const { createSupabaseServerClient } = await import("@/lib/supabase/server");
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${SITE_URL}/auth/callback?next=/dashboard` },
  });

  if (error) {
    logServerError("auth.signInWithOtp", error);
    return {
      error:
        "We could not send a sign-in link to that address. Check it and try again in a few minutes.",
    };
  }
  return {
    ok: true,
    message: `Check ${email} for a sign-in link. It may take a minute to arrive.`,
  };
}

export async function signOutAction() {
  if (isSupabaseConfigured) {
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  redirect("/");
}
