# Orrery Centrifuge

A browser game: separate ore with a centrifuge across two levels.

## Run locally

Option A: double-click `index.html`.

Option B (recommended, avoids browser file restrictions): open PowerShell in this folder and run

```
py -m http.server 8000
```

then open http://localhost:8000 in Chrome, Edge or Firefox.

## Controls

- Keyboard: arrow keys (see in-game instructions)
- Mouse / touch: drag on the canvas

## Files

| File | Purpose |
|---|---|
| index.html | Page and script loading order |
| style.css, polish.css | Styling |
| menu.js, levels.js, level2.js | Menu and levels |
| game.js, controls.js | Main loop and input |
| tide.js, retrograde.js, collectors.js | Game mechanics |
| hud.js, difficulty.js | HUD and difficulty |
| fx.js, audio.js | Visual and sound effects |
| endscreen.js, restart.js | Win, lose, restart |
| debug.js | Optional diagnostics (open with ?debug) |