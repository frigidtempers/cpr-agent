import { MODULE_ID, STORE_ID, CATALOG, appId, installId, priceOf, resetItemIndex } from "./catalog.js";
import { initServer, getSocket, installedOn, roachTick, migrateLegacyAliases } from "./server.js";
import { StoreApp, classFor } from "./apps/agent-apps.js";
import { patchAppStore, syncStoreListing } from "./store-patch.js";

const SW = "smartphone-widget";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

Hooks.once("init", () => {
    game.settings.register(MODULE_ID, "dataPoolPath", {
        name: "Data Pool file", hint: "Path in your Data folder to the private Data Pool file (from the cpr-companion-data zip).",
        scope: "world", config: true, type: String, default: "cpr-companion-data/datapool.json",
    });
    game.settings.register(MODULE_ID, "currency", {
        name: "Currency to charge", hint: "Currency ID in the phone bank (Smartphone Widget / GlitchSmith Library). Leave empty to use the account's first currency.",
        scope: "world", config: true, type: String, default: "",
    });
    game.settings.register(MODULE_ID, "addSheetItem", {
        name: "Add the app to the character sheet", hint: "When an app is bought, also add its Agent App item from the Companion Items compendium to the character.",
        scope: "world", config: true, type: Boolean, default: true,
    });
    game.settings.register(MODULE_ID, "announce", {
        name: "Tell the GM about downloads", hint: "Whisper the GM when a character downloads an app.",
        scope: "world", config: true, type: Boolean, default: true,
    });
    game.settings.register(MODULE_ID, "useSignal", {
        name: "Needs a signal", hint: "Z-Store and Data Pool apps need the phone to have signal (CitiNet).",
        scope: "world", config: true, type: Boolean, default: true,
    });
    game.settings.register(MODULE_ID, "listInStore", {
        name: "Sell apps in the phone's App Store", hint: "List the Agent apps in the Smartphone Widget's own App Store with their prices. Buying one charges the phone's bank account.",
        scope: "world", config: true, type: Boolean, default: true, onChange: () => syncStoreListing(),
    });
    game.settings.register(MODULE_ID, "zStore", {
        name: "Also add the Z-Store app", hint: "A separate store app with full app descriptions. Off: apps are sold only in the phone's App Store.",
        scope: "world", config: true, type: Boolean, default: false, requiresReload: true,
    });
    game.settings.register(MODULE_ID, "priceOverrides", { scope: "world", config: false, type: Object, default: {} });
    game.settings.register(MODULE_ID, "aliasVersion", { scope: "world", config: false, type: Number, default: 0 });
    game.settings.register(MODULE_ID, "roachMinBet", {
        name: "Roach Race minimum bet", hint: "Smallest solo or multiplayer bet, in eb.",
        scope: "world", config: true, type: Number, default: 1,
    });
    game.settings.register(MODULE_ID, "roachMaxBet", {
        name: "Roach Race maximum bet", hint: "Largest solo or multiplayer bet, in eb.",
        scope: "world", config: true, type: Number, default: 100,
    });
    game.settings.register(MODULE_ID, "roachPoolPayouts", {
        name: "Roach Race uses shared pools", hint: "On: multiplayer winners split the whole betting pool. Off: winners are paid at the roach's house odds. A single backer of the winner is always paid at house odds.",
        scope: "world", config: true, type: Boolean, default: true,
    });
    game.settings.register(MODULE_ID, "roachRoom", { scope: "world", config: false, type: Object, default: {} });
    game.settings.register(MODULE_ID, "roachSolos", { scope: "world", config: false, type: Object, default: {} });
    game.settings.register(MODULE_ID, "roachPayouts", { scope: "world", config: false, type: Array, default: [] });
    game.settings.registerMenu(MODULE_ID, "manage", {
        name: "Agent apps", label: "Manage apps & prices", hint: "Give or take apps from a phone for free, and change Z-Store prices.",
        icon: "fas fa-mobile-screen", type: ManageMenu, restricted: true,
    });
    game.settings.registerMenu(MODULE_ID, "roachPayoutsMenu", {
        name: "Roach Race payouts", label: "Review pending payouts", hint: "Approve or reject solo and multiplayer Roach Race winnings.",
        icon: "fas fa-horse", type: RoachPayoutMenu, restricted: true,
    });
});

