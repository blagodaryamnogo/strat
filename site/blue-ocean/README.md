# Blue Ocean Attribute Extractor

A reusable tool that builds a Blue Ocean **Strategy Canvas** from what customers actually write, not from attributes the analyst assumed. It runs entirely in the browser (static HTML + JavaScript, no server), so it can be hosted anywhere: GitHub Pages, Netlify, Vercel, a Claude artifact, or opened from a local web server.

Loaded example: **Silk Road Salts** (new entrant, flavored finishing-salt blends) against Maldon, Jacobsen Salt Co., Falksalt and SaltWorks, from 1,000 Amazon reviews.

## What it outputs (on the page, and in the PDF from **Download PDF report**)
- **Attributes:** 7+ attributes extracted from the reviews, each with the customer words that define it, how often they appear, per-brand counts, and quotes.
- **Score table:** scores with the method explained (formula, worked example, 80% intervals).
- **Strategy Canvas:** the chart itself, with the company's target curve.
- **Openings:** commoditized attributes (ties) and gaps, each re-tested under 9 threshold settings.
- **Recommendation:** an Eliminate–Reduce–Raise–Create grid with stated rules, analyst overrides and an analyst's note.
- **Validation and limitations:** generated from the project's own data.

## Method in one paragraph
- **Clause splitting.** Reviews are split into clauses, so "love the flavor but the jar broke" is scored as two separate opinions.
- **Candidate attributes.** These are the noun phrases customers use most (Hu & Liu, 2004).
- **Grouping.** Candidates are grouped into attributes (Claude suggests a grouping, or the analyst starts from the top terms and merges them). Each attribute is then locked as a keyword list, so every count can be reproduced.
- **Sentiment.** Each mention gets clause-level VADER sentiment (Hutto & Gilbert, 2014). `js/vader.js` matches the Python reference to 4 decimals. Domain words borrow their values from existing VADER words.
- **Score.** Score = 1 + 4 × (P + 1)/(P + N + 2), where P and N are the positive and negative reviews about that attribute.
- **Ties:** at least 3 well-evidenced brands within 0.5 points of each other.
- **Gaps:** even the best brand scores below the industry bar (the median of all well-evidenced scores), and the attribute is raised by at least the median share of reviewers.

## Reuse it for another industry
1. **Start.** Click **New project**. Enter the company, industry and 4–5 competitors (or use "Suggest with Claude" when the page runs inside claude.ai).
2. **Add reviews.** Smart paste a review page, paste reviews separated by blank lines, or upload a CSV with the columns `brand, source, rating, date, title, text, product`. Every batch must include its sampling rule.
3. **Pick a word pack.** Under Validation, choose the domain word pack (general, food & drink, software & apps, services). "Suggest from my reviews" proposes more words.
4. **Build attributes.** **Mine candidate terms**, then **Start from top terms** and merge, or let Claude suggest a grouping.
5. **Save.** Read the canvas, then click **Download PDF report**. **Save project** writes a JSON file you can reopen with **Open project**.

To change the analysis that loads by default, replace `data/project.json` with a saved project file.

## Reproducible data pull (consumer products)
`tools/amazon_reviews_extract.py` streams any category of the Amazon Reviews 2023 research dataset (McAuley Lab, UC San Diego). It selects products by title only, before reading any review, keeps the most recent N reviews per brand, and writes the CSV above.

```bash
python3 tools/amazon_reviews_extract.py tools/example_config.json   # reproduces the Silk Road sample exactly
```

## Files
| File | What it does |
|---|---|
| `index.html` | Page layout and styles |
| `js/engine.js` | All analysis: mining, scoring, ties/gaps, ERRC, validation, limitations (pure functions) |
| `js/vader.js`, `js/vader-data.js` | VADER port and lexicon (MIT) |
| `js/chart.js` | Canvas layout shared by the page (SVG) and the PDF |
| `js/report.js` | PDF report (jsPDF + AutoTable, loaded from jsDelivr on demand) |
| `js/app.js` | Page logic, data intake, project save/load |
| `data/project.json` | The analysis that loads by default |
| `tools/` | Data-pull script (`.py`, and a `.txt` copy the page displays) and the example config |

Buttons marked "with Claude" work only when the page runs inside claude.ai. Every required output works without them.
