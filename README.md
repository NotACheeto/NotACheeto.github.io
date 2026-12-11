# notacheeto.github.io

Personal site for Benjamin Markway. Each project is its own themed "world" that the page cross-fades into as you scroll, with small playable minigames along the way.

Plain HTML, CSS and JavaScript (ES modules). There's no build step, and GitHub Pages serves the files as they are.

## Run locally

ES modules don't load from `file://`, so serve the folder:

```sh
python -m http.server 8123
```

Then open http://localhost:8123.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The page: hero, one section per project, about, contact |
| `css/style.css` | All styles. World themes are registered `@property` colors on `body[data-theme]`, so they animate |
| `js/main.js` | Game window, hero night sky, best scores |
| `js/arcade.js` | Sound effects toggle, arcade progress (achievements), the Konami code and its warp into the secret Warp zone section |
| `js/fx.js` | Theme switching, the stretchy hero name, mouse-reactive backgrounds, ticker, drifting cells, monitor tilt, contour lines, stars |
| `js/attract.js` | Looping pixel scenes shown in each game's frame |
| `assets/img/` | Screenshots |
| `assets/og-card.png` | Link preview image (1200x630) |
| `js/games/kit.js` | Shared helpers and palette for the minigames |
| `js/games/*.js` | The minigames. Each exports `{ id, title, controls, start(canvas) }`, and `start` returns a `stop` function |
| `js/games/catch.js` | Cheeto Catcher, the bonus game that only appears in the secret Warp zone |

## Adding a game

1. Add `js/games/<id>.js` following the contract above. It draws on a 320x180 canvas.
2. Register it in `GAMES` in `js/main.js`.
3. Add a button with `data-game="<id>"` and `data-title="..."` in `index.html`.

## Secrets

The Konami code (arrows or WASD, then B A; on a phone, swipe then tap twice) warps into the hidden Warp zone and Dev room for that visit only. Clicking the moon five times, typing "cheeto" and clicking the BM logo seven times are hidden achievements. The Warp zone also holds a Cipher room, which checks answers to puzzles hidden around the regular site (by salted hash, so the answers aren't in the code), and a Blueprint page about how the site is built. Add `?keys` to the URL to see which keys the page receives.
