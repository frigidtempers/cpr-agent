// The phone apps: the Z-Store, the Data Pool apps (Ask Alex Anything, The Garden, Big SAAI) and the smaller tools.
import { BaseApp } from "../../../smartphone-widget/scripts/apps/BaseApp.js";
import { SignalManager } from "../../../smartphone-widget/scripts/core/SignalManager.js";
import { MODULE_ID, CATALOG, appId, byAppId, priceOf, compendiumItem, STORE_ID } from "../catalog.js";
import { getSocket, installedOn } from "../server.js";
import { loadDataPool, searchDataPool, renderBody } from "../datapool.js";

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));
const noSignal = () => game.settings.get(MODULE_ID, "useSignal") && !SignalManager.hasSignal() && !SignalManager.isWeakSignal();

class AgentBase extends BaseApp {
    constructor(widget) { super(widget); }
    get phoneId() { return this.widget.currentPhoneId; }
    get actor() { return game.actors.get(this.widget.currentActorId) ?? null; }
    frame(title, body, { color = "#1f8fff", icon = "fas fa-mobile-screen", back = false, right = "" } = {}) {
        return `<div class="cpra-app" style="--cpra-accent:${color}">
            <div class="cpra-head">
                ${back ? `<button class="cpra-btn-icon" data-act="back"><i class="fas fa-chevron-left"></i></button>` : `<span class="cpra-head-icon"><i class="${icon}"></i></span>`}
                <span class="cpra-title">${esc(title)}</span>${right}
            </div>
            <div class="cpra-body">${body}</div>
        </div>`;
    }
    offline(title, color, icon) {
        return this.frame(title, `<div class="cpra-empty"><i class="fas fa-signal"></i><p>No CitiNet signal.</p></div>`, { color, icon });
    }
    setupListeners() {
        this.removeAllListeners();
        if (!this.element) return;
        this.element.querySelectorAll("[data-act]").forEach((el) => this.addListener(el, el.tagName === "INPUT" ? "keydown" : "click", (ev) => {
            if (el.tagName === "INPUT" && ev.key !== "Enter") return;
            this.onAction(el.dataset.act, el, ev);
        }));
        this.afterListeners?.();
    }
    onAction(act) { if (act === "back") this.handleBack(); }
}

