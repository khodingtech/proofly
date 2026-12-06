import { createSupabaseServerClient } from "./supabase/server";
import { computeTrust } from "./trust";
import { tierRank } from "./trust";
import { validateEvidenceFile } from "./evidence";
import { logServerError } from "./log";
import type {
  AccountBehaviour,
  Appeal,
  AppealStatus,
  AppealView,
  AuditEvent,
  Badge,
  Brand,
  CodeWithStats,
  CommentView,
  DashboardData,
  EvidenceCategory,
  EvidenceRecord,
  EvidenceStatus,
  EvidenceView,
  Investigation,
  InvestigationStatus,
  InvestigationView,
  ManipulationAlert,
  Media,
  ModerationData,
  NewEvidenceInput,
  NewReviewInput,
  Outcome,
  Profile,
  Product,
  ReactionType,
  Report,
  ReportStatus,
  Review,
  ReviewCard,
  ReviewDetail,
  ReviewQuery,
  RiskLevel,
  RiskSignal,
  ScoreAdjustmentRecord,
  ScoreSnapshot,
  Shop,
  VerificationSource,
} from "./types";

/**
 * Supabase adapter. Uses the anon key + RLS, so every read and write is subject
 * to the policies in supabase/migrations/0003_rls.sql. Moderation goes through
 * the security-definer RPCs in 0004_moderation.sql.
 */

type Row = Record<string, any>;

const REVIEW_SELECT = `
  *,
  author:profiles!reviews_user_id_fkey(*),
  product:products(*, brand:brands(*)),
  shop:shops(*),
  media:review_media(*),
  reactions(type,user_id),
  comments(count)
`;

const CODE_SELECT = `
  *,
  shop:shops(*),
  product:products(*),
  owner:profiles(*),
  votes:code_votes(worked,user_id)
`;

const DAY_MS = 24 * 60 * 60 * 1000;

function mapProfile(row: Row): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    handle: row.handle,
    role: row.role,
    bio: row.bio ?? "",
    joinedAt: row.joined_at,
    avatarUrl: row.avatar_url,
    humanApproved: Boolean(row.human_approved),
    trustScore: row.trust_score ?? 0,
    tier: row.tier ?? "new",
  };
}

function mapShop(row: Row): Shop {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    affiliate: Boolean(row.affiliate),
  };
}

function mapBrand(row: Row): Brand {
  return { id: row.id, name: row.name, verified: Boolean(row.verified) };
}

function mapProduct(row: Row): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    category: row.category,
    brandId: row.brand_id,
    shopId: row.shop_id,
    imageUrl: row.image_url,
  };
}

function mapEvidenceRow(row: Row): EvidenceRecord {
  return {
    id: row.id,
    userId: row.user_id,
    reviewId: row.review_id,
    category: row.category as EvidenceCategory,
    title: row.title,
    reference: row.reference ?? "",
    notes: row.notes ?? "",
    fileName: row.file_path ?? null,
    fileUrl: row.file_url ?? null,
    status: row.status as EvidenceStatus,
    verificationSource: row.verification_source as VerificationSource,
    verifiedBy: row.verified_by,
    verifiedAt: row.verified_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    audit: (row.evidence_audit ?? []).map((entry: Row) => ({
      id: entry.id,
      actorId: entry.actor_id,
      action: entry.action,
      note: entry.note ?? "",
      createdAt: entry.created_at,
    })),
  };
}

function mapEvidenceView(row: Row): EvidenceView {
  const review = row.review ?? {};
  return {
    ...mapEvidenceRow(row),
    user: mapProfile(row.user),
    reviewTitle: review.title ?? "Deleted review",
    productName: review.product?.name ?? "Unknown product",
    shopName: review.shop?.name ?? "",
  };
}

/**
 * Attach short-lived signed URLs for private evidence. Storage RLS allows only
 * the owner or a moderator to sign a path, so this cannot widen access.
 */
async function attachEvidenceUrls(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  rows: Row[],
) {
  const paths = rows
    .map((row) => row.file_path)
    .filter((path): path is string => typeof path === "string" && path.length > 0);

  if (paths.length === 0) {
    rows.forEach((row) => {
      row.file_url = null;
    });
    return rows;
  }

  const { data, error } = await supabase.storage
    .from("evidence-private")
    .createSignedUrls(paths, 300);

  if (error) {
    logServerError("evidence.signedUrls", error);
    rows.forEach((row) => {
      row.file_url = null;
    });
    return rows;
  }

  const signed = new Map(
    (data ?? []).map((item) => [item.path, item.signedUrl ?? null]),
  );
  rows.forEach((row) => {
    row.file_url = row.file_path ? signed.get(row.file_path) ?? null : null;
  });
  return rows;
}

function mapRiskSignalRow(row: Row): RiskSignal {
  return {
    id: row.id,
    type: row.type,
    label: row.label,
    detail: row.detail ?? "",
    weight: Number(row.weight ?? 0),
    evidenceRefs: Array.isArray(row.evidence_refs)
      ? row.evidence_refs
      : typeof row.evidence_refs === "string"
        ? JSON.parse(row.evidence_refs)
        : [],
    createdAt: row.created_at,
  };
}

