# Airtime

Live sport on now and in the next 24 hours: soccer, football, basketball, volleyball, major tennis, Formula 1 and UFC, with start times in your time zone and the channels showing each event around the world.

It is a static site. The visitor's browser loads the schedule directly from public feeds, so there is no server, build step, private key or AI in the loop. Two GitHub Actions refresh the channel data.

| What | Source | Refresh while open |
| --- | --- | --- |
| Most schedules, live scores, channels, odds | ESPN public scoreboard feed | Live games every minute, everything every 10 minutes |
| EuroLeague fixtures | EuroLeague API | 10 minutes |
| International volleyball fixtures | TheSportsDB free API | Hourly |
| TV channels listing each game (`data/tv.json`) | Public TV guides from [worldwide-tv-logos/epg](https://github.com/worldwide-tv-logos/epg), matched by `scripts/build-tv.mjs` | Every 3 hours, by GitHub Action |
| Rights holders where no guide exists (`data/channels.json`) | Wikipedia's broadcaster tables (CC BY-SA 4.0) plus `scripts/channels-manual.json` | Weekly, by GitHub Action |

## Good to know

- A guide listing counts only when both teams (or the event) and the start time agree. Languages are each channel's usual one. Dashed channels are rights holders in countries with no guide, so a single game may not be on them.
- To check the matching, run `SHOW=1 MISS=1 node scripts/build-tv.mjs`; `AT=2026-12-06T06:00Z` replays an earlier day without saving.
- To correct or add a country, edit `scripts/channels-manual.json` and run `node scripts/build-channels.mjs`. Hand-written entries do not update themselves. To cover another competition, add its Wikipedia page to `PAGES` in that script and a rule in `js/channels.js`.
- If a Wikipedia page suddenly loses more than 40% of its countries, the refresh keeps the previous list.
- The percentages are win chances worked out from the betting odds in ESPN's feed.
- EuroLeague and TheSportsDB fixtures have no live scores or channels here. They show "In progress" for 2¼ hours after the start. TheSportsDB's free key returns at most three games per league per day.
- Tennis covers the Grand Slams and the biggest tour events only (`BIG_TENNIS` in `js/sources.js`).
- These feeds are free and unofficial for this use, so they could change without notice.

## Changing what counts as "worth watching"

Edit `js/rating.js`. Events score 0 to 100 from fixed rules: competition, rankings, form, odds, rivalries, and how close a live game is. 50 is "Worth watching", 72 is "Must-see". Big clubs and rivalries are plain lists.

## Running it

```bash
python3 -m http.server 8000
```

```bash
node test/check.mjs
```

Add `?at=2026-12-05T12:00Z` to the address to preview another day.
