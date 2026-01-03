# Creative Utilities (Next.js)

Three local-first tools in one page:
- **Mood Journal Analyzer** – sliders for mood/energy/stress, freeform notes, trend charts, and quick insights.
- **Recipe Mixer** – save recipes, scale servings on the fly, and auto-sum shopping lists.
- **Color Palette Builder** – upload an image, extract a palette, save favorites, and copy CSS/SASS variables.

## Requirements
- Node.js **20.9+** (Next.js 16 requires this). Current repo Node is 18.17.1; upgrade with `nvm use 20` (or install 20.x) before running locally.
- npm is already configured; dependencies are in `package-lock.json`.

## Run the app
```bash
npm install
npm run dev
```
Then open http://localhost:3000

## Data + privacy
- All data (moods, recipes, palettes) is stored in `localStorage` only—no backend calls.
- Clearing browser storage will reset saved items.

## Project structure
- `app/page.tsx` – all three utilities and their UI logic.
- `app/layout.tsx` – global metadata and fonts.
- `app/globals.css` – light global styling on top of Tailwind.

## Notes
- If charts fail to render, ensure scripts are allowed; they rely on `react-chartjs-2` and run only on the client.
- Palette extraction happens in-browser via `<canvas>`; uploaded images never leave the device.
