# Night Market Index: Apps & Software -> Smartphone Widget

Source list: **Night Market Index v1.24, pages 19-20**, the "Apps and Software" table (24 entries).
Rule text was pulled from each entry's source book, not from the index. Page numbers below are the
**printed** page numbers in each PDF.

The goal of this document is to answer two questions for each app:

1. What does the book actually say it does?
2. How would it work as a `cpr-smartphone-agent` app, using the patterns already in this module
   (`catalog.js` -> `classFor()` -> `AgentBase` subclass, bank calls through `executeAsGM`,
   actor flags for per-character state, world settings for shared state)?

Status legend: **Done** = already implemented and wired into the catalog; **Flavor** = listed and
openable but only shows a description; **Missing** = not in the catalog at all.

---

## 1. Status table

| # | App | Cost | Source | Status in module |
|---|-----|------|--------|------------------|
| 1 | 4Tify | 100eb (Premium) | BC 13 | **Missing** |
| 2 | Ask Alex Anything | 0eb | AAA 7 / IR5 29 | **Done** (`search`) |
| 3 | BabelChat | 0eb | AAA 7 / IR5 29 | **Done** (reskins Messages) |
| 4 | BangMe! | 10eb | AAA 7 / IR5 29 | **Done** (reskins Banking) |
| 5 | Big SAAI | 100eb | AAA 7 / IR5 29 | **Done** (SAAI upgrade: +3 Library Search) |
| 6 | Brainwasher | 50eb/month | AAA 7 / IR5 29 | **Done** (`therapy` roll) |
| 7 | Digital Gladiator | 20eb | BC 12 / Sego 5 | **Missing** |
| 8 | Elflines Online | 50eb | Elf1 5 / IR1 44 | **Missing** |
| 9 | Elflines Online Elftracker | 50eb | AAA 8 / IR5 30 | **Flavor** |
| 10 | The Garden | 0eb | AAA 8 / IR5 30 | **Done** (reskins Social) |
| 11 | Handprint Scanner | 20eb | GQ 6 | **Done** (`scan:handprint`) |
| 12 | HusTool | 20eb | AAA 8 / IR5 30 | **Done** (`hustool` errand) |
| 13 | NCPD Crime Database | 500eb | BC 13 | **Missing** |
| 14 | Retina Scanner | 50eb | GQ 7 | **Done** (`scan:retina`) |
| 15 | Roach Race | 20eb | AAA 8 / IR5 30 | **Done** (`roach`) |
| 16 | Segotari Agent Game | 20eb | Sego 12 | **Missing** |
| 17 | Segotari Mindgames Chip | 50eb | Sego 12 | **Missing** |
| 18 | Segotari RUSH Game (Used) | 20eb | Sego 12 | **Missing** |
| 19 | S RUSH Revolution Game | 50eb | Sego 12 | **Missing** |
| 20 | Shining Finger | 50eb/month | Mix 16 | **Flavor** |
| 21 | Trauma Team MedScan | 20eb | BC 14 | **Missing** |
| 22 | WatchBox | 50eb | AAA 8 / IR5 30 | **Done** (`watchbox`) |
| 23 | Ziggurat City Database | 100eb | BC 14 | **Missing** |
| 24 | ZPost | 0eb | AAA 8 / IR5 31 | **Flavor** (email; no mail screen yet) |

Abbreviations: AAA = *All About Agents* (reprinted in Interface RED 5 pp. 26-32; IR5 printed page =
physical page - 1), BC = *Black Chrome*, GQ = *Going Quiet*, Sego = *Segotari Power*, Mix = *Mixing
Drinks, Changing Lives*, IR1 = *Interface RED Volume 1*, Elf1 = *Elflines Online* book 1.

**Nine apps are missing.** They fall into three families:

- **Utility / scan:** 4Tify, NCPD Crime Database, Trauma Team MedScan, Ziggurat City Database.
- **Games:** Digital Gladiator, Elflines Online, Segotari Agent Game, Segotari Mindgames Chip,
  Segotari RUSH Game (Used), S RUSH Revolution Game.
- **Flavor upgrades:** Elftracker and Shining Finger are openable but do nothing yet.

---

## 2. What each app does, from the source

