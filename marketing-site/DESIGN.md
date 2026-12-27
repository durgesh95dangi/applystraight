# ApplyStraight: design system

This file is the spec of the public pages. Since 24 Dec 2026 the whole app uses the same system; components and states are in [19-DESIGN-SYSTEM.md](../PROJECT_KNOWLEDGE/19-DESIGN-SYSTEM.md).

## v13 (current, 23 Dec 2026): the green blueprint

Durga asked for the look and feel of [uxpilot.ai](https://uxpilot.ai/), measured rather than guessed, with
open source fonts, green in place of its violet, and ApplyStraight's own words and jobs. Every size below was
read from the computed styles of its homepage, pricing and blog pages at 1440px and 390px on 23 Dec 2026.
Their logo, mascot, pictures, customer names and text are not used.

Covers every page a visitor sees before signing in: the homepage, `/jobs` and the role pages, a job's own page,
About, How it works, Blog, guides, comparisons, pricing and the policies. The quiz, sign-up
and the plan screen follow it too. The signed-in app, admin, sign-in and `/explore` keep the app's look for now. The dashboard comes next.

### Colour

| Token | Value | Takes the place of | Used for |
| --- | --- | --- | --- |
| `--paper` | `#E8E8E2` | same | page |
| `--white` | `#FFFFFF` | same | cards, fields, question rows |
| `--ink` | `#05291C` | `#130537` | text, 1px borders, dark button, footer |
| `--band` | `#0A3626` | `#200F48` | the one dark section |
| `--leaf` | `#0B7540` | `#8959FF` | second headline line, chips, links, focus ring |
| `--mint` | `#A8E6BF` | `#DCB3F2` | top strip, closing band, table groups, footer wordmark |
| `--lime` | `#A3F53D` | `#C7FF01` | main button and question toggles, always with an ink border |
| `--sage`, `--sand`, `--mist` | `#CDEBC0`, `#DDDACD`, `#CDDCDD` | its pastel panels | panels behind pictures and cards |
| `--soft` | `#3D5A4C` | ink at 66% | small secondary text, 6 to 1 on paper |

### Type

| Role | Measured there | Used here |
| --- | --- | --- |
| Headings | TWK Everett (paid) 700, uppercase | **Familjen Grotesk** 700, uppercase. The same slanted N, M and W |
| Text | a paid grotesk, 300 and 400 | **Instrument Sans** 400. Same width to within 2% |
| Labels | a paid mono | **Space Mono** 400, 700 and italic |

All three are under the SIL Open Font License and load from Google Fonts. Familjen Grotesk is drawn smaller, so
its `@font-face` has `size-adjust: 115%`. That lets every size below stay the measured one.

| Style | Desktop | Phone |
| --- | --- | --- |
| Page title (inner pages) | 72/72, -1.8px | 40/40 |
| Homepage title | 56/50.4, -1.4px | 30/27, -0.75px |
| Section heading | 48/48 | 36/40 |
| Step heading | 28/31, -0.56px | 24/26.4 |
| Closing heading | 56/56, -1.4px | 36/45 |
| Card heading | 22/28.6, -0.44px | 20/26 |
| Lead | 22/31.9 homepage, 18/27 elsewhere | 18/26.1 |
| Text | 18/28.8 | 16/25.6 |
| Label | mono 16/24 and 14/21, -0.02em | mono 14/21 |
| Quote | mono italic 30/36, -0.6px | 20/28 |

Two sizes differ on purpose: their 13px footer links and 12px card labels are 15px and 14px here, so they can be
read on a phone. Uppercase is done in css. The html keeps normal case for search engines and screen readers.

### Space, lines and corners

- Content 1280px wide (76px side margin at 1440), drawing frame 1152px, cards 1088px, questions 768px.
  Phone side margin 16px, frame 36px.
- Above a section 112px (80px on phones). Framed heading: 40px top and bottom. Step: 36px top, 28px sides.
- Gaps: 16px between cards, 8px between question rows, 24px inside cards.
- Lines are 1px ink. Frame lines are 1px dashed and run the full width. No shadows, except one: the ApplyStraight card.
- Corners: 3px buttons and rows, 4px chips, fields and tags, 0 on cards and panels.

### Parts

- **Header**: 78px, links centred, dark 40px button (44px on touch screens).
- **Button**: 54px (62px in the closing band), 18/28 weight 600, 24px side padding, lime with an ink border. The second
  kind has no fill and the same border.
- **Content**: the words, lists, plans and section texts are Durga's and stay as they are. A new design changes the look only. Check with `node scripts/check-homepage-text.mjs`.
- **Hero**: live count, two-line title, lead, one lime button, two notes with white Phosphor outline icons (`.hero-notes`) and clearly different symbols: a card struck through, and a clock with a turn-back arrow. No job list under it (Durga, 26 Dec 2026). Under it the review strip (`.reviews`, only with real reviews), then problem and fix.
- **Problem and fix**: two cards side by side on plain white (`.compare`, `.sides`): "Other job sites" quiet grey with red crosses, ApplyStraight with a lime head, a green edge and green checks. The icons are Phosphor outline icons. Red and green icons are for this section only (Durga, 26 Dec 2026). The rows line up, so keep the same number of points in the same order. Never name another site there.
- **Frame**: dashed lines. Nothing sits on the lines (Durga, 23 December 2026).
- **One main button** (Durga): "Find jobs" is the homepage's call to action and opens the quiz at `/onboarding/role`; the hero button says "Start 7 days free trial" and opens the same quiz.
- **Steps**: three in one row from 901px, stacked below that. Small `(1)` tag above the title, then text and a link. No picture. This differs from the reference (stacked, with pictures) because Durga asked for it.
- **Hero headline**: white text, no background highlights: a hand-drawn lime circle around "fresh jobs." (`mark.ring`) and a yellow arrow line under "Apply straight" (`mark.arrow`, `--sun` `#FFD35C`, used only there). Normal case, up to 64px, the only heading not in capitals. The intro is 18px and one line.
- **Hero background**: dark green with thin stepped lines at the sides only, never behind text (`public/lines.svg`, drawn by `scripts/make-home-lines.mjs`).
- **Text length**: an intro under a heading, a card, a step and a rule are one line each on a computer (Durga, 24 Dec 2026). Detail belongs in the FAQ or an article.
- **No prices on the homepage** (Durga, 26 Dec 2026): they are only on `/pricing`.
- **Order** (Durga, 26 Dec 2026): hero, reviews (when there are any), problem and fix, how it works (three steps on dark green like the hero, `.how`, nothing under them), testimonials (only real ones, on white: three columns of cards at different heights, `.t-cols`; from 6 on they move slowly up and down, fade at the top and bottom, and stop on hover and focus; fewer, or with reduced motion, stand still; on narrow and touch screens one row to swipe; a plain person outline without a picture), questions, closing band. No job lists, field tags, "What you get", "Why direct" or "Our rules".
- **Questions**: white rows with a lime square, corner brackets around the list.
- **Closing band**: mint with a striped edge above and below.
- **Footer**: ink, one left edge. Popular searches in four columns, then brand line, Jobs, Company, Guides and Legal, then the name across the full width. The app's `CustomerFooter` is the same.

### States and motion

Hover, `:focus-visible` (2px leaf, lime on dark), `:active` and `:disabled` on every control. 150ms ease-out on
colour only. Nothing moves on its own. Touch targets are 44px.

### Words

ApplyStraight's own copy, in the first person, with real jobs filled in by the server. No invented numbers,
logos or quotes: where the reference shows customer quotes, this shows Durga's own reason for building the site.

## v11 (replaced the same day, never live): the jobs column

For every page a visitor sees before signing in: the homepage, `/jobs` and the role pages, a job's own
page, About, How it works, Blog, guides, comparisons, pricing and the policies. Also the quiz, sign-up
and the plan screen. The signed-in app, admin, sign-in and `/explore` keep the app's own look (`src/theme.css`).

**Who and what feeling.** People who are tired of job sites. They should leave thinking "this is plain,
current, and nobody is selling me anything."

**Concept: the jobs column of a newspaper.** Ruled lines, a strong serif, the date a job was found, and
real jobs as the picture. No icons in tiles, no mock app windows, no decoration.

**Taken from:** newspaper classifieds (hairline rules, dense but readable rows), printed timetables
(time in its own column, numbers lined up), annual reports (heading in a narrow left column, text right).

### Palette

| Name | Value | Used for | Contrast on paper |
| --- | --- | --- | --- |
| Paper | `#FAF9F6` | page | |
| Sand | `#F1EEE6` | one tinted section, hover, table heads | |
| Ink | `#141413` | headings, dark band | 17.5 |
| Body | `#44423C` | paragraphs | 9.5 |
| Muted | `#66635A` | times, labels (5.2 on sand) | 5.7 |
| Rule | `#DEDACF` / `#141413` | 1px lines; ink for the top line of a list | |
| Blue | `#2347E8`, hover `#1B37C4` | the one accent: main button, links, focus ring, logo | 6.2 |

Blue stays because the logo and the app behind sign-in use it. It is never a background for a section.

### Type

- Headings: **Zodiak** 700 and 400 (Fontshare), tracking -0.02em to -0.035em, line height 1.02 to 1.2.
- Everything else: **Satoshi** (Fontshare), 16px or larger for text, 1.6 line height, 14px or 15px only for
  times and labels. Paragraphs stop at 64ch.
- Numbers in lists use tabular figures.

### Layout

12 columns, 1200px, 24px gutters. 96 to 128px between sections on desktop, 72px on phones. One radius: 4px.
No shadows. Homepage order, and each section has its own shape:

1. Headline (7 columns) beside the newest real jobs (5 columns). **This list is the signature.**
2. Roles as a ruled index, four columns.
3. The problem as a short text, then a plain two-column table against the big job sites.
4. How it works: the one dark band, three wide rows with large numerals.
5. Three kinds of search: one wide list and two narrow ones, all with real jobs.
6. A note from Durga with the three rules of the site.
7. Prices: a narrow Free column and a wide Premium column in one ruled frame.
8. Questions: heading left, answers right.
9. One closing line and a button.

Other pages: heading left and text right, with a rule on top of each section. Role pages put the facts in a
side column next to the job list.

### States and motion

Hover, `:focus-visible` (2px blue outline), `:active` (1px down) and `:disabled` on every control. 180ms
ease-out on colour and 1px moves only. Nothing fades in on scroll and nothing loops. Touch targets are 44px.

### Voice

Durga, as "I". Say what it does first. Short sentences, everyday words. No dashes, no hype words, no invented
numbers, customers or quotes. Never say the site applies for anyone. The three policies keep "we", as written.

---

# Older versions, kept for reference
## v10 (13 Dec 2026, replaced): blue, following the founder's reference

The founder asked for a full site that converts, in blue, laid out like the reference site they sent:
light grey background, white rounded cards, royal-blue actions, and a centred hero with an italic
serif second line. The competitor sites they shared were reviewed for content. Both make the same
promise: jobs from careers pages, apply direct, no middlemen.

- **Tokens:** Inter plus Instrument Serif (italic, second line of headings), from Google Fonts.
  Blue `#2347E8`, hover `#1B37C4`, soft `#EEF2FF`. Green is used only for "Open" badges.
  Radii are 8, 12, 20 and 28. The app theme (`src/theme.css` primary, accent and ring) and the auth
  emails (`server/auth-email.ts`) switched to the same blue.
- **Type:** paragraphs are 20% smaller than first built (founder request, 13 Dec), never below 13 px.
- **Page:**
  1. hero ("Get fresh jobs. Apply straight to the company.") with live job count, two CTAs and four icon points (Free to look, No card needed, Newest jobs first, No middleman)
  2. a browser-framed copy of the real `/explore` guest board (same header, "Find a job", Remote only / Filters bar, count and sort, and guest job cards with a lock icon, blurred "Hidden company", meta line and blue Apply), filled with live jobs from `/api/jobs/recent` and using the same fields as `JobCard.tsx`. Titles that name a company are skipped.
  3. fields strip
  4. the problem (3 cards)
  5. "What you get" bento (5 cards: one wide, four single, so the 3- and 2-column grids have no empty cell; card text uses the full card width)
  6. dark "How it works" with 3 step cards
  7. "For your search" tabs (changing jobs / first job / remote only)
  7b. browse by role (20 links with live counts, filled by `server/customer/seo-pages.ts` between the `<!--seo:…-->` marks)
  8. big job sites vs ApplyStraight
  9. three rules
  10. pricing (two cards: Free $0 and Premium $14.99 a month, with the weekly plan in the small line; full details on /pricing)
  11. FAQ (7) with side card; the FAQPage data in the head must equal the visible answers (tested)
  12. blue final CTA
  13. footer with Popular searches, the same as `server/customer/seo-html.ts`
- **Honesty rules kept from v8:** the reference's star rating, avatars, logo wall, customer quotes and
  "4,000+ teams" numbers were **not** copied, because we have no real ones. "Three rules we don't
  break" takes the place of testimonials. Every claim on the page matches what the product does.
- **Copy:** Durga's voice. Plain words, an offline analogy (the notice board nobody clears), no
  SaaS clichés, never claims auto-apply, and no company names.

## v8 (13 Dec 2026, replaced): the departures board

Founder feedback on v7: "looks very vibe coded." The pro-web-design-direction checklist flagged the
same things: fake social proof (stock avatars and ★★★★★ "Loved by job seekers"), floating cards
with green status dots, numbered nodes on a dashed path, a ✓/✕ comparison in glowing cells, a
full-width green CTA block, Satoshi 900 everywhere, and every section built the same way.

1. **Audience and feeling.** Tired job seekers who no longer trust job sites. They should leave
   thinking "this is real, and it's current." Calm and factual, with no hype.
2. **Concept: a departures board.** Status is the content. The page shows real jobs as they're
   found, with a timestamp, and nothing it can't back up.
3. **References.** Split-flap station boards (dense rows, mono type, time first); FT / Monocle
   (warm paper, hairline rules, numbers as facts); Swiss timetable posters (hard grid, no decoration).
4. **Tokens.**
   - Type: Satoshi 500/700 for text and headlines (no 900), and JetBrains Mono for data, labels and
     numbers. Scale is 1.25: 12 · 14 · 16 · 18 · 22 · 28 · 35 · 44 · 55 · 69.
   - Color: warm paper `#F2F0E9`, ink `#16150F`, one accent green `#1A7A47`, used only for the main
     buttons and the "Open" status. Clay is gone, because the page no longer shows fake closings.
   - Spacing: 8px scale. Layout: 12 columns, 1200px max.
   - Radius: 4px everywhere. No pills, no shadows.
5. **Signature: the live board.** A full-width ink panel under the hero lists the newest jobs from
   `/api/jobs/recent`: when each was found, the role, the field, the place, and "Open". The live
   total sits in the header. It re-checks every 60 seconds and slides in only jobs that are truly
   new; it never invents or replays rows. The board has a pause button, stays still under
   reduced motion, and ships 8 sample rows in the HTML (without times) in case the API is down.
   It never shows company names, to match the copy rule and the signed-out product.

**Page:** hero (headline across 8 columns, with the lede and CTA offset right) → live board
(ink, full width) → how it works (3 text columns with mono numbers and hairline rules, no cards) →
free account (sand band, product screen and two perks) → comparison (typographic table: words, no
icons) → FAQ (4) → closing line with a button → footer.

**Removed:** the fake avatars and stars, the auto-scrolling card slider with staged "Closed" cards,
the dashed path with number nodes, the check/cross icons, the green CTA block, scroll-reveal
animations, the "8,800+ companies" claim (it had no source; the page shows the live job total
instead), the placeholder privacy FAQ, and the "Sample homepage" footer note.

---

## v6: five beats, each said once

Founder feedback on v5: too much text and the same message repeated across sections. The visitor
needs three answers: *what is this* (hero), *why is it better* (comparison), and *what do I get for
signing up* (account). Each one is said once.

1. **Hero:** the promise, one CTA, one proof line, plus the closing-card slider.
2. ~~Start with your field~~ (removed: every CTA now goes to `/login?next=%2Fexplore`. Signed-in users land on the job list. New users go through profile setup first, then reach the jobs.)
3. **Other job sites vs. ApplyStraight:** 4 rows, nothing else.
4. **Free account:** the sign-up hook, which is matches from preferences and saved jobs that get marked
   closed. A product screen shows both. Both features exist in the product (PROJECT_KNOWLEDGE/01).
   There is no paid plan yet, so the page doesn't mention pricing.
5. **FAQ (4) + final CTA.**

Removed from v5 because each one repeated the hero or comparison: the status strip, the proof
sentence, the problem timeline, the 3 how-it-works steps, the "what changes for you" photo, the
"what's the catch" list, and the sample pull-quote. Page height went from 8,949px to 3,900px at 1440px.

The tokens, signature and accessibility rules below are unchanged.

---

# v5 notes (audit + proposal), kept for reference

This replaces the v4 "honest list" brief. It keeps every decision the founder has made since
(cards in a hero slider, more color, the problem → how → compare story, conversion focus) and
fixes what the pro-web-design-direction checklist flags.

## 1. Audience and the one feeling

**Who:** people who are tired of job hunting. They've tailored a resume, applied, and heard
nothing back, often because the role had already closed. They're skeptical of every job site.

**The one feeling:** *relief — "this one is honest, and it's on my side."* Calm, warm, sure of
itself. Not hype, not "modern."

## 2. Concept

**Proof, not promises.** Every visual should *show* the one truth we sell: closed jobs leave,
open jobs stay, and we checked today. If a section only claims it, it gets a visual that proves it.

## 3. References (outside SaaS)

1. **Monocle / FT Weekend** — warm paper, confident headlines, hairline rules, numbers treated as facts.
2. **Transit departure boards** — status is the content: a row changes state in front of you.
3. **Good food packaging (e.g. Oatly's plain-talk boxes)** — friendly blunt copy, flat color blocks, zero gloss.

## 4. Tokens (proposed: tighter than today)

| Token | Today (measured) | Proposed |
|---|---|---|
| Type | Satoshi only ✓ · **16 font sizes** (11–20px + ad-hoc clamps) | Satoshi only · 1.25 scale: 12 · 14 · 16 · **18 body** · 22 · 28 · 35 · 44 · 55 · 69 · 86 |
| Radius | **12 values** (2, 4, 5, 8, 9, 10, 12, 14, 16, 20, 24, 999) | **8px everywhere**; full pill only for status chips (Open / Closed) |
| Spacing | Section padding 68 / 70 / 96 / 100 / 110 / 120 | 8px scale: 8 · 16 · 24 · 32 · 48 · 64 · 96 · 128. Sections: 128 desktop / 64 mobile |
| Neutrals | Paper `#F2F0E9`, five section tints | Keep paper + tints, but tints act as **neutrals** (backgrounds only) |
| Accent | Green + clay + sky + sand used as text, numbers and badges | **One accent: green `#1A7A47`** (actions, Open). **Clay only means "closed / dead"**. Sky and sand never used for text |
| Grid | 1200px max, ad-hoc column ratios | 12 columns, 1200px max, 24px gutters |

## 5. Signature element

**The closing card.** The hero slider keeps its motion (desktop: bottom → top, mobile: left → right),
but every ~6 seconds one card visibly flips **Open → Closed** (clay chip, title struck), fades out,
and the list closes the gap. The card footers say **"Checked today"** instead of "2d ago".
That way the hero *proves* the headline within 3 seconds, which nothing on the page does today.

## 6. Audit: what the checklist flags today

**Accessibility (measured contrast, WCAG AA needs 4.5:1 for small text)**
- Muted text `#8C887C` on paper: **3.11:1** ✗ (fine print, "2d ago", labels). On white cards: 3.54:1 ✗
- Sand number `#B0862A` on sand tint: **2.74:1** ✗
- Clay `#B16440` on clay tint: 3.82:1 ✗ for the small "Later" label (passes for the big headline)
- Proof-band text `#5d7a66` on green tint: 3.99:1 (passes only because it's large)
- Two always-moving elements (hero slider, role ticker) with no pause control and the reduced-motion setting ignored. This fails WCAG 2.2.2 (pause, stop, hide).

**AI-template tells still on the page**
- Green dots everywhere: status line, trust ticks, chip, card pills, ticker, stamp, photo badge.
- Uppercase green eyebrow label on 5 sections (THE PROBLEM, HOW…HELPS, THE DIFFERENCE…), one per section.
- Three identical testimonial cards with ★★★★★ and stock avatars read as fake social proof (and they're sample).
- Stock "business people high-five" photo: the most recognizable stock cliché on the page.
- Icons in rounded squares (card avatars) plus four colored number badges in "What's the catch?".
- Frosted-glass nav (backdrop blur).
- A second decorative auto-motion (role ticker) competing with the hero slider.

**Craft**
- Hero headline breaks into 3 lines on desktop ("Only jobs / that are / actually open."). It should be 2.
- Straight quotes and apostrophes (`"30+ days ago"`, `You're`) instead of curly ones ( “ ” ’ ).
- The hero cards say "2d ago" (posting age), which is the wrong fact. Our promise is *checked* today.

## 7. Proposed changes (in priority order)

1. **Signature:** the closing card in the hero slider + "Checked today" footers.
2. **Accessibility:** darken muted to `#6B675C`; drop the sand/sky inks; add a small pause button on the slider and honor reduced motion.
3. **One accent:** green for action/Open, clay only for closed; section tints stay as backgrounds.
4. **Remove tells:** dots only on Open status; replace uppercase eyebrows with numbered chapter markers (`01 — The problem`); solid nav; plain bold list in "What's the catch?".
5. **Social proof:** replace 3 star cards with **one large pull-quote** (hidden until a real one exists). No stars.
6. **Imagery:** replace the high-five photo with a candid evening-at-the-laptop photo or a real product screen.
7. **Ticker → static "Browse by field" links** (still conversion entry points, no second motion).
8. **Tokens pass:** 8px radius, 1.25 type scale, 8px spacing; 2-line hero headline; curly quotes.

## 8. What stays (founder decisions)

Satoshi · light warm paper · section color tints · hero card slider (directions as set) ·
one clear CTA in the hero (no search box) · problem timeline · 3-step "how it helps" ·
dark comparison table · "What's the catch?" · FAQ · green CTA block · mobile sticky CTA ·
no company names · no jargon · never claim auto-apply.

## v7 · How it works (12 Dec 2026)

**Page order:** hero (paper) → How it works (black) → free account (sand) → comparison (black) → FAQ (paper), so light and dark alternate. The nav has two links: How it works, and Why it's different.

**How it works** (`#how`) shows three steps from the job seeker's side only, with nothing about how jobs are collected:
1. Pick what you're after.
2. See open jobs that fit.
3. Apply on the company's site.

**Desktop layout**
- Left: a huge "How it / works" headline (sticky), one line of copy, and the CTA "Start with step one".
- Right: three dark step cards that zig-zag (step 2 is indented 120px). They are joined by one dashed green path through filled green number nodes; the straight and curved parts use the same 5px dash and 7px gap, and the path does not move.
- Each card holds a small real-UI picture: preference chips, open job rows, and the Apply button.

**Phone layout:** the steps stack, and the path becomes a straight dashed line down the left.
