# MFSWEB

A movie and series discovery site built with vanilla HTML, CSS and JavaScript on the TMDB API.

**Features:** live catalogue (now playing, popular, upcoming, top rated, popular series), debounced search, genre filters, details modal, official trailers (YouTube), "where to watch" by region (JustWatch via TMDB), My List and Recently Viewed (saved in the browser), responsive layout, keyboard-accessible cards and modals.

## Run it
1. Get a free API key at https://www.themoviedb.org/settings/api
2. Copy `config.example.js` to `config.js` and paste your key.
3. Open `index.html` (or serve the folder, e.g. `npx serve`).

Set `WATCH_REGION` at the top of `script.js` to change the country for "where to watch".

## Notes
- The key lives in client-side code, so treat it as public. Use a key you can rotate, or proxy requests through a small server for production.
- This product uses the TMDB API but is not endorsed or certified by TMDB.
