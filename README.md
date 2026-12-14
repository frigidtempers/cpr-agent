# Cyberpunk RED Agent (for Smartphone Widget)

Module ID: `cpr-smartphone-agent`. Manifest: `https://raw.githubusercontent.com/frigidtempers/cpr-agent/main/module.json`

Turns GlitchSmith's **Smartphone Widget** into a Cyberpunk RED Agent.

- **Sold in the phone's own App Store**: the Agent apps are listed in the Smartphone Widget's App Store with their
  prices on the buttons. Tapping one shows its description and price; confirming has the GM's client charge the phone's
  primary bank account (Smartphone Widget banking), install the app on that phone, and (optional) add the matching Agent
  App item from the *Companion Items* compendium to the character's sheet. An optional separate **Z-Store** app does the
  same with full descriptions.
- **Data Pool app**: *Ask Alex Anything* (search, pre-installed) reads a searchable wiki: corporations, gangs, Night
  City 2045 factions, people and places of interest and critical injuries, with links between entries. *Big SAAI* is
  not a second browser: it is Ziggurat's add-on that upgrades the Agent's SAAI bonus from +2 to +3 Library Search,
  and its app page shows whether the upgrade is installed.
- **The phone's own apps**: on first load the module renames the Smartphone Widget's built-in apps to their Cyberpunk
  RED names — Messages becomes **BabelChat**, Banking becomes **BangMe!** and Social becomes **The Garden** — keeping
  any custom names the GM already set. BabelChat is pre-installed; The Garden and BangMe! are sold in the App Store
  and install the built-in apps, so each has one tile, not a second launcher.
- **Working apps**: ZPost shows its app page (email; the widget has no mail screen yet), HusTool rolls errands on the
  GM's side and pays 10eb into the bank, WatchBox arms/alerts with GM whispers, Brainwasher rolls therapy time,
  Handprint and Retina Scanner save scans of a targeted token, and Roach Race is a playable betting game: solo races at
  house odds, a shared multiplayer room with a 30-second betting window, and a free practice mode. Bets come from the
  phone's bank and every payout waits in a GM approval queue. Elftracker, Virtual Barbeque and Shining Finger show
  their app page.
- **GM tools**: Configure Settings → *Agent apps → Manage apps & prices* to give or take apps from any phone for free
  and override prices. *Agent apps → Review pending payouts* approves Roach Race winnings into the bank or rejects them
  and refunds the stake. The Roach Race minimum and maximum bets and the multiplayer pool/house payout mode are also
  world settings.

The GM must be online for purchases and errands (the widget's bank only accepts changes from the GM).

## Private data

The Data Pool content is **not** in this module. It's read from `cpr-companion-data/datapool.json` in the GM's Data
folder, a private file made for one table under Level Up Software's permission for private, non-commercial use.
App descriptions come from the *Companion Items* compendium built by the Cyberpunk RED Companion Importer (DM Bank).

Requires: Smartphone Widget (GlitchSmith). Recommended: Cyberpunk RED Companion Importer (DM Bank).
