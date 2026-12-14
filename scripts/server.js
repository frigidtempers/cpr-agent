// GM-side purchase / grant / payout handlers. Players' phones call these through the widget's socket helper; the
// Smartphone Widget's banking API and installed-app store only accept changes from the GM.

import { MODULE_ID, CATALOG, appId, installId, byKey, priceOf, compendiumItem } from "./catalog.js";
import { buildRace, makeSeed, roachById, ROACHES, RACE_MS } from "./race.js";
import { InstalledAppStore } from "../../smartphone-widget/scripts/utils/installedAppStore.js";

const SW = "smartphone-widget";
let socket = null;
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn, fn));

export function initServer(SmartphoneSocket) {
    socket = new SmartphoneSocket(MODULE_ID);
    socket.register("purchase", function (data) { return serial(() => purchase(data, requester(this))); });
    socket.register("grant", function (data) { return serial(() => grant(data, requester(this))); });
    socket.register("revoke", function (data) { return serial(() => revoke(data, requester(this))); });
    socket.register("errand", function (data) { return serial(() => errand(data, requester(this))); });
    socket.register("roachSnapshot", function (data) { return serial(() => roachSnapshot(data, requester(this))); });
    socket.register("roachSoloStart", function (data) { return serial(() => roachSoloStart(data, requester(this))); });
    socket.register("roachSoloStatus", function (data) { return serial(() => roachSoloStatus(data, requester(this))); });
    socket.register("roachSoloAck", function (data) { return serial(() => roachSoloAck(data, requester(this))); });
    socket.register("roachOpenRoom", function (data) { return serial(() => roachOpenRoom(data, requester(this))); });
    socket.register("roachPlaceBet", function (data) { return serial(() => roachPlaceBet(data, requester(this))); });
    socket.register("roachCancelBet", function (data) { return serial(() => roachCancelBet(data, requester(this))); });
    socket.register("roachStartNow", function (data) { return serial(() => roachStartNow(data, requester(this))); });
    socket.register("roachAbortRoom", function (data) { return serial(() => roachAbortRoom(data, requester(this))); });
    socket.register("roachPayouts", function (data) { return serial(() => roachPayouts(data, requester(this))); });
    socket.register("roachApprovePayouts", function (data) { return serial(() => roachApprovePayouts(data, requester(this))); });
    socket.register("roachRejectPayouts", function (data) { return serial(() => roachRejectPayouts(data, requester(this))); });
    socket.register("roachChanged", function (data) { Hooks.callAll("cprAgentRoachChanged", data); });
    return socket;
}
export const getSocket = () => socket;
const requester = (ctx) => game.users.get(ctx?.socketdata?.userId) ?? game.user;

function phoneInfo(phoneId) {
    const phone = (game.settings.get(SW, "smartphone-devices") || {})[phoneId];
    const actor = phone?.ownerId ? game.actors.get(phone.ownerId) : null;
    return { phone, actor };
}
function canUse(user, actor) {
    return !!user && (user.isGM || (actor && actor.testUserPermission(user, "OWNER")));
}
export function installedOn(phoneId) {
    return InstalledAppStore.get()[phoneId] || [];
}
/** Which currency the app store charges: the setting, else the account's first currency, else the Library's first. */
export function currencyFor(actorId) {
    const set = game.settings.get(MODULE_ID, "currency");
    if (set) return set;
    const bank = game.modules.get(SW)?.api?.banking;
    const bal = bank?.getPrimaryAccountBalances?.(actorId) || {};
    const first = Object.keys(bal)[0];
    if (first) return first;
    return game.modules.get("glitchsmith-lib")?.api?.currency?.getCurrencyIds?.()?.[0] ?? null;
}

/** Install an app on one phone without leaving it switched on in the widget's own (free) App Store. */
async function installSilently(phoneId, widgetAppId) {
    const enabled = game.settings.get(SW, "appstore-enabled-apps") || [];
    const was = enabled.includes(widgetAppId);
    if (!was) await game.settings.set(SW, "appstore-enabled-apps", [...enabled, widgetAppId]);
    try {
        return await InstalledAppStore.installApp({ phoneId, appId: widgetAppId }, game.user);
    } finally {
        if (!was) {
            const now = game.settings.get(SW, "appstore-enabled-apps") || [];
            await game.settings.set(SW, "appstore-enabled-apps", now.filter((id) => id !== widgetAppId));
        }
    }
}

