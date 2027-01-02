# Hay Day Production Calculator

A web page that works out what each Hay Day production building should make, using the game's own data files.
Everything is calculated in the browser, from the files in `database/`. Nothing is typed in by hand.

## Tabs

| Tab | What it shows |
|---|---|
| **Recommend** | What to queue every time you come back (the countdown): a main phase and a secondary phase (what one makes is used in the next), and extra production (buildings outside the chains, the same every time). Diagram or table. |
| **Per hour** | For each production building on its own, the product with the highest profit per hour, with the buildings and fields behind it, and one list of what the farm needs per hour with every building running its best product at the same time, all its copies (fields left out: the seed comes from the harvest; fruit with the minimum number of its trees). Diagram or table. |
| **Per run** | For each production building on its own, the product with the highest profit per run. Cards or table. |
| **Lookup table** | Exact lookup table, with sorting and filters. |

Every product, building and ingredient name links to the Hay Day wiki (Fandom), in the page's language when the wiki has that language edition and a page with that name (checked live from the wiki's API); otherwise to the English wiki.

The legend at the top of each tab states its exact formula.

## Recommend: the calculation (`js/calc.js`, `phases`)

T = the time until the player comes back (the countdown). A cycle has 2 phases of T each. What a phase makes is collected when the player comes back and used in the next phase, so everything a phase queues must be in stock when it starts. Under each title the page lists what to prepare (items, newspaper purchases; each fruit with the minimum number of its trees, e.g. “Cherry ×12 (at least 5 Cherry Trees)”) and what is not used (buildings and animals).

