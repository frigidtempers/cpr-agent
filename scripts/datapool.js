// Data Pool (Wiki) content, read once from the GM's private data file.
import { MODULE_ID } from "./catalog.js";

let cache = null, loading = null;

export async function loadDataPool() {
    if (cache) return cache;
    loading ??= (async () => {
        const path = game.settings.get(MODULE_ID, "dataPoolPath");
        try {
            const res = await fetch(foundry.utils.getRoute(path), { cache: "no-store" });
            if (!res.ok) throw new Error(res.status);
            const data = await res.json();
            const byId = new Map(data.entries.map((e) => [e.id, e]));
            // Link targets: entry titles of 5+ characters, longest first so "Arasaka Corporation" wins over "Arasaka".
            const titles = [...new Set(data.entries.filter((e) => e.title.length >= 5 && e.section !== "injuries").map((e) => e.title))]
                .sort((a, b) => b.length - a.length);
            const titleTo = new Map();
            for (const e of data.entries) if (!titleTo.has(e.title)) titleTo.set(e.title, e.id);
            const rx = titles.length ? new RegExp(`\\b(${titles.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`, "g") : null;
            cache = { ...data, byId, titleTo, rx, search: data.entries.map((e) => ({ e, hay: `${e.title} ${e.subtitle} ${e.body} ${(e.tags || []).join(" ")}`.toLowerCase() })) };
        } catch (err) {
            console.warn(`${MODULE_ID} | no Data Pool file at ${path}`, err);
            cache = { sections: [], entries: [], byId: new Map(), titleTo: new Map(), rx: null, search: [], missing: true };
        }
        return cache;
    })();
    return loading;
}

export function searchDataPool(dp, query, limit = 60) {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    const out = [];
    for (const { e, hay } of dp.search) {
        if (!terms.every((t) => hay.includes(t))) continue;
        const t = e.title.toLowerCase();
        const score = (t === query.toLowerCase() ? 100 : 0) + (terms.every((x) => t.includes(x)) ? 50 : 0) + (e.subtitle.toLowerCase().includes(terms[0]) ? 10 : 0);
        out.push({ e, score });
    }
    return out.sort((a, b) => b.score - a.score || a.e.title.localeCompare(b.e.title)).slice(0, limit).map((x) => x.e);
}

const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/** Body text to HTML: paragraphs, ## headings, and links to other entries (first mention of each). */
export function renderBody(dp, entry) {
    const linked = new Set([entry.title]);
    const link = (html) => dp.rx ? html.replace(dp.rx, (m) => {
        if (linked.has(m)) return m;
        const id = dp.titleTo.get(m);
        if (!id) return m;
        linked.add(m);
        return `<a class="cpra-link" data-entry="${esc(id)}">${m}</a>`;
    }) : html;
    return entry.body.split(/\n{2,}/).map((p) => {
        const h = p.match(/^(#{2,3})\s+(.*)$/);
        if (h) return `<h${h[1].length + 1} class="cpra-h">${esc(h[2])}</h${h[1].length + 1}>`;
        return `<p>${link(esc(p)).replace(/\n/g, "<br>")}</p>`;
    }).join("");
}
