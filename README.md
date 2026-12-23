# Fake Data ✨

Fake Data charts AI estimates for things that are hard to measure.
For each thing, a model estimates its relevance for every year from 1980
through 2020 on a scale of 0 to 1. The site shows when each series was last
scored and compares it with other series using Pearson correlation.

Browse the Things archive at `/things`. Existing links to `/topics` redirect
there. Display names are separate from the Firestore IDs used for links
and scoring history.

## People archive

The People archive defines 55 observable skills across seven groups. Scores
are on a 1–100 scale and must come from direct model API responses based on
specific public work. They describe demonstrated skills in the selected work,
not inherent traits, private character or compatibility. Blank means unrated.
The initial roster is a cohort, not a representative population.

Refresh the public identity snapshot without an API key:

```sh
python3 tools/fetch_people.py ui/src/assets/people/registry.json
```

Source: the [Nobel Prize API](https://www.nobelprize.org/about/developer-zone-2/)
(CC0). Only public names, stable IDs and profile links are retained. The scoring
contract uses the versioned `RUBRICS` tuple array in `people-data.ts`, ordered
as [ID, label, observable behavior, domain].

## Places archive

Browse 1,000 places at `/places`. A place page at `/places/:id` uses the
[GeoNames](https://www.geonames.org/) ID. The project selected places and
adapted display names under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

The versioned snapshot in `ui/src/assets/places/scores.json` contains ten
questions, location metadata and model estimates of everyday public life.
Each model stores three arrays per GeoNames ID in question order. Values
range from 1 to 100. GPT-6.2 Astra scored one place per request. Claude
Fable 5.2 scored groups of ten, shuffled for each pass. The archive keeps
model averages separate. Model gap shows the absolute difference in points
before rounding. No API keys are needed to browse the snapshot.
