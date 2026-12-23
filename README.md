# Fake Data ✨

Fake Data charts AI estimates for things that are hard to measure.

Search and filter the tables at `/people`, `/places` and `/things`. The model
picker defaults to **All** and lists models with published scores. For People
and Places, each value averages three runs per model and weights the selected
models equally. Open a row to see the individual runs.

## Things archive

For each thing, a model estimates its relevance for every year from 1980
through 2020 on a scale of 0 to 1. The site shows when each series was last
scored and compares it with other series using Pearson correlation.

Browse the Things archive at `/things`. Existing links to `/topics` redirect
there. Display names are separate from the Firestore IDs used for links
and scoring history. When filtering by model, the table uses the first
available score from the selected runs for each year.

## People archive

Browse 1,981 people at `/people`. The original 1,000 individuals retain their
[Nobel Prize API](https://www.nobelprize.org/about/developer-zone-2/) IDs,
links and scores. A sample of 1,000 public figures based on recurring
readership in 93 Wikipedia editions and [QRank](https://qrank.toolforge.org/)
overlapped with 19 original profiles. The other 981 use [Wikidata](https://www.wikidata.org/)
IDs such as `/people/Q11571`. The archive overrepresents prize winners and
people with extensive Wikipedia coverage.

We selected and adapted the added roster from [Pantheon by Datawheel](https://pantheon.world/en/data/permissions)
([Yu et al.](https://doi.org/10.1038/sdata.2015.75)) and share the adapted list
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Wikidata, QRank and the Nobel Prize API supply CC0 data.

Each model estimated 55 skills across seven groups three times on a 1–100
scale. The skills concern observable public work. The versioned `RUBRICS`
in `people-data.ts` define the ID, label, behavior and domain of each skill.
For the additions GPT-6.2 Astra scored one person per request via the Batch
API. Claude Fable 5.2 received groups of up to ten, shuffled for each run.
The group context may affect the scores. The original estimates are unchanged.

Publish `registry.json` and `scores.json` together and update `peopleAsset` in
`people-data.ts` to version both requests. Each score row identifies one person
and stores a base64 block per provider. Each block contains three runs of 55
bytes in the order given by `traits`. The Nobel import produces only the
laureate portion. Write it to a separate file for comparison.

```sh
python3 tools/fetch_people.py /tmp/nobel-registry.json
```

## Places archive

Browse 1,000 places at `/places`. A place page at `/places/:id` uses the
[GeoNames](https://www.geonames.org/) ID. The project selected places and
adapted display names under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The versioned snapshot in `ui/src/assets/places/scores.json` contains ten
questions, location metadata and model estimates of everyday public life.
Each model stores three arrays per GeoNames ID in question order. Values
range from 1 to 100. GPT-6.2 Astra scored one place per request. Claude
Fable 5.2 scored groups of ten, shuffled for each pass. Each place profile
shows each model’s three runs and its average. No API keys are needed to
browse the snapshot.