function mapInvestigationRow(row: Row): Investigation {
  return {
    id: row.id,
    subjectId: row.subject_id,
    riskLevel: row.risk_level as RiskLevel,
    status: row.status as InvestigationStatus,
    summary: row.summary ?? "",
    signals: (row.signals ?? []).map(mapRiskSignalRow),
    notes: (row.notes ?? []).map((note: Row) => ({
      id: note.id,
      actorId: note.actor_id,
      note: note.note,
      createdAt: note.created_at,
    })),
    assignedTo: row.assigned_to,
    outcome: row.outcome,
    appealId: row.appeal_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAppealRow(row: Row): Appeal {
  return {
    id: row.id,
    investigationId: row.investigation_id,
    userId: row.user_id,
    message: row.message,
    status: row.status as AppealStatus,
    response: row.response,
    moderatorId: row.moderator_id,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  };
}

function rankReview(review: Review, author: Profile) {
  const ageDays =
    (Date.now() - new Date(review.createdAt).getTime()) / DAY_MS;
  const recency = Math.max(0, 30 - ageDays) / 3;
  const evidence = review.media.length > 0 || review.durationUsed ? 6 : 0;
  return (
    author.trustScore * 0.6 +
    recency +
    evidence +
    review.helpfulCount * 2 -
    review.suspiciousCount * 2
  );
}

function mapReviewRow(row: Row, viewerId: string | null): ReviewCard {
  const author = mapProfile(row.author);
  const product = mapProduct(row.product);
  const reactions: Array<{ type: ReactionType; user_id: string }> =
    row.reactions ?? [];
  const media: Media[] = (row.media ?? []).map((item: Row) => ({
    id: item.id,
    reviewId: item.review_id,
    type: item.type,
    url: item.url,
  }));

  const helpfulCount = reactions.filter((r) => r.type === "helpful").length;
  const suspiciousCount = reactions.filter(
    (r) => r.type === "suspicious",
  ).length;
  const viewerReaction =
    reactions.find((reaction) => reaction.user_id === viewerId)?.type ?? null;
  const commentCount = row.comments?.[0]?.count ?? 0;

  const review: Review = {
    id: row.id,
    userId: row.user_id,
    productId: row.product_id,
    shopId: row.shop_id,
    rating: Number(row.rating),
    outcome: row.outcome as Outcome,
    title: row.title,
    body: row.body,
    durationUsed: row.duration_used,
    pricePaid: row.price_paid,
    deliveryDays: row.delivery_days,
    deliveryCondition: row.delivery_condition,
    productUrl: row.product_url,
    disclosure: Boolean(row.disclosure),
    status: row.status,
    createdAt: row.created_at,
    media,
    helpfulCount,
    suspiciousCount,
    commentCount,
  };

  return {
    ...review,
    author,
    product,
    brand: mapBrand(row.product.brand),
    shop: mapShop(row.shop),
    viewerReaction,
    rank: rankReview(review, author),
  };
}

function filterReviews(
  cards: ReviewCard[],
  query: ReviewQuery,
): ReviewCard[] {
  let result = [...cards];
  const term = query.q?.trim().toLowerCase();

  if (term) {
    result = result.filter((review) =>
      [
        review.title,
        review.body,
        review.product.name,
        review.product.category,
        review.author.displayName,
        review.brand.name,
      ]
        .join(" ")
        .toLowerCase()
        .includes(term),
    );
  }
  if (query.shop) result = result.filter((review) => review.shop.slug === query.shop);
  if (query.category) {
    result = result.filter((review) => review.product.category === query.category);
  }
  if (query.outcome) result = result.filter((review) => review.outcome === query.outcome);

  switch (query.sort) {
    case "helpful":
      result.sort(
        (a, b) =>
          b.helpfulCount - a.helpfulCount ||
          +new Date(b.createdAt) - +new Date(a.createdAt),
      );
      break;
    case "trusted":
      result.sort((a, b) => b.rank - a.rank);
      break;
    default:
      result.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  }

  return query.limit ? result.slice(0, query.limit) : result;
}

export async function supabaseGetSessionProfile() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !data) return null;
  return mapProfile(data);
}

export async function supabaseListShops(): Promise<Shop[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("shops").select("*").order("name");
  return (data ?? []).map(mapShop);
}

export async function supabaseListProducts(): Promise<Product[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("products").select("*").order("name");
  return (data ?? []).map(mapProduct);
}

export async function supabaseListCategories(): Promise<string[]> {
  const products = await supabaseListProducts();
  return [...new Set(products.map((product) => product.category))].sort();
}

export async function supabaseListReviews(
  query: ReviewQuery,
  viewerId: string | null,
): Promise<ReviewCard[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("reviews")
    .select(REVIEW_SELECT)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    // Bound the working set until server-side full-text search and cursor
    // pagination are added. The UI pages the filtered result in memory.
    .limit(500);

  if (error) {
    logServerError("reviews.list", error);
    throw new Error("Could not load reviews.");
  }
  const cards = (data ?? []).map((row: Row) => mapReviewRow(row, viewerId));
  return filterReviews(cards, query);
}

export async function supabaseGetReview(
  id: string,
  viewerId: string | null,
): Promise<ReviewDetail | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("reviews")
    .select(REVIEW_SELECT)
    .eq("id", id)
    .maybeSingle();

  if (error || !data || data.status === "removed") return null;

  const { data: commentsData } = await supabase
    .from("comments")
    .select("*, author:profiles!comments_user_id_fkey(*)")
    .eq("review_id", id)
    .eq("status", "published")
    .order("created_at", { ascending: true });

  const comments: CommentView[] = (commentsData ?? []).map((row: Row) => ({
    id: row.id,
    reviewId: row.review_id,
    userId: row.user_id,
    body: row.body,
    status: row.status,
    createdAt: row.created_at,
    author: mapProfile(row.author),
  }));

  const codes = await supabaseListCodes(null, viewerId);
  const productCodes = codes.filter(
    (code) => code.productId === data.product_id,
  );

  return {
    ...mapReviewRow(data, viewerId),
    comments,
    codes: productCodes,
  };
}