### 4Tify — Black Chrome p. 13, 100eb
Flavor: a home-security scanner that finds the weak points in doors, walls and windows so you can
"turn your home into a fortress." The rules text admits it is "absolutely useless for its intended
purpose."

Mechanics: spend **5 minutes** scanning a section of cover while you and the Agent stay within
**1 m/yd** of it. The next damage dealt against that cover gets **+1d6**.

### Digital Gladiator — Black Chrome p. 12 (also Segotari Power p. 5), 20eb
Flavor: two Agents link for a head-to-head virtual arena duel. The winner's Agent is safe; the
loser's Agent takes a power surge and is **destroyed beyond repair**. If the loser was on an
Internal Agent, they also take the **Brain Injury** Critical Injury. Because replacing an Agent is
expensive, people play for money.

Mechanics: each player builds a **Rank 4 Solo** using the Complete Package method (CP:R p. 78):
**62 STAT points, 86 Skill points, 2,550eb** of gear (no explosives), Humanity above 0. A match is
a single fight to the death in a GM-designed arena, cannot be stopped once started except by mutual
agreement, and ammo is restored afterward. The winner's Gladiator resets to its pre-match state.

### Elflines Online — Interface RED 1 p. 44 (also Elflines Online book 1 p. 5), 50eb
Flavor: the Segotari MMO. Players are elves in the Elflands, fighting the Miasma and other players
on CitiNet servers.

Mechanics: an ELO character is a Complete Package character with **50 STAT points, 60 Skill
points, no LUCK**, STATs between 3 and 8 at creation, max skill 6 at creation, free Language
(Elven) 4, and **200gp** of starting gear. gp is a separate currency (**1eb = 100gp**, buyable at
any time). A subscription costs **20eb/month per character**, included with Generic Prepak or
better lifestyles. Playing needs a **Segotari RUSH Revolution braindance headset (500eb)** and the
**Elflines Online app (50eb)**. High-rank accounts trade for real money (Rank 10 ~ 500eb).

### NCPD Crime Database — Black Chrome p. 13, 500eb
Flavor: links the Agent camera to NCPD records. Upload a photo; get an alert if the people in it
are wanted, have bounties, or have a criminal record. The NCPD also gets the photo and its metadata.

Mechanics: requires **CitiNet access in Night City**. A "records request" takes **1 hour** and
returns only what the NCPD has publicly on file.

### Trauma Team MedScan — Black Chrome p. 14, 20eb
Flavor: snap a photo of an injury and a Trauma Team Remote Specialist walks you through home care.
Trauma Team is not liable for your malpractice.

Mechanics: requires **CitiNet**. The app itself is free to use; guidance costs extra:
- **100eb**: specialist stays connected for **1 hour**, **+1 to First Aid or Paramedic** checks to
  Stabilize or perform a Quick Fix.
- **500eb**: specialist guides a single **4-hour** treatment/installation/bodysculpt/surgery, **+1
  to the Medical Tech or Surgery** check.
- **Trauma Team Executive** subscribers get the service free once the app is bought (access can be
  revoked for misuse).

### Ziggurat City Database — Black Chrome p. 14, 100eb
Flavor: a one-stop guide to whatever city you are in, from restaurants to concerts to sex workers,
allegedly assembled through illicit contacts. **Each city is sold separately.**

Mechanics: owning the database for a city gives **+1 to all Local Expert Skill Checks** relating to
that city's communities and neighborhoods.

### Segotari game lines — Segotari Power pp. 5-12
These are not single apps but **game libraries**. The NMI prices them as software:

- **Segotari Agent Game — 20eb (Sego 12).** The "Segotari Agent" brand: mobile-console-era games
  sold on any Agent. The book gives a Top 20 list (Arctic Oil Rig Defender, Crossword King,
  Detective Perfect, Dice Stacker, Elflines, Glove tha Dawg, Hackman Trilogy, Kung Fu Fighter, Ronin,
  ScholAR Home Learning, Stephanie the Seductive Stenographer, Ultra RoboWrestler, Virtual Villains,
  Wrecca, Digital Gladiator, Double Life, Elflines Explosion Fantasy, Elftracker, Meteor Blocks:
  Revenge!, My Biotechnica Greenhouse, My Mini Village, Playerz's Club Connect, Roach Race, Sword of
  Victory, Symphonic Pinball, Tactics: Boots on the Ground, Triple Seven Lucky Casino...).
