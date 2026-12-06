# Proofly motion and glass add-on

Copy into the project next to the visuals kit:
- components/* -> src/components/   (Carousel, Tilt3D, Reveal, Marquee)
- styles/proofly-motion.css -> src/styles/  (import after proofly-visuals.css)

## Design rules built in
- Glass (.pf-glass) only on chrome: nav, floating chips, carousel controls, sheets. Never behind long text.
- Solid cards (.pf-card) with layered shadows for review text, forms and tables.
- 3D is CSS only (perspective tilt, layered depth). No WebGL: it drains battery and data on mid-range phones.
- Only transform and opacity are animated. Reduced motion and reduced transparency are honoured.
- Buttons use a deeper green so white text passes contrast (5.5:1).

## Order of prompts
1. Housekeeping (git), 2. Security fixes, 3. Prompt A (visuals integration), 4. Prompt B (home page motion and glass). Run build and tests after each and commit.
