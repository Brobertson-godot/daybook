# Daybook

A training and food log that lives on your phone. Ink on graph paper, a yellow highlighter for personal records, and no account.

**Open the app: https://brobertson-godot.github.io/daybook/**

## What it does

- **Today**: calories, protein, carbs and fat against your targets, today's workout, one-tap re-logging of recent foods, and your streak.
- **Train**: workout templates (Push, Pull, Legs, Full body to start; edit or add your own), a "last time" column beside every set, a rest timer that vibrates and beeps, PR detection, and history.
- **Auto progression**: hit every target set and rep, and the next session suggests more weight (or one more rep for bodyweight moves).
- **Eat**: food diary by meal, search across built-in and your own foods, favorites, saved meals, "copy yesterday", and a rough-estimate quick add for days you lose track.
- **Barcode lookup**: scan or type a barcode. Daybook checks [Open Food Facts](https://world.openfoodfacts.org), then the [USDA branded-foods database](https://fdc.nal.usda.gov), which covers far more US products. If neither has the nutrition facts, you copy them from the label once and Daybook remembers that barcode from then on. Tap the camera picture to refocus; zoom, light and lens buttons appear when your phone's browser supports them.
  - The USDA lookup uses a shared demo key (about 30 lookups an hour). A free personal key from [fdc.nal.usda.gov/api-key-signup](https://fdc.nal.usda.gov/api-key-signup) raises that to 1,000; paste it in Settings.
- **Weekly plan**: a Mon–Sun mix of lifting, pool sessions, runs, video workouts and rest, built as a starter week for Air Force Pararescue prep (3 lift + 3 swim, runs paired with lifting). Edit it on the Train tab.
- **Effort ratings**: after every session, rate how hard it was (1–10) and, for lifting, how many reps you had left. Training load is effort × minutes. Easy sets with reps to spare earn a bigger jump next time; maxed-out sets hold the weight; three hard sessions in a row or a load spike suggests a lighter day.
- **Swimming**: set-by-set pool log (e.g. 8 × 50 @ 0:55) with pool length, stroke, gear per set (bifins, dive fins, monofin, snorkel, paddles…), average times, pace per 100 and a "last time" column. Swim templates included. Underwater sets are logged but never pushed, and can only be checked off after confirming a lifeguard or coach is watching.
- **Runs and the IFT tracker**: log runs and interval sessions, and track mock Initial Fitness Tests (2 × 25 m underwater, 500 m swim, 1.5-mile run, pull-ups, push-ups, sit-ups) against minimums and targets, with a countdown to your test date. Minimums vary between sources, so confirm them with your recruiter and edit them in the app.
- **Video workouts**: paste YouTube links into your library, tag them, watch inside Daybook and rate the effort; the plan picks from them on video days. With your own free YouTube API key (Settings), you can search YouTube inside the app.
- **Fitbit import**: Google shut down live Fitbit connections in November 2026, so Daybook reads your Google Takeout Fitbit export (steps, sleep, resting heart rate, workouts including swims). Re-importing skips duplicates.
- **Three looks** (Settings → Look): Logbook (ink on graph paper, follows light/dark), Field Manual (sand, black stencil, pararescue maroon) and Deep Water (dark pool blue, lane-rope colors).
- **Quick-log +** in the middle of the tab bar: food, rough estimate, lift, swim, run or weight from any screen.
- **Poolside mode**: a timed swim set full screen. Tap when you push off and when you touch the wall; with a send-off the next rep starts on the clock. Never used for underwater sets.
- **Swipe to finish a set**, and a thumb-reach dock with the main buttons during workouts and swims.
- **Mock IFT test day**: events in order with rest timers, stopwatches, a calisthenics timer with a tap counter, saved to the tracker.
- **Sounds** for saves, PRs, send-offs and timers, with an off switch (iPhone browsers don't allow vibration).
- **Progress**: body-weight trend line (smoothed so daily water swings don't mislead you), weekly averages, estimated one-rep max per lift, and a year heatmap.
- **Weekly check-in**: a summary of the last 7 days and a suggested calorie adjustment based on your goal and weight trend.
- **Forgiving streak**: planned rest days count, and one missed day doesn't reset you. Two in a row does.

## Your data

Everything you log is stored in your browser's IndexedDB on your device. Nothing is sent to a server, and nothing about you is in this repository. The only network calls are fonts, the barcode reader library, and Open Food Facts lookups when you search or scan.

Use **Settings → Export backup** now and then, and always before switching phones or clearing browser data.

## Install on your phone

1. Open https://brobertson-godot.github.io/daybook/ on your phone.
2. **iPhone (Safari)**: tap Share → **Add to Home Screen**.
   **Android (Chrome)**: tap ⋮ → **Install app** (or **Add to Home screen**).
3. Open Daybook from the home screen. It works offline after the first load.

## How it's built

Plain HTML, CSS and JavaScript modules. No build step and no dependencies to install.

```
index.html            app shell and tab bar
css/app.css           the Logbook look (light and dark)
js/app.js             routing and event handling
js/store.js           saving and loading (IndexedDB)
js/calc.js            targets, streak, progression, trends, check-in
js/today.js, train.js, eat.js, progress.js, settings.js   one file per screen
js/food-api.js        Open Food Facts and the barcode camera
js/data.js            starter foods, exercises and templates
sw.js                 offline cache
```

To run it locally, serve the folder with any static web server (ES modules don't load from `file://`) and open `http://localhost:<port>`.

When you change files, bump `VERSION` in `sw.js` so installed copies pick up the update.

## Notes

- Calorie targets use the Mifflin-St Jeor equation with an activity multiplier. Protein defaults to 0.8 g per lb of body weight. Treat them as starting points; the weekly check-in adjusts from there.
- Built-in food values are approximations based on USDA FoodData Central.
- `docs/design-options.html` is the design exploration this app was chosen from.
