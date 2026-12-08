// Roach Race: the four roaches, their odds, and the race simulation shared by solo, multiplayer and practice.
// A race is decided up-front from a seed so every client animates the same result without trusting a local roll.

export const ROACHES = Object.freeze([
    { id: "roach", name: "Roach", color: "#a0522d", odds: 2, weight: 50, blurb: "Glitchy, stubborn, somehow always in front." },
    { id: "glitch", name: "Glitch", color: "#0bb5c9", odds: 3, weight: 30, blurb: "Clips through fences. The bookies hate it." },
    { id: "neon", name: "Neon", color: "#e8364f", odds: 5, weight: 15, blurb: "All legs and chrome shine. A long shot." },
    { id: "chrome", name: "Chrome", color: "#c0c0c0", odds: 8, weight: 5, blurb: "Full-borg horse. Fast, if the legs boot." },
]);

export const ROACH_BY_ID = Object.freeze(Object.fromEntries(ROACHES.map((r) => [r.id, r])));

export const roachById = (id) => ROACH_BY_ID[id] ?? null;

export const RACE_MS = 8000;

/** Small deterministic PRNG so a race seed produces the same winner and finishing times everywhere. */
export function mulberry32(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function makeSeed() {
    return (Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0;
}

function pickWeighted(rand) {
    const total = ROACHES.reduce((sum, r) => sum + r.weight, 0);
    let roll = rand() * total;
    for (const r of ROACHES) {
        roll -= r.weight;
        if (roll < 0) return r;
    }
    return ROACHES[0];
}

/**
 * Build a race. `startAt` is the synchronized epoch time the horses leave the gate.
 * The winner is picked by weight; the others get later finishing times so the favourite wins more often.
 */
export function buildRace(seed, startAt) {
    const rand = mulberry32(seed);
    const winner = pickWeighted(rand);
    // Everyone crosses the line before RACE_MS so the "photo finish" never plays with a roach still on the track.
    const winnerOffset = 5200 + Math.floor(rand() * 700);
    const finish = { [winner.id]: winnerOffset };
    const others = ROACHES.filter((r) => r.id !== winner.id).sort(() => rand() - 0.5);
    for (const r of others) {
        const room = Math.max(120, 7400 - winnerOffset);
        finish[r.id] = winnerOffset + 120 + Math.floor(rand() * room);
    }
    return {
        id: `race-${Number(startAt).toString(36)}-${Number(seed).toString(36)}`,
        seed: Number(seed) >>> 0,
        startedAt: Number(startAt),
        endsAt: Number(startAt) + RACE_MS,
        winnerId: winner.id,
        finish,
        roaches: ROACHES.map((r) => ({ id: r.id, name: r.name, color: r.color, odds: r.odds })),
    };
}

/** 0..1 progress for one roach at a given time, with a little gallop wobble for the animation. */
export function progressAt(race, roachId, now) {
    if (!race) return 0;
    const started = Number(race.startedAt) || 0;
    const elapsed = Math.max(0, Number(now) - started);
    const finishAt = Number(race.finish?.[roachId]) || RACE_MS;
    const raw = Math.min(1, elapsed / finishAt);
    if (raw <= 0) return 0;
    if (raw >= 1) return 1;
    const eased = 1 - Math.pow(1 - raw, 2.15);
    const wobble = Math.sin(elapsed / 160 + roachId.length * 2.3) * 0.011;
    return Math.max(0, Math.min(0.999, eased + wobble));
}

/** The finishing order as roach ids, winner first. */
export function finishOrder(race) {
    if (!race) return [];
    return ROACHES.map((r) => r.id).sort((a, b) => (race.finish?.[a] ?? RACE_MS) - (race.finish?.[b] ?? RACE_MS));
}
