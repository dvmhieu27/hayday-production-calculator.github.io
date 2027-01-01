# Hay Day Production Calculator

A web page that works out what each Hay Day production building should make, using the game's own data files.
Everything is calculated in the browser, from the files in `database/`. Nothing is typed in by hand.

## Tabs

| Tab | What it shows |
|---|---|
| **Recommend** | A plan in 2 phases with the same countdown (the time until you come back). In each phase every production building makes **one product** (nobody can change a queue while you are away), except the Feed Mill and the Smelter. **Main phase**: the phase that makes more ingredients for other buildings; **supplementary phase**: the other. Diagram or table. |
| **Per hour** | For each production building on its own, the product with the highest profit per hour, with the buildings and fields behind it. Diagram or table. |
| **Per run** | For each production building on its own, the product with the highest profit per run. Cards or table. |
| **Lookup table** | Exact lookup table, with sorting and filters. |

Every product, building and ingredient name links to the Hay Day wiki (Fandom), in the page's language when the wiki has that language edition and a page with that name (checked live from the wiki's API); otherwise to the English wiki.

The legend at the top of each tab states its exact formula.

## Recommend: the calculation (`js/calc.js`, `phases`)

The player comes back after T minutes (the countdown). A cycle has 2 phases of T each. P = T − 5 (5 minutes to get back into the game).

**One product per building and phase.** Nobody can change a queue while the player is away, so in each phase every production building (each copy, e.g. each of 2 Sugar Mills) makes one product. The Feed Mill(s) and the Smelter may queue several products.

**Queue slots and number of buildings** (set on the page, kept in the browser; default 9 slots per building and all buildings of the level):

- A building finishes at most as many products per phase as it has queue slots (finished products wait in the slots).
- Its queue may run past the bell by at most 1 product. A product up to T: the queue never empties before the player is back, so a building finishes at most T ÷ production time of them per phase. A product longer than T: only that 1 product is queued, and the building then waits for the player, so it finishes 1 every ceil(time ÷ P) phases.
- If the longest product a building can make × its slots is shorter than T, its queue runs out before the player comes back: the page warns under the countdown and suggests the Per run tab.

**Fields and animals:**

- Each field gives 1 harvest per phase; a crop longer than P keeps its field for ceil(time ÷ P) phases.
- Any number of animals may be fed (0 to all), by opportunity cost; an animal whose product takes longer than P gives it every ceil(time ÷ P) returns.
- Wheat and corn come from the newspaper (free, not limited) from the level the newspaper opens (read from `features.csv`: the feature whose level-up text is `TID_FEATURE_RSS_NEWSPAPER`, level 7 today). Below that level they are grown on fields and cost their price, in every tab except the lookup table (which always uses the real price).
- Fruit trees are not limited; the page shows the minimum number needed.

Ingredients are in stock from the start of phase 1 (the line is already running; nothing is made from the start of the line).

The mixed-integer programme (HiGHS, loaded from cdn.jsdelivr.net) works per cycle of 2 phases:

- **Limits:**
  - buildings, queue slots, fields and animals (counts from `exp_levels.csv` for the level);
  - one product per building and phase (an integer number of buildings per product);
  - for everything made in the line, made in the 2 phases ≥ used in the 2 phases (the rest is sold).
- **Step 1:** the highest profit per cycle = Σ runs × profit per run. Ingredients cost their max price.
- **Step 2:** keeping that profit, the buildings as busy as possible.

The phase that makes more ingredients for other buildings is the main phase. Runs can be fractional (average over many cycles).

Sources that make only one thing (fruit trees, animals, bee hives…) are left out of the diagram and the table, and their ingredients carry no source note; the minimum number of each fruit tree is noted next to the phase title. Shown for each phase, as a diagram (arrows from what makes an ingredient to what uses it; fields are shown like a building) or as a table (building, product, then the lookup table's other columns without the level). Table rows are grouped by chain: a product that is sold with everything the line makes for it, ingredients first; the chain that earns the most in the phase comes first. Under each phase title: the production buildings (or copies of them) that make nothing in that phase.

The page remembers the level in the browser; someone who never used it starts at the level that unlocks everything (the highest level in the game data's goods).

Fixed rules:

- Price = max price of a stack of 10 ÷ 10.
- Wheat and corn count 0 coins in the chain tabs from the level the newspaper opens (they come from the newspaper for free); below that level they count their full price.
- Diamonds, lobsters, ducks and vouchers count 0.

## Updating the page files

`index.html` loads `css/style.css` and `js/*.js` with `?v=…` at the end. When you change those files, change that value too: browsers and GitHub Pages then load the new files instead of old copies they kept.

## Game data (`database/`)

**Quickest way (Windows):** drag the Hay Day `.xapk` (or `.apk` / `.apks`) onto `tools/update_database.bat`. It reads the game data out of the file, checks that it is complete, then deletes everything in `database/` and puts the new data there. Needs Python 3.8+; it installs the `zstandard` package by itself when your Python needs it.

By hand:

1. Run `tools/hayday_fetch.py` (Python 3.8+). It downloads and decodes the game's CSV files, all languages included, into `hayday_csv_<hash>.zip`.
2. Unzip the whole content of that zip into `database/`, so the folder holds `database/fingerprint.json`, `database/data/…` and `database/localization/…`.
3. When the game updates, repeat. The page reads whatever is in `database/`.

The page finds its files through `fingerprint.json`. It reads:

- item, building and level data from `data/*.csv`;
- the list of languages from `data/languages.csv`;
- every name from `localization/*.csv`.

Interface text exists for all 22 languages the game ships (`js/i18n.js`).

## Run it

- **GitHub Pages:** push the folder, including `database/`, and turn on Pages for the repository.
- **On your computer:** run `python -m http.server` in this folder and open http://localhost:8000. Opening `index.html` straight from disk does not work, because browsers do not let such a page read `database/`.

An internet connection is needed for the solver (HiGHS from cdn.jsdelivr.net), the flags (flagcdn.com) and the live wiki page list (hayday.fandom.com).

## Files

```
index.html          page
css/style.css       look
js/gamedata.js      reads database/ (CSV, languages, names)
js/calc.js          the calculations (per hour, per run, Recommend, table)
js/view.js          cards, diagrams with arrows, automatic layout, search, table
js/wiki.js          wiki links (page list read live from the Fandom API, title pattern for new pages)
js/i18n.js          interface text, 22 languages
js/colors.js        colours of the building labels
js/timer.js         countdown and bell of the Recommend tab
js/app.js           start-up, language menu, level, tabs
tools/hayday_fetch.py   downloads the game data
tools/update_database.bat  drag a .xapk onto it: refreshes database/
database/           the game data (you put it here)
```
