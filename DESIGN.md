# Relay design system

One system for every screen. Rules of craft: Hallmark's Floor and Impeccable's craft floor. The tokens live in `app/tokens.css`, base rules in `app/base.css`, components in `app/globals.css`. Read `app/globals.css` and `app/page.tsx` before changing a page: they are the reference.

## The idea

Light, tight and product-first, in the spirit of Cal.com, Notion, Linear and Ramp. A white page, near-black type with tight tracking, soft grey trays that hold the product, and small working widgets instead of descriptions. No shadows, no gradients.

Colour carries meaning and nothing else:

| Colour | Means | Classes |
| --- | --- | --- |
| Near-black | The main action on a screen | `.btn.primary` (same as `.btn.dark`) |
| Amber | The answer, and the person's side: highlights, the answer chip, step markers | `.person`, `.chip.person`, `--color-accent-soft` surfaces |
| Cool blue | What Relay measured or wrote: results, receipts, ids, hashes, limits | `.instrument`, `.chip.cool`, `.icon.cool` |
| Green / red | Released / refused, yes / no. Status only | `.chip.ok`, `.chip.bad`, `.icon.ok`, `.icon.bad`, `.notice.ok`, `.notice.bad` |

Never swap these. Never add another accent colour. One exception: the changing word in the home headline cycles through amber, blue, green and violet (`--color-violet`), purely as decoration. Where several equal items sit side by side (the demo tiles), each may take one of amber, blue, green, violet or rose (`--color-rose`) so no single colour dominates.

The default is light everywhere. `.paper` is kept for older markup and equals the default. `.graphite` is an optional dark variant for a container that should stand apart.

Show, don't tell: wherever a section explains something the product does, put a small working widget there (a switch, a meter, a draggable line, a looping exchange). Motion uses transform, opacity and colour only, and every effect has a still fallback.

## Type

- Host Grotesk 400 and 500 only. Headings 500, sentence case. Never bold 700, never italics for emphasis.
- Atkinson Hyperlegible Mono (`.measured`, `code`, `pre`, `.reading`) only for what the system wrote: JSON, ids, hashes, operation names, numbers with units. Never on a label, heading or button.
- Labels, table heads and captions use `.label`: body face, a step smaller, sentence case. Never uppercase, never letter-spaced.

## Hard rules

1. No eyebrow or kicker above a heading. The heading speaks alone.
2. No uppercase tracked labels, no middle-dot-joined strings, no arrows glued to link text, no decorative dots.
3. No grids of same-size cards. Use `.ruled` rows, a table, or `.panels` (one surface with 1px seams, one panel may be `.deep`).
4. No panel inside a panel. Inside a panel use `.well` or a seam.
5. No coloured side-stripe borders, no shadows, no gradients, no emoji or text glyphs as icons (use `<Icon name=... />` from `app/components/Icon.tsx`; add a path there if one is missing).
6. Every colour, font and space goes through a token (`var(--color-*)`, `var(--space-*)`, `var(--text-*)`). No hex values, no literal font names in pages. Inline `style` only for one-off layout (a margin, a grid span) using tokens.
7. Never `transition: all`; animate only transform, opacity and colour. Honour reduced motion.
8. Every control has hover, focus-visible, disabled and busy states (the classes already do). Minimum hit area 44px (34px for `.btn.small`).
9. Nothing invented: no fake numbers, quotes or logos. Example values are labelled as examples.
10. Keep every word of consent text, terms and limits. Keep all wiring: handlers, ids, names, hrefs, form actions, aria attributes, data flow.

## Vocabulary

- Layout: `.shell` (+ `.narrow`), `.page`, `.page-head`, `.section` (+ `.tight`), `.section-head` (+ `.split`), `.stack` (+ `.s .l .xl`), `.row` (+ `.between .top`), `.cols` (+ `.c2 .c3 .aside .lead`), `.band`.
- Type: `h1 h2 h3 h4`, `.lede`, `.muted`, `.small`, `.label`, `.measured`, `.reading`, `.person`, `.instrument`.
- Surfaces: `.panel` (+ `.flush .deep`), `.panel-head`, `.panel-body`, `.panels` (+ `.c2 .c3 .c4`, children `.wide .deep`), `.well`.
- Lists: `.ruled` (+ `.split`, `.three`), `a.rowlink`, `.kv`, `.trail` (li `.on`), `.marks` (li with an `<Icon>` first).
- Data: `.table-wrap > table`, `pre`, `code`.
- Controls: `.btn` (+ `.primary .danger .quiet .small .block`), `.chip` (+ `.person .cool .ok .bad`), `.chips`, `.picker` (children with `aria-pressed` or `aria-current`), `.field`, `.choice`, `.form`, inputs.
- Messages: `.notice` (+ `.ok .bad .person`, optional `<Icon>` first child), `.err`, `.okmsg`, `.spin`, `details.fold`.
- The record: `.record`, `.record-ask`, `.record-sides` (child `.stayed`), `.record-foot`. Shows one operation: asked, crossed, stayed, who allowed it.
- Chrome: `<Site>`, `<TopBar>`, `<Footer>` from `app/components/Site.tsx`.

Page-specific styles go in a CSS file next to the page, built only from tokens.

## Voice

Relay is not only for developers. Public pages speak to three readers in this order: the person whose data it is, the business that needs answers, then the developer.

- Plain words first: "question" and "answer", not "operation" and "result"; "limit" not "budget in bits"; "approval window" not "consent widget".
- Developer terms (contract, bits, MCP, API, grant) appear only in developer areas: the developer section of the home page, docs, contracts, console.
- Show the product doing its job (the hero scene, real screenshots) before explaining it.

## The two-sided test

Relay sits between a person and a business, so every use case, demo and example must make sense for both. Before adding one, check all four:

1. **The data is sensitive.** Money, health, identity, legal status, private records. If the person would happily type it into a form, it does not need Relay.
2. **The person shares less than today.** Name what they hand over now (payslips, a calendar, an ID photo) and what the business gets with Relay. If that is not clearly less, drop it.
3. **It is no harder for the person.** Connecting a source must not be more work than what they do today.
4. **The business needs the answer.** It fits how the business already earns money, and not holding the raw data is a real benefit (liability, regulation, more people finishing the sign-up).

Show the test in the example itself: "Today: …" next to "With Relay: …".

## Brevity

Nobody reads long text. Every public surface (site, approval window, receipts, console, docs) follows these limits:

- A heading is at most 6 words. A sub-line under it is one sentence of at most 14 words, or nothing.
- A list item or a tile is at most 8 words. At most 3 items in a list.
- A paragraph is at most 2 short sentences. If it needs more, cut it or move the rest behind a fold (`details`) or a link.
- Say each thing once on a page. No intro that repeats the heading, no closing that repeats the intro.
- Prefer a number, an example or a small widget over a sentence.
- Honest limits stay, in one short line each ("Not built yet: live bank connections.").
- Reference pages (docs, contracts) keep every fact a developer needs, as tables, code and one-line notes instead of prose.



- Landing: persuade. One idea per screen, set big.
- Docs, contracts, trust: read. Measure 65 to 75 characters, clear heading steps, sticky contents list on wide screens.
- Console, consent window, receipts, demos: operate. Dense, scannable, familiar patterns, one primary action per screen.