// ------------------------------------------------------------------------------------------- Z-Store
export class StoreApp extends AgentBase {
    constructor(widget) { super(widget); this.detail = null; this.busy = false; this.msg = null; }
    async render() {
        if (noSignal()) return this.updateContent(this.offline("Z-Store", "#ff3d6e", "fas fa-store"));
        const installed = new Set(installedOn(this.phoneId));
        const isMaster = this.phoneId === "gm-master-phone";
        if (this.detail) return this.renderDetail(installed, isMaster);
        const rows = await Promise.all(CATALOG.map(async (a) => {
            const owned = isMaster || installed.has(appId(a.key)) || (a.preinstalled && this.isDefault(a));
            const price = priceOf(a);
            return `<div class="cpra-row" data-act="open" data-key="${a.key}">
                <span class="cpra-icon" style="background:${a.color}"><i class="${a.icon}"></i></span>
                <span class="cpra-row-main"><b>${esc(a.name)}</b><small>${esc(a.maker || "Agent App")}</small></span>
                <span class="cpra-price ${owned ? "owned" : ""}">${owned ? "OPEN" : price ? `${price}eb${a.monthly ? "/mo" : ""}` : "FREE"}</span>
            </div>`;
        }));
        const msg = this.msg ? `<div class="cpra-msg ${this.msg.ok ? "ok" : "bad"}">${esc(this.msg.text)}</div>` : "";
        this.msg = null;
        this.updateContent(this.frame("Z-Store", `${msg}<div class="cpra-list">${rows.join("")}</div>
            <p class="cpra-foot">Purchases are charged to this phone's bank account.</p>`, { color: "#ff3d6e", icon: "fas fa-store" }));
    }
    isDefault(a) {
        const defaults = game.settings.get("smartphone-widget", "default-installed-apps");
        return Array.isArray(defaults) && defaults.includes(appId(a.key));
    }
    async renderDetail(installed, isMaster) {
        const a = this.detail;
        const owned = isMaster || installed.has(appId(a.key)) || (a.preinstalled && this.isDefault(a));
        const item = await compendiumItem(a);
        const desc = item?.system?.description?.value || `<p>${esc(a.name)} by ${esc(a.maker || "an indie dev")}.</p>`;
        const price = priceOf(a);
        const button = owned
            ? `<button class="cpra-cta" data-act="launch">Open</button>`
            : `<button class="cpra-cta" data-act="buy" ${this.busy ? "disabled" : ""}>${this.busy ? "Downloading…" : price ? `Buy for ${price}eb${a.monthly ? " / month" : ""}` : "Download (free)"}</button>`;
        const msg = this.msg ? `<div class="cpra-msg ${this.msg.ok ? "ok" : "bad"}">${esc(this.msg.text)}</div>` : "";
        this.msg = null;
        this.updateContent(this.frame(a.name, `
            <div class="cpra-hero"><span class="cpra-icon big" style="background:${a.color}"><i class="${a.icon}"></i></span>
                <div><b>${esc(a.name)}</b><small>${esc(a.maker || "Agent App")}</small></div></div>
            ${msg}${button}
            <div class="cpra-desc">${desc}</div>
            ${a.monthly ? `<p class="cpra-foot">Subscription: the GM collects the next month's fee.</p>` : ""}`, { color: a.color, back: true }));
    }
    async onAction(act, el) {
        if (act === "back") { if (this.detail) { this.detail = null; return this.render(); } return this.handleBack(); }
        if (act === "open") { this.detail = CATALOG.find((a) => a.key === el.dataset.key); return this.render(); }
        if (act === "launch") return this.widget.switchApp(appId(this.detail.key));
        if (act === "buy") {
            if (this.busy) return;
            this.busy = true; this.render();
            let res;
            try { res = await getSocket().executeAsGM("purchase", { phoneId: this.phoneId, key: this.detail.key }); }
            catch (e) { res = { success: false, error: "No GM is online to process the payment." }; }
            this.busy = false;
            this.msg = res?.success ? { ok: true, text: res.already ? "Already installed." : `${this.detail.name} installed${res.price ? `: ${res.price}eb charged` : ""}.` } : { ok: false, text: res?.error || "Purchase failed." };
            return this.render();
        }
    }
}

// ------------------------------------------------------------------------------------------- Data Pool apps
export class DataPoolApp extends AgentBase {
    static mode = "search"; // search | browse | saai
    constructor(widget) { super(widget); this.view = { kind: "home" }; this.stack = []; this.query = ""; }
    get def() { return byAppId(this.registeredAppId) ?? CATALOG[0]; }
    async render() {
        const d = this.def;
        if (noSignal()) return this.updateContent(this.offline(d.name, d.color, d.icon));
        const dp = await loadDataPool();
        if (dp.missing) return this.updateContent(this.frame(d.name, `<div class="cpra-empty"><i class="fas fa-database"></i><p>The Data Pool isn't reachable. (GM: upload the cpr-companion-data zip with datapool.json.)</p></div>`, { color: d.color, icon: d.icon }));
        const v = this.view;
        const back = this.stack.length > 0;
        const searchBar = `<div class="cpra-search"><i class="fas fa-magnifying-glass"></i><input type="text" data-act="search" placeholder="${this.constructor.mode === "browse" ? "Search The Garden" : "Ask Alex anything…"}" value="${esc(this.query)}"></div>`;
        const saai = this.constructor.mode === "saai" ? `<div class="cpra-badge">SAAI-enhanced · Library Search +3 with this Agent</div>` : "";
        let body = "";
        if (v.kind === "home") {
            const counts = Object.fromEntries(dp.sections.map((s) => [s.id, dp.entries.filter((e) => e.section === s.id).length]));
            body = `${searchBar}${saai}<div class="cpra-grid">${dp.sections.map((s) => `
                <button class="cpra-tile" data-act="section" data-id="${s.id}"><i class="${s.icon}"></i><b>${esc(s.title)}</b><small>${counts[s.id]}</small></button>`).join("")}</div>`;
        } else if (v.kind === "section") {
            const sec = dp.sections.find((s) => s.id === v.id);
            let list = dp.entries.filter((e) => e.section === v.id);
            const groups = {};
            for (const e of list) (groups[v.id === "places" ? (e.subtitle || "Elsewhere") : ""] ??= []).push(e);
            body = `${searchBar}<h3 class="cpra-h">${esc(sec?.title)}</h3>` + Object.entries(groups).sort().map(([g, es]) =>
                (g ? `<div class="cpra-group">${esc(g)}</div>` : "") + es.sort((a, b) => a.title.localeCompare(b.title)).map((e) => this.rowHtml(e)).join("")).join("");
        } else if (v.kind === "results") {
            const hits = searchDataPool(dp, v.q);
            body = `${searchBar}${saai}<div class="cpra-group">${hits.length} result${hits.length === 1 ? "" : "s"} for “${esc(v.q)}”</div>` +
                (hits.length ? hits.map((e) => this.rowHtml(e, true)).join("") : `<div class="cpra-empty"><p>Nothing on the Data Pool matches that.</p></div>`);
        } else if (v.kind === "entry") {
            const e = dp.byId.get(v.id);
            const sec = dp.sections.find((s) => s.id === e.section);
            body = `<div class="cpra-entry"><div class="cpra-kicker">${esc(sec?.title ?? "")}</div><h2>${esc(e.title)}</h2>
                ${e.subtitle ? `<div class="cpra-sub">${esc(e.subtitle)}</div>` : ""}
                ${e.facts?.length ? `<table class="cpra-facts">${e.facts.map(([k, val]) => `<tr><th>${esc(k)}</th><td>${esc(val)}</td></tr>`).join("")}</table>` : ""}
                ${e.section === "injuries" ? "" : renderBody(dp, e)}</div>`;
        }
        this.updateContent(this.frame(d.name, body, { color: d.color, icon: d.icon, back }));
    }
    rowHtml(e, showSection = false) {
        return `<div class="cpra-row" data-act="entry" data-id="${esc(e.id)}"><span class="cpra-row-main"><b>${esc(e.title)}</b><small>${esc(showSection ? `${e.subtitle || ""}` : e.subtitle || "")}</small></span><i class="fas fa-chevron-right"></i></div>`;
    }
    go(view) { this.stack.push(this.view); this.view = view; this.render(); }
    afterListeners() {
        this.element.querySelectorAll(".cpra-link").forEach((a) => this.addListener(a, "click", () => this.go({ kind: "entry", id: a.dataset.entry })));
        const input = this.element.querySelector('input[data-act="search"]');
        if (input && this.focusSearch) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); this.focusSearch = false; }
    }
    onAction(act, el) {
        if (act === "back") { if (this.stack.length) { this.view = this.stack.pop(); return this.render(); } return this.handleBack(); }
        if (act === "section") return this.go({ kind: "section", id: el.dataset.id });
        if (act === "entry") return this.go({ kind: "entry", id: el.dataset.id });
        if (act === "search") { this.query = el.value.trim(); if (this.query) { this.focusSearch = true; this.go({ kind: "results", q: this.query }); } }
    }
}
export class AskAlexApp extends DataPoolApp { static mode = "search"; }
export class GardenApp extends DataPoolApp { static mode = "browse"; }
export class BigSaaiApp extends DataPoolApp { static mode = "saai"; }