async function addSheetItem(actor, app) {
    if (!actor || !game.settings.get(MODULE_ID, "addSheetItem")) return;
    const entry = await compendiumItem(app);
    if (!entry) return;
    if (actor.items.some((i) => i.getFlag("cpr-companion-importer-dmbank", "companionId") === `book:${app.key}`)) return;
    const doc = await game.packs.get("world.companion-items").getDocument(entry._id);
    if (doc) await actor.createEmbeddedDocuments("Item", [doc.toObject()]);
}

async function purchase({ phoneId, key }, user) {
    const app = byKey(key);
    if (!app) return { success: false, error: "Unknown app." };
    const { phone, actor } = phoneInfo(phoneId);
    if (!phone) return { success: false, error: "That phone doesn't exist." };
    if (!canUse(user, actor)) return { success: false, error: "You don't own that phone." };
    const wid = installId(app);
    if (installedOn(phoneId).includes(wid)) return { success: true, already: true };

    const price = priceOf(app);
    const bank = game.modules.get(SW)?.api?.banking;
    let cur = null;
    if (price > 0) {
        if (!actor) return { success: false, error: "This phone has no owner character to charge." };
        if (!bank?.hasPrimaryAccount(actor.id)) return { success: false, error: `${actor.name} has no bank account on the phone. Open one in the Banking app first.` };
        cur = currencyFor(actor.id);
        if (!cur) return { success: false, error: "No currency is set up for the phone bank." };
        const bal = Number(bank.getPrimaryAccountBalance(actor.id, cur)) || 0;
        if (bal < price) return { success: false, error: `Not enough funds: ${app.name} costs ${price}, the account has ${bal}.` };
        const res = await bank.modifyPrimaryAccountBalances(actor.id, { [cur]: -price }, { typeKey: "withdraw", partner: `Z-Store: ${app.name}` });
        if (!res?.success) return { success: false, error: res?.error || "The payment didn't go through." };
    }
    const inst = await installSilently(phoneId, wid);
    if (!inst?.success) {
        if (price > 0) await bank.modifyPrimaryAccountBalances(actor.id, { [cur]: price }, { typeKey: "deposit", partner: `Z-Store refund: ${app.name}` });
        return { success: false, error: `Couldn't install the app (${inst?.error || "unknown error"}). You weren't charged.` };
    }
    await addSheetItem(actor, app);
    if (game.settings.get(MODULE_ID, "announce")) {
        ChatMessage.create({
            content: `<p><i class="${app.icon}"></i> <b>${foundry.utils.escapeHTML(actor?.name ?? user.name)}</b> downloaded <b>${foundry.utils.escapeHTML(app.name)}</b>${price ? ` for ${price}eb${app.monthly ? " (monthly)" : ""}` : " (free)"}.</p>`,
            whisper: ChatMessage.getWhisperRecipients("GM").map((u) => u.id),
        });
    }
    return { success: true, price };
}

async function grant({ phoneId, key }, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    const app = byKey(key);
    const { actor } = phoneInfo(phoneId);
    const res = await installSilently(phoneId, installId(app));
    if (res?.success) await addSheetItem(actor, app);
    return res;
}

async function revoke({ phoneId, key }, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    const app = byKey(key);
    return InstalledAppStore.uninstallApp({ phoneId, appId: installId(app) }, game.user);
}

/** One-time move from the old launcher apps (cpra-BabelChat / cpra-BangMe / cpra-TheGarden) to the widget's
 *  built-in Messages / Banking / Social apps, so existing owners keep what they paid for. */
export async function migrateLegacyAliases() {
    if (!InstalledAppStore.isInstalled) return null; // the widget installs its store on ready; try again next load
    const phones = [];
    for (const [phoneId, apps] of Object.entries(InstalledAppStore.get())) {
        for (const app of CATALOG) {
            if (!app.target || !apps.includes(appId(app.key))) continue;
            if (!apps.includes(app.target)) await installSilently(phoneId, app.target);
            await InstalledAppStore.uninstallApp({ phoneId, appId: appId(app.key) }, game.user);
            phones.push(phoneId);
        }
    }
    return [...new Set(phones)];
}

