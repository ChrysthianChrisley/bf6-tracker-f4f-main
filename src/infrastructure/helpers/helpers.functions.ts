export async function runWithConcurrency<T>(tasks: Array<() => Promise<T>>, limit: number): Promise<T[]> {
    const results: T[] = new Array(tasks.length);
    let i = 0;

    const workers = new Array(Math.min(limit, tasks.length)).fill(0).map(async () => {
        while (true) {
            const current = i++;
            if (current >= tasks.length) break;
            try {
                results[current] = await tasks[current]();
            } catch {
                (results as any)[current] = undefined;
            }
        }
    });

    await Promise.all(workers);
    return results;
}

export function sleep(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
}

export function rand(min: number, max: number) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function num(v: any) {
    const n = Number(v);
    return isFinite(n) ? n : 0;
};