// ------------------------------------------------------------------------------------------- small apps
export class LauncherApp extends AgentBase {
    // BabelChat / ZPost open Messages, BangMe! opens Banking.
    async render() {
        const d = byAppId(this.registeredAppId);
        const target = d.kind.split(":")[1];
        if (this.widget.apps.has(target)) { setTimeout(() => this.widget.switchApp(target), 0); }
        this.updateContent(this.frame(d.name, `<div class="cpra-empty"><i class="${d.icon}"></i><p>Opening ${esc(d.name)}…</p></div>`, { color: d.color, icon: d.icon }));
    }
}

export class FlavorApp extends AgentBase {
    async render() {
        const d = byAppId(this.registeredAppId);
        if (noSignal()) return this.updateContent(this.offline(d.name, d.color, d.icon));
        const item = await compendiumItem(d);
        this.updateContent(this.frame(d.name, `<div class="cpra-hero"><span class="cpra-icon big" style="background:${d.color}"><i class="${d.icon}"></i></span><div><b>${esc(d.name)}</b><small>${esc(d.maker)}</small></div></div>
            <div class="cpra-desc">${item?.system?.description?.value ?? ""}</div>`, { color: d.color, icon: d.icon }));
    }
}

export class HusToolApp extends AgentBase {
    constructor(w) { super(w); this.last = null; this.busy = false; }
    async render() {
        const d = byAppId(this.registeredAppId);
        if (noSignal()) return this.updateContent(this.offline(d.name, d.color, d.icon));
        const last = this.last ? `<div class="cpra-msg ${this.last.ok ? "ok" : "bad"}">${esc(this.last.text)}</div>` : "";
        this.updateContent(this.frame(d.name, `<p>Odd jobs on demand. Each errand takes half an hour plus travel and pays 10eb.</p>${last}
            <button class="cpra-cta" data-act="errand" ${this.busy ? "disabled" : ""}>${this.busy ? "Matching you with a job…" : "Take an errand"}</button>
            <p class="cpra-foot">1 on 1d10: it goes sour, no pay. 10: paid, but the GM rolls an encounter.</p>`, { color: d.color, icon: d.icon }));
    }
    async onAction(act) {
        if (act !== "errand" || this.busy) return super.onAction(act);
        this.busy = true; this.render();
        let res;
        try { res = await getSocket().executeAsGM("errand", { phoneId: this.phoneId }); } catch { res = { success: false, error: "No GM online." }; }
        this.busy = false;
        this.last = res?.success ? { ok: res.pay > 0, text: `Rolled ${res.roll}: ${res.text}` } : { ok: false, text: res?.error };
        this.render();
    }
}

