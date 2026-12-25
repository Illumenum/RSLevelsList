import { round, score } from './score.js';

/**
 * Path to directory containing `_list.json` and all levels
 */
const dir = '/data';

const findUserKey = (scoreMap, rawUser) => {
    if (typeof rawUser !== 'string' || !rawUser.trim()) return null;
    const target = rawUser.trim().toLowerCase();
    return Object.keys(scoreMap).find((u) => u.toLowerCase() === target) || rawUser.trim();
};

const ensureUserEntry = (scoreMap, user) => {
    scoreMap[user] ??= {
        verified: [],
        completed: [],
        progressed: [],
        packs: [],
    };
    return scoreMap[user];
};

export async function fetchList() {
    try {
        const listResult = await fetch(`${dir}/_list.json`, { cache: 'no-store' });
        if (!listResult.ok) {
            console.error(`Failed to load list: HTTP ${listResult.status}`);
            return null;
        }
        const list = await listResult.json();
        if (!Array.isArray(list)) {
            console.error('Failed to load list: _list.json is not an array');
            return null;
        }

        return await Promise.all(
            list.map(async (path, rank) => {
                try {
                    const levelResult = await fetch(`${dir}/${path}.json`, { cache: 'no-store' });
                    if (!levelResult.ok) {
                        throw new Error(`HTTP ${levelResult.status}`);
                    }
                    const level = await levelResult.json();
                    const records = Array.isArray(level?.records)
                        ? [...level.records].sort((a, b) => (b?.percent ?? 0) - (a?.percent ?? 0))
                        : [];
                    return [
                        {
                            ...level,
                            path,
                            records,
                        },
                        null,
                    ];
                } catch (e) {
                    console.error(`Failed to load level #${rank + 1} ${path}.`, e);
                    return [null, path];
                }
            }),
        );
    } catch (e) {
        console.error('Failed to load list.', e);
        return null;
    }
}

export async function fetchEditors() {
    try {
        const editorsResults = await fetch(`${dir}/_editors.json`, { cache: 'no-store' });
        if (!editorsResults.ok) return null;
        return await editorsResults.json();
    } catch {
        return null;
    }
}

export async function fetchLeaderboard() {
    const list = await fetchList();
    if (!Array.isArray(list)) {
        console.warn('[Leaderboard] fetchList() returned null/non-array');
        return [[], ['_list.json']];
    }

    let packsList = [];
    try {
        const packResult = await fetch(`${dir}/_packlist.json`, { cache: 'no-store' });
        if (!packResult.ok) {
            console.warn(`[Leaderboard] _packlist.json HTTP ${packResult.status}`);
        } else {
            const parsed = await packResult.json();
            packsList = Array.isArray(parsed) ? parsed : [];
        }
    } catch (e) {
        console.warn('[Leaderboard] _packlist.json failed to load:', e);
        packsList = [];
    }

    const scoreMap = {};
    const errs = [];

    list.forEach((item, rank) => {
        if (!Array.isArray(item)) {
            errs.push(`rank#${rank + 1}`);
            return;
        }
        const [level, err] = item;
        if (err) {
            errs.push(err);
            return;
        }
        if (!level || typeof level !== 'object') {
            errs.push(`rank#${rank + 1}`);
            return;
        }

        const levelName = level.name ?? level.path ?? `Level #${rank + 1}`;
        const percentToQualify = level.percentToQualify ?? 100;

        // Verification
        const verifier = findUserKey(scoreMap, level.verifier);
        if (!verifier) {
            console.warn(`[Leaderboard] Missing level.verifier on ${level.path || levelName}`);
            errs.push(`${levelName} (missing verifier)`);
        } else {
            const userEntry = ensureUserEntry(scoreMap, verifier);
            userEntry.verified.push({
                rank: rank + 1,
                level: levelName,
                score: score(rank + 1, 100, percentToQualify),
                link: level.verification || '',
            });
        }

        // Records
        const records = Array.isArray(level.records) ? level.records : [];
        records.forEach((record, rIdx) => {
            if (!record || typeof record !== 'object') return;
            const user = findUserKey(scoreMap, record.user);
            if (!user) {
                console.warn(`[Leaderboard] Missing record.user on ${level.path || levelName} record #${rIdx}`);
                return;
            }
            const userEntry = ensureUserEntry(scoreMap, user);
            const percent = Number(record.percent) || 0;

            if (percent === 100) {
                userEntry.completed.push({
                    rank: rank + 1,
                    level: levelName,
                    score: score(rank + 1, 100, percentToQualify),
                    link: record.link || '',
                });
                return;
            }

            userEntry.progressed.push({
                rank: rank + 1,
                level: levelName,
                percent,
                score: score(rank + 1, percent, percentToQualify),
                link: record.link || '',
            });
        });
    });

    // Manually awarded pack completions from _packlist.json
    packsList.forEach((pack) => {
        if (!pack || !Array.isArray(pack.records)) return;
        pack.records.forEach((record) => {
            if (!record || typeof record !== 'object') return;
            const user = findUserKey(scoreMap, record.user);
            if (!user) return;
            const userEntry = ensureUserEntry(scoreMap, user);
            userEntry.packs.push({
                name: pack.name ?? 'Pack',
                colour: pack.colour ?? '#888',
                score: pack.score || 0,
                link: record.link || '',
            });
        });
    });

    const res = Object.entries(scoreMap).map(([user, scores]) => {
        const { verified, completed, progressed, packs } = scores;
        const total = [verified, completed, progressed, packs]
            .flat()
            .reduce((prev, cur) => prev + (cur?.score || 0), 0);

        return {
            user,
            total: round(total),
            ...scores,
        };
    });

    return [res.sort((a, b) => b.total - a.total), errs];
}

export async function fetchPacks() {
    try {
        const packResult = await fetch(`${dir}/_packlist.json`, { cache: 'no-store' });
        if (!packResult.ok) return null;
        const packsList = await packResult.json();
        const list = await fetchList();
        if (!Array.isArray(list) || !Array.isArray(packsList)) return null;

        return packsList.map((pack) => {
            const levels = (Array.isArray(pack?.levels) ? pack.levels : []).map((levelPath) => {
                const index = list.findIndex(
                    ([lvl]) => lvl && lvl.path === levelPath,
                );
                if (index === -1) {
                    return [null, levelPath];
                }
                return [list[index][0], null, index + 1];
            });

            return {
                ...pack,
                levels,
            };
        });
    } catch {
        console.error('Failed to load packs.');
        return null;
    }
}