export async function supabaseListCodes(
  shopSlug: string | null,
  viewerId: string | null,
): Promise<CodeWithStats[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("codes")
    .select(CODE_SELECT)
    .order("created_at", { ascending: false });

  if (error) {
    logServerError("codes.list", error);
    throw new Error("Could not load codes.");
  }

  const codes: CodeWithStats[] = (data ?? []).map((row: Row) => {
    const votes: Array<{ worked: boolean; user_id: string }> = row.votes ?? [];
    const viewerVote =
      votes.find((vote) => vote.user_id === viewerId)?.worked ?? null;

    return {
      id: row.id,
      shopId: row.shop_id,
      productId: row.product_id,
      code: row.code,
      discount: row.discount,
      expiresAt: row.expires_at,
      sponsored: Boolean(row.sponsored),
      ownerId: row.owner_id,
      createdAt: row.created_at,
      notes: row.notes,
      shop: mapShop(row.shop),
      product: row.product ? mapProduct(row.product) : null,
      owner: row.owner ? mapProfile(row.owner) : null,
      worked: votes.filter((vote) => vote.worked).length,
      failed: votes.filter((vote) => !vote.worked).length,
      expired: row.expires_at ? new Date(row.expires_at) < new Date() : false,
      viewerVote,
    };
  });

  const filtered = shopSlug
    ? codes.filter((code) => code.shop.slug === shopSlug)
    : codes;

  return filtered.sort((a, b) => {
    if (a.expired !== b.expired) return a.expired ? 1 : -1;
    return b.worked - b.failed * 1.5 - (a.worked - a.failed * 1.5);
  });
}

export async function supabaseGetProductPage(
  slug: string,
  viewerId: string | null,
) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("products")
    .select("*, brand:brands(*), shop:shops(*)")
    .eq("slug", slug)
    .maybeSingle();

  if (error || !data) return null;

  const product = mapProduct(data);
  const reviews = (await supabaseListReviews({}, viewerId)).filter(
    (review) => review.productId === product.id,
  );
  const codes = (await supabaseListCodes(null, viewerId)).filter(
    (code) => code.productId === product.id,
  );
  const shopReviews = (await supabaseListReviews(
    { shop: data.shop.slug },
    viewerId,
  ))
    .filter((review) => review.productId !== product.id)
    .slice(0, 3);

  const averageRating =
    reviews.length === 0
      ? 0
      : reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;

  return {
    product,
    brand: mapBrand(data.brand),
    shop: mapShop(data.shop),
    reviews,
    codes,
    averageRating,
    outcomeCounts: {
      worked: reviews.filter((review) => review.outcome === "worked").length,
      partly: reviews.filter((review) => review.outcome === "partly").length,
      didnt_work: reviews.filter((review) => review.outcome === "didnt_work").length,
      looks_fake: reviews.filter((review) => review.outcome === "looks_fake").length,
    },
    evidenceCount: reviews.filter(
      (review) => review.media.length > 0 || review.durationUsed,
    ).length,
    shopReviews,
  };
}

export async function supabaseGetHomeData(viewerId: string | null) {
  const supabase = await createSupabaseServerClient();
  const [latest, top, codes, shops, categories, reviewCount, helpfulCount] =
    await Promise.all([
      supabaseListReviews({ sort: "recent", limit: 6 }, viewerId),
      supabaseListReviews({ sort: "trusted", limit: 3 }, viewerId),
      supabaseListCodes(null, viewerId),
      supabaseListShops(),
      supabaseListCategories(),
      supabase
        .from("reviews")
        .select("id", { count: "exact", head: true })
        .eq("status", "published"),
      supabase
        .from("reactions")
        .select("id", { count: "exact", head: true })
        .eq("type", "helpful"),
    ]);

  const liveCodes = codes.filter((code) => !code.expired);

  return {
    stats: {
      reviews: reviewCount.count ?? 0,
      shops: shops.length,
      codes: liveCodes.length,
      helpful: helpfulCount.count ?? 0,
    },
    latest,
    top,
    codes: liveCodes.slice(0, 4),
    categories,
  };
}

function buildBadges(
  profile: Profile,
  breakdown: ReturnType<typeof computeTrust>,
  reviews: ReviewCard[],
): Badge[] {
  const badges: Badge[] = [];
  const chronological = [...reviews].sort(
    (a, b) => +new Date(a.createdAt) - +new Date(b.createdAt),
  );

  if (breakdown.tier === "verified" || breakdown.tier === "exceptional") {
    badges.push({
      id: "verified",
      label: "Verified reviewer",
      description: "Human-approved after 10+ quality reviews.",
      earnedAt: profile.joinedAt,
    });
  }
  if (breakdown.tier === "exceptional") {
    badges.push({
      id: "exceptional",
      label: "Exceptional contributor",
      description: "Sustained evidence, standing and participation.",
      earnedAt: profile.joinedAt,
    });
  }
  if (breakdown.reviewCount >= 5) {
    badges.push({
      id: "prolific",
      label: "Prolific tester",
      description: "Five or more approved reviews.",
      earnedAt: chronological[4]?.createdAt ?? profile.joinedAt,
    });
  }
  if (breakdown.evidenceCount >= 3) {
    badges.push({
      id: "evidence",
      label: "Evidence first",
      description: "Three or more reviews with photos, video or a stated duration.",
      earnedAt: chronological[0]?.createdAt ?? profile.joinedAt,
    });
  }
  if (breakdown.helpful >= 10) {
    badges.push({
      id: "helpful",
      label: "Community favourite",
      description: "Ten or more Helpful reactions.",
      earnedAt: chronological[0]?.createdAt ?? profile.joinedAt,
    });
  }
  if (new Date(profile.joinedAt) < new Date("2025-01-01")) {
    badges.push({
      id: "founding",
      label: "Founding reviewer",
      description: "Joined during the soft launch.",
      earnedAt: profile.joinedAt,
    });
  }

  return badges;
}