- **Segotari Mindgames Chip — 50eb (Sego 12).** 2020 chipware that turned a neural link into a
  mobile console. A Top 20 list of short AR/VR experiences (Alone in the Alps, Hammer of God,
  Kibble Kitchen: World Chef, Mr. Query trivia, Solar Hoops, Stormchasers, Learn to Scuba with
  Monika North, Defend the Core, etc.).
- **Segotari RUSH Game (Used) — 20eb (Sego 12).** A used home-console game for the Segotari RUSH.
- **S RUSH Revolution Game — 50eb (Sego 12).** A game for the RUSH Revolution (2040 console, the
  one with braindance touch/smell). The NMI's "S" is the truncated "Segotari".

Segotari Power pp. 11-12 also prints five **table-side minigames** inspired by the games: Dice
Stacking, Inyo (Shadowstar), The Main Character (Nebulax: Star Ace), Parlor Panic (Chateau
Frankenberg), and Tactical Overwatch (Tactics: Boots on the Ground). These are rules for the group,
not software, but they are ideal fodder for chat-card helpers.

### Already-implemented apps (for reference)
- **Ask Alex Anything** — `DataPoolApp` search over the local CitiNet/Data Pool.
- **Big SAAI** — upgrade status page; its install switches Ask Alex's SAAI badge from +2 to +3
  Library Search. It is not a second browser.
- **BabelChat / BangMe! / The Garden** — the widget's built-in Messages / Banking / Social apps,
  renamed once by the module and sold as installs (`target` entries), so each has one tile.
- **ZPost** — flavor page for the email app; the widget has no mail screen yet.
- **HusTool** — errand roll, 10eb paid by the GM.
- **WatchBox** — arm/disarm room alarm flag.
- **Brainwasher** — therapy roll (even = day early, odd = day late).
- **Handprint / Retina Scanner** — save a target's scan to an actor flag for Tech crafting.
- **Roach Race** — full solo/practice/multiplayer betting game (v0.4.0).
- **Elftracker / Shining Finger** — flavor description only.

---

## 3. Proposed adaptations

Design rules applied to every proposal:

- Money moves **only on the GM client** (`executeAsGM`), with deterministic request IDs, exactly
  like the Roach Race bank calls. Services charge immediately; **winnings and refunds go to the
  pending payout queue** and wait for GM approval.
- Per-character state lives in **actor flags**; shared rooms and queues live in **world settings**.
- Anything that needs the net (NCPD, MedScan, ELO, City DB, RUSH online) is gated by the existing
  `noSignal()` / CitiNet check.
- Timers use `game.time.serverTime`. A 1-second active-GM tick already exists for Roach Race and can
  service due notifications for other apps.
- New catalog entries get a `kind`, a class in `agent-apps.js`, and a `classFor()` mapping.

### 3.1 4Tify — `kind: "fortify"` — effort S

**Catalog**

```js
{ key: "4Tify", name: "4Tify", price: 100, icon: "fas fa-shield-halved",
  color: "#4a6fa5", kind: "fortify", maker: "4Tify SecSystems" }
```

**App flow**

1. Target a token (the cover) or use a free-text label.
2. Press **Scan cover** — records `{ tokenId, name, readyAt: now + 5min }` on the actor flag
   `fortify`.
3. While scanning, show a countdown. The app does not enforce the 1 m/yd range; the GM does.
4. When ready, show **Fragile points mapped** and a **Roll +1d6** button that posts a chat card
   (`1d6` + the cover name) and clears the record. One use per scan.

**Why this shape:** it is pure client state, no bank, no socket, and it maps the book's "scan, then
bonus damage" loop directly. The flavor line ("useless for its intended purpose") is a nice touch
in the footer.

### 3.2 Trauma Team MedScan — `kind: "medscan"` — effort S/M

**Catalog**

```js
{ key: "TraumaTeamMedScan", name: "Trauma Team MedScan", price: 20,
  icon: "fas fa-kit-medical", color: "#c62828", kind: "medscan",
  maker: "Trauma Team North America" }
```

