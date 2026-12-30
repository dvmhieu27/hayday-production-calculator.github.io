# Hay Day Production Calculator

A web page that works out what each Hay Day production building should make, using the game's own data files.
Everything is calculated in the browser, from the files in `database/`. Nothing is typed in by hand.

## Tabs

| Tab | What it shows |
|---|---|
| **Recommend** | A plan for the whole farm, played on a countdown. Set the countdown to the time until you come back (T): hours : minutes : seconds, with Start, Pause, Resume and Reset. Each phase's queues fill T − 5 minutes (time to get back into the game). Each field gives 1 harvest and each animal 1 product per phase. Phase 1: supplier buildings make ingredients; phase 2: they make goods to sell. Products whose ingredients are all free or not limited run on their own, outside the phases. The bell plays a sound of the game (chosen from `database/audio`), and the countdown is kept across reloads. |
| **Per hour** | For each production building on its own, the product with the highest profit per hour. |
| **Per run** | For each production building on its own, the product with the highest profit per run. |
| **All products** | Exact lookup table, with sorting and filters. |

The legend at the top of each tab states its exact formula.

## Recommend: the calculation (`js/calc.js`, `twoPhase`)

The player comes back after T minutes (the countdown). A cycle has 2 phases of T each, and the bell rings after T. The calculation keeps 5 minutes free before each bell (time to get back into the game), so each phase's queues fill P = T − 5. Queues have unlimited slots. The line is in a steady state: ingredients are already in stock, and anything left over is sold at the start of a phase.

**Chain products** need something made with the real capacity of a production building, a field or an animal.

- They go into the phases, and each one takes at most P.
- Each building has P minutes per phase.
- Each field gives 1 harvest per phase, and each animal makes 1 product per phase (nobody replants or feeds while you are away).

**Products on their own** have only ingredients that are free or not limited (wheat, corn, fruit, mine, fishing and so on).

- They are not tied to the phases and can be any length.
- Wheat and corn come from the newspaper (free, not limited).
- Fruit trees are not limited; the page shows the minimum number needed.

The linear programme (HiGHS, loaded from cdn.jsdelivr.net) works per cycle:

- **Limits:**
  - building counts, number of fields and number of animals, from `exp_levels.csv` for the level;
  - for everything made in the line, made ≥ used over the cycle.
- **Step 1:** production buildings as busy as the level allows.
- **Step 2:** keeping that, the highest profit per cycle = Σ runs × profit per run. Ingredients cost their max price; one made in the line is paid to the building that made it.

The work is then split into the phases. Buildings that supply others make their ingredients in phase 1 and goods to sell in phase 2. Buildings that make goods to sell run in both phases.

Shown for each phase: one card per building, with the number of runs (average, all buildings of a kind together), the profit per run, and where each ingredient comes from. The page also shows the buildings that cannot be kept busy and the capacities that are full.

Fixed rules:

- Price = max price of a stack of 10 ÷ 10.
- Wheat and corn count 0 coins in the chain tabs, because nobody buys them.
- Diamonds, lobsters, ducks and vouchers count 0.

## Game data (`database/`)

**Quickest way (Windows):** drag the Hay Day `.xapk` (or `.apk` / `.apks`) onto `tools/update_database.bat`. It reads the game data out of the file, checks that it is complete, then deletes everything in `database/` and puts the new data there. Needs Python 3.8+; it installs the `zstandard` package by itself when your Python needs it.

By hand:

1. Run `tools/hayday_fetch.py` (Python 3.8+). It downloads and decodes the game's CSV files, all languages included, into `hayday_csv_<hash>.zip`.
2. Unzip the whole content of that zip into `database/`, so the folder holds `database/fingerprint.json`, `database/data/…` and `database/localization/…`.
3. When the game updates, repeat. The page reads whatever is in `database/`.

With `--apk` (and so with `update_database.bat`), the script also copies the sound files inside the .xapk into `database/audio/` and lists the playable ones in `database/audio/sounds.json`. The bell of the countdown is picked from that list. The game's FMOD sound banks (`.bank`) are copied as well, but a browser cannot play them.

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
