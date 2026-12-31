# Fake Data ✨

Fake Data charts AI estimates for things that are hard to measure.

Search and filter the tables at `/people`, `/places` and `/things`. The model
picker defaults to **All** and lists models with published scores. For People
and Places, each value averages three runs per model and weights the selected
models equally. Each archive starts with six characteristics and shares its
filters with individual profiles for the duration of the visit. Open a row
to see the chart and closest matches. On all three detail pages, related
links show charts on desktop and use compact rows at 820px and below.

People use a polygon radar chart for three or more skills. Places and smaller
skill selections use bars. Each median uses one average per scored profile
in the archive, independent of the table search. The site ranks up to three
matches by Pearson correlation (r ≥ 0.5) using the unrounded scores from
the selected models. Changing the skills or qualities recalculates the
ranking on the axes shown in the main chart and every preview. Comparisons
require at least three axes, a score on each axis and variation in both
profiles. The defaults live in `people-traits.ts` and `places-traits.ts`.

## Homepage

Each page load draws a feature from the reviewed pairs in
`ui/src/app/pages/home/comparisons.json` and any published daily pairs.
The file uses stable IDs. For Things the third value selects a year to
highlight on the relevance chart. People and Places compare their six
default axes. The charts and captions use the archive scores.

Best and Worst draw a profile archive, direction and trait independently.
Each ranking uses all models and profiles available for that trait.
Ties share a rank. The Latest starts with the two newest entries from each
archive. Single-section filters show up to six entries. Only timestamped
profile additions count as recent, and Things use their last scoring time.
The desktop grid becomes a list below the charts at 820px and narrower.

`python tools/home_snapshot.py` refreshes the public Things snapshot in
`ui/src/assets/home-things.json`. The homepage merges newer Firestore entries
on every load. Periodically refresh the snapshot to keep those reads small.
Publishing new entries requires no frontend deployment.

## Things archive

For each new Thing, Astra and Fable each estimate annual relevance three
times from 1980 through 2020. The daily job requests integer percentages
and stores the resulting series on a scale of 0 to 1. Only pending topics
without existing runs are eligible. A single Firestore batch creates all
six records, updates the topic count and saves the mean series. A failed
write leaves the topic pending. The historical GPT-4o records are retained.

Browse the Things archive at `/things`. Individual histories use paths such as
`/things/black-holes`. Old `/on/:topic` bookmarks redirect to `/things/:topic`
with their query strings and fragments. The old `/topics` archive link still
redirects to `/things`.

Display names are separate from the Firestore IDs used for links and scoring
history. New topics retain the proposed spelling and punctuation
in `displayName`. The same generation request supplies `inlineName` for the
homepage phrase “Data on …”. Only the initial letter may change case. The
shared label helpers handle earlier ID-only records.
The editorial withdrawal list in `api/withdrawn_topics.json` hides a publication from
the archive, search, home page, related cards and detail routes. The generator
omits these IDs from its examples and comparison candidates. The original
scores and duplicate checks remain intact. For each year the site averages
the runs within each model, then weights the selected models equally.
The sortable Volatility column shows the population standard deviation of
the 40 year-to-year changes in that series, in percentage points (pp).
A constant slope gives zero volatility.

## Static score supplements

`ui/src/assets/thing-frontier.json` adds 373 Things by stable ID without
rewriting the 1,174 GPT-4o records. Each model block is a flat array of three
41-year runs of integer percentages. Astra received one topic at a time
through Batch. Fable received independently shuffled groups of up to five.
The `legacyMean` entries are percentage means of every original run per year
for the homepage and similarity calculations. The archive and detail pages
use the original GPT-4o records. The three instances of `20111` are read
as 2011 when that year is missing.

`ui/src/assets/profile-frontier.json` adds three Claude scorecards to each of
the first six daily People and four daily Places. Check IDs, names and key order
before merging. The two legacy People use the original 55 keys. The stored
17-key supplements remain authoritative for the other characteristics.
A complete set from Firestore supersedes the corresponding static scores.

## Profile links

People and Places URLs use names such as `/people/marie-curie` and
`/places/paris`. Cities with the same name in the original archive include a
country, as in `/places/cordoba-spain` and `/places/cordoba-argentina`. The
archive assigns daily additions their URLs in publication order so a new
namesake keeps earlier links intact. Legacy links such as `/people/6` and
`/places/2988507` redirect to the corresponding named page. Original IDs
still identify scores, icons and comparison partners.

## People archive

The subtitle under a person's name comes directly from the English Wikidata
description (CC0). Run `python tools/fetch_descriptions.py` to refresh the
snapshot for the base roster and daily additions. It's keyed by public profile
ID and bundled with the detail page. Daily discovery also saves the description
when available, so new pages can show it immediately. The description stays
out of model prompts. If it is missing, the profile omits that line.