Hooks.once("setup", () => {
    const api = game.modules.get(SW)?.api;
    if (!api?.registerApp) return console.error(`${MODULE_ID} | Smartphone Widget API not found.`);
    if (game.settings.get(MODULE_ID, "zStore")) api.registerApp({ id: STORE_ID, name: "Z-Store", icon: "fas fa-store", color: "#ff3d6e", category: "utility", appClass: StoreApp, defaultInstalled: true });
    patchAppStore();
    for (const a of CATALOG) {
        if (a.target) continue; // built-in Messages / Banking / Social are already registered by the widget
        api.registerApp({ id: appId(a.key), name: a.name, icon: a.icon, color: a.color, category: a.kind === "flavor" || a.kind === "roach" ? "game" : "utility", appClass: classFor(a), defaultInstalled: !!a.preinstalled });
    }
});

Hooks.once("ready", async () => {
    const api = game.modules.get(SW)?.api;
    if (!api?.SmartphoneSocket) return;
    initServer(api.SmartphoneSocket);
    await applyAgentReskin();
    await syncStoreListing();
    Hooks.on("createItem", (i) => { if (i.pack === "world.companion-items") resetItemIndex(); });
    if (game.user.isGM) {
        window.setInterval(() => {
            if (game.users.activeGM?.id !== game.user.id) return;
            roachTick().catch((e) => console.warn(`${MODULE_ID} | Roach Race tick failed`, e));
        }, 1000);
    }
});

/** One-time Cyberpunk reskin: the widget's Messages/Banking/Social apps become BabelChat, BangMe! and The Garden.
 *  Existing custom names and icons are kept, and old launcher installs are moved to the built-in apps. */
const RESKIN = {
    messages: { name: "BabelChat", icon: "fas fa-comments" },
    banking: { name: "BangMe!", icon: "fas fa-money-bill-transfer" },
    social: { name: "The Garden", icon: "fas fa-seedling" },
};

async function applyAgentReskin() {
    if (!game.user.isGM || (game.users.activeGM && game.users.activeGM.id !== game.user.id)) return;
    if ((game.settings.get(MODULE_ID, "aliasVersion") || 0) >= 1) return;
    const names = { ...(game.settings.get(SW, "app-names") || {}) };
    const icons = { ...(game.settings.get(SW, "app-icons") || {}) };
    for (const [id, skin] of Object.entries(RESKIN)) {
        if (!names[id]) names[id] = skin.name;
        if (!icons[id]) icons[id] = skin.icon;
    }
    await game.settings.set(SW, "app-names", names);
    await game.settings.set(SW, "app-icons", icons);
    let moved;
    try {
        moved = await migrateLegacyAliases();
    } catch (e) {
        console.warn(`${MODULE_ID} | Couldn't move legacy app installs; will retry on the next load.`, e);
        return;
    }
    if (moved === null) return; // the widget's install store isn't ready yet
    await game.settings.set(MODULE_ID, "aliasVersion", 1);
    if (moved.length) console.info(`${MODULE_ID} | Moved legacy app installs on ${moved.length} phone(s) to the widget's built-in apps.`);
}

// ------------------------------------------------------------------------------- GM: manage apps & prices
class ManageMenu extends foundry.applications.api.ApplicationV2 {
    async render() { openManager(); return this; }
}

async function openManager() {
    const devices = game.settings.get(SW, "smartphone-devices") || {};
    const phones = Object.entries(devices).map(([id, p]) => ({ id, name: p.name || game.actors.get(p.ownerId)?.name || id, owner: game.actors.get(p.ownerId)?.name ?? "" }));
    if (!phones.length) return ui.notifications.warn("No phones yet.");
    const overrides = game.settings.get(MODULE_ID, "priceOverrides") || {};
    const phoneOpts = phones.map((p) => `<option value="${p.id}">${esc(p.name)}${p.owner && p.owner !== p.name ? ` (${esc(p.owner)})` : ""}</option>`).join("");
    const rows = (phoneId) => {
        const inst = new Set(installedOn(phoneId));
        return CATALOG.map((a) => `<tr><td><i class="${a.icon}"></i> ${esc(a.name)}</td>
            <td><input type="number" min="0" name="price-${a.key}" value="${overrides[a.key] ?? ""}" placeholder="${a.price}" style="width:5em"></td>
            <td style="text-align:center"><input type="checkbox" name="have-${a.key}" ${inst.has(installId(a)) || a.preinstalled ? "checked" : ""} ${a.preinstalled ? "disabled" : ""}></td></tr>`).join("");
    };
    const content = `<p>Prices: blank uses the book price. Ticking an app installs it on that phone for free; unticking removes it.</p>
        <label>Phone <select name="phone">${phoneOpts}</select></label>
        <table class="cpra-manage"><thead><tr><th>App</th><th>Price (eb)</th><th>Installed</th></tr></thead><tbody>${rows(phones[0].id)}</tbody></table>`;
    const result = await foundry.applications.api.DialogV2.wait({
        window: { title: "Agent apps" }, position: { width: 460 }, content,
        render: (ev, dialog) => {
            const root = dialog.element ?? ev?.target?.element;
            const sel = root.querySelector('select[name="phone"]');
            sel.addEventListener("change", () => { root.querySelector("tbody").innerHTML = rows(sel.value); });
        },
        buttons: [{ action: "save", label: "Save", default: true, callback: (ev, btn) => new foundry.applications.ux.FormDataExtended(btn.form).object }, { action: "cancel", label: "Cancel" }],
        rejectClose: false,
    }).catch(() => null);
    if (!result || typeof result !== "object") return;
    const newOverrides = {};
    for (const a of CATALOG) { const v = result[`price-${a.key}`]; if (v !== null && v !== "" && v !== undefined) newOverrides[a.key] = Number(v); }
    await game.settings.set(MODULE_ID, "priceOverrides", newOverrides);
    const phoneId = result.phone;
    const inst = new Set(installedOn(phoneId));
    const socket = getSocket();
    for (const a of CATALOG) {
        if (a.preinstalled) continue;
        const want = !!result[`have-${a.key}`], has = inst.has(installId(a));
        if (want && !has) await socket.executeAsGM("grant", { phoneId, key: a.key });
        if (!want && has) await socket.executeAsGM("revoke", { phoneId, key: a.key });
    }
    ui.notifications.info("Agent apps updated.");
}

