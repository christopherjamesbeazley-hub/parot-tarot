# Tarot Experience

An interactive 78-card tarot reading site for reflection, plus **Deck Studio**: a separate page where a customer uploads their own card designs and gets a finished, deployable deck.

No framework and no build step. Plain HTML, CSS and JavaScript modules, with one optional Netlify Function for AI reflections.

## Pages

| Page | What it does |
|---|---|
| `index.html`, Reading Room | Entrance, four reading modes (Single Card, Past–Present–Future, Crossroads, Celtic Cross), shuffle, fan, draw, 3D flip, interpretation with Mirror/Window perspectives, connections, optional AI reflection, journal |
| `studio.html`, Deck Studio | Upload artwork, automatic matching and adjustment, review, then use it in the Reading Room or export it as code |

## Deck Studio: how the automatic adjustment works

1. **Upload** individual images, a whole folder, or drag and drop. A card back can be added separately or is recognised from its name (`back`, `card-back`, …).
2. **Match**: each filename is matched to a card:
   - names: `the-fool.png`, `QueenOfCups.jpg`, `wheel_of_fortune.webp`, `Ace of Wands.png`
   - numbers: `major_05`, `m05`, `trump xiv`, `w03`, `swords-07`, `Pentacles10`
   - folders: `Cups/03.png`, `Major Arcana/13.png`
   - plain sequences: `00.png … 77.png` or `IMG_0001.jpg … IMG_0078.jpg` (standard order: Majors, Wands, Cups, Swords, Pentacles)
   - Alternative suit names (rods, coins, disks, chalices, blades…) are understood.
   - Anything unreadable is placed by file order *only* if it exactly fills the gaps, and is flagged for checking. Otherwise it waits in a tray where the customer picks the card.
3. **Adjust**, in the browser:
   - trims white scan margins and transparent edges (dark or coloured borders are treated as design and kept);
   - turns sideways images upright;
   - detects the deck's proportions from the median of all uploads (or use a preset: tarot, bridge, poker, custom);
   - crops or letterboxes every card to that one proportion, re-encoded as WebP (PNG fallback);
   - detects an accent colour and back tint from the artwork for the interface.
4. **Review**: every card is shown with a coloured dot saying how it was matched. Select any card to swap its image, rotate it or upload a replacement.
5. **Publish**:
   - **Use in Reading Room** saves the deck in the browser (IndexedDB) and the Reading Room switches to it immediately.
   - **Download deck package** produces `data/deck.json`, `css/deck-theme.css`, `assets/cards/custom/*` and install notes.
   - **Download complete site** produces this whole project with the deck built in, ready to deploy.

Images never leave the browser unless the exported files are deployed. Cards without an upload use the built-in engraved artwork.

## Run locally

```bash
npm start          # serves the site at http://localhost:8080
npm test           # unit tests (catalogue, randomness, matcher, zip, exporter, AI endpoint)
```

Open via a server, not `file://`, because the site loads JSON and ES modules.

## Deploy to Netlify

Connect the folder or repository, or drag the folder into Netlify. `netlify.toml` sets the publish directory, the functions folder and security headers. No build is required (the build command only refreshes `site-manifest.json`).

### Optional AI reflection

Set environment variables in Netlify:

| Variable | Default | Notes |
|---|---|---|
| `AI_API_KEY` | none | Required to enable. Without it the endpoint returns 503 and the site shows the traditional reading only. |
| `AI_PROVIDER` | `anthropic` | `anthropic`, `openai`, or any OpenAI-compatible API |
| `AI_MODEL` | `claude-sonnet-5-5` for Anthropic | Required for other providers |
| `AI_BASE_URL` | `https://api.openai.com/v1` | For OpenAI-compatible providers |
| `AI_TIMEOUT_MS` | `25000` | |
| `AI_RATE_LIMIT` | `8` | Requests per client per 10 minutes (best effort, per function instance) |

The function validates the reading (known spread, real cards, no duplicates, correct positions), sends only the cards and the optional question, validates the model's JSON, and re-applies the true card names so the model cannot alter the draw. The key never reaches the browser.

## Structure

```
index.html, studio.html
css/       variables, layout, cards, studio, deck-theme (generated per deck)
js/        app.js (reading room), studio.js (Deck Studio)
           deck.js (catalogue + active deck), deck-store.js (IndexedDB)
           matcher.js (filename → card), image-tools.js (trim/rotate/fit/colour)
           exporter.js + zip.js (code and zip export), card-art.js (default artwork)
           random.js (crypto shuffle), animations.js, interpretation.js, journal.js
data/      cards.json (78 cards), spreads.json, deck.json (active packaged deck)
netlify/functions/interpret.js
scripts/build-manifest.mjs   list of files included in "Download complete site"
tests/     node:test suites
```

After adding or removing site files run `npm run manifest` (`npm test` fails if you forget).

## Integrity of readings

The full deck order and every reversal are fixed with `crypto.getRandomValues` (rejection sampling plus Fisher–Yates) before any animation runs. Picking any position in the fan is therefore uniform, cards cannot repeat, and the question never influences the draw. Reversals can be switched off.

## Content notes

Meanings follow the modern Rider–Waite–Smith tradition and are labelled as modern interpretations. Historical notes are limited to well-documented points: 15th-century Italian origins as a card game, divinatory use documented from the late 18th century, the 1909 Smith–Waite deck, and the Strength/Justice numbering swap. Readings are framed as prompts for reflection, not predictions.
