// Sells the Agent apps inside the Smartphone Widget's own App Store: price on the button, a confirm step, and the
// purchase charged to the phone's bank on the GM's side before the app is installed.
import { AppStoreApp } from "../../smartphone-widget/scripts/apps/AppStoreApp.js";
import { MODULE_ID, CATALOG, appId, byAppId, priceOf, compendiumItem } from "./catalog.js";
import { getSocket } from "./server.js";

const SW = "smartphone-widget";
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const priceLabel = (app) => { const p = priceOf(app); return p ? `${p}eb${app.monthly ? "/mo" : ""}` : "Free"; };
/** The catalog entry for a widget app id: a module app (cpra-*) or a built-in it reskins (messages/banking/social). */
const defFor = (id) => byAppId(id) ?? CATALOG.find((a) => a.target === id);

export function patchAppStore() {
    const proto = AppStoreApp?.prototype;
    if (!proto || proto._cpraPatched) return;
    proto._cpraPatched = true;

    const origItem = proto.renderAppItem;
    proto.renderAppItem = function (app, isHorizontal) {
        let html = origItem.call(this, app, isHorizontal);
        const def = defFor(app.id);
        if (!def) return html;
        const defaults = game.settings.get(SW, "default-installed-apps") || [];
        const owned = this.installedApps?.includes(app.id) || defaults.includes(app.id);
        html = html.replace(/(<span class="app-category">)([^<]*)(<\/span>)/, `$1$2 · ${esc(def.maker || "Agent App")}$3`);
        if (!owned) {
            const get = game.i18n.localize("SMARTPHONE.apps.appstore.get");
            html = html.replace(new RegExp(`(<button class="install-btn[^>]*>)\\s*${get.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(</button>)`), `$1${esc(priceLabel(def))}$2`);
        }
        return html;
    };

    const origInstall = proto.installApp;
    proto.installApp = async function (id, ...rest) {
        const def = defFor(id);
        const phoneId = this.widget.currentPhoneId;
        if (!def || phoneId === "gm-master-phone") return origInstall.call(this, id, ...rest);
        if (this.installedApps?.includes(id)) return true;
        const price = priceOf(def);
        const actor = game.actors.get(this.widget.currentActorId);
        const item = await compendiumItem(def);
        const ok = await foundry.applications.api.DialogV2.confirm({
            window: { title: def.name },
            content: `<div class="cpra-confirm"><p><b>${esc(def.name)}</b>${def.maker ? ` by ${esc(def.maker)}` : ""}</p>
                ${item?.system?.description?.value ?? ""}
                <p>${price ? `Buy for <b>${price}eb</b>${def.monthly ? " a month" : ""}, charged to ${esc(actor?.name ?? "this phone")}'s bank account?` : "Download for free?"}</p></div>`,
            yes: { label: price ? `Buy (${price}eb)` : "Download", default: true },
            no: { label: "Cancel" },
            rejectClose: false,
        }).catch(() => false);
        if (!ok) return false;
        const key = JSON.stringify([phoneId, id]);
        const job = (async () => {
            await this.render();
            let res;
            try { res = await getSocket().executeAsGM("purchase", { phoneId, key: def.key }); }
            catch { res = { success: false, error: "No GM is online to process the payment." }; }
            this.widget.showToastNotification(res?.success
                ? (res.already ? `${def.name} is already installed.` : `${def.name} installed${res.price ? `: ${res.price}eb charged` : ""}.`)
                : (res?.error || "Purchase failed."));
            return !!res?.success;
        })();
        this._pendingApps.set(key, job);
        try { return await job; }
        finally {
            this._pendingApps.delete(key);
            if (phoneId === this.widget.currentPhoneId && this.widget.currentApp === "appstore") await this.render();
        }
    };
}

/** GM: keep the Agent apps switched on (listed) in the widget's App Store, or off. */
export async function syncStoreListing() {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const want = game.settings.get(MODULE_ID, "listInStore");
    const ownedIds = CATALOG.filter((a) => !a.target).map((a) => appId(a.key));
    const targetIds = CATALOG.filter((a) => a.target).map((a) => a.target);
    const enabled = game.settings.get(SW, "appstore-enabled-apps") || [];
    // Turn the module's own apps on and off with the setting, and make sure the built-in apps it reskins are
    // listed while it is on. Turning the setting off leaves the built-ins alone: the GM may have enabled them.
    const next = want ? [...new Set([...enabled, ...ownedIds, ...targetIds])] : enabled.filter((id) => !ownedIds.includes(id));
    if (next.length !== enabled.length || next.some((id, i) => id !== enabled[i])) await game.settings.set(SW, "appstore-enabled-apps", next);
}
