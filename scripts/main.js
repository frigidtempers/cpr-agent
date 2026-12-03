import { MODULE_ID, STORE_ID, CATALOG, appId, priceOf, resetItemIndex } from "./catalog.js";
import { initServer, getSocket, installedOn } from "./server.js";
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
    game.settings.registerMenu(MODULE_ID, "manage", {
        name: "Agent apps", label: "Manage apps & prices", hint: "Give or take apps from a phone for free, and change Z-Store prices.",
        icon: "fas fa-mobile-screen", type: ManageMenu, restricted: true,
    });
});

Hooks.once("setup", () => {
    const api = game.modules.get(SW)?.api;
    if (!api?.registerApp) return console.error(`${MODULE_ID} | Smartphone Widget API not found.`);
    if (game.settings.get(MODULE_ID, "zStore")) api.registerApp({ id: STORE_ID, name: "Z-Store", icon: "fas fa-store", color: "#ff3d6e", category: "utility", appClass: StoreApp, defaultInstalled: true });
    patchAppStore();
    for (const a of CATALOG) {
        api.registerApp({ id: appId(a.key), name: a.name, icon: a.icon, color: a.color, category: a.kind === "flavor" || a.kind === "roach" ? "game" : "utility", appClass: classFor(a), defaultInstalled: !!a.preinstalled });
    }
});

Hooks.once("ready", () => {
    const api = game.modules.get(SW)?.api;
    if (!api?.SmartphoneSocket) return;
    initServer(api.SmartphoneSocket);
    syncStoreListing();
    Hooks.on("createItem", (i) => { if (i.pack === "world.companion-items") resetItemIndex(); });
});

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
            <td style="text-align:center"><input type="checkbox" name="have-${a.key}" ${inst.has(appId(a.key)) || a.preinstalled ? "checked" : ""} ${a.preinstalled ? "disabled" : ""}></td></tr>`).join("");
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
        const want = !!result[`have-${a.key}`], has = inst.has(appId(a.key));
        if (want && !has) await socket.executeAsGM("grant", { phoneId, key: a.key });
        if (!want && has) await socket.executeAsGM("revoke", { phoneId, key: a.key });
    }
    ui.notifications.info("Agent apps updated.");
}
