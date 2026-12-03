// GM-side purchase / grant / payout handlers. Players' phones call these through the widget's socket helper; the
// Smartphone Widget's banking API and installed-app store only accept changes from the GM.

import { MODULE_ID, CATALOG, appId, byKey, priceOf, compendiumItem } from "./catalog.js";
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
    const wid = appId(key);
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
    const res = await installSilently(phoneId, appId(key));
    if (res?.success) await addSheetItem(actor, app);
    return res;
}

async function revoke({ phoneId, key }, user) {
    if (!user?.isGM) return { success: false, error: "GM only." };
    return InstalledAppStore.uninstallApp({ phoneId, appId: appId(key) }, game.user);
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

export { CATALOG };
