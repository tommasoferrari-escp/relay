# Brand notes

Open `relay-assets.html` for a board of every asset. Site changes are listed below; only the ones marked applied are live.

## What is here

| File | What it is |
| --- | --- |
| `relay-brand-guide.html` | The guide, 15 sheets, self-contained (fonts inlined). Open in a browser. |
| `relay-brand-guide.pdf` | The same, 15 pages at 1440 by 900. |
| `logo/` | Mark, small mark, wordmark, lockup (each dark-on-light and light-on-dark), app icon (rounded and full-bleed), `favicon.svg`, PNGs at 512, 180 and 32. |
| `og-image.png` | 1200 by 630 social card. |
| `tokens.json` | Colours (oklch and hex, light and dark), type, radii, spacing, motion. Read from `app/tokens.css`. |
| `relay-assets.html` | Overview board of every asset (`relay-assets-overview.png` is a picture of it). |
| `logo/png/` | Transparent PNGs of every logo. Also new in `logo/`: stacked lockup and one-colour (black, white) versions. |
| `social/` | LinkedIn covers (personal, company), logo, three posts; X header; GitHub social preview; video-call background. |
| `stickers/` | Ten die-cut stickers with a white border, each a 600 dpi PNG and a vector PDF at real size. |
| `mockups/` | Four pictures of the items in use (shirts and tote, desk items, stickers on a laptop, event stand). Illustrations, not print files. |
| `print/` | Business card, T-shirt (chest, back), tote bag, mug wrap, A5 notebook cover, roll-up banner. PDF and large PNG. |
| `ads/` | Five ad ideas as A3 poster (PDF), 4:5, square and 9:16; two as a 2:1 billboard. |
| `src/` | Build scripts. `brandlib.py` holds the name and tagline. |

## Decisions to confirm

1. **The amber.** `oklch(80% 0.15 80)` = `#F0B135`, used unchanged on light and dark. This is the site's current value; the logo ignores the slightly lighter amber of the `.graphite` variant so there is one brand amber.
2. **The tagline.** "Answers, not access." sits next to the logo. "Share the answer, not your …" stays the headline.
3. **The refined mark.** Same three shapes. Changes against `Mark` in `Icon.tsx`: centred on the 20 grid (everything moved 0.25 to 0.5 right), dot radius 2.5 instead of 2.25, corner radius 2.25 instead of 2. Plus a heavier variant for 16 to 24 px.
4. **A dark app icon and favicon.** Ink square, paper mark. On white the amber dot has 1.9 : 1 contrast and nearly disappears at 16 px; on ink it has 10.2 : 1.
5. **The name.** Still open (trademark clashes). The mark does not contain a letter, so only the wordmark changes on a rename.

## Proposed changes to the live site

Applied on 11 Nov 2026 with the owner's go-ahead: 1, 2 (files only, `metadataBase` still open) and 3. Items 4 to 7 are not applied.

1. **Favicon and app icon.** Copy `logo/favicon.svg` to `app/icon.svg` and `logo/relay-app-icon-180.png` to `app/apple-icon.png`. Next.js picks both up without code. The site has no favicon today.
2. **Social card.** Copy `og-image.png` to `app/opengraph-image.png` (and `twitter-image.png`), and add `metadataBase` to `app/layout.tsx` once the public URL is known. Without `metadataBase` the image URL is relative and link previews fail.
3. **Meta description.** Today: "An open-source boundary that lets apps and AI agents run approved operations on personal data and receive only the result." It breaks the site's own voice rule. Suggested: "Apps and AI assistants ask a question about your data. They get the answer, not the data. Free and open source."
4. **Page title.** "Relay: answers, not access" could match the tagline's casing: "Relay: Answers, not access."
5. **Use the refined mark.** Replace the three shapes in `Mark` (`app/components/Icon.tsx`) with the values from `src/brandlib.py` (`MARK`), and use `MARK_SMALL` where the mark is drawn below 24 px (nav 22 px, badges 14 to 18 px).
6. **Wordmark tracking.** The nav sets the name at -0.02em and the footer at -0.03em. Pick -0.02em for both, as in the logo files.
7. **Theme colour.** `themeColor` is `#ffffff`; fine. If a web app manifest is added later, use `#0F0D0B` as the icon background.

## Risks and things to know

- **Amber never carries text on white** (1.9 : 1). Use Amber text (`#7E4A02`, 7.3 : 1). The guide's pairing table lists every checked pair; all text pairs pass AA.
- **Hex values are approximations.** Six tokens sit slightly outside sRGB; their hex is the nearest in-gamut colour. oklch in `app/tokens.css` stays the source of truth.
- **The wordmark is outlined**, so the SVGs need no font. Kerning comes from Host Grotesk itself.
- **Fonts.** Host Grotesk and Atkinson Hyperlegible Mono are both under the SIL Open Font License. The two files in `src/fonts/` are the Latin subsets served by Google Fonts; other scripts are not covered.
- **Sample content.** Lea, Luma Tutoring and Northwind are the site's own demo data. No customers, numbers or quotes were invented. The business card and badge use placeholders.
- **Ads use sample data.** Rows and answers are the site's demo data, labelled "Example data". One row is new: "Kebab, 02:14, €7.50". No numbers, customers or claims were invented.
- **No web address on any asset.** The domain is not settled. Add it before printing or running ads.
- **Print files have no bleed or cut line.** PDFs are vector at trim size; a printer will ask for 2 to 3 mm bleed. T-shirt art is for dark fabric, the tote for light.
- **The ads are bolder than the site's voice** ("Your landlord knows about the kebab.", "Say no to your AI."). Confirm the tone before anything is posted.
- **Not done:** animated logo, email signature, slide template beyond the one in the guide.

## Rebuild or rename

Needs Python with `fonttools`, `brotli` and `uharfbuzz`, and the headless Chromium already cached by Playwright.

```
cd brand/src
python build_logos.py   # logos and tokens.json
python build.py         # the guide and the social card source
./render.sh             # PDF, og-image.png and PNG icons
python build_assets.py  # social, stickers, print, ads, logo PNGs and the board
```

To rename, change `NAME` (and `TAGLINE`) at the top of `src/brandlib.py` and run the three steps again. File names follow the new name; delete the old ones.
