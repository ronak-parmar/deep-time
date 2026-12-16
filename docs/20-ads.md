# 20 Ads (AdMob)

AdMob app "Dino Match": `ca-app-pub-5244654412310526~2506824278`.

| Ad unit | ID | Where |
|---|---|---|
| Rewarded - extra moves | `ca-app-pub-5244654412310526/2999272155` | every opt-in "Watch a short ad" button: +5 moves (So close), double coins (win), refill lives |
| Interstitial - between levels | `ca-app-pub-5244654412310526/6661691707` | earned by play time, see Pacing below; only after a WIN, when the player taps Next/Home |

Code: `src/ports/ads.js` (`createAdPort`, `wrapAdMob`, `INTERSTITIAL_RULES`), plugin `@capacitor-community/admob` 8.4.2 (Capacitor 8).
The web build and tests use the mock. Consent (EEA/UK) uses Google's UMP form when required: set up the message in AdMob > Privacy & messaging.

## Pacing (src/ports/ads.js PACING, createAdPolicy)
Not tied to level numbers. Each finished level adds credit = minutes played / (4 min x mood); an interstitial needs credit >= 1.
- mood from the last 6 results: 75%+ won = 1, 50%+ = 1.5, below = 2.5; two losses in a row = no interstitials (and no credit) until a win
- never: in a player's first 20 minutes of play or first visit, in the first 3 minutes of a session, within 1 minute of returning to the app,
  within 5 minutes of a rewarded ad, after a loss, after a level that needed the extra-moves rescue, within 3 minutes of the last one
- caps: 4 per session, 5 per hour. State is kept in localStorage (lifetime play, sessions, last ad).

## Test vs live
Builds show **Google test ads** unless the GitHub repository variable `ADS_LIVE` is `1` (Settings > Secrets and variables > Actions > Variables).
Set it only for the production release. Never tap your own live ads.

## Manifest
`apk.yml` adds the `com.google.android.gms.ads.APPLICATION_ID` meta-data and the `com.google.android.gms.permission.AD_ID` permission
(the Play Console advertising ID declaration says the app uses the advertising ID).

## app-ads.txt
One line, at the **root** of the developer website set in the Play listing:

    google.com, pub-5244654412310526, DIRECT, f08c47fec0942fa0

A GitHub project page (`/deep-time/`) is not a root. Use a user site: repo `ronak-parmar.github.io` with `app-ads.txt` at its root,
then set the Play listing website to `https://ronak-parmar.github.io`. AdMob checks it after the app is live and linked to its store listing.
