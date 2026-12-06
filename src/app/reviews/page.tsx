import Link from "next/link";
import type { Metadata } from "next";
import { getSessionProfile, listCategories, listReviews, listShops } from "@/lib/db";
import { ReviewCard } from "@/components/review-card";
import { EmptyState } from "@/components/empty-state";
import { SearchIcon, PlusIcon } from "@/components/icons";
import { OUTCOME_META } from "@/lib/format";

export const metadata: Metadata = {
  title: "Browse reviews",
  description:
    "Search evidence-first reviews of products bought on Takealot, SHEIN, Temu and Amazon by South African shoppers.",
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZE = 12;

function one(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ReviewsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const q = one(params.q) ?? "";
  const shop = one(params.shop) ?? "";
  const category = one(params.category) ?? "";
  const outcome = one(params.outcome) ?? "";
  const sort = one(params.sort) ?? "recent";
  const requestedPage = Number(one(params.page) ?? "1");
  const pageNumber =
    Number.isFinite(requestedPage) && requestedPage > 0
      ? Math.floor(requestedPage)
      : 1;

  const [profile, shops, categories] = await Promise.all([
    getSessionProfile(),
    listShops(),
    listCategories(),
  ]);

  const reviews = await listReviews(
    { q, shop, category, outcome, sort },
    profile?.id ?? null,
  );

  const total = reviews.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const currentPage = Math.min(pageNumber, totalPages);
  const visibleReviews = reviews.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  function pageHref(page: number) {
    const search = new URLSearchParams();
    if (q) search.set("q", q);
    if (shop) search.set("shop", shop);
    if (category) search.set("category", category);
    if (outcome) search.set("outcome", outcome);
    if (sort && sort !== "recent") search.set("sort", sort);
    if (page > 1) search.set("page", String(page));
    const query = search.toString();
    return query ? `/reviews?${query}` : "/reviews";
  }

  const activeFilters = [
    q ? { label: `“${q}”`, href: "/reviews" } : null,
    shop ? { label: shops.find((s) => s.slug === shop)?.name ?? shop, href: "/reviews" } : null,
    category ? { label: category, href: "/reviews" } : null,
    outcome ? { label: OUTCOME_META[outcome as keyof typeof OUTCOME_META]?.label ?? outcome, href: "/reviews" } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;

  return (
    <div className="container-page py-10 md:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">The evidence library</p>
          <h1 className="mt-2 font-display text-4xl text-ink sm:text-5xl">Reviews</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink/60">
            Search by product, brand or the question you actually typed into
            Google. Every review says how long the product was used.
          </p>
        </div>
        <Link href="/reviews/new" className="btn-primary text-xs">
          <PlusIcon className="size-4" />
          Post a review
        </Link>
      </div>

      <form
        action="/reviews"
        className="card mt-8 grid gap-3 p-4 md:grid-cols-[1.6fr_1fr_1fr_1fr_auto]"
      >
        <div>
          <label htmlFor="q" className="sr-only">
            Search reviews
          </label>
          <div className="flex items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 focus-within:border-forest focus-within:ring-2 focus-within:ring-forest/15">
            <SearchIcon className="size-4 shrink-0 text-ink/40" />
            <input
              id="q"
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Product, brand or “is it legit?”"
              className="w-full bg-transparent py-2.5 text-sm outline-none placeholder:text-ink/35"
            />
          </div>
        </div>

        <div>
          <label htmlFor="shop" className="sr-only">Shop</label>
          <select id="shop" name="shop" defaultValue={shop} className="select">
            <option value="">All shops</option>
            {shops.map((item) => (
              <option key={item.id} value={item.slug}>{item.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="category" className="sr-only">Category</label>
          <select id="category" name="category" defaultValue={category} className="select">
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="outcome" className="sr-only">Outcome</label>
          <select id="outcome" name="outcome" defaultValue={outcome} className="select">
            <option value="">Any outcome</option>
            {Object.entries(OUTCOME_META).map(([value, meta]) => (
              <option key={value} value={value}>{meta.label}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <select name="sort" defaultValue={sort} className="select" aria-label="Sort reviews">
            <option value="recent">Newest</option>
            <option value="trusted">Most trusted</option>
            <option value="helpful">Most helpful</option>
          </select>
          <button type="submit" className="btn-primary shrink-0">Apply</button>
        </div>
      </form>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink/55">
          <span className="font-semibold text-ink">{total}</span>{" "}
          {total === 1 ? "review" : "reviews"}
          {q ? <> matching <span className="font-medium text-ink">“{q}”</span></> : null}
          {totalPages > 1 ? (
            <span className="text-ink/40">
              {" "}
              · page {currentPage} of {totalPages}
            </span>
          ) : null}
        </p>
        {activeFilters.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2">
            {activeFilters.map((filter) => (
              <Link
                key={filter.label}
                href={filter.href}
                className="pill bg-white text-ink/60 ring-ink/10 hover:text-forest"
              >
                {filter.label} ×
              </Link>
            ))}
            <Link href="/reviews" className="text-xs font-semibold text-forest link-underline">
              Clear all
            </Link>
          </div>
        ) : null}
      </div>

      {total > 0 ? (
        <>
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleReviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </div>
          {totalPages > 1 ? (
            <nav
              aria-label="Review pages"
              className="mt-8 flex flex-wrap items-center justify-between gap-3"
            >
              <Link
                href={pageHref(Math.max(1, currentPage - 1))}
                aria-disabled={currentPage === 1}
                className={
                  currentPage === 1
                    ? "btn-secondary pointer-events-none text-xs opacity-40"
                    : "btn-secondary text-xs"
                }
              >
                Previous
              </Link>
              <div className="flex flex-wrap items-center gap-1.5">
                {Array.from({ length: totalPages }, (_, index) => index + 1)
                  .filter(
                    (page) =>
                      page === 1 ||
                      page === totalPages ||
                      Math.abs(page - currentPage) <= 2,
                  )
                  .map((page, index, pages) => {
                    const previous = pages[index - 1];
                    const gap = previous && page - previous > 1;
                    return (
                      <span key={page} className="flex items-center gap-1.5">
                        {gap ? <span className="text-xs text-ink/30">…</span> : null}
                        <Link
                          href={pageHref(page)}
                          aria-current={page === currentPage ? "page" : undefined}
                          className={
                            page === currentPage
                              ? "grid size-9 place-items-center rounded-full bg-forest text-xs font-semibold text-white"
                              : "grid size-9 place-items-center rounded-full border border-ink/10 bg-white text-xs font-semibold text-ink/60 hover:text-forest"
                          }
                        >
                          {page}
                        </Link>
                      </span>
                    );
                  })}
              </div>
              <Link
                href={pageHref(Math.min(totalPages, currentPage + 1))}
                aria-disabled={currentPage === totalPages}
                className={
                  currentPage === totalPages
                    ? "btn-secondary pointer-events-none text-xs opacity-40"
                    : "btn-secondary text-xs"
                }
              >
                Next
              </Link>
            </nav>
          ) : null}
        </>
      ) : (
        <div className="mt-8">
          <EmptyState
            kind={q || shop || category || outcome ? "search" : "reviews"}
            title="No reviews match that search yet"
            body="Try a shorter search, clear the filters, or be the first person to post evidence for this product. A narrow, honest review is more useful than a perfect one."
            action={{ href: "/reviews/new", label: "Post the first review" }}
          />
        </div>
      )}
    </div>
  );
}
