# Google sign-in, sync, online counter

## Progress

Progress is kept in `localStorage` (in a Claude artifact, in its database). After Google sign-in (Settings → Account) it syncs through Firebase project `wortzack`, Firestore `data/users/{uid}`; the rules let only the owner in. Every record has a change time `u`, and the later one wins. Favourites marked while signed out (field `g`) are merged with the account's, not replaced. The Firebase SDK loads from `gstatic.com` only after sign-in or when the settings are open.

Without sign-in, progress moves between browsers, devices and the installed app (separate storage on iPhone) through Settings → Data: copy/paste or save/open a file.

## Setup for a domain

- Firebase → Authentication → Settings → Authorized domains: add the domain (`localhost` is already there).
- If the browser key is restricted by HTTP referrer (Google Cloud → APIs & Services → Credentials), allow:
  - `https://wortzack.github.io/*`, the site;
  - `https://wortzack.firebaseapp.com/*`, where the sign-in page and its iframe live. Without it the window says "The requested action is invalid" and `getProjectConfig` answers 403;
  - `http://localhost:*` for development.

## Online counter

The header shows how many people are online, guests included. While the page is visible, the device writes `presence/{id}` = `{ t: server time }` once a minute: the uid when signed in (SDK), otherwise a random `g_` + 20 characters kept in `localStorage` (REST API). Marks younger than 2.5 minutes count (`runAggregationQuery`). The mark is deleted when the page is hidden or closed, or on sign-out. It holds no name or email.

Firestore rule, next to the one for `data/users`:

```
match /presence/{id} {
  allow read: if true;
  // only the server time; a signed-in user under their uid, a guest under "g_" + 20 letters or digits
  allow create, update: if request.resource.data.keys().hasOnly(['t'])
    && request.resource.data.t == request.time
    && ((request.auth != null && request.auth.uid == id) || id.matches('g_[A-Za-z0-9]{20}'));
  allow delete: if (request.auth != null && request.auth.uid == id) || id.matches('g_[A-Za-z0-9]{20}');
}
```

Anyone can write a guest mark, so the number can be inflated; nothing else is affected.