export async function supabaseGetDashboard(
  profileId: string,
): Promise<DashboardData | null> {
  const supabase = await createSupabaseServerClient();
  const { data: profileRow } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", profileId)
    .maybeSingle();

  if (!profileRow) return null;
  const profile = mapProfile(profileRow);

  const { data: reviewRows } = await supabase
    .from("reviews")
    .select(REVIEW_SELECT)
    .eq("user_id", profileId)
    .order("created_at", { ascending: false });

  const reviews = (reviewRows ?? []).map((row: Row) =>
    mapReviewRow(row, profileId),
  );
  const reactions = (reviewRows ?? []).flatMap(
    (row: Row) => row.reactions ?? [],
  );

  const { data: evidenceRows } = await supabase
    .from("evidence_records")
    .select("*, evidence_audit(*)")
    .eq("user_id", profileId)
    .order("created_at", { ascending: false });
  const evidence = (await attachEvidenceUrls(supabase, evidenceRows ?? [])).map(
    mapEvidenceRow,
  );

  const { data: investigationRows } = await supabase
    .from("investigations")
    .select("*, signals:risk_signals(*), notes:investigation_notes(*)")
    .eq("subject_id", profileId)
    .order("updated_at", { ascending: false });
  const investigations = (investigationRows ?? []).map(mapInvestigationRow);

  const { data: appealRows } = await supabase
    .from("appeals")
    .select("*")
    .eq("user_id", profileId)
    .order("created_at", { ascending: false });
  const appeals = (appealRows ?? []).map(mapAppealRow);

  const { data: snapshotRows } = await supabase
    .from("score_snapshots")
    .select("*")
    .eq("user_id", profileId)
    .order("created_at", { ascending: true });
  const scoreHistory: ScoreSnapshot[] = (snapshotRows ?? []).map((row: Row) => ({
    id: row.id,
    userId: row.user_id,
    score: row.score,
    tier: row.tier,
    status: row.status,
    reason: row.reason,
    kind: row.kind,
    delta: row.delta,
    createdAt: row.created_at,
  }));

  const { data: adjustmentRows } = await supabase
    .from("score_adjustments")
    .select(
      "*, user:profiles!score_adjustments_user_id_fkey(*), moderator:profiles!score_adjustments_moderator_id_fkey(*)",
    )
    .eq("user_id", profileId)
    .order("created_at", { ascending: false });
  const scoreAdjustments: ScoreAdjustmentRecord[] = (adjustmentRows ?? []).map(
    (row: Row) => ({
      id: row.id,
      userId: row.user_id,
      user: mapProfile(row.user),
      moderatorId: row.moderator_id,
      moderator: mapProfile(row.moderator),
      points: row.points,
      reason: row.reason,
      scoreBefore: row.score_before,
      scoreAfter: row.score_after,
      createdAt: row.created_at,
    }),
  );

  const breakdown = computeTrust({
    profile,
    reviews,
    reactions,
    evidence,
    investigations,
    manualAdjustments: scoreAdjustments,
    violations: 0,
  });

  const codes = (await supabaseListCodes(null, profileId)).filter(
    (code) => code.ownerId === profileId,
  );

  const evidenceViews: EvidenceView[] = evidence.map((record) => {
    const review = reviews.find((item) => item.id === record.reviewId);
    return {
      ...record,
      user: profile,
      reviewTitle: review?.title ?? "Deleted review",
      productName: review?.product.name ?? "Unknown product",
      shopName: review?.shop.name ?? "",
    };
  });

  const investigationViews: InvestigationView[] = investigations.map(
    (investigation) => {
      const appeal = appeals.find(
        (item) => item.id === investigation.appealId,
      );
      return {
        ...investigation,
        subject: profile,
        reviewCount: reviews.length,
        evidenceCount: evidence.length,
        lastActive: reviews[0]?.createdAt ?? profile.joinedAt,
        appeal: appeal
          ? {
              ...appeal,
              user: profile,
              investigationSummary: investigation.summary,
              riskLevel: investigation.riskLevel,
            }
          : null,
      };
    },
  );

  const appealViews: AppealView[] = appeals.map((appeal) => {
    const investigation = investigations.find(
      (item) => item.id === appeal.investigationId,
    );
    return {
      ...appeal,
      user: profile,
      investigationSummary: investigation?.summary ?? "",
      riskLevel: investigation?.riskLevel ?? "low",
    };
  });

  return {
    profile,
    breakdown,
    reviews,
    codes,
    badges: buildBadges(profile, breakdown, reviews),
    evidence: evidenceViews,
    investigations: investigationViews,
    appeals: appealViews,
    scoreHistory,
    scoreAdjustments,
  };
}