- **One product per building and phase.** Nobody can change a queue while the player is away. The Feed Mill(s) and the Smelter may queue several products.
- **Queue:** set on the page (slots per building, number of buildings; kept in the browser). A building has at most 9 slots bought with diamonds (Supercell support; this number is not in the game data); the buildings the Farm Pass perk “extra production slots” lists (`farm_pass_perks.csv`, +2) can have 13, the perk taken twice for the same building, as players report. Each return a building (not the Feed Mill or Smelter) gets one product: at most its slots of it, and no more than keeps it busy until the next return plus one product running past it; over the cycle a building works at most 2T, so a product longer than T simply runs on and no building waits for the player.
- **Whole products:** “×n” next to a product is what to queue at that return, a whole number (a crop: the fields to sow). A product longer than T that is queued at one return is ready a phase later. A product that cannot be queued at one return of the cycle (extra production longer than T, the same every return; a line product longer than 2T) is queued in batches: “×c · ready after k returns”, c whole and at most one run per machine, queued again when ready; its batch is what to prepare.
- **Time of the queue:** the time next to a count is the time of the whole queue (count × one run; a crop: its growing time, the fields grow side by side; a batch: one run, one per machine). The ingredients on the cards are for the whole queue too; the Recommend table shows the same count, time, and the ingredients and their value for the whole queue.
- **One card per building:** all the products of a building in a section are on one card (shortest first), the secondary phase's reference to a main-phase product included.
- **Long products:** a product longer than T says after how many returns a run started at a return is ready: ⌈t ÷ T⌉, a whole number (e.g. 2 h at T = 30 min: “ready after 4 returns”).
- **Animals:** fed by whole habitats (coop, pasture, pen…), only the habitats that add to the profit, like any other production: their feed takes Feed Mill time and fields that could make something else. How many animals a habitat holds, how many habitats a level allows and their names come from the game data (`animal_habitats.csv`: `Capacity`, `MaxHabitatsColumnName`, `TID`). The habitats not fed are listed as not used, with their animals, e.g. “2 Pig Pen (10 Pig)”. The animals are not drawn. A feed they eat is shown on its own product card (time, ingredients, arrows into its ingredients, like any product), with what is sold of it, and marked “animals first”; feed made only to be sold has no mark.
- **Fields:** each field gives at most 1 harvest per phase (nothing is harvested or sown between two returns); the fields can be split between crops. A crop is harvested at the first return after it is ripe, in either phase (every ceil(time ÷ T) returns), and its field stays busy until then (a 35-minute crop with T = 30 minutes: harvested at the second return).
- **Animals whose goods take longer than T** are fed again at the first return after they are ready (every ceil(time ÷ T) returns): n ÷ ceil(time ÷ T) of them per return on average.
- **Stock:** what a building makes goes into stock; the line uses what it needs and the rest is sold, like crops, animal goods and extra production the line does not use.
- **Extra production:** buildings that use only steady things — things from outside the line (fruit, mine…), the newspaper, the animals' goods (the animals are always fed) and the products of other extra production — are the same every time the player comes back. A building whose product the line uses in the plan belongs to the line instead (the plan is worked out again without it, so it can do something else in the other phase). Its title shows the coins of one return.
- **Shared buildings:** the end products of the Feed Mill (or the Smelter) in a section are one card, one block per product.
- **Fields:** all the crops of a phase are in one Field card in the first column, one row per crop: the fields sown at this return (always whole fields: the solver only gives whole numbers of fields to sow at each return); a crop longer than T says after how many returns it is ripe (“ripe after k returns”, ⌈t ÷ T⌉, like the buildings' “ready after k returns”). The rows of a card with several products (the fields, a Feed Mill) are sorted shortest first. Fields really free are listed under the extra production.
- **Secondary phase:** what it makes for the main phase is linked to the main-phase products that use it (faded, with its count and its ingredients made here in the main phase, as a reminder of what to keep for the main phase; linked in turn to what uses its product in this phase). “Only made to sell in this phase” marks a building (or the fields) that makes something for the line somewhere in the plan but only makes something to sell on that card; a building that only makes end products never gets it.
- **Profit of a section:** the value each step adds (its products at their price − its ingredients at theirs, newspaper items at the newspaper price); the two phases plus twice the extra production make the plan's profit per cycle.
- **Newspaper** (from the level it opens, read from `features.csv`, level 7 today), shared by the Recommend, Per hour and Per run tabs: item, number of items in the stack (at most 10) and stack price, as the player sees them there; kept in the browser. The stack price is a whole number from 1 coin to the highest price the game allows for that number of items: n × DumbValue × `RoadsideShopMaxPricePercentage` (360) ÷ 100, rounded down (1 wheat 3, 5 wheat 18, 10 wheat 36); choosing a product sets the price to that highest price (it follows the amount until the player changes the price), and the field cannot go above it: trying to shows a small tooltip. The same tooltip shows on the queue slot and machine fields (machines default to all the buildings of the level). 1 item costs stack price ÷ number, without limit, and such an item also sells for that price (not in the lookup table). A first visit starts with wheat and corn, 10 for 1 coin. The newspaper is a source the player sees, not one they must use: Recommend buys an item only where that is worth more than growing or making it, and writes “bought in the newspaper” next to an ingredient only where the plan buys it (in the phase, or at a return for the extra production). The Per hour and Per run tabs value a listed item at the newspaper price and do not draw its chain (buying it takes no field or building), so they mark it the same way.
- Fruit trees are not limited; the minimum number of trees is noted next to each fruit to prepare (a tree gives its fruit count every ceil(tree time ÷ T) returns).

The mixed-integer programme (HiGHS, loaded from cdn.jsdelivr.net, run in a worker: `js/solver.js`): step 1 the highest profit per cycle (within 0.01% of the best: `mip_rel_gap` 1e-4) (sales − newspaper purchases − fruit, ores and other items from outside the line at their price); step 2, keeping that profit and the animals fed, the fields of each crop and the runs of each product split evenly between the two phases (so every phase sows for the line and for the animals), then the least building time. Runs are averages over many cycles, so they can be fractional. The phase that makes more for the line is the main phase.

## Updating the page files

**Speed.** Game data loads in well under a second; working out a Recommend plan takes a few seconds at high levels (about 5 s at level 126). It runs in a worker, so the page, the countdown, the newspaper and the queue settings show at once and stay usable. After a change (level, newspaper, queue slots, countdown) the page updates at once with the old plan dimmed, and the new plan is worked out 2 s after the last change; a plan still being worked out is stopped. The last 8 plans are kept in the browser (same game data and page version), so they show at once on the next visit. Per hour, Per run and the table take milliseconds and are worked out at once.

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
js/solver.js        runs the Recommend calculation (HiGHS) in a worker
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
