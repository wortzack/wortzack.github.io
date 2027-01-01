# Analytics

Google Analytics 4, with consent only (GDPR). It runs only on the https site (not inside Claude, on localhost or from a file) and only when `GA_ID` is set in `js/analytics.js`.

- On the first visit a bar asks, with two equal buttons ("No, thanks" / "Allow"); not during an exercise. The answer is kept in `localStorage` under `wortzack.stats`. Before "Allow" nothing from Google loads and no cookie is set.
- The answer can be changed in Settings → Data; refusing deletes the `_ga*` cookies.
- Ads and Google Signals are off.
- The app is one page, so each screen is sent as a `page_view`: `/`, `/pos/verb`, `/topic/inf`, `/round/inf/choice` (plus `/fav` or `/err`), `/done/inf/choice`, `/stats`, `/settings`, `/dict` (the search), `/dict/word` (a word's page: not which word, nor what was typed).

What is collected and how to withdraw consent is told in `privacy.html`.

In Google Analytics: Admin → Data collection and modification → Data retention: 2 months; keep Google Signals off.
