# 23 · UI components check (16 Dec 2026)

Every screen was scanned at 360×640 and 412×915 (Galaxy S24 shape) for clipped text, things spilling out of their panels or off screen, overlapping buttons, small tap targets and tiny text. Each flagged item was then checked by eye in a screenshot. The scan script lives at `/tmp/audit.mjs` (sandbox) and can be re-run against `npm run dev`.

Status: **Fixed** = in this batch · **Open** = still to do · **OK** = flagged by the scan but fine (no action)

## Level goal (HUD Target plate)

| Item | Problem | Status |
|---|---|---|
| Goal icons in the Target plate | Icons and count chips sat on the wooden frame; with 3 goals the chips hung off the bottom edge | **Fixed**: goals sit only on the stone inside the frame (14 px rails), label on the top rail; measured at 360/393/412 wide with 1–3 goals |
| Target plate size | Smallest thing on the HUD, 134 px wide | **Fixed**: 156 px (Level plate 96→74 px); icons 30 px, counts 22 px |
| Goal at level start | Board appeared with no reminder of what to do | **Fixed**: goal card ("Dig 12 · Collect 9 · in 22 moves") that flies into the Target plate; tap skips |
| Progress feedback | Count only rolled down in the HUD | **Fixed**: matched gems / dug blocks / broken tiles fly into their goal, and the goal bumps |
| Nearly done | No signal | **Fixed**: 3 or fewer left → gold glow and a wiggle |
| Plaque header | "Dig up: Trilobite" read like the goal | **Fixed**: "Dig every block to find: Trilobite" |
| "Skip tutorial" button | Covered the Target and Moves plates | **Fixed**: moved below the HUD |

## Tips / intro cards

| Item | Problem | Status |
|---|---|---|
| Tip medallion | Always empty for non-booster tips (the drawing code had been commented out by a missing line break) | **Fixed** |
| Yuvi on result / shop screens | His bubble covers the bottom of the result card and the shop's last row and dock | Open: shrink or park him while a sheet is open |
| "Oh no..." on the lives screen when lives are full | Yuvi's line doesn't match "Ready to play!" | Open |

## Screens

| Screen | Problem | Status |
|---|---|---|
| Win / lose / out of lives | "Dig site" label clipped (63 px text in 59 px) | **Fixed** |
| Win | Green "Double coins (+25) · Watch a short ad" button wraps to 3 cramped lines | Open: one line ("Double coins") plus the AD tag |
| World map | Island card stats (0/150 · 0/450 · 0/3 fossils) ran past the wooden label | **Fixed**: wider card, 12 px stats |
| World map (412 wide) | The locked Carboniferous card sits under the Play button | Open: nudge cards away from the Play button zone |
| Island trail (412 wide) | The top node peeks out behind the back button | Open: fade the trail under the header |
| Shop | Descriptions squeezed into a narrow column (Brush wraps to 4 lines) and the price pill crowds the text | Open: description under the name at full width, or shorter copy |
| Dig site | "Next life in 24:47." wraps with the full stop alone on a line | Open |
| **Tall phones (S24, 412×915)** | Play, pre-level and result screens are letterboxed: the 360×640 stage leaves about 60 px dark at the top and 110+ px at the bottom | **Open, biggest one**: extend the era background and pin the HUD / booster bar to the real screen edges |

## Flagged by the scan, fine on inspection (OK)

- `.ptext__t` "clipped": hidden screen-reader copy behind painted-font titles (intended).
- Yuvi "off screen" on the left: he peeks in from the edge on purpose.
- Map cards "overlapping" settings buttons: they are behind the open sheet's scrim.
- No tap targets under 40 px; no text under 11 px.