export async function supabaseGetModeration(): Promise<ModerationData> {
  const supabase = await createSupabaseServerClient();

  const { data: pendingRows } = await supabase
    .from("reviews")
    .select(REVIEW_SELECT)
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  const pending = (pendingRows ?? []).map((row: Row) =>
    mapReviewRow(row, null),
  );

  const { data: reportRows } = await supabase
    .from("reports")
    .select("*, reporter:profiles!reports_reporter_id_fkey(*)")
    .eq("status", "open")
    .order("created_at", { ascending: false });

  const reports = await Promise.all(
    (reportRows ?? []).map(async (row: Row) => {
      let targetLabel = "Deleted content";
      let targetUrl: string | null = null;

      if (row.target_type === "review") {
        const { data: review } = await supabase
          .from("reviews")
          .select("id,title,product:products(name)")
          .eq("id", row.target_id)
          .maybeSingle();
        if (review) {
          const product = review.product as any;
          const productName = Array.isArray(product)
            ? product[0]?.name
            : product?.name;
          targetLabel = `Review: ${review.title} (${productName ?? "product"})`;
          targetUrl = `/reviews/${review.id}`;
        }
      } else if (row.target_type === "comment") {
        const { data: comment } = await supabase
          .from("comments")
          .select("body,review_id")
          .eq("id", row.target_id)
          .maybeSingle();
        if (comment) {
          targetLabel = `Comment: "${comment.body.slice(0, 90)}"`;
          targetUrl = `/reviews/${comment.review_id}`;
        }
      } else if (row.target_type === "code") {
        const { data: code } = await supabase
          .from("codes")
          .select("code")
          .eq("id", row.target_id)
          .maybeSingle();
        if (code) {
          targetLabel = `Code: ${code.code}`;
          targetUrl = "/codes";
        }
      }

      return {
        id: row.id,
        reporterId: row.reporter_id,
        targetType: row.target_type,
        targetId: row.target_id,
        reason: row.reason,
        detail: row.detail,
        status: row.status,
        createdAt: row.created_at,
        resolvedAt: row.resolved_at,
        resolutionNote: row.resolution_note,
        moderatorId: row.moderator_id,
        reporter: mapProfile(row.reporter),
        targetLabel,
        targetUrl,
      };
    }),
  );

  const { data: auditRows } = await supabase
    .from("audit_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);

  const audit: AuditEvent[] = (auditRows ?? []).map((row: Row) => ({
    id: row.id,
    actorId: row.actor_id,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    note: row.note,
    createdAt: row.created_at,
  }));

  const { data: evidenceRows } = await supabase
    .from("evidence_records")
    .select(
      "*, user:profiles!evidence_records_user_id_fkey(*), review:reviews!evidence_records_review_id_fkey(id,title,product:products(name),shop:shops(name)), evidence_audit(*)",
    )
    .order("created_at", { ascending: false });
  const evidenceQueue = (await attachEvidenceUrls(supabase, evidenceRows ?? [])).map(
    mapEvidenceView,
  );

  const { data: investigationRows } = await supabase
    .from("investigations")
    .select(
      "*, subject:profiles!investigations_subject_id_fkey(*), signals:risk_signals(*), notes:investigation_notes(*)",
    )
    .in("status", ["open", "reviewing"])
    .order("updated_at", { ascending: false });
  const investigationsRaw = (investigationRows ?? []).map(mapInvestigationRow);

  const { data: allReviewRows } = await supabase
    .from("reviews")
    .select("id,user_id,title,status,created_at");
  const { data: allEvidenceRows } = await supabase
    .from("evidence_records")
    .select("id,user_id,status");

  const investigationViews: InvestigationView[] = investigationsRaw.map(
    (investigation) => {
      const subjectRow = (investigationRows ?? []).find(
        (row: Row) => row.id === investigation.id,
      )?.subject;
      const subjectReviews = (allReviewRows ?? []).filter(
        (row: Row) => row.user_id === investigation.subjectId,
      );
      const subjectEvidence = (allEvidenceRows ?? []).filter(
        (row: Row) => row.user_id === investigation.subjectId,
      );
      return {
        ...investigation,
        subject: mapProfile(subjectRow),
        reviewCount: subjectReviews.length,
        evidenceCount: subjectEvidence.length,
        lastActive:
          subjectReviews
            .map((row: Row) => row.created_at)
            .sort((a: string, b: string) => +new Date(b) - +new Date(a))[0] ??
          investigation.createdAt,
        appeal: null,
      };
    },
  );

  const { data: appealRows } = await supabase
    .from("appeals")
    .select(
      "*, user:profiles!appeals_user_id_fkey(*), investigation:investigations!appeals_investigation_id_fkey(summary,risk_level)",
    )
    .eq("status", "open")
    .order("created_at", { ascending: false });

  const appeals: AppealView[] = (appealRows ?? []).map((row: Row) => ({
    ...mapAppealRow(row),
    user: mapProfile(row.user),
    investigationSummary: row.investigation?.summary ?? "",
    riskLevel: (row.investigation?.risk_level ?? "low") as RiskLevel,
  }));

  for (const investigation of investigationViews) {
    investigation.appeal =
      appeals.find((appeal) => appeal.investigationId === investigation.id) ??
      null;
  }

  const { data: adjustmentRows } = await supabase
    .from("score_adjustments")
    .select(
      "*, user:profiles!score_adjustments_user_id_fkey(*), moderator:profiles!score_adjustments_moderator_id_fkey(*)",
    )
    .order("created_at", { ascending: false })
    .limit(30);

  const scoreAdjustments: ScoreAdjustmentRecord[] = (adjustmentRows ?? []).map(
    (row: Row) => ({
      id: row.id,
      userId: row.user_id,
      user: mapProfile(row.user),
      moderatorId: row.moderator_id,
      moderator: mapProfile(row.moderator),
      points: row.points,
      reason: row.reason,
      scoreBefore: row.score_before,
      scoreAfter: row.score_after,
      createdAt: row.created_at,
    }),
  );

  const { data: profileRows } = await supabase
    .from("profiles")
    .select("*")
    .order("trust_score", { ascending: false });
  const { data: reactionRows } = await supabase
    .from("reactions")
    .select("id,review_id");
  const { data: codeRows } = await supabase.from("codes").select("id,owner_id");

  const accounts: AccountBehaviour[] = (profileRows ?? []).map((row: Row) => {
    const profile = mapProfile(row);
    const profileReviews = (allReviewRows ?? []).filter(
      (review: Row) => review.user_id === profile.id,
    );
    const reviewIds = new Set(profileReviews.map((review: Row) => review.id));
    const profileEvidence = (allEvidenceRows ?? []).filter(
      (evidence: Row) => evidence.user_id === profile.id,
    );
    const open = investigationViews.filter(
      (investigation) => investigation.subjectId === profile.id,
    );
    const order: Record<RiskLevel, number> = {
      low: 1,
      medium: 2,
      high: 3,
      critical: 4,
    };
    const riskLevel =
      open
        .map((investigation) => investigation.riskLevel)
        .sort((a, b) => order[b] - order[a])[0] ?? null;
    return {
      profile,
      reviewCount: profileReviews.length,
      evidenceCount: profileEvidence.length,
      verifiedEvidenceCount: profileEvidence.filter(
        (evidence: Row) => evidence.status === "verified",
      ).length,
      reactionCount: (reactionRows ?? []).filter((reaction: Row) =>
        reviewIds.has(reaction.review_id),
      ).length,
      codeCount: (codeRows ?? []).filter(
        (code: Row) => code.owner_id === profile.id,
      ).length,
      riskLevel,
      openInvestigations: open.length,
      lastActive:
        profileReviews
          .map((review: Row) => review.created_at)
          .sort((a: string, b: string) => +new Date(b) - +new Date(a))[0] ??
        profile.joinedAt,
      trustStatus: profile.tier === "new" ? "provisional" : "established",
      recentReviews: profileReviews
        .slice()
        .sort(
          (a: Row, b: Row) =>
            +new Date(b.created_at) - +new Date(a.created_at),
        )
        .slice(0, 5)
        .map((review: Row) => ({
          id: review.id,
          title: review.title,
          status: review.status,
          createdAt: review.created_at,
        })),
    };
  });

  const alerts: ManipulationAlert[] = investigationViews.flatMap(
    (investigation) =>
      investigation.signals.map((signal) => ({
        id: `${investigation.id}-${signal.id}`,
        subjectId: investigation.subjectId,
        subject: investigation.subject,
        riskLevel: investigation.riskLevel,
        signalType: signal.type,
        label: signal.label,
        detail: signal.detail,
        investigationId: investigation.id,
        createdAt: signal.createdAt,
        status: investigation.status,
      })),
  );

  return {
    pending,
    reports,
    audit,
    evidenceQueue,
    investigations: investigationViews,
    appeals,
    alerts,
    scoreAdjustments,
    accounts,
    actionHistory: audit.slice(0, 40),
  };
}

export async function supabaseCreateReview(
  input: NewReviewInput,
  userId: string,
): Promise<{ id: string; status: Review["status"] } | { error: string }> {
  const supabase = await createSupabaseServerClient();

  const { data: profileRow } = await supabase
    .from("profiles")
    .select("tier")
    .eq("id", userId)
    .maybeSingle();
  if (!profileRow) return { error: "Your profile could not be loaded." };

  const { data: review, error } = await supabase
    .from("reviews")
    .insert({
      user_id: userId,
      product_id: input.productId,
      shop_id: input.shopId,
      rating: input.rating,
      outcome: input.outcome,
      title: input.title,
      body: input.body,
      duration_used: input.durationUsed || null,
      price_paid: input.pricePaid || null,
      delivery_days: input.deliveryDays,
      delivery_condition: input.deliveryCondition || null,
      product_url: input.productUrl || null,
      disclosure: input.disclosure,
      status: "pending",
    })
    .select("id,status")
    .single();

  if (error || !review) {
    if (error?.code === "23505") {
      return {
        error:
          "You have already reviewed this product. One review per person keeps the data honest.",
      };
    }
    logServerError("review.insert", error);
    return { error: "Could not save the review. Please try again." };
  }

  if (input.imageUrls.length > 0) {
    const { error: mediaError } = await supabase.from("review_media").insert(
      input.imageUrls.map((url, index) => ({
        review_id: review.id,
        type: url.endsWith(".mp4") ? "video" : "image",
        url,
        position: index,
      })),
    );
    if (mediaError) logServerError("review.media", mediaError);
  }

  if (input.code?.code) {
    const { error: codeError } = await supabase.from("codes").insert({
      shop_id: input.shopId,
      product_id: input.productId,
      code: input.code.code.toUpperCase(),
      discount: input.code.discount,
      expires_at: input.code.expiresAt || null,
      sponsored: false,
      owner_id: userId,
      notes: null,
    });
    if (codeError) logServerError("review.code", codeError);
  }

  await supabase.rpc("recalculate_trust_score", { p_user: userId });

  return { id: review.id, status: review.status };
}

export async function supabaseToggleReaction(
  reviewId: string,
  type: ReactionType,
  userId: string,
) {
  const supabase = await createSupabaseServerClient();
  const { data: review } = await supabase
    .from("reviews")
    .select("user_id")
    .eq("id", reviewId)
    .maybeSingle();
  if (!review || review.user_id === userId) return;

  const { data: existing } = await supabase
    .from("reactions")
    .select("id,type")
    .eq("review_id", reviewId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!existing) {
    const { error } = await supabase
      .from("reactions")
      .insert({ review_id: reviewId, user_id: userId, type });
    if (error) logServerError("reaction.insert", error);
  } else if (existing.type === type) {
    const { error } = await supabase.from("reactions").delete().eq("id", existing.id);
    if (error) logServerError("reaction.delete", error);
  } else {
    const { error } = await supabase
      .from("reactions")
      .update({ type })
      .eq("id", existing.id);
    if (error) logServerError("reaction.update", error);
  }
}

export async function supabaseAddComment(
  reviewId: string,
  body: string,
  userId: string,
) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("comments").insert({
    review_id: reviewId,
    user_id: userId,
    body,
  });
  if (error) logServerError("comment.insert", error);
}