**App flow**

- Header shows CitiNet status and whether the actor is a **Trauma Team Executive** (actor flag or a
  world setting list).
- **Remote Specialist (100eb, 1 hour):** charges the phone bank via `executeAsGM`, then applies a
  timed Active Effect `+1 First Aid / Paramedic (Stabilize, Quick Fix)` with `duration` in seconds.
  Executive: free.
- **Surgical Consult (500eb, 4 hours):** same, but `+1 Medical Tech / Surgery` for one treatment.
- Both buttons disable while a consult is active; show the remaining time.
- If the charge fails (no funds), show the bank error and do not apply the effect.

**Server:** only a `medscanBuy` handler that validates the tier, charges the bank, and returns the
new balance. The effect itself is applied client-side (it is an actor document update the owner can
make).

### 3.3 Ziggurat City Database — `kind: "citydb"` — effort M

**Catalog:** one app, 100eb. Per-city unlocks are in-app purchases (the book sells cities
separately, so a single catalog price cannot express it).

```js
{ key: "ZigguratCityDatabase", name: "Ziggurat City Database", price: 100,
  icon: "fas fa-city", color: "#6a4c93", kind: "citydb", maker: "Ziggurat" }
```

**App flow**

- City list from a small built-in table (Night City, plus a GM-editable list in a world setting).
- Owned cities are stored on the actor flag `citydb: ["night-city", ...]`.
- **Unlock city (100eb, GM-configurable):** `executeAsGM` charge, then append the id.
- Selecting an owned city:
  - shows the Data Pool `places` entries whose `subtitle` matches the city (reuses
    `searchDataPool` / `renderBody`), and
  - offers **Roll Local Expert (+1)** which posts a chat card, and/or an Active Effect toggle
    `+1 Local Expert (City)`.
- Night City can be included free with the app to keep it useful out of the box.

**Why this shape:** it reuses the Data Pool loader that Ask Alex Anything already uses, and the
per-city purchase matches the book's "sold separately" rule.

### 3.4 NCPD Crime Database — `kind: "ncpd"` — effort M

**Catalog**

```js
{ key: "NCPDCrimeDatabase", name: "NCPD Crime Database", price: 500,
  icon: "fas fa-user-shield", color: "#1565c0", kind: "ncpd", maker: "NCPD" }
```

**App flow**

1. Target a token (or pick an actor from a dropdown) and press **Run records request**.
2. Requires CitiNet. Stores `{ targetId, targetName, requestedAt, dueAt: now + 1h }` in a **world**
   setting so the request survives reloads and is visible to the GM.
3. The app shows "Request filed. Results in 59:12."
4. When `dueAt` passes, the result appears:
   - If the target actor has an `ncpdRecord` flag (set by the GM): show wanted status, bounty,
     charges.
   - Otherwise: "No public record on file" with a small random chance of a minor record, so the app
     is not a dead end in a sandbox.
5. **Metadata notice:** a footer line that the NCPD received the photo and metadata, plus an
   optional whisper to the GM when a **player** is scanned. That is a free story hook.

**Server:** an `ncpdRequest` handler that records the request and (optionally) whispers the GM. The
1-hour completion can be computed lazily on render — no timer needed.

### 3.5 Segotari game libraries — `kind: "segotari:<shelf>"` — effort M (then content packs)

The four Segotari game SKUs are **separate products**. Each gets its own catalog entry, price, icon
and store row, and buying one installs only that app. There is **no hub product, no free container,
and no prerequisite**. They share one implementation class (`SegotariLibraryApp`) so the shelves
look and behave the same; the `kind` suffix picks the shelf to open first.

| Catalog entry | Key / kind | Price | Shelf and content |
|---|---|---|---|
| Segotari Agent Game | `SegotariAgentGame` / `segotari:agent` | 20eb | 3 playable microgames + Top 20 blurbs |
| Segotari Mindgames Chip | `SegotariMindgames` / `segotari:mindgames` | 50eb | AR microgames; sets `mindgamesChip: true` |
| Segotari RUSH Game (Used) | `SegotariRushUsed` / `segotari:rush` | 20eb | 1 playable + "worn" flavor |
| S RUSH Revolution Game | `SegotariRushRevolution` / `segotari:revolution` | 50eb | 2-3 playable + full descriptions |

