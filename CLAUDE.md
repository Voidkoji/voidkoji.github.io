# Guide for changing this site with AI

This is Priyam Kundu's portfolio. It is live at https://voidkoji.github.io, and every push to `main` in https://github.com/Voidkoji/voidkoji.github.io puts it online.

Paste this file into Claude, together with the file you want to change, and ask in plain words. It works with the free plan because every part is small and separate.

**For the person:** paste this file, then the file named in the table, then your request. Replace the file with the answer, restart start.bat, and run `npm test`. If it looks wrong, paste the error back.

| To change | Send this file along |
|---|---|
| How one section looks | `site/pieces/<name>/piece.css` |
| What one section shows, or its form in the Wardrobe | `site/pieces/<name>/piece.js` |
| Colours, weather, what the student wears | `site/outfits/<name>.json` |
| Fonts, buttons, the menu, colours used everywhere | `site/base.css` |
| The town, clouds, kite, crows, train | `site/world/world.js` (and `shaders.js` for light and colour) |

Requests that work well:

- "Make a new outfit called Exam week: 3 a.m. blue, almost dark, desk-lamp yellow accent. Give me the whole JSON file." (send `site/outfits/winter.json`)
- "Make a new piece called Gear that lists my camera and lenses, each with a picture and what I use it for." (send `site/pieces/_template/piece.js` and `piece.css`)
- "In the photo train, show the shutter speed under each title." (send `site/pieces/photos/piece.js`)
- "Write the story for this episode from my notes. Keep it honest and short: the problem, what I built, what was hard." (send your notes)

---

## For the AI: how the project works

Plain HTML, CSS and JavaScript modules. **No dependencies, no build tools, no framework: keep it that way.** Node 18 or newer. `npm start` runs it, `npm test` checks it.

**Flow.** `content/*.json` + `site/pieces/*/piece.js` go through `server/build.js`, which writes `site/index.html`. The browser then loads `site/main.js`, which starts the painted world and calls each piece's `mount`. `site/index.html` is generated: never edit it by hand.

**Pieces.** A piece is a folder in `site/pieces/`. The folder name is its id. `piece.js` has a default export:

| Key | Meaning |
|---|---|
| `name`, `about` | shown in the Wardrobe |
| `nav` | label in the site menu, `''` for none |
| `ground` | `'paper'` (white sheet) or `'sky'` (transparent, over the painting) |
| `fixed` | `'first'` or `'last'`, only for opening and ending |
| `settings` | fields for the whole piece |
| `items` | `{ one, many, title, picture, fields }` for lists of things |
| `render(ctx)` | returns `` html`...` ``. Runs on the server: no `document`, no `window` |
| `mount(el, ctx)` | optional, runs in the browser |

Field: `{ key, label, type, help, default, required, lines, options, min, max, fields }`. Types: `text`, `long`, `toggle`, `date`, `url`, `number`, `choice`, `list`, `rows`, `image`, `video`. The Wardrobe draws the form from these, and `server/check.js` cleans what comes back. A field that is not listed is not saved.

`render` gets `{ settings, items, site, all, outfit, outfits }`. `mount` gets `{ settings, items, all, site, world, wear, toast }`; `items` is filled only for photos, so read other lists from the page.

Helpers in `site/lib/html.js`: `` html`` `` (makes every value safe), `text(s)` (the simple formatting), `link(u)` (wrap every href and src from content), `outside(u)`, `small(src)` (the 1000 px copy of an upload), `day('2027-01-02')`. Never use `raw()` on anything a person typed.

**Uploads** live in `site/media/`: `x.webp` (up to 2000 px) and `x-s.webp` (up to 1000 px).

**Seasons.** `site/lib/seasons.js` works out which semester is on air from the dates in `content/episodes.json`.

**Outfits.** One JSON per outfit. `student` is `summer`, `monsoon`, `festival` or `winter` (the four drawings). `hanger` is the same names or `plain`. `still` is the picture shown while the town loads: also one of the four names, whichever looks closest. `notes` is three short lines for the character sheet, in the order the drawing points at them: summer camera, bag, shirt; monsoon umbrella, raincoat, boots; festival sparkler, kurta, a thought; winter chai, scarf, hoodie. `ui` holds page colours: `accent` with readable `accentInk` on it, `accentText` (the accent, dark enough to read as text on white), and the train's `train`, `band` (white text sits on it) and `stripe`. In `world`, a list of four values means **day, golden hour, dusk, night**; one value means all day.
- Sky: `top`, `mid`, `low`, `haze`, `glare`, `streaks`, `stars`, `moon`, `sunPower`
- Clouds: `lit`, `shade`, `deep`, and `tower` (1 = one big cloud, 0 = overcast)
- Light on the town: `sun`, `shadow` (tint shadows, never grey or black), `golden` (0 high sun, 1 low sun from the right), `night` (0 to 1, switches windows on), `rim`, `rimPower`, `lamp`, `ink`
- Distance: `farLit`, `farShade`, `fogC`, `fog`, `air`, `mist`
- Weather: `rain`, `rainC`, `wet`, `wind`, `kite`, `lanterns`, `fire` (fireworks), `party` with `partyOn` (strings of lights)
- Your name in the sky: `titleFace`, `titleFoot`, `titleShadow`. It must stay readable against `top` and `mid`.

**World.** `world.js` draws layers back to front in `draw()` and `town()`. Positions are in window heights: `u` from the middle, `v` from the bottom. Each layer has a depth; 1 moves with the page.

**Design rules.** Ink outlines (`--ink`), white paper (`--paper`), one accent. Headings in `--display`, text in `--body`, pencil notes only in `--hand`. On the sky, white letters with an ink edge (`.title` or `.cut`); longer text goes on paper (`.lead`). Sentence case. No drop shadows, gradients behind text, or emoji. Start every rule in a piece's CSS with `.piece-<id>`.

**Always:** give whole files back, not fragments. Keep it working at 360 px wide, by keyboard, and with `prefers-reduced-motion`. Keep existing ids and field keys, or saved content is lost. Write like a person: say what things are, no hype, no invented achievements.