export class WatchBoxApp extends AgentBase {
    async render() {
        const d = byAppId(this.registeredAppId);
        const state = this.actor?.getFlag(MODULE_ID, "watchbox") ?? null;
        this.updateContent(this.frame(d.name, `<p>Put your Agent in the middle of a room (up to 20×20m/yds). After a 5-minute scan, loud noise, bright light or movement by anyone who wasn't there for the scan sounds an alarm. A DV13 Stealth Check avoids it.</p>
            ${state ? `<div class="cpra-msg ok">Armed in ${esc(state.where)}.</div>` : ""}
            <button class="cpra-cta" data-act="${state ? "disarm" : "arm"}">${state ? "Disarm" : "Scan room & arm"}</button>
            ${state ? `<button class="cpra-cta alt" data-act="alarm">Alarm went off</button>` : ""}
            <p class="cpra-foot">Doesn't work on an Internal Agent.</p>`, { color: d.color, icon: d.icon }));
    }
    async onAction(act) {
        const actor = this.actor;
        if (!actor || !["arm", "disarm", "alarm"].includes(act)) return super.onAction(act);
        const gm = ChatMessage.getWhisperRecipients("GM").map((u) => u.id);
        if (act === "arm") {
            const where = canvas?.scene?.name ?? "this room";
            await actor.setFlag(MODULE_ID, "watchbox", { where, at: game.time.worldTime });
            ChatMessage.create({ content: `<p><i class="fas fa-eye"></i> <b>${esc(actor.name)}</b>'s WatchBox is armed in <b>${esc(where)}</b>. Anyone not there for the scan needs DV13 Stealth to avoid setting it off.</p>`, whisper: [...gm, game.user.id] });
        } else if (act === "disarm") {
            await actor.unsetFlag(MODULE_ID, "watchbox");
        } else {
            const st = actor.getFlag(MODULE_ID, "watchbox");
            ChatMessage.create({ content: `<p><i class="fas fa-bell"></i> <b>WatchBox alarm!</b> ${esc(actor.name)}'s Agent detected something in ${esc(st?.where ?? "the room")}.</p>`, whisper: [...gm, game.user.id] });
        }
        this.render();
    }
}

export class TherapyApp extends AgentBase {
    async render() {
        const d = byAppId(this.registeredAppId);
        this.updateContent(this.frame(d.name, `<p>Talk-therapy with a SAAI therapist. Spend at least an hour a day with it for the seven days before a therapy session, then roll.</p>
            <button class="cpra-cta" data-act="roll">Roll for this therapy</button>
            <p class="cpra-foot">Even: therapy ends a day early. Odd: it takes an extra day.</p>`, { color: d.color, icon: d.icon }));
    }
    async onAction(act) {
        if (act !== "roll") return super.onAction(act);
        const r = await new Roll("1d10").evaluate();
        await r.toMessage({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), flavor: `<b>Brainwasher</b>: ${r.total % 2 === 0 ? "therapy ends a day early." : "therapy takes an extra day."}` });
    }
}

