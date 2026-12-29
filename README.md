# Airtime

Live sport on now and in the next 24 hours: soccer, football, basketball, volleyball, major tennis, Formula 1 and UFC, with start times in your time zone and the channels showing each event.

It is a static site. The visitor's browser loads the schedule directly from public feeds, so there is no server, build step, scheduled job, private key or AI in the loop.

| What | Source | Refresh while open |
| --- | --- | --- |
| Most schedules, live scores, channels, odds | ESPN public scoreboard feed | Live games every minute, everything every 10 minutes |
| EuroLeague fixtures | EuroLeague API | 10 minutes |
| International volleyball fixtures | TheSportsDB free API | Hourly |

## Good to know

- Channels are US listings, because that is what ESPN publishes. "Find" searches for where to watch in other countries.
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