export async function supabaseCreateCode(
  input: {
    shopId: string;
    productId: string | null;
    code: string;
    discount: string;
    expiresAt: string | null;
    sponsored: boolean;
    notes?: string | null;
  },
  userId: string,
): Promise<{ id: string } | { error: string }> {
  const supabase = await createSupabaseServerClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("tier")
    .eq("id", userId)
    .maybeSingle();

  if (!profile || tierRank(profile.tier) < 1) {
    return {
      error:
        "Contributor tier is needed to post codes. Post 3 approved reviews first.",
    };
  }

  const { data, error } = await supabase
    .from("codes")
    .insert({
      shop_id: input.shopId,
      product_id: input.productId,
      code: input.code.toUpperCase(),
      discount: input.discount,
      expires_at: input.expiresAt,
      sponsored: false,
      owner_id: userId,
      notes: input.notes || null,
    })
    .select("id")
    .single();

  if (error || !data) {
    if (error?.code === "23505") {
      return { error: "That code is already on the board for this shop." };
    }
    logServerError("code.insert", error);
    return { error: "Could not add the code. Please try again." };
  }

  return { id: data.id };
}

export async function supabaseVoteCode(
  codeId: string,
  worked: boolean,
  userId: string,
) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("code_votes").upsert(
    { code_id: codeId, user_id: userId, worked },
    { onConflict: "code_id,user_id" },
  );
  if (error) logServerError("code.vote", error);
}