export class RoachRaceApp extends AgentBase {
    constructor(w) { super(w); this.best = 0; this.score = null; }
    async render() {
        const d = byAppId(this.registeredAppId);
        this.best = this.actor?.getFlag(MODULE_ID, "roachBest") ?? 0;
        this.updateContent(this.frame(d.name, `<p>A pixel-art sidescroller about a glitchy horse. Gallop and hope the physics hold.</p>
            ${this.score !== null ? `<div class="cpra-msg ${this.score >= this.best ? "ok" : ""}">${this.score === 0 ? "Roach clipped into a wall. 0m." : `Galloped ${this.score}m.`}</div>` : ""}
            <button class="cpra-cta" data-act="race">Gallop!</button><p class="cpra-foot">Best: ${this.best}m</p>`, { color: d.color, icon: d.icon }));
    }
    async onAction(act) {
        if (act !== "race") return super.onAction(act);
        const r = await new Roll("1d10").evaluate();
        this.score = r.total === 1 ? 0 : Math.round((await new Roll("3d6*100").evaluate()).total);
        if (this.score > this.best && this.actor?.isOwner) await this.actor.setFlag(MODULE_ID, "roachBest", this.score);
        this.render();
    }
}

export class ScannerApp extends AgentBase {
    async render() {
        const d = byAppId(this.registeredAppId);
        const kind = d.kind.split(":")[1];
        const rounds = kind === "retina" ? 5 : 3;
        const scans = (this.actor?.getFlag(MODULE_ID, "scans") ?? []).filter((s) => s.kind === kind);
        const target = [...game.user.targets][0];
        this.updateContent(this.frame(d.name, `<p>Hold the Agent to the target's exposed ${kind === "retina" ? "eye" : "palm"} in Melee Range for ${rounds} Rounds (they need not be consecutive). Each Round is an Action and needs a DV13 Brawling Check, automatic if the target is helpless.${kind === "handprint" ? " Prints lifted from surfaces need a DV13 Criminology Check each (at least five, or one complete print)." : ""}</p>
            <button class="cpra-cta" data-act="save" ${target ? "" : "disabled"}>${target ? `Save scan of ${esc(target.name)}` : "Target a token to save its scan"}</button>
            <div class="cpra-group">Saved ${kind} patterns</div>
            ${scans.length ? scans.map((s, i) => `<div class="cpra-row"><span class="cpra-row-main"><b>${esc(s.name)}</b><small>${esc(s.when)}</small></span><button class="cpra-btn-icon" data-act="del" data-i="${i}"><i class="fas fa-trash"></i></button></div>`).join("") : `<p class="cpra-foot">None yet.</p>`}
            <p class="cpra-foot">A Tech needs a saved pattern to make a ${kind === "retina" ? "Retina Lens" : "Handprint Glove"}.</p>`, { color: d.color, icon: d.icon }));
    }
    async onAction(act, el) {
        const actor = this.actor;
        const d = byAppId(this.registeredAppId);
        const kind = d.kind.split(":")[1];
        if (!actor || !["save", "del"].includes(act)) return super.onAction(act);
        const all = actor.getFlag(MODULE_ID, "scans") ?? [];
        if (act === "save") {
            const t = [...game.user.targets][0];
            if (!t) return;
            all.push({ kind, name: t.name, when: new Date().toLocaleString() });
        } else {
            const mine = all.filter((s) => s.kind === kind);
            const victim = mine[Number(el.dataset.i)];
            all.splice(all.indexOf(victim), 1);
        }
        await actor.setFlag(MODULE_ID, "scans", all);
        this.render();
    }
}

/** Which class each catalog entry uses. */
export function classFor(app) {
    if (app.key === "AskAlexAnything") return AskAlexApp;
    if (app.key === "TheGarden") return GardenApp;
    if (app.key === "BigSAAI") return BigSaaiApp;
    if (app.kind.startsWith("open:")) return LauncherApp;
    if (app.kind === "hustool") return HusToolApp;
    if (app.kind === "watchbox") return WatchBoxApp;
    if (app.kind === "therapy") return TherapyApp;
    if (app.kind === "roach") return RoachRaceApp;
    if (app.kind.startsWith("scan:")) return ScannerApp;
    return FlavorApp;
}
export { STORE_ID };