// ------------------------------------------------------------------------------- GM: Roach Race payouts
class RoachPayoutMenu extends foundry.applications.api.ApplicationV2 {
    async render() { await openRoachPayouts(); return this; }
}

async function openRoachPayouts() {
    const socket = getSocket();
    if (!socket) return ui.notifications.warn("The phone socket isn't ready yet.");
    const data = await socket.executeAsGM("roachPayouts").catch(() => null);
    if (!data?.success) return ui.notifications.warn(data?.error || "Couldn't read the payout queue.");
    const list = data.payouts || [];
    if (!list.length) return ui.notifications.info("No Roach Race payouts are waiting.");
    const rows = list.map((p) => `<tr data-row="${p.id}">
        <td>${esc(p.actorName)}<br><small>${esc(p.label || "")}</small></td>
        <td style="white-space:nowrap">${p.amount}eb${p.stake ? `<br><small>stake ${p.stake}eb</small>` : ""}</td>
        <td>${p.ready ? `<button type="button" data-pay="${p.id}">Approve</button> <button type="button" data-reject="${p.id}">Reject</button>` : `<span class="cpra-foot">settling</span>`}</td>
    </tr>`).join("");
    const content = `<p>Approving pays the winnings into the character's phone bank. Rejecting refunds the original stake.</p>
        <div style="display:flex;gap:6px;margin-bottom:6px"><button type="button" data-pay-all>Approve all ready</button>
        <button type="button" data-reject-all>Reject all</button></div>
        <div class="cpra-confirm"><table class="cpra-manage"><thead><tr><th>Character / payout</th><th>Amount</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
    await foundry.applications.api.DialogV2.wait({
        window: { title: "Roach Race payouts" }, position: { width: 580 }, content,
        buttons: [{ action: "close", label: "Close", default: true }],
        render: (ev, dialog) => {
            const root = dialog.element ?? ev?.target?.element;
            const run = async (ids, action, button) => {
                if (!ids.length) return ui.notifications.info("Nothing to do.");
                button.disabled = true;
                const res = await socket.executeAsGM(action, { ids }).catch(() => null);
                if (res?.success) {
                    ui.notifications.info(action === "roachApprovePayouts" ? "Payout approved." : "Payout rejected and stake refunded.");
                    ids.forEach((id) => root.querySelector(`tr[data-row="${id}"]`)?.remove());
                } else {
                    ui.notifications.warn(res?.errors?.[0] || res?.error || "That payout could not be processed.");
                    button.disabled = false;
                }
            };
            root.querySelectorAll("[data-pay]").forEach((btn) => btn.addEventListener("click", () => run([btn.dataset.pay], "roachApprovePayouts", btn)));
            root.querySelectorAll("[data-reject]").forEach((btn) => btn.addEventListener("click", () => run([btn.dataset.reject], "roachRejectPayouts", btn)));
            root.querySelector("[data-pay-all]")?.addEventListener("click", (event) => run(list.filter((p) => p.ready).map((p) => p.id), "roachApprovePayouts", event.currentTarget));
            root.querySelector("[data-reject-all]")?.addEventListener("click", (event) => run(list.map((p) => p.id), "roachRejectPayouts", event.currentTarget));
        },
        rejectClose: false,
    }).catch(() => null);
}
