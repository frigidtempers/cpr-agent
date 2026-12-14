// The phone apps: the Z-Store, Ask Alex Anything (the Data Pool netcrawler), Big SAAI's upgrade screen and the
// smaller tools.
import { BaseApp } from "../../../smartphone-widget/scripts/apps/BaseApp.js";
import { SignalManager } from "../../../smartphone-widget/scripts/core/SignalManager.js";
import { MODULE_ID, CATALOG, appId, installId, byAppId, priceOf, compendiumItem, STORE_ID } from "../catalog.js";
import { getSocket, installedOn } from "../server.js";
import { loadDataPool, searchDataPool, renderBody } from "../datapool.js";
import { ROACHES, buildRace, makeSeed, progressAt, roachById } from "../race.js";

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
            const owned = isMaster || installed.has(installId(a)) || (a.preinstalled && this.isDefault(a));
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
        return Array.isArray(defaults) && defaults.includes(installId(a));
    }
    async renderDetail(installed, isMaster) {
        const a = this.detail;
        const owned = isMaster || installed.has(installId(a)) || (a.preinstalled && this.isDefault(a));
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
        if (act === "launch") return this.widget.switchApp(installId(this.detail));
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

// ------------------------------------------------------------------------------------------- Ask Alex Anything
export class DataPoolApp extends AgentBase {
    constructor(widget) { super(widget); this.view = { kind: "home" }; this.stack = []; this.query = ""; }
    get def() { return byAppId(this.registeredAppId) ?? CATALOG[0]; }
    get bigSaai() { return this.phoneId === "gm-master-phone" || installedOn(this.phoneId).includes(appId("BigSAAI")); }
    async render() {
        const d = this.def;
        if (noSignal()) return this.updateContent(this.offline(d.name, d.color, d.icon));
        const dp = await loadDataPool();
        if (dp.missing) return this.updateContent(this.frame(d.name, `<div class="cpra-empty"><i class="fas fa-database"></i><p>The Data Pool isn't reachable. (GM: upload the cpr-companion-data zip with datapool.json.)</p></div>`, { color: d.color, icon: d.icon }));
        const v = this.view;
        const back = this.stack.length > 0;
        const searchBar = `<div class="cpra-search"><i class="fas fa-magnifying-glass"></i><input type="text" data-act="search" placeholder="Ask Alex anything…" value="${esc(this.query)}"></div>`;
        const saai = `<div class="cpra-badge">Agent SAAI · Library Search ${this.bigSaai ? "+3 (Big SAAI)" : "+2"}</div>`;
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
export class AskAlexApp extends DataPoolApp {}

export class BigSaaiApp extends AgentBase {
    // An add-on, not a second netcrawler: it only reports whether the Agent's SAAI bonus is upgraded.
    async render() {
        const d = byAppId(this.registeredAppId);
        if (noSignal()) return this.updateContent(this.offline(d.name, d.color, d.icon));
        const item = await compendiumItem(d);
        const active = this.phoneId === "gm-master-phone" || installedOn(this.phoneId).includes(appId("BigSAAI"));
        this.updateContent(this.frame(d.name, `
            <div class="cpra-hero"><span class="cpra-icon big" style="background:${d.color}"><i class="${d.icon}"></i></span>
                <div><b>${esc(d.name)}</b><small>Agent SAAI upgrade</small></div></div>
            <div class="cpra-badge">${active ? "Installed · Library Search +3" : "Not installed · Library Search +2"}</div>
            <div class="cpra-desc">${item?.system?.description?.value ?? "<p>This Ziggurat add-on enhances your Agent's SAAI, improving results and speed. While installed, your Agent grants a +3 to Library Search instead of +2. It also tracks your Agent usage and quietly reports on you to Ziggurat.</p>"}</div>
            <button class="cpra-cta" data-act="ask">Open Ask Alex Anything</button>
            <p class="cpra-foot">Big SAAI is an add-on, not a second netcrawler.</p>`, { color: d.color, icon: d.icon }));
    }
    async onAction(act) {
        if (act === "ask") return this.widget.switchApp(appId("AskAlexAnything"));
        return super.onAction(act);
    }
}

// ------------------------------------------------------------------------------------------- small apps
export class LauncherApp extends AgentBase {
    // Kept for catalog entries whose kind is "open:<widget app>": open that app instead of drawing a screen.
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
    constructor(w) {
        super(w);
        this.view = "home";
        this.snapshot = null;
        this.room = null;
        this.solo = null;
        this.pending = [];
        this.msg = null;
        this.busy = false;
        this.selected = "roach";
        this.stakeValue = "";
        this.practice = null;
        this._timer = null;
        this._poll = null;
        this._hook = null;
        this._phaseKey = "";
        this._paintedEnd = null;
        this._refreshing = false;
    }
    get def() { return byAppId(this.registeredAppId); }
    get actorId() { return this.snapshot?.actorId ?? null; }
    get isGM() { return !!game.user.isGM; }
    get min() { return this.snapshot?.min ?? 1; }
    get max() { return this.snapshot?.max ?? 100; }
    get myBet() { return (this.room?.bets || []).find((b) => b.actorId === this.actorId) ?? null; }
    now() { return Number(game.time.serverTime) || Date.now(); }

    cleanup() {
        if (this._timer) clearInterval(this._timer);
        if (this._poll) clearInterval(this._poll);
        if (this._hook) Hooks.off("cprAgentRoachChanged", this._hook);
        this._timer = this._poll = this._hook = null;
    }

    _ensureTimers() {
        if (!this._hook) {
            this._hook = () => this.refresh();
            Hooks.on("cprAgentRoachChanged", this._hook);
        }
        if (!this._timer) this._timer = setInterval(() => this.tick(), 120);
        if (!this._poll) this._poll = setInterval(() => {
            if (document.visibilityState !== "hidden") this.refresh();
        }, 3000);
    }

    async render() {
        this._ensureTimers();
        await this.refresh({ force: true, initial: this.snapshot === null });
    }

    async refresh({ force = false, initial = false } = {}) {
        if (this._refreshing) return;
        this._refreshing = true;
        let res = null;
        try { res = await getSocket().executeAsGM("roachSnapshot", { phoneId: this.phoneId }); }
        catch { res = { success: false, error: "No GM is online to run Roach Race." }; }
        this._refreshing = false;
        if (!res?.success) {
            this.msg = { ok: false, text: res?.error || "Couldn't reach the race server." };
            this.paint();
            return;
        }
        const before = this._stateKey();
        this.snapshot = res;
        this.room = res.room;
        this.solo = res.solo;
        this.pending = (res.payouts || []).filter((p) => p.status !== "paid");
        if (initial) this.stakeValue = String(res.min ?? 1);
        if (force || initial || this._stateKey() !== before) this.paint();
        this.tick();
    }

    _stateKey() {
        const r = this.room, s = this.solo;
        return JSON.stringify({
            view: this.view, selected: this.selected, busy: this.busy,
            balance: this.snapshot?.balance, phase: r?.phase, end: r?.phaseEndsAt,
            race: r?.race?.id, total: r?.total, results: r?.results?.raceId ?? r?.results?.aborted,
            bets: (r?.bets || []).map((b) => `${b.actorId}:${b.roachId}:${b.stake}`).sort(),
            solo: s?.id, soloEnd: s?.endsAt, practice: this.practice?.race?.id,
            pending: this.pending.map((p) => p.id),
        });
    }

    paint() {
        if (this.registeredAppId && this.widget.currentApp !== this.registeredAppId) return;
        const d = this.def;
        const body = this.view === "solo" ? this.soloBody()
            : this.view === "practice" ? this.practiceBody()
            : this.view === "multi" ? this.multiBody()
            : this.view === "payouts" ? this.payoutsBody()
            : this.homeBody();
        const banner = this.bannerHtml();
        this.updateContent(this.frame(d.name, `${banner}${body}`, { color: d.color, icon: d.icon, back: this.view !== "home" }));
        this.msg = null;
        this.tick();
    }

    bannerHtml() {
        const bits = [];
        if (this.msg) bits.push(`<div class="cpra-msg ${this.msg.ok ? "ok" : "bad"}">${esc(this.msg.text)}</div>`);
        if (this.isGM && this.pending.length) {
            bits.push(`<button class="cpra-payout-banner" data-act="payouts"><i class="fas fa-money-check-dollar"></i><span>${this.pending.length} payout${this.pending.length === 1 ? "" : "s"} waiting</span><b>Review</b></button>`);
        }
        return bits.join("");
    }

    // ------------------------------------------------------------------------------------------- home
    homeBody() {
        const bal = this.snapshot?.balance;
        const wallet = bal == null
            ? `<div class="cpra-foot">No bank account is linked to this phone. You can watch, but not bet.</div>`
            : `<div class="cpra-wallet"><span>Phone account</span><b>${bal} ${esc(this.snapshot.currency || "eb")}</b></div>`;
        const resume = this.solo
            ? `<div class="cpra-msg ok">A solo race on <b>${esc(this.solo.roachName)}</b> is still on the board. <button class="cpra-linkbtn" data-act="resume-solo">Resume</button></div>`
            : "";
        const last = this.room?.phase === "idle" && this.room.results && !this.room.results.aborted ? this.lastResultHtml() : "";
        return `<div class="cpra-hero"><span class="cpra-icon big" style="background:${this.def.color}"><i class="fas fa-horse"></i></span>
            <div><b>Roach Race</b><small>CDP S.A. · 4 roaches · ${this.min}–${this.max}eb</small></div></div>
            ${wallet}${resume}
            <div class="cpra-grid">
                <button class="cpra-tile" data-act="solo"><i class="fas fa-horse"></i><b>Solo race</b><small>House odds</small></button>
                <button class="cpra-tile" data-act="multi"><i class="fas fa-users"></i><b>Multiplayer</b><small>Shared room</small></button>
                <button class="cpra-tile" data-act="practice"><i class="fas fa-graduation-cap"></i><b>Practice</b><small>Free · no eb</small></button>
                ${this.isGM ? `<button class="cpra-tile" data-act="payouts"><i class="fas fa-money-check-dollar"></i><b>Payouts</b><small>${this.pending.length} pending</small></button>` : ""}
            </div>
            ${last}
            <p class="cpra-foot">Bets use this phone's bank account. Every payout, including cancelled or rejected stakes, waits for the GM.</p>`;
    }

    lastResultHtml() {
        const r = this.room.results;
        return `<div class="cpra-group">Last race</div>
            <div class="cpra-row"><span class="cpra-row-main"><b>${esc(r.winnerName)} won</b><small>${r.total}eb pool · ${r.entries.length} bet${r.entries.length === 1 ? "" : "s"}</small></span><i class="fas fa-flag-checkered"></i></div>`;
    }

    // ------------------------------------------------------------------------------------------- roach picker
    roachCards({ disabled = false, showPool = false } = {}) {
        const bets = this.room?.bets || [];
        return `<div class="cpra-roach-grid">${ROACHES.map((r) => {
            const backed = bets.filter((b) => b.roachId === r.id).reduce((sum, b) => sum + b.stake, 0);
            return `<button class="cpra-roach ${this.selected === r.id ? "sel" : ""}" data-act="pick" data-id="${r.id}" style="--roach:${r.color}" ${disabled ? "disabled" : ""}>
                <i class="fas fa-horse"></i><b>${esc(r.name)}</b><small>${r.odds}× odds</small>
                ${showPool && backed ? `<em>${backed}eb backed</em>` : ""}
            </button>`;
        }).join("")}</div>`;
    }

    stakeField() {
        return `<label class="cpra-stake"><span>Stake</span><input type="number" min="${this.min}" max="${this.max}" step="1" value="${esc(this.stakeValue || this.min)}" data-stake></label>`;
    }

    afterListeners() {
        const input = this.element?.querySelector("[data-stake]");
        if (input) this.addListener(input, "input", () => { this.stakeValue = input.value; });
    }

    readStake() {
        const raw = this.element?.querySelector("[data-stake]")?.value ?? this.stakeValue;
        return Math.floor(Number(raw));
    }

    // ------------------------------------------------------------------------------------------- solo
    soloBody() {
        if (this.solo) return this.soloRaceBody(this.solo);
        const roach = roachById(this.selected);
        return `<p>Back one of four roaches. A win pays your stake times its odds; every payout is queued for the GM to approve.</p>
            ${this.roachCards()}
            ${this.stakeField()}
            <button class="cpra-cta" data-act="start-solo" ${this.busy ? "disabled" : ""}>${this.busy ? "Waiting for the gate…" : `Race on ${esc(roach?.name ?? "Roach")}`}</button>
            <div class="cpra-odds">${ROACHES.map((r) => `<div><span>${esc(r.name)}</span><b>${r.odds}×</b></div>`).join("")}</div>
            <p class="cpra-foot">Stake ${this.min}–${this.max}eb from this phone's bank. Practice is free.</p>`;
    }

    soloRaceBody(s) {
        const t = this.now();
        const ended = t >= s.endsAt;
        const result = ended
            ? `<div class="cpra-msg ${s.won ? "ok" : "bad"}">${s.won ? `You won ${s.payout}eb! The payout is pending GM approval.` : "No win. The stake is gone."}</div>`
            : "";
        return `<div class="cpra-group">${esc(s.roachName)} · ${s.stake}eb stake</div>
            ${this.trackHtml(s.race, "solo")}${result}
            <p class="cpra-foot">${s.won ? `A win pays ${s.payout}eb at ${roachById(s.roachId)?.odds ?? "?"}×.` : "The house keeps the stake unless you back the winner."}</p>
            ${ended ? `<button class="cpra-cta" data-act="solo-done">Done</button>` : `<button class="cpra-cta alt" data-act="solo-hide">Back to menu</button>`}`;
    }

    async startSolo() {
        if (this.busy) return;
        const stake = this.readStake();
        if (!Number.isFinite(stake)) { this.msg = { ok: false, text: "Enter a whole-number stake." }; return this.paint(); }
        this.busy = true; this.paint();
        const res = await this.call("roachSoloStart", { roachId: this.selected, stake });
        this.busy = false;
        if (!res?.success) { this.msg = { ok: false, text: res?.error || "The race couldn't start." }; return this.paint(); }
        this.view = "solo";
        this._paintedEnd = null;
        await this.refresh({ force: true });
    }

    async soloDone() {
        await this.call("roachSoloAck");
        this.solo = null;
        this.practice = null;
        await this.refresh({ force: true });
    }

    // ------------------------------------------------------------------------------------------- practice
    practiceBody() {
        if (this.practice?.race) {
            const p = this.practice;
            const t = Date.now();
            const ended = t >= p.race.endsAt;
            const winner = roachById(p.race.winnerId);
            const result = ended
                ? `<div class="cpra-msg ${winner?.id === p.roachId ? "ok" : "bad"}">${winner?.id === p.roachId ? `Your ${esc(winner.name)} won the practice race!` : `${esc(winner?.name ?? "A roach")} won. Your ${esc(roachById(p.roachId)?.name ?? "roach")} didn't.`} No eb changed.</div>`
                : "";
            return `<div class="cpra-group">Free practice · no money</div>
                ${this.trackHtml(p.race, "practice")}${result}
                ${ended ? `<button class="cpra-cta" data-act="practice-again">Race again</button><button class="cpra-cta alt" data-act="practice-back">Change roach</button>` : `<button class="cpra-cta alt" data-act="practice-back">Stop watching</button>`}`;
        }
        return `<p>Run the same Roach Race simulation for free. Practice never touches your bank, race record or payouts.</p>
            ${this.roachCards()}
            <button class="cpra-cta" data-act="practice-start">Run practice race</button>
            <p class="cpra-foot">Practice results are generated on this client and aren't saved.</p>`;
    }

    startPractice() {
        this.practice = { race: buildRace(makeSeed(), Date.now() + 1200), roachId: this.selected };
        this._paintedEnd = null;
        this.paint();
    }

    // ------------------------------------------------------------------------------------------- multiplayer
    multiBody() {
        const room = this.room;
        if (!room || room.phase === "idle") return this.multiIdle();
        if (room.phase === "open") return this.multiOpen();
        if (room.phase === "locked") return this.multiLocked();
        if (room.phase === "racing") return this.multiRacing();
        return this.multiResults();
    }

    multiIdle() {
        const last = this.room?.results && !this.room.results.aborted ? this.multiResultTable(this.room.results) : "";
        const block = this.solo ? `<div class="cpra-msg bad">Finish your solo race before opening a multiplayer race.</div>` : "";
        return `<p>One shared room for the whole table. Everyone can bet on a roach; the winner takes the pool (or house odds if only one person backed it).</p>
            ${block}
            <button class="cpra-cta" data-act="open-room" ${this.solo ? "disabled" : ""}>Open a race</button>
            ${last}
            <div class="cpra-odds">${ROACHES.map((r) => `<div><span>${esc(r.name)}</span><b>${r.odds}×</b></div>`).join("")}</div>
            <p class="cpra-foot">Betting stays open for 30 seconds, then the race runs automatically.</p>`;
    }

    bettorsHtml() {
        const bets = this.room?.bets || [];
        if (!bets.length) return `<p class="cpra-foot">No bets yet.</p>`;
        return bets.map((b) => `<div class="cpra-row"><span class="cpra-row-main"><b>${esc(b.actorName)}</b><small>${esc(roachById(b.roachId)?.name ?? b.roachId)} · ${b.stake}eb</small></span><span class="cpra-price">${roachById(b.roachId)?.odds ?? 1}×</span></div>`).join("");
    }

    multiOpen() {
        const room = this.room;
        const bet = this.myBet;
        const canStart = this.isGM || room.openedBy?.actorId === this.actorId;
        return `<div class="cpra-multi-head"><b>Betting open</b><span>closes in <span data-countdown="${room.phaseEndsAt}">…</span></span></div>
            <div class="cpra-foot">${room.bets.length} bet${room.bets.length === 1 ? "" : "s"} · <b>${room.total}eb</b> in the pool</div>
            ${this.roachCards({ disabled: this.busy, showPool: true })}
            ${bet ? `<div class="cpra-msg ok">Your bet: <b>${bet.stake}eb</b> on <b>${esc(roachById(bet.roachId)?.name ?? bet.roachId)}</b>.</div>
                <button class="cpra-cta alt" data-act="cancel-bet">Cancel bet & refund</button>`
                : `${this.stakeField()}<button class="cpra-cta" data-act="place-bet" ${this.busy ? "disabled" : ""}>${this.busy ? "Placing bet…" : `Bet on ${esc(roachById(this.selected)?.name ?? "Roach")}`}</button>`}
            <div class="cpra-group">Bets</div>${this.bettorsHtml()}
            <div class="cpra-btn-row">
                <button class="cpra-cta alt" data-act="start-now" ${canStart ? "" : "disabled"}>Start now</button>
                ${this.isGM ? `<button class="cpra-cta danger" data-act="abort-room">Abort & refund</button>` : ""}
            </div>
            <p class="cpra-foot">One bet per character. Bets are charged immediately; cancelled or aborted stakes are refunded.</p>`;
    }

    multiLocked() {
        const room = this.room;
        return `<div class="cpra-multi-head"><b>Bets locked</b><span>race starts in <span data-countdown="${room.phaseEndsAt}">…</span></span></div>
            ${this.trackHtml(room.race, "multi")}
            <div class="cpra-group">Bets</div>${this.bettorsHtml()}`;
    }

    multiRacing() {
        const room = this.room;
        return `<div class="cpra-multi-head"><b>Race in progress</b><span><span data-countdown="${room.race?.endsAt ?? room.phaseEndsAt}">…</span></span></div>
            ${this.trackHtml(room.race, "multi")}
            <div class="cpra-group">Bets · ${room.total}eb pool</div>${this.bettorsHtml()}`;
    }

    multiResults() {
        const room = this.room;
        const r = room.results;
        if (!r) return `<div class="cpra-empty"><p>Waiting for the result…</p></div>`;
        return `<div class="cpra-multi-head"><b>${r.aborted ? "Race aborted" : `${esc(r.winnerName)} wins!`}</b><span>room resets in <span data-countdown="${room.phaseEndsAt}">…</span></span></div>
            ${room.race && !r.aborted ? this.trackHtml(room.race, "multi") : ""}
            ${r.aborted ? `<div class="cpra-msg">${esc(r.note || "Race aborted. Stakes were refunded.")}</div>` : this.multiResultTable(r)}
            <p class="cpra-foot">${esc(r.note || "")}</p>`;
    }

    multiResultTable(r) {
        if (!r?.entries?.length) return "";
        return `<div class="cpra-result-table">${r.entries.map((e) => {
            const pending = e.amount > 0 ? `+${e.amount}eb${e.kind === "refund" ? " refund" : ""}` : "—";
            return `<div class="cpra-result-row ${e.amount > 0 ? "win" : ""}">
                <span><b>${esc(e.actorName)}</b><small>${esc(e.roachName)} · ${e.stake}eb</small></span>
                <b>${pending}</b></div>`;
        }).join("")}</div>`;
    }

    async openRoom() {
        if (this.busy) return;
        this.busy = true; this.paint();
        const res = await this.call("roachOpenRoom");
        this.busy = false;
        if (!res?.success) this.msg = { ok: false, text: res?.error || "The room couldn't open." };
        await this.refresh({ force: true });
    }

    async placeBet() {
        if (this.busy) return;
        const stake = this.readStake();
        if (!Number.isFinite(stake)) { this.msg = { ok: false, text: "Enter a whole-number stake." }; return this.paint(); }
        const roach = roachById(this.selected);
        this.busy = true; this.paint();
        const res = await this.call("roachPlaceBet", { roachId: this.selected, stake });
        this.busy = false;
        this.msg = res?.success ? { ok: true, text: `Bet ${stake}eb on ${roach?.name}.` } : { ok: false, text: res?.error || "The bet didn't go through." };
        await this.refresh({ force: true });
    }

    async cancelBet() {
        if (this.busy) return;
        this.busy = true; this.paint();
        const res = await this.call("roachCancelBet");
        this.busy = false;
        this.msg = res?.success ? { ok: true, text: "Bet cancelled and stake refunded." } : { ok: false, text: res?.error || "The bet couldn't be cancelled." };
        await this.refresh({ force: true });
    }

    async startNow() {
        if (this.busy) return;
        this.busy = true; this.paint();
        const res = await this.call("roachStartNow");
        this.busy = false;
        if (!res?.success) this.msg = { ok: false, text: res?.error || "The race couldn't start." };
        await this.refresh({ force: true });
    }

    async abortRoom() {
        if (this.busy) return;
        this.busy = true; this.paint();
        const res = await this.call("roachAbortRoom");
        this.busy = false;
        this.msg = res?.success ? { ok: true, text: `Race aborted. ${res.refunded} stake${res.refunded === 1 ? "" : "s"} refunded${res.queued ? `; ${res.queued} refund${res.queued === 1 ? "" : "s"} queued` : ""}.` } : { ok: false, text: res?.error || "The race couldn't be aborted." };
        await this.refresh({ force: true });
    }

    // ------------------------------------------------------------------------------------------- payouts (GM)
    payoutsBody() {
        if (!this.isGM) return `<div class="cpra-empty"><p>Only the GM can review payouts.</p></div>`;
        if (!this.pending.length) return `<div class="cpra-empty"><i class="fas fa-money-check-dollar"></i><p>No payouts are waiting.</p></div>`;
        return `<p>Approving pays the winnings into the character's phone bank. Rejecting refunds the original stake.</p>
            <div class="cpra-btn-row"><button class="cpra-cta" data-act="approve-all">Approve all ready</button><button class="cpra-cta alt" data-act="reject-all">Reject all</button></div>
            ${this.pending.map((p) => `<div class="cpra-payout">
                <div class="cpra-row-main"><b>${esc(p.actorName)}</b><small>${esc(p.label || "")}</small><small>${p.amount}eb${p.stake ? ` · stake ${p.stake}eb` : ""}${p.ready ? "" : " · still settling"}</small></div>
                <div class="cpra-btn-row">
                    <button class="cpra-cta small" data-act="approve-payout" data-id="${p.id}" ${p.ready ? "" : "disabled"}>Approve</button>
                    <button class="cpra-cta small alt" data-act="reject-payout" data-id="${p.id}">Reject</button>
                </div></div>`).join("")}`;
    }

    async approve(ids) {
        if (!ids?.length) { this.msg = { ok: false, text: "Nothing to approve yet." }; return this.paint(); }
        const res = await this.call("roachApprovePayouts", { ids });
        this.msg = res?.success ? { ok: true, text: `${res.paid} payout${res.paid === 1 ? "" : "s"} approved.` } : { ok: false, text: res?.errors?.[0] || res?.error || "The payout couldn't be approved." };
        await this.refresh({ force: true });
    }

    async reject(ids) {
        if (!ids?.length) { this.msg = { ok: false, text: "Nothing to reject." }; return this.paint(); }
        const res = await this.call("roachRejectPayouts", { ids });
        this.msg = res?.success ? { ok: true, text: `${res.refunded} payout${res.refunded === 1 ? "" : "s"} rejected; stakes refunded.` } : { ok: false, text: res?.errors?.[0] || res?.error || "The payout couldn't be rejected." };
        await this.refresh({ force: true });
    }

    // ------------------------------------------------------------------------------------------- race display
    trackHtml(race, mode) {
        return `<div class="cpra-race" data-race-mode="${mode}">
            <div class="cpra-track">${ROACHES.map((r) => `<div class="cpra-lane">
                <span class="cpra-lane-name" style="color:${r.color}">${esc(r.name)}</span>
                <div class="cpra-lane-track"><div class="cpra-horse" data-progress="${r.id}" style="color:${r.color}"><i class="fas fa-horse"></i></div><span class="cpra-finish"></span></div>
                <span class="cpra-lane-odds">${r.odds}×</span>
            </div>`).join("")}</div>
            <div class="cpra-race-status" data-race-status>Under starter's orders…</div>
        </div>`;
    }

    _updateTrack(el, race, t) {
        el.querySelectorAll("[data-progress]").forEach((node) => {
            const p = progressAt(race, node.dataset.progress, t);
            node.style.left = `calc(${(p * 100).toFixed(2)}% - ${(p * 22).toFixed(1)}px)`;
            node.classList.toggle("finished", p >= 1);
        });
    }

    tick() {
        const el = this.element;
        if (!el) return;
        const t = this.now();
        if (this.view === "solo" && this.solo?.race) {
            const race = this.solo.race;
            this._updateTrack(el, race, t);
            const status = el.querySelector("[data-race-status]");
            if (status) status.textContent = t < race.startedAt ? `Race starts in ${Math.max(0, Math.ceil((race.startedAt - t) / 1000))}s` : t >= race.endsAt ? "Photo finish!" : `Racing… ${Math.max(0, Math.ceil((race.endsAt - t) / 1000))}s`;
            if (t >= race.endsAt && this._paintedEnd !== race.id) { this._paintedEnd = race.id; this.paint(); }
        } else if (this.view === "practice" && this.practice?.race) {
            const pt = Date.now(), race = this.practice.race;
            this._updateTrack(el, race, pt);
            const status = el.querySelector("[data-race-status]");
            if (status) status.textContent = pt < race.startedAt ? `Race starts in ${Math.max(0, Math.ceil((race.startedAt - pt) / 1000))}s` : pt >= race.endsAt ? "Photo finish!" : `Racing… ${Math.max(0, Math.ceil((race.endsAt - pt) / 1000))}s`;
            if (pt >= race.endsAt && this._paintedEnd !== race.id) { this._paintedEnd = race.id; this.paint(); }
        } else if (this.view === "multi" && this.room?.race) {
            this._updateTrack(el, this.room.race, t);
            const status = el.querySelector("[data-race-status]");
            if (status && this.room.phase === "racing") status.textContent = `Racing… ${Math.max(0, Math.ceil(((this.room.race.endsAt ?? 0) - t) / 1000))}s`;
            else if (status && this.room.phase === "locked") status.textContent = "Waiting for the gate…";
            else if (status && this.room.phase === "results") status.textContent = "Photo finish!";
        }
        el.querySelectorAll("[data-countdown]").forEach((node) => {
            const end = Number(node.dataset.countdown) || 0;
            node.textContent = `${Math.max(0, Math.ceil((end - t) / 1000))}s`;
        });
        if (this.view === "multi" && this.room?.phase && this.room.phase !== "idle") {
            const end = Number(this.room.phaseEndsAt) || 0;
            if (end && t >= end) {
                const key = `${this.room.phase}:${end}`;
                if (this._phaseKey !== key) { this._phaseKey = key; this.refresh(); }
            }
        }
    }

    async call(name, data = {}) {
        try { return await getSocket().executeAsGM(name, { phoneId: this.phoneId, ...data }); }
        catch { return { success: false, error: "No GM is online to run Roach Race." }; }
    }

    async onAction(act, el) {
        if (act === "back") {
            if (this.view !== "home") { this.view = "home"; this.practice = null; return this.paint(); }
            return this.handleBack();
        }
        if (act === "solo") { this.view = "solo"; return this.paint(); }
        if (act === "multi") { this.view = "multi"; return this.paint(); }
        if (act === "practice") { this.view = "practice"; this.practice = null; return this.paint(); }
        if (act === "payouts") { this.view = "payouts"; return this.paint(); }
        if (act === "resume-solo") { this.view = "solo"; return this.paint(); }
        if (act === "pick") { this.selected = el.dataset.id; return this.paint(); }
        if (act === "start-solo") return this.startSolo();
        if (act === "solo-done") return this.soloDone();
        if (act === "solo-hide") { this.view = "home"; return this.paint(); }
        if (act === "open-room") return this.openRoom();
        if (act === "place-bet") return this.placeBet();
        if (act === "cancel-bet") return this.cancelBet();
        if (act === "start-now") return this.startNow();
        if (act === "abort-room") return this.abortRoom();
        if (act === "practice-start" || act === "practice-again") return this.startPractice();
        if (act === "practice-back") { this.practice = null; return this.paint(); }
        if (act === "approve-payout") return this.approve([el.dataset.id]);
        if (act === "reject-payout") return this.reject([el.dataset.id]);
        if (act === "approve-all") return this.approve(this.pending.filter((p) => p.ready).map((p) => p.id));
        if (act === "reject-all") return this.reject(this.pending.map((p) => p.id));
        return super.onAction(act, el);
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
