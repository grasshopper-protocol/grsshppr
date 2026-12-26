# Grasshopper — Design System

## Design Philosophy

Quiet confidence. Grasshopper looks like it was made by people who care deeply but don't need to prove it. Every pixel is intentional. Whitespace is a feature, not a gap to fill.

**References:** Linear, Vercel, Raycast, Stripe — products that feel expensive without being loud.  
**Anti-references:** ADPList (too colorful/playful), Dribbble-style maximalism, corporate SaaS dashboards.

## Design Principles

1. **Every element earns its place.** If removing it doesn't break anything, remove it.
2. **Quiet confidence over loud persuasion.** No exclamation marks in the UI. No "amazing!" No confetti.
3. **Content-first hierarchy.** The mentor's expertise and the mentee's goals are the hero — not the chrome around them.
4. **Accessibility is non-negotiable.** WCAG 2.1 AA minimum. Focus states, contrast ratios, screen reader support. Beautiful and accessible are not in tension.
5. **Progressive density.** New users see less. Committed pairs unlock more (notes, goals). Complexity is earned.

## Visual Direction

### Color

- Neutral palette as foundation: near-black text, warm peach-tinted neutrals, a peach off-white page with near-white cards one step above it
- One accent color — `grass` (the brand green ramp) — used sparingly for focus rings, accents, links, and active states ([ADR-0005](decisions/ADR-0005-brand-color-minimal-mapping.md))
- Dark mode as first-class citizen, not an afterthought
- Avoid pure black (#000) and pure white (#FFF) — use off-values for warmth

### Typography

- Primary: **Geist** (via `next/font/local` or `geist` package)
- Monospace: **Geist Mono** for tags, metadata, code snippets
- Type scale (Tailwind): `text-xs` through `text-4xl` — 6 sizes max
- Body: 16px (`text-base`), comfortable reading at 1.6 line-height
- Headings: tight tracking (`tracking-tight`), 1.2 line-height
- In-app headings, two levels only:
  - **Page group** (e.g. "Your learning", Settings groups): `text-lg font-semibold tracking-tight`
  - **Section** (e.g. "Goals", "Shared session notes"): `text-sm font-medium uppercase tracking-wider text-muted-foreground`

### Spacing

- Tailwind default spacing scale (4px base unit)
- Generous padding and margins — the platform should breathe
- Use Tailwind spacing tokens consistently (`p-4`, `gap-6`, `space-y-8`)
- No arbitrary values (`p-[13px]`) unless truly unavoidable

### Radius & Elevation

- Subtle border-radius (6-8px for cards, 4px for inputs, full-round for avatars/pills)
- Minimal shadows — prefer subtle borders or background-color shifts for elevation
- No heavy drop shadows or 3D effects

### Icons

- **Phosphor Icons** (`@phosphor-icons/react`) — mono-weight, line-style
- Default weight: `regular` (1.5px stroke). Use `light` for dense UI, `bold` for emphasis
- 20-24px default size
- No filled/colored icons in navigation — keep them quiet
- Import individually for tree-shaking: `import { MagnifyingGlass } from '@phosphor-icons/react'`

### Motion

- Subtle, fast transitions (150-200ms for micro-interactions)
- Easing: ease-out for entrances, ease-in for exits
- No bouncy/spring animations — movement should feel precise, not playful
- Respect `prefers-reduced-motion`
- One exception: growth rings may grow slowly (up to about 3 s in total) and
  breathe on public pages. In the app they only move once. See
  [Growth rings](#growth-rings).

## Information Architecture

### Pages (v1)

```
/                     → Landing page (value prop, CTA to explore)
/explore              → Browse mentors (filter by expertise, search)
/mentor/:slug         → Mentor profile (bio, expertise, availability, reviews)
/book/:mentor/:slot   → Booking confirmation
/dashboard            → Mentee: goals + upcoming sessions
                        Mentor: availability + incoming requests
/session/:id          → Session view (details + shared notes)
/settings             → Profile editing, notification preferences
```

### Navigation

- Minimal top nav: Logo, Explore, Dashboard, Profile/Avatar
- No sidebar in v1
- Mobile: bottom tab bar (Explore, Sessions, Profile)

### Key Flows

1. **Mentee finds mentor:** Landing → Explore → Filter/Search → Profile → Book
2. **Session happens:** Dashboard → Session → Notes (during/after)
3. **Goal tracking:** Dashboard → Goals → Link sessions → Track progress
4. **Mentor manages:** Dashboard → Set availability → Review requests → Accept/Decline

## Component Philosophy

- Restrained library — fewer components, each well-crafted
- Cards are the primary content container (mentor cards, session cards, goal cards)
- Forms are minimal: single-column, clear labels, inline validation
- Buttons: Primary (accent), Secondary (outline), Ghost (text-only). No more than 3 variants.
- Empty states are thoughtful — guide the user, don't just say "nothing here"

## Responsive Strategy

- Mobile-first design and implementation
- Breakpoints: sm (640px), md (768px), lg (1024px), xl (1280px)
- Single-column on mobile, two-column on desktop where appropriate
- Touch targets: 44px minimum
- No horizontal scrolling ever

## Imagery & Avatars

- Avatars: circular, 40-64px in cards, 96-128px on profile pages
- Placeholder: initials on neutral gradient (no generic silhouette icons)
- No stock photography — prefer illustrations sparingly, or let content speak

## Growth rings

Grsshppr's one visual motif ([#289](https://github.com/grasshopper-protocol/grsshppr/issues/289)):
**one ring per session, loud outside, quiet inside.**

1. **Rings count held sessions.** One ring per held session (#230), the newest
   outermost and green. Never a percentage or a score.
2. **Marketing is loud, the app is quiet.** Large, animated rings on public
   pages. In the app, 20–32 px glyphs that only move once, when a ring is added.
3. **Available means a green ring** around the avatar, with the word
   "Available" beside it, never colour alone.
4. **Empty means a seed.** Empty states show the seedline and one next step.
5. **Green is for growth only:** the newest ring, the active tab, held, goal
   reached. Buttons stay near-black.
6. **Same frame everywhere.** Settings, profile, availability and legal pages
   take the shell and type only, no illustration.

Rings are always `aria-hidden`; the number they stand for is in text beside
them. A glyph draws at most 7 rings, however many sessions it stands for.

| Piece | Where |
|-------|-------|
| Geometry (pure, tested) | `src/lib/growth-rings.ts` |
| `RingGlyph` — one ring per held session | `src/components/growth/ring-glyph.tsx` |
| `GrowthRings` — the public pages' hero rings | `src/components/growth/growth-rings.tsx` |
| `Seedline` — empty states and the homepage close | `src/components/growth/seedline.tsx` |
| `--growth-ring` / `--growth-ring-new` | light grass/100 · grass/600, dark grass/800 · grass/400 |

## Tone of UI Copy

- Short, direct, lowercase-feeling (even if capitalized)
- No jargon, no corporate speak
- Labels over instructions where possible
- Error messages are helpful, not apologetic ("Check your email" not "Oops! Something went wrong!")

---

# Token Reference

The token-level color spec, exported from Figma and reconciled against the
codebase. Primitives are the source of truth in
[`src/app/globals.css`](src/app/globals.css) (`@theme inline`); the brand ramp is
also narrated in [`design/tokens/colors.md`](design/tokens/colors.md).

> **Scope note.** This export covers **color only**. Typography, spacing, radius,
> elevation, and component recipes are defined in **Visual Direction** above and
> in the radius scale in `globals.css` — they did not change. Repointing semantic
> tokens (`--primary`, `--accent`, …) to the brand ramp is a design-system change
> and is **RFC-gated** — see [AGENTS.md](AGENTS.md) and `product/rfc/`.

## 1. Color primitives

oklch values computed from HEX via sRGB → Oklab → oklch.

### 1a. Brand ramp — `grass/*`

| Step | Token | HEX | oklch() | Name |
|------|-------|-----|---------|------|
| 50  | `grass/50`  | `#E1EECC` | `oklch(93.33% 0.0438 59.25)`  | Mist      |
| 100 | `grass/100` | `#CDE2A9` | `oklch(88.56% 0.0558 70.34)`  | Dew       |
| 200 | `grass/200` | `#A4C77F` | `oklch(78.90% 0.0601 84.23)`  | Sage      |
| 300 | `grass/300` | `#9BC34B` | `oklch(76.61% 0.0845 86.36)`  | Lime      |
| 400 | `grass/400` | `#83B328` | `oklch(70.92% 0.0875 91.97)`  | Meadow    |
| 500 | `grass/500` | `#5B9518` | `oklch(60.87% 0.0786 101.61)` | Moss      |
| 600 | `grass/600` | `#468613` | `oklch(55.76% 0.0743 107.49)` | Fern      |
| 700 | `grass/700` | `#3C7209` | `oklch(49.69% 0.0669 106.42)` | Deep Fern |
| 800 | `grass/800` | `#17651A` | `oklch(44.64% 0.0620 122.17)` | Canopy    |
| 900 | `grass/900` | `#05481F` | `oklch(35.42% 0.0446 132.12)` | Forest    |
| 950 | `grass/950` | `#012305` | `oklch(22.44% 0.0319 125.80)` | Void      |

### 1b. Neutral ramp — `neutral/*`

Warm, peach-tinted neutrals (low chroma, hue about 34° in the light steps
moving to about 60–67° in the dark ones). Text, borders, surfaces — never brand
expression. The oklch values are the source of truth (`globals.css`); the HEX
column is derived from them.

| Step | Token | HEX | oklch() |
|------|-------|-----|---------|
| white | `neutral/white` | `#FFFFFF` | `oklch(100% 0 0)` |
| card | `--card` (light) | `#FFFBF8` | `oklch(99.33% 0.0100 34)` |
| 50  | `neutral/50`  | `#FFF1EA` | `oklch(97.67% 0.0307 33.98)` |
| 100 | `neutral/100` | `#FFE5DD` | `oklch(94.11% 0.0300 38.37)` |
| 200 | `neutral/200` | `#E6CFC5` | `oklch(87.12% 0.0294 44.39)` |
| 300 | `neutral/300` | `#C0ACA1` | `oklch(75.88% 0.0271 51.51)` |
| 400 | `neutral/400` | `#948579` | `oklch(62.63% 0.0256 59.49)` |
| 500 | `neutral/500` | `#70645A` | `oklch(51.20% 0.0216 59.91)` |
| 600 | `neutral/600` | `#574D45` | `oklch(42.70% 0.0185 61.50)` |
| 700 | `neutral/700` | `#413A34` | `oklch(35.34% 0.0147 62.07)` |
| 800 | `neutral/800` | `#2B2520` | `oklch(27.08% 0.0126 65.19)` |
| 900 | `neutral/900` | `#1A1612` | `oklch(20.42% 0.0098 66.70)` |
| 950 | `neutral/950` | `#0F0C0A` | `oklch(15.71% 0.0070 54.27)` |

### 1c. Utility colors — `utility/*`

Status/feedback only — never decorative.

| Token | HEX | oklch() |
|-------|-----|---------|
| `utility/error`             | `#DC2626` | `oklch(57.71% 0.2103 17.08)`  |
| `utility/error-subtle`      | `#FEF2F2` | `oklch(97.35% 0.0406 24.16)`  |
| `utility/error-dark`        | `#F87171` | `oklch(71.13% 0.1693 15.90)`  |
| `utility/error-subtle-dark` | `#450A0A` | `oklch(25.76% 0.0871 16.74)`  |
| `utility/error-text`        | `#B91C1C` | `oklch(50.54% 0.1905 27.52)`  |
| `utility/error-text-dark`   | `#FCA5A5` | `oklch(80.77% 0.1035 19.57)`  |
| `utility/warning`             | `#D97706` | `oklch(66.59% 0.1565 32.17)` |
| `utility/warning-subtle`      | `#FFFBEB` | `oklch(98.99% 0.0444 38.67)` |
| `utility/warning-dark`        | `#FCD34D` | `oklch(88.01% 0.1293 50.88)` |
| `utility/warning-subtle-dark` | `#451A03` | `oklch(27.91% 0.0753 26.12)` |
| `utility/warning-text`        | `#92400E` | `oklch(47.32% 0.1247 46.20)` |
| `utility/info`             | `#2563EB` | `oklch(54.66% 0.2273 217.53)` |
| `utility/info-subtle`      | `#EFF6FF` | `oklch(97.38% 0.0176 19.14)`  |
| `utility/info-dark`        | `#60A5FA` | `oklch(71.71% 0.1231 221.03)` |
| `utility/info-subtle-dark` | `#172554` | `oklch(28.32% 0.0787 224.36)` |

### 1d. Special dark surfaces (hand-tuned, no ramp counterpart)

| Name | HEX | oklch() | Maps to (dark) |
|------|-----|---------|----------------|
| `surface-page-dk`    | `#0A1A08` | `oklch(19.85% 0.0197 112.44)` | `background`        |
| `surface-subtle-dk`  | `#0D2110` | `oklch(22.60% 0.0199 120.90)` | `muted`            |
| `surface-default-dk` | `#112B14` | `oklch(26.22% 0.0252 120.69)` | `card` / `popover` |

## 2. Semantic tokens

Mapping to shadcn/ui token names. ⚠️ marks a WCAG pairing to verify per theme.
**Decided: the _minimal_ mapping shipped** ([RFC-0002](product/rfc/RFC-0002-brand-color-adoption.md) → [ADR-0005](decisions/ADR-0005-brand-color-minimal-mapping.md)) — it keeps `background`/`card`/`foreground`/`primary` neutral and applies `grass` only to `ring`, `accent`, links, and selected states. The table below documents the **full theme** that was _considered and rejected_, kept here for reference; it is **not** what the product renders.

| shadcn token | Light primitive | Light HEX | Dark primitive | Dark HEX | Usage |
|--------------|-----------------|-----------|----------------|----------|-------|
| `background` | `neutral/50` | `#F5F7F3` | `surface-page-dk` | `#0A1A08` | Page canvas |
| `foreground` | `neutral/950` | `#0C0D0A` | `grass/50` | `#E1EECC` | Body/heading text |
| `card` | `neutral/white` | `#FFFFFF` | `surface-default-dk` | `#112B14` | Card, panel bg |
| `card-foreground` | `neutral/950` | `#0C0D0A` | `grass/50` | `#E1EECC` | Text on card |
| `popover` | `neutral/white` | `#FFFFFF` | `surface-default-dk` | `#112B14` | Dropdown, tooltip bg |
| `popover-foreground` | `neutral/950` | `#0C0D0A` | `grass/50` | `#E1EECC` | Text on popover |
| `primary` ⚠️ | `grass/600` | `#468613` | `grass/400` | `#83B328` | CTA bg |
| `primary-foreground` ⚠️ | `neutral/white` | `#FFFFFF` | `grass/950` | `#012305` | Text on primary |
| `secondary` | `grass/200` | `#A4C77F` | `grass/700` | `#3C7209` | Secondary button/chip bg |
| `secondary-foreground` | `grass/900` | `#05481F` | `grass/100` | `#CDE2A9` | Text on secondary |
| `muted` | `grass/50` | `#E1EECC` | `surface-subtle-dk` | `#0D2110` | Subtle tinted bg |
| `muted-foreground` | `neutral/400` | `#828B7A` | `grass/400` | `#83B328` | Placeholders, timestamps |
| `accent` | `grass/400` | `#83B328` | `grass/500` | `#5B9518` | Accent highlight, hover bg |
| `accent-foreground` | `grass/950` | `#012305` | `grass/50` | `#E1EECC` | Text on accent |
| `destructive` | `utility/error` | `#DC2626` | `utility/error-dark` | `#F87171` | Error, destructive action |
| `border` | `neutral/200` | `#D0D6CB` | `grass/800` | `#17651A` | Dividers/outlines |
| `input` | `neutral/200` | `#D0D6CB` | `grass/800` | `#17651A` | Input field border |
| `ring` | `grass/500` | `#5B9518` | `grass/400` | `#83B328` | Focus ring |
| `chart-1` | `grass/500` | `#5B9518` | `grass/400` | `#83B328` | Primary data series |
| `chart-2` | `grass/300` | `#9BC34B` | `grass/300` | `#9BC34B` | Secondary data series |
| `chart-3` | `grass/800` | `#17651A` | `grass/700` | `#3C7209` | Tertiary data series |
| `chart-4` | `utility/warning` | `#D97706` | `utility/warning-dark` | `#FCD34D` | Accent data series |
| `chart-5` | `utility/info` | `#2563EB` | `utility/info-dark` | `#60A5FA` | Contrast data series |
| `sidebar` | `neutral/white` | `#FFFFFF` | `grass/900` | `#05481F` | Sidebar background |
| `sidebar-foreground` | `neutral/950` | `#0C0D0A` | `grass/50` | `#E1EECC` | Sidebar text |
| `sidebar-primary` | `grass/600` | `#468613` | `grass/400` | `#83B328` | Active sidebar item |
| `sidebar-primary-foreground` | `neutral/white` | `#FFFFFF` | `grass/950` | `#012305` | Text on active sidebar |
| `sidebar-accent` | `grass/100` | `#CDE2A9` | `grass/800` | `#17651A` | Hover bg in sidebar |
| `sidebar-accent-foreground` | `neutral/950` | `#0C0D0A` | `grass/50` | `#E1EECC` | Text on sidebar hover |

> Grasshopper ships **no sidebar in v1** (top nav only — see IA above), so the
> `sidebar-*` tokens are wired for completeness but currently unused.

## 3. Status, interaction & motion tokens

Implemented in [`globals.css`](src/app/globals.css). See
[ADR-0006](decisions/ADR-0006-status-token-layer.md) (status) and
[ADR-0007](decisions/ADR-0007-interaction-states-motion.md) (interaction + motion).

### 3a. Status — semantic & mode-aware

Status/feedback only — never decorative. `error` is `destructive` (§2); these add
the missing triples. Each token resolves per theme, so consumers write `bg-warning`
/ `text-warning-foreground` with **no** `dark:` variant. The fixed `utility/*`
Tailwind utilities (`bg-error` etc.) were unused and are superseded by these — the
§1c table remains the primitive *palette* reference.

**Pairing rule ([ADR-0013](decisions/ADR-0013-status-text-tokens.md)):**
`-foreground` is text on the **solid** base (`bg-warning text-warning-foreground`);
`-text` is text on the **tint** (`bg-warning-subtle text-warning-text`). Never put
`-foreground` on `-subtle` — in most cases it is near-invisible. Every `-text` /
`-subtle` pair passes WCAG AA (≥ 4.5:1) in both themes.

| token | Light primitive | Light HEX | Dark primitive | Dark HEX | Usage |
|-------|-----------------|-----------|----------------|----------|-------|
| `success` | `grass/700` | `#3C7209` | `grass/400` | `#83B328` | Success/available/completed fill — grass/700 passes AA on white |
| `success-subtle` | `grass/50` | `#E1EECC` | `grass/900` | `#05481F` | Success tint background |
| `success-foreground` | `neutral/white` | `#FFFFFF` | `grass/950` | `#012305` | Text/icon on success |
| `success-text` | `grass/700` | `#3C7209` | `grass/200` | `#A4C77F` | Text/icon on success-subtle (4.8 / 5.7:1) |
| `warning` | `utility/warning` | `#D97706` | `utility/warning-dark` | `#FCD34D` | Warning fill |
| `warning-subtle` | `utility/warning-subtle` | `#FFFBEB` | `utility/warning-subtle-dark` | `#451A03` | Warning tint background |
| `warning-foreground` | `grass/950` | `#012305` | `grass/950` | `#012305` | Text on warning — stays dark **both** modes (amber is light) |
| `warning-text` | `utility/warning-text` | `#92400E` | `utility/warning-dark` | `#FCD34D` | Text/icon on warning-subtle (6.8 / 10.4:1) |
| `info` | `utility/info` | `#2563EB` | `utility/info-dark` | `#60A5FA` | Info fill |
| `info-subtle` | `utility/info-subtle` | `#EFF6FF` | `utility/info-subtle-dark` | `#172554` | Info tint background |
| `info-foreground` | `neutral/white` | `#FFFFFF` | `grass/950` | `#012305` | Text on info |
| `info-text` | `utility/info` | `#2563EB` | `utility/info-dark` | `#60A5FA` | Text/icon on info-subtle (4.8 / 5.8:1) |
| `destructive-subtle` | `utility/error-subtle` | `#FEF2F2` | `utility/error-subtle-dark` | `#450A0A` | Error tint background (pairs with `destructive`) |
| `destructive-foreground` | `neutral/white` | `#FFFFFF` | `grass/950` | `#012305` | Text on destructive |
| `destructive-text` | `utility/error-text` | `#B91C1C` | `utility/error-text-dark` | `#FCA5A5` | Text/icon on destructive-subtle (5.9 / 8.5:1) |

### 3b. Interaction states

Neutral feedback — brand presence stays the focus ring. Hover values are a
darken/lighten of the base, **not** grass.

| token | Light HEX | Dark HEX | Usage |
|-------|-----------|----------|-------|
| `primary-hover` | `oklch(0.27 0.0098 66.70)` | `oklch(0.88 0.0300 38.37)` | Hover on `primary` |
| `secondary-hover` | `oklch(0.9007 0.0300 38.37)` | `oklch(0.32 0.0126 65.19)` | Hover on `secondary` / ghost surfaces |
| `foreground-disabled` | `#ABB3A5` | `#6B6F68` | Disabled text/icons |

Conventions (no token): `:active` → 90% opacity; `:disabled` → 40% opacity +
`pointer-events: none`. Global `:focus-visible` → `2px solid var(--ring)`, 2px
offset (the single standing brand cue — never remove without a visible
alternative). `[aria-invalid="true"]` adopts `destructive` for border + ring.

### 3c. Motion

Layered on `tw-animate-css` (already imported); no new dependency.

| token | Value | Usage |
|-------|-------|-------|
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | State + enter/exit easing |
| `--duration-fast` | `150ms` | Hover / focus / colour changes |
| `--duration-base` | `200ms` | Small surface enter/exit |

A global `@media (prefers-reduced-motion: reduce)` guard neutralises animation
and transitions. Transitions animate `color` / `background` / `border` /
`opacity` / `box-shadow` only — never `all`, never layout.
