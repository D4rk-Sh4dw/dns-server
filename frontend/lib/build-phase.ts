// Detects a Next.js build. Background jobs and sensor listeners must never
// start while `next build` is running: the build imports the server modules to
// collect type information, but it must not bind ports or write state.

export function isBuildPhase(env: NodeJS.ProcessEnv = process.env): boolean {
    const phase = env.NEXT_PHASE ?? '';
    if (
        phase === 'phase-production-build' ||
        phase === 'phase-development-build' ||
        phase === 'phase-export'
    ) {
        return true;
    }
    return env.npm_lifecycle_event === 'build';
}