/** HusTool: the GM's client rolls the errand (1d10, Interface RED 5) and pays 10eb on 2-10. One errand per
 *  30 minutes of game time per phone. */
const lastErrand = new Map();
async function errand({ phoneId }, user) {
    const { actor } = phoneInfo(phoneId);
    if (!actor || !canUse(user, actor)) return { success: false, error: "You don't own that phone." };
    if (!installedOn(phoneId).includes(appId("HusTool"))) return { success: false, error: "HusTool isn't installed." };
    const now = game.time.worldTime;
    if (lastErrand.has(phoneId) && now - lastErrand.get(phoneId) < 1800) return { success: false, error: "You're still on an errand (each takes half an hour plus travel)." };
    lastErrand.set(phoneId, now);
    const roll = await new Roll("1d10").evaluate();
    const n = roll.total;
    let pay = n === 1 ? 0 : 10, text;
    if (n === 1) text = "The errand goes sour. No pay.";
    else if (n === 10) text = "Paid 10eb, but something happens on the way: the GM rolls on the area's Encounter Table.";
    else text = "Errand done. Paid 10eb.";
    if (pay) {
        const bank = game.modules.get(SW)?.api?.banking;
        if (bank?.hasPrimaryAccount(actor.id)) await bank.modifyPrimaryAccountBalances(actor.id, { [currencyFor(actor.id)]: pay }, { typeKey: "deposit", partner: "HusTool errand" });
        else text += " (No bank account on the phone, so pay it in cash.)";
    }
    await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<b>HusTool errand</b>: ${text}` });
    return { success: true, roll: n, pay, text };
}

// ---------------------------------------------------------------------------------------------------- Roach Race
const ROACH_ROOM = "roachRoom";
const ROACH_SOLOS = "roachSolos";
const ROACH_PAYOUTS = "roachPayouts";
const PHASE = Object.freeze({ open: 30000, locked: 3000, racing: RACE_MS, results: 15000 });
const clock = () => Number(game.time.serverTime) || Date.now();

function roomState() {
    const raw = game.settings.get(MODULE_ID, ROACH_ROOM);
    const base = { id: "", phase: "idle", phaseEndsAt: 0, openedBy: null, bets: {}, total: 0, race: null, results: null, updatedAt: 0 };
    return { ...base, ...(raw && typeof raw === "object" ? foundry.utils.deepClone(raw) : {}) };
}
function solosState() {
    const raw = game.settings.get(MODULE_ID, ROACH_SOLOS);
    return raw && typeof raw === "object" ? foundry.utils.deepClone(raw) : {};
}
function payoutsState() {
    const raw = game.settings.get(MODULE_ID, ROACH_PAYOUTS);
    return Array.isArray(raw) ? foundry.utils.deepClone(raw) : [];
}
const saveRoom = (room) => game.settings.set(MODULE_ID, ROACH_ROOM, room);
const saveSolos = (solos) => game.settings.set(MODULE_ID, ROACH_SOLOS, solos);
const savePayouts = (list) => game.settings.set(MODULE_ID, ROACH_PAYOUTS, list);

function broadcastRoach() {
    try { socket?.executeForEveryone("roachChanged", { at: clock() }); } catch { /* the apps also poll */ }
}

function betConfig() {
    const min = Math.max(1, Math.floor(Number(game.settings.get(MODULE_ID, "roachMinBet")) || 1));
    const max = Math.max(min, Math.floor(Number(game.settings.get(MODULE_ID, "roachMaxBet")) || 100));
    return { min, max };
}

const banking = () => game.modules.get(SW)?.api?.banking;
function bankMove(actorId, currency, amount, typeKey, partner, requestId) {
    const bank = banking();
    if (!bank?.hasPrimaryAccount(actorId)) return Promise.resolve({ success: false, error: `${game.actors.get(actorId)?.name ?? "That character"} has no bank account on the phone.` });
    if (!currency) return Promise.resolve({ success: false, error: "No currency is set up for the phone bank." });
    if (!Number.isFinite(Number(amount)) || Number(amount) === 0) return Promise.resolve({ success: true, skipped: true });
    return bank.modifyPrimaryAccountBalances(actorId, { [currency]: Number(amount) }, { typeKey, partner, requestId });
}

function roachPhone(phoneId, user) {
    const { phone, actor } = phoneInfo(phoneId);
    if (!phone) return { error: "That phone doesn't exist." };
    if (!canUse(user, actor)) return { error: "You don't own that phone." };
    if (!actor) return { error: "This phone has no owner character." };
    if (!user?.isGM && !installedOn(phoneId).includes(appId("RoachRace"))) return { error: "Roach Race isn't installed on this phone." };
    return { phone, actor };
}

function publicRoom(room) {
    const bets = Object.values(room.bets || {}).map((b) => ({
        actorId: b.actorId, actorName: b.actorName, roachId: b.roachId, stake: b.stake,
    }));
    return {
        id: room.id, phase: room.phase, phaseEndsAt: room.phaseEndsAt, openedBy: room.openedBy,
        bets, total: Number(room.total) || 0, race: room.race, results: room.results, updatedAt: room.updatedAt,
    };
}

function activeSoloFor(actorId, t) {
    const solo = solosState()[actorId];
    if (!solo) return null;
    return t > (Number(solo.endsAt) || 0) + 20000 ? null : solo;
}
function cleanupSolos(t) {
    const solos = solosState();
    let changed = false;
    for (const [actorId, solo] of Object.entries(solos)) {
        if (t > (Number(solo.endsAt) || 0) + 20000) { delete solos[actorId]; changed = true; }
    }
    return changed ? solos : null;
}
function busyInRoom(room, actorId, t) {
    if (!room.bets?.[actorId] || room.phase === "idle") return false;
    return t < (Number(room.phaseEndsAt) || 0) + 1000;
}

function payoutFor(actorId) {
    return payoutsState().filter((p) => p.actorId === actorId);
}

async function roachSnapshot({ phoneId } = {}, user) {
    const { actor } = phoneInfo(phoneId);
    const mine = actor && canUse(user, actor);
    const t = clock();
    const solo = mine ? activeSoloFor(actor.id, t) : null;
    const all = payoutsState();
    const visible = user?.isGM ? all : all.filter((p) => actor && p.actorId === actor.id);
    const currency = mine ? currencyFor(actor.id) : null;
    const bank = banking();
    const balance = mine && bank?.hasPrimaryAccount(actor.id)
        ? Number(bank.getPrimaryAccountBalance(actor.id, currency)) || 0
        : null;
    return {
        success: true, now: t, ...betConfig(),
        actorId: actor?.id ?? null, actorName: actor?.name ?? null,
        canBet: !!mine, isGM: !!user?.isGM, solo, currency, balance,
        room: publicRoom(roomState()),
        payouts: visible
            .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
            .map((p) => ({ ...p, ready: t >= (Number(p.readyAt) || 0) })),
    };
}

async function roachSoloStart({ phoneId, roachId, stake }, user) {
    const check = roachPhone(phoneId, user);
    if (check.error) return { success: false, error: check.error };
    const roach = roachById(roachId);
    if (!roach) return { success: false, error: "Pick one of the four roaches." };
    const { min, max } = betConfig();
    const wager = Math.floor(Number(stake));
    if (!Number.isFinite(wager) || wager < min || wager > max) return { success: false, error: `Stake must be between ${min} and ${max}eb.` };
    const t = clock();
    if (activeSoloFor(check.actor.id, t)) return { success: false, error: "Finish your current race first." };
    if (busyInRoom(roomState(), check.actor.id, t)) return { success: false, error: "You're already in the multiplayer race. Wait for it to finish." };

    const bank = banking();
    if (!bank?.hasPrimaryAccount(check.actor.id)) return { success: false, error: `${check.actor.name} has no bank account on the phone. Open one in the Banking app first.` };
    const currency = currencyFor(check.actor.id);
    if (!currency) return { success: false, error: "No currency is set up for the phone bank." };
    const balance = Number(bank.getPrimaryAccountBalance(check.actor.id, currency)) || 0;
    if (balance < wager) return { success: false, error: `Not enough funds: the account has ${balance} ${currency}.` };

    const soloId = foundry.utils.randomID();
    const charged = await bankMove(check.actor.id, currency, -wager, "withdraw", `Roach Race solo: ${roach.name}`, `rs-${soloId}`);
    if (!charged?.success) return { success: false, error: charged?.error || "The stake didn't go through." };

    const race = buildRace(makeSeed(), t + 1800);
    const won = race.winnerId === roach.id;
    const payout = won ? Math.round(wager * roach.odds) : 0;
    const solo = {
        id: soloId, actorId: check.actor.id, actorName: check.actor.name, phoneId,
        roachId: roach.id, roachName: roach.name, stake: wager, currency,
        startedAt: race.startedAt, endsAt: race.endsAt, race, won, payout,
    };

    const solos = solosState();
    solos[check.actor.id] = solo;
    try {
        await saveSolos(solos);
        if (payout > 0) {
            const list = payoutsState();
            list.push({
                id: foundry.utils.randomID(), actorId: check.actor.id, actorName: check.actor.name, phoneId,
                currency, amount: payout, stake: wager, roachId: roach.id, roachName: roach.name,
                raceId: race.id, mode: "solo", kind: "win",
                label: `Solo win: ${roach.name} at ${roach.odds}×`,
                createdAt: t, readyAt: race.endsAt,
            });
            await savePayouts(list);
        }
    } catch {
        delete solos[check.actor.id];
        await saveSolos(solos).catch(() => {});
        await bankMove(check.actor.id, currency, wager, "deposit", `Roach Race refund: ${roach.name}`, `rsr-${soloId}`).catch(() => {});
        return { success: false, error: "The race could not be saved. Your stake was refunded." };
    }
    broadcastRoach();
    return { success: true, solo, race, roach, stake: wager, payout, won };
}

async function roachSoloStatus({ phoneId }, user) {
    const check = roachPhone(phoneId, user);
    if (check.error) return { success: false, error: check.error };
    return { success: true, solo: activeSoloFor(check.actor.id, clock()) };
}

async function roachSoloAck({ phoneId }, user) {
    const check = roachPhone(phoneId, user);
    if (check.error) return { success: false, error: check.error };
    const solos = solosState();
    delete solos[check.actor.id];
    await saveSolos(solos);
    broadcastRoach();
    return { success: true };
}

async function roachOpenRoom({ phoneId }, user) {
    const check = roachPhone(phoneId, user);
    if (check.error) return { success: false, error: check.error };
    const t = clock();
    if (activeSoloFor(check.actor.id, t)) return { success: false, error: "Finish your solo race first." };
    const room = roomState();
    if (room.phase !== "idle") return { success: false, error: "A race is already in progress." };
    room.id = foundry.utils.randomID();
    room.phase = "open";
    room.phaseEndsAt = t + PHASE.open;
    room.openedBy = { actorId: check.actor.id, name: check.actor.name, phoneId, userId: user?.id ?? null };
    room.bets = {};
    room.total = 0;
    room.race = null;
    room.results = null;
    room.updatedAt = t;
    await saveRoom(room);
    broadcastRoach();
    return { success: true, room: publicRoom(room) };
}

async function roachPlaceBet({ phoneId, roachId, stake }, user) {
    const check = roachPhone(phoneId, user);
    if (check.error) return { success: false, error: check.error };
    const roach = roachById(roachId);
    if (!roach) return { success: false, error: "Pick one of the four roaches." };
    const t = clock();
    const room = roomState();
    if (room.phase !== "open" || t >= (Number(room.phaseEndsAt) || 0)) return { success: false, error: "Betting is closed." };
    if (room.bets?.[check.actor.id]) return { success: false, error: "You already have a bet in this race." };
    if (activeSoloFor(check.actor.id, t)) return { success: false, error: "Finish your solo race first." };
    const { min, max } = betConfig();
    const wager = Math.floor(Number(stake));
    if (!Number.isFinite(wager) || wager < min || wager > max) return { success: false, error: `Stake must be between ${min} and ${max}eb.` };

    const bank = banking();
    if (!bank?.hasPrimaryAccount(check.actor.id)) return { success: false, error: `${check.actor.name} has no bank account on the phone. Open one in the Banking app first.` };
    const currency = currencyFor(check.actor.id);
    if (!currency) return { success: false, error: "No currency is set up for the phone bank." };
    const balance = Number(bank.getPrimaryAccountBalance(check.actor.id, currency)) || 0;
    if (balance < wager) return { success: false, error: `Not enough funds: the account has ${balance} ${currency}.` };

    const betId = foundry.utils.randomID();
    const charged = await bankMove(check.actor.id, currency, -wager, "withdraw", `Roach Race bet: ${roach.name}`, `rb-${betId}`);
    if (!charged?.success) return { success: false, error: charged?.error || "The bet didn't go through." };

    room.bets[check.actor.id] = {
        actorId: check.actor.id, actorName: check.actor.name, phoneId,
        roachId: roach.id, roachName: roach.name, stake: wager, currency, at: t, betId,
    };
    room.total = Object.values(room.bets).reduce((sum, b) => sum + (Number(b.stake) || 0), 0);
    room.updatedAt = t;
    try {
        await saveRoom(room);
    } catch {
        await bankMove(check.actor.id, currency, wager, "deposit", `Roach Race refund: ${roach.name}`, `rbr-${betId}`).catch(() => {});
        return { success: false, error: "The bet could not be saved. Your stake was refunded." };
    }
    broadcastRoach();
    return { success: true, room: publicRoom(room) };
}

async function roachCancelBet({ phoneId }, user) {
    const check = roachPhone(phoneId, user);
    if (check.error) return { success: false, error: check.error };
    const t = clock();
    const room = roomState();
    if (room.phase !== "open") return { success: false, error: "Bets are locked." };
    const bet = room.bets?.[check.actor.id];
    if (!bet) return { success: false, error: "You don't have a bet in this race." };
    const refund = await bankMove(bet.actorId, bet.currency || currencyFor(bet.actorId), bet.stake, "deposit", `Roach Race bet cancelled: ${bet.roachName || bet.roachId}`, `rc-${bet.betId}`);
    if (!refund?.success) return { success: false, error: refund?.error || "The refund didn't go through." };
    delete room.bets[check.actor.id];
    room.total = Object.values(room.bets).reduce((sum, b) => sum + (Number(b.stake) || 0), 0);
    room.updatedAt = t;
    await saveRoom(room);
    broadcastRoach();
    return { success: true, room: publicRoom(room) };
}

function beginLocked(room, at) {
    const openEnd = Number(room.phaseEndsAt) || at;
    const lockedEnd = openEnd + PHASE.locked;
    room.phase = "locked";
    room.phaseEndsAt = lockedEnd;
    room.race = buildRace(makeSeed(), lockedEnd);
    room.results = null;
    room.updatedAt = at;
}

function beginRacing(room, at) {
    room.phase = "racing";
    room.phaseEndsAt = Number(room.race?.endsAt) || at + PHASE.racing;
    room.updatedAt = at;
}

async function settleRoom(room, at) {
    const race = room.race;
    const settledAt = Number(race?.endsAt) || at;
    const winner = roachById(race?.winnerId);
    const bets = Object.values(room.bets || {});
    const total = bets.reduce((sum, b) => sum + (Number(b.stake) || 0), 0);
    const winners = bets.filter((b) => b.roachId === race?.winnerId);
    const amounts = new Map();
    const queue = [];

    if (!bets.length) {
        room.results = { raceId: race?.id, winnerId: race?.winnerId, winnerName: winner?.name ?? "Nobody", winnerOdds: winner?.odds ?? 0, total: 0, entries: [], note: "No bets were placed." };
    } else if (!winners.length) {
        for (const b of bets) {
            amounts.set(b.actorId, { amount: b.stake, kind: "refund" });
            queue.push({
                id: foundry.utils.randomID(), actorId: b.actorId, actorName: b.actorName, phoneId: b.phoneId,
                currency: b.currency, amount: b.stake, stake: b.stake, roachId: b.roachId, roachName: b.roachName,
                raceId: race?.id, mode: "multi", kind: "refund", label: "No winning bets — stake refunded",
                createdAt: at, readyAt: settledAt,
            });
        }
    } else if (winners.length === 1) {
        const b = winners[0];
        const amount = Math.max(0, Math.round((Number(b.stake) || 0) * (winner?.odds || 1)));
        amounts.set(b.actorId, { amount, kind: "house" });
        if (amount > 0) queue.push({
            id: foundry.utils.randomID(), actorId: b.actorId, actorName: b.actorName, phoneId: b.phoneId,
            currency: b.currency, amount, stake: b.stake, roachId: b.roachId, roachName: b.roachName,
            raceId: race?.id, mode: "multi", kind: "house",
            label: `Solo winner: ${winner?.name ?? "winner"} at ${winner?.odds ?? 1}×`,
            createdAt: at, readyAt: settledAt,
        });
    } else if (game.settings.get(MODULE_ID, "roachPoolPayouts")) {
        const winningStake = winners.reduce((sum, b) => sum + (Number(b.stake) || 0), 0) || 1;
        for (const b of winners) {
            const amount = Math.floor((total * (Number(b.stake) || 0)) / winningStake);
            amounts.set(b.actorId, { amount, kind: "pool" });
            if (amount > 0) queue.push({
                id: foundry.utils.randomID(), actorId: b.actorId, actorName: b.actorName, phoneId: b.phoneId,
                currency: b.currency, amount, stake: b.stake, roachId: b.roachId, roachName: b.roachName,
                raceId: race?.id, mode: "multi", kind: "pool", label: `Pool share: ${winner?.name ?? "winner"} won`,
                createdAt: at, readyAt: settledAt,
            });
        }
    } else {
        for (const b of winners) {
            const amount = Math.max(0, Math.round((Number(b.stake) || 0) * (winner?.odds || 1)));
            amounts.set(b.actorId, { amount, kind: "house" });
            if (amount > 0) queue.push({
                id: foundry.utils.randomID(), actorId: b.actorId, actorName: b.actorName, phoneId: b.phoneId,
                currency: b.currency, amount, stake: b.stake, roachId: b.roachId, roachName: b.roachName,
                raceId: race?.id, mode: "multi", kind: "house",
                label: `House odds: ${winner?.name ?? "winner"} at ${winner?.odds ?? 1}×`,
                createdAt: at, readyAt: settledAt,
            });
        }
    }

    const entries = bets.map((b) => ({
        actorId: b.actorId, actorName: b.actorName, roachId: b.roachId, roachName: b.roachName, stake: b.stake,
        amount: amounts.get(b.actorId)?.amount ?? 0, kind: amounts.get(b.actorId)?.kind ?? "loss",
    }));
    if (queue.length) {
        const list = payoutsState();
        for (const entry of queue) {
            if (!list.some((p) => p.raceId === entry.raceId && p.actorId === entry.actorId)) list.push(entry);
        }
        await savePayouts(list);
    }
    room.phase = "results";
    room.phaseEndsAt = settledAt + PHASE.results;
    room.updatedAt = at;
    room.results = {
        raceId: race?.id, winnerId: race?.winnerId, winnerName: winner?.name ?? "Nobody",
        winnerOdds: winner?.odds ?? 0, total, entries,
        note: winners.length ? "Winnings are queued for GM approval." : "No winning bets — stakes are queued for refund.",
    };
}

function endRoom(room, at) {
    room.phase = "idle";
    room.phaseEndsAt = 0;
    room.openedBy = null;
    room.bets = {};
    room.total = 0;
    room.race = null;
    room.updatedAt = at;
}

export function roachTick() {
    return serial(async () => {
        const t = clock();
        let changed = false;
        const solos = cleanupSolos(t);
        if (solos) {
            await saveSolos(solos);
            changed = true;
        }
        const room = roomState();
        if (room.phase !== "idle") {
            let guard = 0;
            while (room.phase !== "idle" && guard++ < 8) {
                const end = Number(room.phaseEndsAt) || 0;
                if (t < end) break;
                if (room.phase === "open") beginLocked(room, t);
                else if (room.phase === "locked") beginRacing(room, t);
                else if (room.phase === "racing") await settleRoom(room, t);
                else if (room.phase === "results") endRoom(room, t);
                changed = true;
            }
            if (changed) await saveRoom(room);
        }
        if (changed) broadcastRoach();
    });
}

async function roachStartNow({ phoneId }, user) {
    const room = roomState();
    if (room.phase !== "open") return { success: false, error: "Betting isn't open." };
    let allowed = !!user?.isGM;
    if (!allowed) {
        const check = roachPhone(phoneId, user);
        if (check.error) return { success: false, error: check.error };
        allowed = room.openedBy?.actorId === check.actor.id;
    }
    if (!allowed) return { success: false, error: "Only the player who opened the race, or the GM, can start it early." };
    const t = clock();
    room.phaseEndsAt = t;
    beginLocked(room, t);
    await saveRoom(room);
    broadcastRoach();
    return { success: true, room: publicRoom(room) };
}

async function roachAbortRoom(_data, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    const room = roomState();
    if (room.phase === "idle") return { success: false, error: "No race is running." };
    if (room.phase === "results") return { success: false, error: "This race already settled. Review its payouts in the payout queue instead of aborting it." };
    const t = clock();
    const queue = [];
    let refunded = 0;
    for (const bet of Object.values(room.bets || {})) {
        const res = await bankMove(bet.actorId, bet.currency || currencyFor(bet.actorId), bet.stake, "deposit", `Roach Race aborted: ${bet.roachName || bet.roachId}`, `ra-${bet.betId}`);
        if (res?.success) refunded++;
        else queue.push({
            id: foundry.utils.randomID(), actorId: bet.actorId, actorName: bet.actorName, phoneId: bet.phoneId,
            currency: bet.currency || currencyFor(bet.actorId), amount: bet.stake, stake: bet.stake,
            roachId: bet.roachId, roachName: bet.roachName, raceId: room.id, mode: "multi", kind: "refund",
            label: "Race aborted — stake refund", createdAt: t, readyAt: t,
        });
    }
    if (queue.length) {
        const list = payoutsState();
        list.push(...queue);
        await savePayouts(list);
    }
    room.phase = "idle";
    room.phaseEndsAt = 0;
    room.openedBy = null;
    room.bets = {};
    room.total = 0;
    room.race = null;
    room.updatedAt = t;
    room.results = { aborted: true, at: t, entries: [], note: `Race aborted. ${refunded} stake${refunded === 1 ? "" : "s"} refunded${queue.length ? `; ${queue.length} refund${queue.length === 1 ? "" : "s"} queued for approval` : ""}.` };
    await saveRoom(room);
    broadcastRoach();
    return { success: true, refunded, queued: queue.length };
}

async function roachPayouts(_data, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    const t = clock();
    return {
        success: true, now: t,
        payouts: payoutsState()
            .sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0))
            .map((p) => ({ ...p, ready: t >= (Number(p.readyAt) || 0) })),
    };
}

async function roachApprovePayouts({ ids } = {}, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    const wanted = Array.isArray(ids) ? ids : [];
    const list = payoutsState();
    const t = clock();
    const done = [];
    const errors = [];
    for (const p of list) {
        if (!wanted.includes(p.id)) continue;
        if (t < (Number(p.readyAt) || 0)) { errors.push(`${p.actorName}: still settling.`); continue; }
        const currency = p.currency || currencyFor(p.actorId);
        const res = await bankMove(p.actorId, currency, p.amount, "deposit", `Roach Race payout: ${p.label || p.actorName}`, `rp-${p.id}`);
        if (!res?.success) { errors.push(`${p.actorName}: ${res?.error || "payment failed"}`); continue; }
        done.push(p.id);
    }
    if (done.length) await savePayouts(list.filter((p) => !done.includes(p.id)));
    if (done.length) broadcastRoach();
    return { success: done.length > 0, paid: done.length, errors };
}

async function roachRejectPayouts({ ids } = {}, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    const wanted = Array.isArray(ids) ? ids : [];
    const list = payoutsState();
    const done = [];
    const errors = [];
    for (const p of list) {
        if (!wanted.includes(p.id)) continue;
        const stake = Math.max(0, Math.floor(Number(p.stake) || 0));
        const currency = p.currency || currencyFor(p.actorId);
        const res = stake > 0
            ? await bankMove(p.actorId, currency, stake, "deposit", `Roach Race rejected payout — stake refund: ${p.actorName}`, `rj-${p.id}`)
            : { success: true };
        if (!res?.success) { errors.push(`${p.actorName}: ${res?.error || "refund failed"}`); continue; }
        done.push(p.id);
    }
    if (done.length) await savePayouts(list.filter((p) => !done.includes(p.id)));
    if (done.length) broadcastRoach();
    return { success: done.length > 0, refunded: done.length, errors };
}

export { CATALOG, ROACHES };