```js
{ key: "SegotariAgentGame", name: "Segotari Agent Game", price: 20,
  icon: "fas fa-gamepad", color: "#2f6f4e", kind: "segotari:agent", maker: "Segotari" }
```

**Behavior**

- Opening `cpra-SegotariAgentGame` shows the Agent shelf. If the actor also owns another Segotari
  library, that app's shelf appears as an extra tab (the class reads the installed app ids), but
  nothing is unlocked or charged by the tabs.
- Each shelf is a grid of `cpra-tile` cards (the same look as the Data Pool home screen); playable
  titles open a small view, non-playable ones show the book's blurb.
- Roach Race, Digital Gladiator, Elflines Online and Elftracker are **not** part of this family and
  stay standalone. A library may show a cosmetic "More from Segotari" row linking to installed
  Segotari apps, but it never gates them.

**Microgames worth building** (cheap, high value):

1. **Triple Seven Lucky Casino** — a 3-reel slot machine. Optional real-eb stake (min/max from the
   Roach settings) that goes through the **same pending payout queue** and GM approval. This is the
   single best fit: it reuses `roachPayouts`, `roachApprovePayouts`, and the deterministic
   `requestId` pattern, and gives the Casino shelf a reason to exist.
2. **Dice Stacking** — roll d6s, stack on a max roll; a collapse inside 7 minutes = random Critical
   Injury to the Head. A chat-card helper with a "collapse" button.
3. **Tactical Overwatch** — DV15 Tactics Action -> +1 Complimentary Bonus to each crew member
   (Active Effect or chat card with a "spend" button).
4. **Mr. Query** — a trivia question bank; wrong answer = harmless shock flavor.
5. **The Main Character / Inyo** — small session trackers (who holds the chess piece / who has an
   Inyo token) as a shared world flag.

**Recommendation:** ship Segotari Agent Game + Triple Seven + one arcade title first; add the other
shelves and titles as content.

### 3.6 Elflines Online — `kind: "elflines"` — effort L

**Catalog**

```js
{ key: "ElflinesOnline", name: "Elflines Online", price: 50,
  icon: "fas fa-hat-wizard", color: "#3d9a3d", kind: "elflines", maker: "Segotari" }
```

**Tabs**

1. **Character** — create an ELO character on the actor flag `elo`:
   - Name (elfname), 50 STAT points, 60 Skill points, no LUCK, STATs 3-8 at creation, max skill 6,
     free Language (Elven) 4, 200gp of gear.
   - A simplified sheet is enough: 10 STATs, a skill list from IR1 p. 41, an inventory of gp items.
   - Rank/title at Rank 3 based on the highest STAT (IR1 p. 44).
2. **Wallet** — gp balance and `1eb = 100gp` exchange. Buying gp charges the bank via `executeAsGM`
   and credits gp; selling gp credits eb. Log every exchange to chat so the GM can audit it. The
   **20eb/month subscription** is a flag with a due date (included at Generic Prepak+ lifestyle).
3. **Delve** — pick a dungeon difficulty, resolve a short seeded encounter chain (reuse the
   `race.js` seeded-RNG style): monsters, loot, gp, a boss; "death" applies Revive Sickness. This is
   the playable core and it does not need a full combat engine.
4. **Social** — once this exists, **Elftracker** stops being flavor: it shows the same character's
   stats, server news, chat, and trade requests.

**Caveat:** eb -> gp -> eb is a money-laundering loop if the rates are not enforced. Keep the
exchange one-way by default (buy gp), or require GM approval for selling gp back.

### 3.7 Digital Gladiator — `kind: "gladiator"` — effort L

**Catalog**

```js
{ key: "DigitalGladiator", name: "Digital Gladiator", price: 20,
  icon: "fas fa-skull-crossbones", color: "#8e24aa", kind: "gladiator",
  maker: "Segotari" }
```

**Roster (per actor flag `gladiator`)**

