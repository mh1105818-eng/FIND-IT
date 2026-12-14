# FindIt

A MongoDB lost-and-found system for the ADBMS lab project. It matches lost reports to found items using text, category, location and date. Claims are handled in transactions, and the desk gets analytics.
The database work is the point; the UI is one page (`web/index.html`) on a thin Express API.

## Quick start

Requirements: Docker, Node.js 18+.

```bash
cp .env.example .env          # Windows PowerShell: Copy-Item .env.example .env
npm install
npm run db:up                 # MongoDB 7 single-node replica set (rs0) in Docker
npm run setup                 # drop + rebuild: validators -> indexes -> roles/view -> seed -> matching -> claims  (~5 min)
npm start                     # http://localhost:3000
```

`npm run setup -- --small` builds 10% of the data in about 15 seconds, which is handy while developing.

Demo logins (password `password123`): `admin@findit.test` (approves claims), `staff@findit.test` (desk, dashboard), `ilsa@findit.test` (reporter).

## Commands

| Command | What it does | Report evidence |
| --- | --- | --- |
| `npm run setup` | Rebuilds the database in a known state | Collection counts |
| `npm run accuracy` | Ranks each planted pair's true item: `$regex` keyword search vs `$text` vs `$text`+synonyms vs full FindIt score. Prints a markdown table. `-- --tune` grid-searches the four weights | Accuracy table (expected outcome 2) |
| `npm run explain` | `explain("executionStats")` on 4 queries, before (unindexed copy) and after indexing, plus `$regex` vs `$text` | explain() before/after table |
| `npm run report` | The five dashboard reports + `$geoNear` hotspots around IoBM | Five report outputs |
| `npm run demo:claims` | Transaction demo: approve, a failing second approval, and a rollback of a half-done approval | Transaction screenshots |
| `npm run backup` | `mongodump` → drop `claims` → `mongorestore`, with counts at each step | Backup/restore sequence |
| `npm run cleanup` | Flags found items unclaimed for 60+ days as `for_disposal` | |
| `npm run match` | Re-runs the matching pipeline for all open lost reports | |
| `npm run q -- <name>` | Runs `queries/<name>.js` in mongosh (local mongosh, or the one in the container) | |

Query scripts in `queries/`: `crud`, `text`, `geo`, `aggregation`, `validationError`, `explain`, `security`.

## Layout

```
db/        connect.js, schema/ ($jsonSchema validators), createCollections.js, indexes.js, roles.js, views.js
seed/      locations.js (~150 places), templates.js (reworded descriptions), generate.js, simulateClaims.js
lib/       matching.js, synonyms.js, claims.js (transactions), reports.js ($facet, $geoNear), cleanup.js
queries/   one mongosh script per demonstrated concept
scripts/   setup, accuracy, explainBench, report, claimDemo, backup, cleanup, runMatching, q
api/       Express server, auth (bcrypt + JWT), routes/
web/       index.html: single-page UI (found items, report, my matches + claim, admin desk) on the Express API
docs/      screenshots and report drafts
```

## Where each plan item lives

| Plan item | Code |
| --- | --- |
| Six collections + `$jsonSchema` (enums, GeoJSON, BSON dates) | `db/schema/` |
| Indexes (weighted text, 2dsphere ×3, compound, unique) | `db/indexes.js` |
| Matching pipeline: `$text` → `$setWindowFields` normalise → haversine distance, date gap, category → weighted `matchScore` → `$merge` into `matches` | `lib/matching.js` |
| Synonym expansion before `$text` | `lib/synonyms.js` |
| Reverse matching (new found item → open lost reports) | `matchFoundItem` in `lib/matching.js` |
| Claim transaction (found → returned, lost → resolved, claim → approved, other pending → rejected) | `lib/claims.js` |
| 60-day cleanup job | `lib/cleanup.js` |
| Reports `$facet` + `$geoNear` hotspots | `lib/reports.js` |
| `publicFoundItems` view, `publicReader` role, app user with `readWrite` | `db/views.js`, `db/roles.js` |
| bcrypt passwords, JWT, reporter/staff/admin roles; only admins approve | `api/auth.js`, `api/routes/claims.js` |
| `foundDate` cannot be in the future (API check) | `api/routes/found.js` |
| 2,000 users, 10,000 lost, 8,000 found, 300 planted pairs in `testPairs` | `seed/generate.js` |
| `matches` and `claims` produced by the real pipeline and workflow | `scripts/setup.js`, `seed/simulateClaims.js` |

## Matching score

```
matchScore = 0.40 × text + 0.25 × category + 0.20 × distance + 0.15 × date
text     = textScore / best textScore among the candidates
category = 1 if same category (0.7 + 0.3 × share of colour/brand that match), else 0
distance = max(0, 1 − meters / 2000)
date     = max(0, 1 − days / 14)
```

Candidates are unclaimed found items whose `foundDate` falls between 1 day before and 30 days after the `lostDate`.
`$text` and `$geoNear` both have to be the first stage, so they can't share a pipeline. Distance is therefore computed with the haversine formula in `$addFields`.
`$geoNear` is still used for the "found near me" and hotspot reports.
Batch matching keeps the top 5 candidates per report scoring at least 0.80. New reports filed through the API keep the top 10 scoring at least 0.50.

## Authentication (security demo)

1. Run `npm run setup` first. `db/roles.js` creates `findit_admin` (root), `findit_app` (`readWrite` on `findit`) and `findit_public` (custom `publicReader` role: `find` on `publicFoundItems` only).
2. Restart MongoDB with auth: `docker compose -f docker-compose.yml -f docker-compose.auth.yml up -d`.
3. In `.env`, switch `MONGODB_URI` to the `findit_app` line from `.env.example`, then run `npm start`.
4. Show that a connection without credentials is refused. Then connect as `findit_public` (see `queries/security.js`): `publicFoundItems` is readable, `foundItems` is not.

Change the passwords in `.env` before anything leaves your laptop.

## Atlas fallback

Point `MONGODB_URI` at an Atlas M0 cluster (`mongodb+srv://…/findit`) and run `npm run setup`. Atlas manages users in its UI, so the roles step is skipped with a message. `npm run backup` and `npm run q` use the local container, so on Atlas run `mongodump`/`mongosh` against the Atlas URI directly.

## Notes

- Location coordinates in `seed/locations.js` are approximate. Phase 2 task: replace them with pins from Google Maps.
- Synthetic users share one bcrypt hash of `password123` (hashing 2,000 passwords would take minutes).
- The data has a fixed faker seed, but `Math.random` still drives a lot of the generation, so every rebuild differs slightly. Re-run `npm run accuracy` after each `setup` before copying numbers into the report.
