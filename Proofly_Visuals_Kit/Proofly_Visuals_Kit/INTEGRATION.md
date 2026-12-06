# Proofly visuals kit

## What is inside
- `components/` ProoflyMark, ProoflyLoader, PageLoading, Skeleton, ShopBadge, TierBadge (+ OutcomeIcon), EmptyState, Decor (DecorBackground, WaveDivider, ConfettiBurst), RatingStars, icons
- `styles/proofly-visuals.css` colours, loader animation, skeleton shimmer, decorations (respects "reduce motion")
- `public/visuals/` hero-phone, empty-reviews, empty-codes, empty-search
- `public/badges/` tier-new / contributor / trusted / verified, outcome-worked / partly / did-not-work / looks-fake
- `public/decor/` blobs, dots, wave divider, confetti, ticket
- `public/shops/` empty on purpose (see below)

All components are plain React + CSS. The only package needed is `lucide-react` (icons).

## Where it goes in the Next.js project
- `components/*`  -> `src/components/`
- `styles/proofly-visuals.css` -> `src/styles/` and import it once in `src/app/layout.tsx`
- `public/*` -> project `public/`

## Shop logos (not included, on purpose)
I could not fetch official logos for Takealot, Amazon, SHEIN or Temu, and the common open icon libraries do not carry them.
Get them from the source:
- the shop's own "Brand assets", "Media kit" or "Press" page
- your affiliate dashboard (Amazon Associates, Temu and SHEIN affiliate portals) once approved. These usually include approved logos and usage rules.

Rules to follow:
- use a logo only to identify that shop, unaltered, never as if the shop endorses Proofly
- follow each brand's usage guidelines (Amazon is strict)
- add a footer line: "Shop names and logos are trademarks of their respective owners."
- until you have them, `ShopBadge` shows a clean text chip

Then save as `public/shops/takealot.svg` etc. and register in `components/ShopBadge.tsx` (`SHOP_LOGOS`).

## Prompt for OpenCode
(Copy the kit into the project first, then paste this.)

```
Read AGENTS.md and PROOFLY_BRIEF.md. Task: integrate the visuals kit already copied into the project (components, styles/proofly-visuals.css, public/visuals, public/badges, public/decor). Do not redesign anything. Do not add libraries except lucide-react.

1. Import styles/proofly-visuals.css once in app/layout.tsx. Run npm i lucide-react.
2. Loading: add app/loading.tsx using PageLoading, plus loading.tsx files for /reviews, /codes and /products/[slug] using ReviewCardSkeleton / CodeCardSkeleton. Use <ProoflyLoader inline /> inside submit buttons while a form action is pending (useFormStatus) and disable the button.
3. Review cards and product pages: show ShopBadge, RatingStars, OutcomeIcon (with label) and TierBadge next to reviewer names.
4. Empty lists (no reviews, no codes, no search results) use EmptyState with the matching kind.
5. Home page: add the hero using public/visuals/hero-phone.svg (width and height set, loading="eager"), DecorBackground behind the hero and login page, WaveDivider between sections.
6. After a review is posted successfully, show ConfettiBurst once.
7. Replace hand-made icons with lucide-react icons from components/icons.ts.
8. Footer line: "Shop names and logos are trademarks of their respective owners."
Rules: every img has width and height, no layout shift, honour prefers-reduced-motion, check 360px width, no horizontal scroll.
Run npm run build, npm test, npx tsc --noEmit. Then list the files changed and summarise. One commit: "Add Proofly visuals, loaders and decorations".
```
