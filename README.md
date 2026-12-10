# notacheeto.github.io

Personal site for Benjamin Markway, built as a pixel-art arcade. Each project comes with a small playable minigame.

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
| `index.html` | The page: hero, projects, about, contact |
| `css/style.css` | All styles |
| `js/main.js` | Game window, hero sky, icons, best scores, easter egg |
| `js/attract.js` | Looping animations on the project cards |
| `js/games/kit.js` | Shared helpers and palette for the minigames |
| `js/games/*.js` | The four minigames. Each exports `{ id, title, controls, start(canvas) }`, and `start` returns a `stop` function |

## Adding a game

1. Add `js/games/<id>.js` following the contract above. It draws on a 320x180 canvas.
2. Register it in `GAMES` in `js/main.js`.
3. Add a button with `data-game="<id>"` and `data-title="..."` in `index.html`.
