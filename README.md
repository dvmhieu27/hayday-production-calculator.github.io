# Hay Day Production Calculator

A web page that works out what each Hay Day production building should make, using the game's own data files.
Everything is calculated in the browser, from the files in `database/`. Nothing is typed in by hand.

## Tabs

| Tab | What it shows |
|---|---|
| **Recommend** | One production line for the whole farm at the chosen level. It gives the highest **profit per run** for the line as a whole. Every production building keeps working. Fields and animals are limited to the level's numbers. Fruit trees are not limited, so the page shows the minimum number needed. |
| **2 phases** | A plan for playing on a countdown. Enter the time you will be away (T) and the minutes to leave free before the bell (b). Each phase's queues fill T − b. Each field gives 1 harvest and each animal 1 product per phase. Phase 1: supplier buildings make ingredients; phase 2: they make goods to sell. Products whose ingredients are all free or not limited run on their own, outside the phases. Has a countdown with a bell (Web Audio), kept across reloads. |
| **Per hour** | For each production building on its own, the product with the highest profit per hour. |
| **Per run** | For each production building on its own, the product with the highest profit per run. |
| **All products** | Exact lookup table, with sorting and filters. |

The legend at the top of each tab states its exact formula.

## Recommend: the calculation (`js/calc.js`)

The tab solves a linear programme with HiGHS, loaded from cdn.jsdelivr.net.

- **Variables.** `z_k` is the number of buildings, fields or animals busy with product `k`, on average.
- **Line profit per run.** `Σ z_k × profit per run of k`. For every building, field and animal, that is the profit per run of what it makes, weighted by the share of its time spent on it.
- **Ingredient cost.** Every ingredient costs its max sale price, because it could be sold instead. An ingredient made inside the line is paid to the building that made it. So when a building's best product uses up other buildings' time, that time is a cost to the line (opportunity cost).
- **Limits** (from `exp_levels.csv` for the level):
  - building counts (Feed Mill, Sugar Mill, Smelter and so on);
  - number of fields;
  - number of habitats × animals per habitat.
- **Balance.** For everything made in the line, made ≥ used.
- **Step 1.** Production buildings never idle: the line is made as busy as the level allows.
- **Step 2.** Keeping that, the profit per run of the line is maximised.
- **What gets reported.**
  - Buildings that still cannot run all the time, and the capacities that hold them back.
  - Products that tie on profit.
  - The same line without products that need diamonds.

Goods from the mine, fishing, lobster pool, duck salon, mussels, beehives and squirrels are not limited. They cost their max price.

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
js/timer.js         countdown and bell of the 2-phase tab
js/app.js           start-up, language menu, level, tabs
tools/hayday_fetch.py   downloads the game data
tools/update_database.bat  drag a .xapk onto it: refreshes database/
database/           the game data (you put it here)
```