- A compact Rank 4 Solo block: Body/Ref/Dex/Will/Move/Int/Tech/Cool/Emp/Luck, a handful of combat
  skills (Handgun, Shoulder Arms, Brawling, Evasion, Athletics, Stealth, Tactics), HP, armor, and a
  2,550eb loadout tier (weapon quality, armor, cyberware) rather than a full item build. Provide a
  **Quick build** button that spends the 62/86/2,550 budget automatically, plus manual editing.
- Humanity > 0 is enforced at save time.

**Duel room**

- Reuse the Roach Race room pattern: one shared room per world, phases
  `idle -> open (challenge accepted) -> locked -> fighting (~10s) -> results -> idle`.
- A deterministic `scripts/gladiator.js` sim (seeded from `game.time.serverTime` + room id) resolves
  rounds: initiative, attack vs DV, damage vs armor/HP, until one Solo drops. Stream round events
  over the 10 seconds so both players and spectators watch the same fight.
- Optional **eb wager** (min/max) with the same pending-payout queue; the book's real stake is the
  Agent, but cash stakes are common in the fiction.

**Consequence**

- Loser: set `agentFried: true` and show "Agent destroyed beyond repair" with a **Replace Agent**
  flow (GM confirms; the phone can wipe installed apps or mark the device dead).
- Internal Agent loser: whisper the GM to apply the **Brain Injury** Critical Injury.
- Winner: reset to pre-match state (the sim already restores ammo).

**Why this shape:** it reuses the room/payout/tick machinery that Roach Race just proved out, and
the deterministic sim keeps every client in sync without trusting a local roll.

### 3.8 Flavor upgrades (optional)

- **Elftracker (50eb):** becomes the ELO companion described above. Until ELO exists, add a small
  "server status" and "your elf" card so it is not empty.
- **Shining Finger (50eb/mo):** a tasteful companion/dating app — matches, chat, and a "date"
  scene that is handled off-screen. Keep it consent-forward and non-explicit; the book's text is
  deliberately "use your imagination."
- **Brainwasher:** add the 7-day streak tracker the rules imply, so the roll has context.
- **WatchBox:** add a real 5-minute countdown and a GM alarm whisper instead of a manual button.
- **Virtual Barbeque (500eb):** a small grill minigame or a "who is at the BBQ" social card.

---

## 4. Cross-cutting notes

- **Bank policy.** Services (MedScan, city unlocks, gp purchases, ELO subscription) charge
  immediately through `executeAsGM` with stable request IDs. Wagers, winnings and refunds go through
  the pending payout queue. Do not mix the two.
- **Signal.** Gate NCPD, MedScan, ELO, City DB and RUSH online features with the existing
  `noSignal()` check. 4Tify, WatchBox and offline games work without CitiNet.
- **Timers.** Use `game.time.serverTime` only. Lazy evaluation on render is enough for the 1-hour
  NCPD request; the active-GM tick can whisper when it completes.
- **Shared state.** Digital Gladiator, the casino and any "one room per world" feature reuse the
  Roach room shape: world setting + `serial()`-queued socket handlers + `executeForEveryone`
  broadcasts.
- **Catalog and pricing.** `priceOverrides` already supports per-app GM pricing; add settings for
  the per-city and service prices rather than hard-coding them.
- **No catalog churn for existing apps.** The 14 done/flavor entries stay as they are; the 9
  missing ones are pure additions plus `classFor()` lines.

---

## 5. Suggested build order

| Order | App | Effort | Why first |
|---|---|---|---|
| 1 | 4Tify | S | Pure client state, no economy, immediate table value |
| 2 | Trauma Team MedScan | S/M | Paid service + timed effect, small server surface |
| 3 | Ziggurat City Database | M | Reuses Data Pool; per-city unlocks |
| 4 | NCPD Crime Database | M | Timed request + GM records; strong story hook |
| 5 | Segotari Agent Game + Triple Seven | M | Reuses the Roach payout queue; first of the library SKUs |
| 6 | Elflines Online | L | Character + delve + gp; makes Elftracker real |
| 7 | Digital Gladiator | L | Duel room + Agent destruction; reuses the room pattern |
| 8 | Other Segotari shelves + titles | M each | More content for the shared library class |

The Roach Race release (v0.4.0) is already packaged in `dist/cpr-smartphone-agent.zip`; these apps
are follow-on work and do not block it.
