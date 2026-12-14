// The Agent apps the Z-Store sells. Names and prices are from Interface RED Volume 5, Going Quiet, Mixing Drinks
// Changing Lives and Interface RED 4. Descriptions come from the Companion Items compendium (private data).

export const MODULE_ID = "cpr-smartphone-agent";
export const STORE_ID = "cpra-store";

// kind: what the app does when opened (see apps/agent-apps.js).
// target: the Smartphone Widget app a catalog entry installs and opens. BabelChat is the widget's Messages app,
// BangMe! is Banking, and The Garden is Social, so they share one tile instead of adding a second launcher.
export const CATALOG = [
    { key: "AskAlexAnything", name: "Ask Alex Anything", price: 0, icon: "fas fa-magnifying-glass", color: "#1f8fff", kind: "search", preinstalled: true, maker: "Ziggurat" },
    { key: "BabelChat", name: "BabelChat", price: 0, icon: "fas fa-comments", color: "#7b5cff", kind: "install", target: "messages", preinstalled: true, maker: "Ziggurat" },
    { key: "TheGarden", name: "The Garden", price: 0, icon: "fas fa-seedling", color: "#2fbf71", kind: "install", target: "social", maker: "Ziggurat" },
    { key: "ZPost", name: "ZPost", price: 0, icon: "fas fa-envelope", color: "#f0a020", kind: "flavor", maker: "Ziggurat" },
    { key: "BangMe", name: "BangMe!", price: 10, icon: "fas fa-money-bill-transfer", color: "#e8364f", kind: "install", target: "banking", maker: "Eurobank" },
    { key: "BigSAAI", name: "Big SAAI", price: 100, icon: "fas fa-brain", color: "#0bb5c9", kind: "saai", maker: "Ziggurat" },
    { key: "Brainwasher", name: "Brainwasher", price: 50, monthly: true, icon: "fas fa-couch", color: "#9b6bd6", kind: "therapy", maker: "No/Brainer" },
    { key: "HusTool", name: "HusTool", price: 20, icon: "fas fa-person-running", color: "#f26b1d", kind: "hustool", maker: "No/Brainer" },
    { key: "WatchBox", name: "WatchBox", price: 50, icon: "fas fa-eye", color: "#c2185b", kind: "watchbox", maker: "No/Brainer" },
    { key: "ElflinesOnlineElftracker", name: "Elflines Online Elftracker", price: 50, icon: "fas fa-hat-wizard", color: "#3d9a3d", kind: "flavor", maker: "Segotari" },
    { key: "RoachRace", name: "Roach Race", price: 20, icon: "fas fa-horse", color: "#a0522d", kind: "roach", maker: "CDP S.A." },
    { key: "HandprintScanner", name: "Handprint Scanner", price: 20, icon: "fas fa-hand", color: "#546e7a", kind: "scan:handprint", maker: "" },
    { key: "RetinaScanner", name: "Retina Scanner", price: 50, icon: "fas fa-eye-low-vision", color: "#455a64", kind: "scan:retina", maker: "" },
    { key: "VirtualBarbeque", name: "Virtual Barbeque", price: 500, icon: "fas fa-fire-burner", color: "#d84315", kind: "flavor", maker: "Segotari" },
    { key: "ShiningFinger", name: "Shining Finger", price: 50, monthly: true, icon: "fas fa-heart", color: "#e91e63", kind: "flavor", maker: "" },
];

export const appId = (key) => `cpra-${key}`;
export const byKey = (key) => CATALOG.find((a) => a.key === key);
export const byAppId = (id) => CATALOG.find((a) => appId(a.key) === id);

/** The widget app an entry installs and opens: a built-in (messages/banking/social) or its own cpra- app. */
export const installId = (app) => app.target ?? appId(app.key);

/** Price for an app: GM override setting, else the catalog price. */
export function priceOf(app) {
    const overrides = game.settings.get(MODULE_ID, "priceOverrides") || {};
    const v = overrides[app.key];
    return Number.isFinite(Number(v)) && v !== "" && v !== null ? Number(v) : app.price;
}

let itemIndex = null;
/** The Agent App item for an app in the Companion Items compendium (if built). */
export async function compendiumItem(app) {
    const pack = game.packs.get("world.companion-items");
    if (!pack) return null;
    if (!itemIndex) itemIndex = await pack.getIndex({ fields: ["flags.cpr-companion-importer-dmbank.companionId", "system.description.value"] });
    return itemIndex.find((e) => e.flags?.["cpr-companion-importer-dmbank"]?.companionId === `book:${app.key}`) ?? null;
}
export function resetItemIndex() { itemIndex = null; }
