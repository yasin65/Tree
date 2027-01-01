# Kaj Planner Premium v11

## Task model
- Daily tasks are date-specific. The Daily screen always shows today's fresh list.
- At the next day boundary, unfinished daily tasks are archived as Pending, without being marked complete.
- Completed daily tasks are recorded in Done immediately; both completed and pending tasks are grouped by their original date.
- Done archive date rows are collapsed by default; open a date to see that day's tasks.
- Important tasks are separate from Daily. They can use a 5-day, 30-day, or no-deadline planning horizon.
- Important tasks do not expire or auto-delete. They remain until the user explicitly deletes them; completion is optional and reversible.
- Habits, notes, analytics, theme, focus timer, backup and restore remain available.

## Data safety
- Existing `kaj-v6` localStorage key and legacy migrations are preserved.
- Existing task, habit data (kept for backward compatibility), note, and history records are not cleared.
- Backup import/export includes the new `important` collection; older backups remain importable.

## App icons
- `icon-192.png` and `icon-512.png` are used by Android Chrome for installation and the home-screen icon.

## Install
Upload the six included files to the existing GitHub Pages repository, replacing the matching files. Keep any existing index.html and sw.js files unchanged. Keep the same origin/repository so existing browser localStorage remains available.


## Done History v11
- Done History is grouped by month, with the newest month first.
- The current month opens by default; older months stay collapsed.
- Expand All and Collapse All control all month and date groups.
- Existing task records and localStorage keys are preserved; no history is deleted.

## Voice (v13)
- Say "সাহায্য" or tap ? for the command list.
- Replace app.js and style.css. Tap the mic once and allow the microphone; it then starts when the app opens.