The base archive contains 1,981 people at `/people`. The original 1,000 individuals retain their
[Nobel Prize API](https://www.nobelprize.org/about/developer-zone-2/) IDs,
links and scores. A sample of 1,000 public figures based on recurring
readership in 93 Wikipedia editions and [QRank](https://qrank.toolforge.org/)
overlapped with 19 original profiles. The other 981 use [Wikidata](https://www.wikidata.org/)
IDs such as `Q11571`. The archive overrepresents prize winners and
people with extensive Wikipedia coverage.

We selected and adapted the added roster from [Pantheon by Datawheel](https://pantheon.world/en/data/permissions)
([Yu et al.](https://doi.org/10.1038/sdata.2015.75)) and share the adapted list
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Wikidata, QRank and the Nobel Prize API supply CC0 data.

Each model originally estimated 55 skills three times on a 1–100
scale. The skills concern observable public work. The versioned `RUBRICS`
in `people-data.ts` define the ID, label, behavior and domain of each skill.
For the additions GPT-6.2 Astra scored one person per request via the Batch
API. Claude Fable 5.2 received groups of up to ten, shuffled for each run.
The group context may affect the scores. The original estimates are unchanged.

The 17 additional characteristics in `everyday.json` cover the 1,981
bundled people plus two daily profiles. The two models each scored them three
times. Each provider block holds three runs of 17 bytes sorted by skill
key. Join it to the original scores by person ID and provider. Historical
daily documents retain their 55- or 72-key runs. The two original daily
profiles join their 55-key Claude backfill to the existing 17-key records.
Keep all 72 keys in `RUBRICS` for decoding these archives.

`api/people_skills.json` lists the 38 keys used for new scoring requests,
archive filters, profile charts, similarity calculations and homepage rankings.
Each new People document (version 2) includes this ordered list as `scoreKeys`
and three runs of 38 values per model. The program stores only scores that
the models supplied. Curiosity and Inquiry use distinct keys, and Empathy
uses `empathy_response`. Preserve the version 2 key order when introducing
another format.

`ui/src/assets/people-supplement.json` holds additional published profiles,
including U.S. presidents. Each array entry uses the same version 2 document
as Firestore, including the inline Terra SVG and the UTC `insert_time` in ISO
8601 format. The site combines these records with daily additions in
publication order for profile links and Latest. A live record with the same
Wikidata ID takes precedence. The supplement is bundled with the app and
remains available if the daily read fails. Add each new ID, name and QID to
`api/subject_seed.json` so daily discovery can skip it.

For the 27 additions that completed the U.S. presidential roster, `scoreContext`
records the evidence supplied on each of the three accepted runs for each
model. All runs used the 38 public labels. `name` means the name and Wikidata
ID, `office` adds the office and birth year, and `wikipedia` or `miller-center`
also includes biographical background from English Wikipedia or the University
of Virginia's Miller Center. Only complete, validated responses are published.

Publish `registry.json`, `scores.json` and `everyday.json` together and update
`peopleAsset` in `people-data.ts` to version the requests. Each row in the original
`scores.json` identifies one person and stores a base64 block per provider.
Each of those blocks contains three runs of 55
bytes in the order given by `traits`. The Nobel import produces only the
laureate portion. Write it to a separate file for comparison.

```sh
python3 tools/fetch_people.py /tmp/nobel-registry.json
```

## Places archive

The base archive contains 1,000 places at `/places`. Scores and artwork use
[GeoNames](https://www.geonames.org/) IDs. The project selected places and
adapted display names under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The versioned snapshot in `ui/src/assets/places/scores.json` contains ten
questions, location metadata and model estimates of everyday public life.
Each model stores three arrays per GeoNames ID in question order. Values
range from 1 to 100. GPT-6.2 Astra scored one place per request. Claude
Fable 5.2 scored groups of ten, shuffled for each pass. Each place profile
compares average scores with the median for each quality. No API keys are needed to
browse the snapshot.


## Daily updates and icons

The Azure timer is scheduled for 02:00 UTC every day. It runs People and
Places discovery alongside Things. The manual Things endpoint does not start
profile discovery. A refresh can publish both qualifying People finalists
and one city. Either section may have no qualifying additions.

- GPT-6.1 Terra gets the current names and up to 5,000 characters of U.S.
  headlines from NewsAPI. It proposes up to five English Wikipedia article
  titles per section. The program checks IDs and normalized names against
  the original roster and all previous additions. A Wikidata match needs
  an English Wikipedia article, at least 25 Wikimedia sitelinks, an image
  and an unambiguous identity.
  People need a birth year and occupation. Cities must also match a populated
  place by name, country and coordinates in the adapted GeoNames index
  (population at least 50,000, CC BY 4.0, source details in `api/discovery-cities.tsv`).
- A separate Terra request sees only article titles. It must recall the birth
  year or country, specific evidence of familiarity and identifying visual features.
  GPT-6.2 Astra and Claude Fable 5.2 each score a profile three times.
  New requests send the subject’s identity, a 1–100 scale and the public
  labels for 38 People skills or ten Places qualities from `api/rubrics.json`.
  Historical definitions and place questions stay out of both the prompt
  and the response schema. The program maps exact labels back to storage
  order. New profile records carry
  `scoring_prompt: "labels-v1"`. This does not change earlier scores.
  Any decline, provider failure or invalid result blocks that profile.
  For Claude, configure the Function App setting `ANTHROPIC_API_KEY` or
  the managed identity's Key Vault secret `AnthropicKey`. GET /api/scores
  reports archive scoring configuration in
  `X-Archive-Scoring` without making a paid request.
  These checks can still miss confident errors.
- The timer creates a single immutable Firestore document per addition in
  `people` or `places` with its ID, source, metadata, three complete score arrays per model
  flattened in run order, and a Terra SVG. The UI merges these with the bundled
  archives by ID. It averages only available models and preserves both original
  providers. A failed live read leaves the base archives available.
- Things use the same scope prompt for catalog suggestions, headline suggestions
  and final review. The model rejects proposals that simply filter a subject
  by geography, industry, demographic group or context, even when the broader
  subject is absent. A narrower label can qualify if it identifies an established
  subject in its own right, such as a named institution, historical event or
  distinct sport. The review marks filtered topics `unsuitable` before checking
  for duplicates among the embedding neighbors. This rule applies to new
  proposals. It leaves published records intact. A new topic needs a Terra SVG
  before creation. Its relevance scores are generated separately.

To test the scope prompt with the production model, install the API requirements,
set `OPENAI_API_KEY` and run
`RUN_TOPIC_MODEL_TESTS=1 python -m unittest discover -s tests -p test_topic_dedupe.py`.
This adds three paid review requests covering 24 fixed examples. It never writes to the catalog.
The default test suite runs offline.

All sections use `api/illustrations`. GPT-6.1 Terra supplies drawing commands
using a shared reference strip. The renderer parses and bounds the paths, assigns
paint and writes self-contained SVG. Future additions use the same renderer
and travel with their database records, without a new site build.

Run `npm start` or `npm run build` from `ui`. Both verify checksums and expand
the static archives in `ui/icons` into lazy-loaded images before Angular runs.
The unpacker and the daily SVG renderer both use `ui/src/app/shared/dusk.mjs`.
Each icon keeps its original light artwork and a Dusk version. The embedded
media query follows the page’s color scheme, including manual overrides.
New icons need no additional model call for dark mode.
For a new static release, generate one `illustrations.request(subject)` per ID.
With the API requirements installed, run
`python tools/pack_icons.py roster.json accepted/` to rebuild the compressed
archives from a roster keyed by section-ID and matching model output files.
Update `api/subject_seed.json` when changing the base People or Places roster.
Never store credentials or full provider responses in the repository.

## Comparing new entries

The scheduled pull can attach a `comparisonId` to a newly scored subject.
A match always points to another published subject in the same archive.
An entry can be published without a match. A failed comparison check does
not block scoring, and these checks make no additional model requests.

For Things we reuse the embedding neighbors from admission, compare up to
five related subjects and look for a sustained reversal or a large change in
the gap between their relevance scores. The score batch saves the six-run
mean in `homeSeries` to avoid fetching all relevance runs on each homepage visit.
For the original 373 topics, `python tools/thing_comparison_seed.py` builds
the same three-model averages used by the site. Regenerate this seed after
updating the static scores and include it in the API deployment.

For People we compare public occupations from the descriptions. For Places
we compare entries in the same country. We look for three similar scores
and a clear advantage for each subject on different traits. Regenerate the
comparison index with `python tools/comparison_seed.py` when the six default
traits, static scores or occupation descriptions change.

## Checking a daily refresh

The Azure timer runs at 02:00 UTC daily. Each scheduled invocation writes a
separate JSON report to the private `fakedata-refresh-activity` container in
the Function App’s Azure storage account. Look under `runs/YYYY-MM-DD/`
using the UTC start date. A second invocation on the same day gets a new ID.
Manual generation, manual scoring and readiness checks leave this history alone.

The report starts before discovery and records progress throughout the run.
It includes the deployed revision, timestamps, whether the timer was late,
section counts and events for individual proposals. Rejections include reasons
such as duplicates or insufficient knowledge. Skips cover limits, races and
work blocked by another failure. A Things publication records creation of the
topic. A subsequent `scored` event confirms the six-run batch was saved.

| State | Meaning |
| --- | --- |
| `completed` | The run published at least one entry without reported issues. |
| `empty` | The run completed cleanly with no additions. |
| `partial` | A warning or a handled failure affected the run. Check the counts and reasons. |
| `failed` | An exception escaped, or errors occurred and nothing was added. Earlier writes can still have succeeded. |
| `running` | Progress was saved but a final record has yet to arrive. After the ten-minute execution limit, check for an interruption or a missing final write. |

For a quick check, rerun the `inspect-api` job on an existing `[inspect-api]`
commit in GitHub Actions. It reads the timer checkpoint and summarizes the
seven most recent reports without deploying or generating data. Public job
output omits subject names and raw error messages. Authorized operators can
read the full reports in Azure Storage. The reporter stores error categories
and HTTP status codes and omits prompts, headlines, keys and model responses.

If the checkpoint advances without a matching report, check the Function App
logs for startup or storage errors. A checkpoint alone only confirms an attempt.
Storage failures are logged separately so the refresh can continue.