export async function supabaseModerateReview(
  reviewId: string,
  action: "publish" | "remove",
  _moderatorId: string,
  note: string,
) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("moderate_review", {
    p_review_id: reviewId,
    p_action: action,
    p_note: note,
  });
  if (error) {
    logServerError("moderate.review", error);
    throw new Error("Could not moderate that review.");
  }
}

export async function supabaseResolveReport(
  reportId: string,
  status: Exclude<ReportStatus, "open">,
  _moderatorId: string,
  note: string,
  removeTarget = false,
) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("resolve_report", {
    p_report_id: reportId,
    p_status: status,
    p_note: note,
    p_remove_target: removeTarget,
  });
  if (error) {
    logServerError("moderate.report", error);
    throw new Error("Could not resolve that report.");
  }
}

export async function supabaseCreateReport(
  input: {
    targetType: Report["targetType"];
    targetId: string;
    reason: string;
    detail: string;
  },
  userId: string,
) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("reports").insert({
    reporter_id: userId,
    target_type: input.targetType,
    target_id: input.targetId,
    reason: input.reason,
    detail: input.detail,
  });
  if (error) logServerError("report.insert", error);
}

// ---------------------------------------------------------------------------
// Phase 2: evidence verification, investigations, appeals, score adjustments
// ---------------------------------------------------------------------------

export async function supabaseSubmitEvidence(
  input: NewEvidenceInput,
  userId: string,
): Promise<{ id: string } | { error: string }> {
  const supabase = await createSupabaseServerClient();
  const { data: review } = await supabase
    .from("reviews")
    .select("id,user_id,status")
    .eq("id", input.reviewId)
    .maybeSingle();

  if (!review) return { error: "Choose one of your reviews." };
  if (review.user_id !== userId) {
    return { error: "You can only attach evidence to your own review." };
  }
  if (review.status === "removed") {
    return { error: "That review has been removed." };
  }

  let filePath: string | null = null;
  if (input.file && input.file.size > 0) {
    const check = await validateEvidenceFile(input.file);
    if (!check.ok) return { error: check.error };

    const safeName =
      input.file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120) || "evidence";
    filePath = `${userId}/${input.reviewId}/${globalThis.crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from("evidence-private")
      .upload(filePath, input.file, {
        // Use the detected type, never the browser-supplied one.
        contentType: check.mime,
        upsert: false,
      });
    if (uploadError) {
      logServerError("evidence.upload", uploadError);
      return {
        error:
          "The private file could not be uploaded. Check that it is under 20 MB and is a JPEG, PNG, WebP or PDF.",
      };
    }
  }

  const { data, error } = await supabase
    .from("evidence_records")
    .insert({
      user_id: userId,
      review_id: input.reviewId,
      category: input.category,
      title: input.title,
      reference: input.reference,
      notes: input.notes,
      file_path: filePath,
      status: "submitted",
      verification_source: "self_reported",
    })
    .select("id")
    .single();

  if (error || !data) {
    logServerError("evidence.insert", error);
    // Do not leave an orphaned private object behind when the metadata write
    // fails. The delete is best-effort and still constrained by storage RLS.
    if (filePath) {
      const { error: cleanupError } = await supabase.storage
        .from("evidence-private")
        .remove([filePath]);
      if (cleanupError) logServerError("evidence.cleanup", cleanupError);
    }
    return { error: "Could not save the evidence. Please try again." };
  }

  const { error: auditError } = await supabase.from("evidence_audit").insert({
    evidence_id: data.id,
    actor_id: userId,
    action: "evidence.submitted",
    note: "Evidence submitted by the reviewer.",
  });
  if (auditError) logServerError("evidence.audit", auditError);

  return { id: data.id };
}

export async function supabaseReviewEvidence(
  evidenceId: string,
  action: "verify" | "reject" | "needs_info" | "under_review",
  _moderatorId: string,
  note: string,
): Promise<{ error?: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("review_evidence", {
    p_evidence_id: evidenceId,
    p_action: action,
    p_note: note,
  });
  return error ? { error: error.message } : {};
}

export async function supabaseUpdateInvestigation(
  investigationId: string,
  status: InvestigationStatus,
  _moderatorId: string,
  note: string,
  outcome?: string,
): Promise<{ error?: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("update_investigation", {
    p_investigation_id: investigationId,
    p_status: status,
    p_note: note,
    p_outcome: outcome ?? null,
  });
  return error ? { error: error.message } : {};
}

export async function supabaseSubmitAppeal(
  investigationId: string,
  message: string,
  _userId: string,
): Promise<{ id: string } | { error: string }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("submit_appeal", {
    p_investigation_id: investigationId,
    p_message: message,
  });
  if (error || !data) {
    logServerError("appeal.submit", error);
    return { error: "Could not submit the appeal. Please try again." };
  }
  return { id: data as string };
}

export async function supabaseResolveAppeal(
  appealId: string,
  status: Exclude<AppealStatus, "open">,
  _moderatorId: string,
  response: string,
): Promise<{ error?: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("resolve_appeal", {
    p_appeal_id: appealId,
    p_status: status,
    p_response: response,
  });
  return error ? { error: error.message } : {};
}

export async function supabaseAdjustScore(
  userId: string,
  points: number,
  reason: string,
  _moderatorId: string,
): Promise<{ error?: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("adjust_trust_score", {
    p_user: userId,
    p_points: points,
    p_reason: reason,
  });
  return error ? { error: error.message } : {};
}

export async function supabaseRunManipulationScan(): Promise<
  { count: number } | { error: string }
> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("run_manipulation_scan");
  if (error) return { error: error.message };
  return { count: Number(data ?? 0) };
}

export async function supabaseGetAccountBehaviour(
  userId: string,
): Promise<AccountBehaviour | null> {
  const supabase = await createSupabaseServerClient();
  const { data: profileRow } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (!profileRow) return null;

  const profile = mapProfile(profileRow);
  const [{ data: reviews }, { data: evidence }, { data: codes }, { data: investigations }] =
    await Promise.all([
      supabase
        .from("reviews")
        .select("id,title,status,created_at")
        .eq("user_id", userId),
      supabase.from("evidence_records").select("id,status").eq("user_id", userId),
      supabase.from("codes").select("id").eq("owner_id", userId),
      supabase
        .from("investigations")
        .select("risk_level,status")
        .eq("subject_id", userId)
        .in("status", ["open", "reviewing"]),
    ]);

  const reviewIds = new Set((reviews ?? []).map((row: Row) => row.id));
  const { data: reactions } = await supabase
    .from("reactions")
    .select("id,review_id");
  const order: Record<RiskLevel, number> = {
    low: 1,
    medium: 2,
    high: 3,
    critical: 4,
  };
  const riskLevel =
    (investigations ?? [])
      .map((row: Row) => row.risk_level as RiskLevel)
      .sort((a, b) => order[b] - order[a])[0] ?? null;

  return {
    profile,
    reviewCount: (reviews ?? []).length,
    evidenceCount: (evidence ?? []).length,
    verifiedEvidenceCount: (evidence ?? []).filter(
      (row: Row) => row.status === "verified",
    ).length,
    reactionCount: (reactions ?? []).filter((row: Row) =>
      reviewIds.has(row.review_id),
    ).length,
    codeCount: (codes ?? []).length,
    riskLevel,
    openInvestigations: (investigations ?? []).length,
    lastActive:
      (reviews ?? [])
        .map((row: Row) => row.created_at)
        .sort((a: string, b: string) => +new Date(b) - +new Date(a))[0] ??
      profile.joinedAt,
    trustStatus: profile.tier === "new" ? "provisional" : "established",
    recentReviews: (reviews ?? [])
      .slice()
      .sort(
        (a: Row, b: Row) => +new Date(b.created_at) - +new Date(a.created_at),
      )
      .slice(0, 5)
      .map((row: Row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        createdAt: row.created_at,
      })),
  };
}
