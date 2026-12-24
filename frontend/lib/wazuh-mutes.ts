// Mute filters: pure query building, no file access.
//
// Kept apart from wazuh-insights-state.ts (which stores the mutes on disk)
// so client components can build the same exclusion the group used, without
// pulling `fs` into the browser bundle.

import type { WazuhMute } from './wazuh-types';
import { criticalLevelTerm } from './wazuh-noise.ts';
import { mutePathClause } from './wazuh-folder.ts';

/**
 * The mute fragments: agent and rule id, plus the exact folder or anything
 * below it. The critical guard sits on the combined filter.
 */
export function muteClauses(mutes: readonly WazuhMute[]): Record<string, unknown>[] {
    const clauses: Record<string, unknown>[] = [];
    for (const mute of mutes) {
        const filter: Record<string, unknown>[] = [
            { term: { 'wazuh.agent.id': mute.agentId } },
            { term: { 'wazuh.rule.id': mute.ruleId } },
        ];
        // A mute covers exactly what its group covered: direct children of a
        // plain folder, everything below a cut folder or a volume data root.
        if (mute.folder !== null) filter.push(mutePathClause(mute.folder));
        clauses.push({ bool: { filter } });
    }
    return clauses;
}

export function muteExclusionQuery(
    mutes: readonly WazuhMute[]
): Record<string, unknown> | null {
    const clauses = muteClauses(mutes);
    if (clauses.length === 0) return null;
    return {
        bool: {
            filter: [
                clauses.length === 1
                    ? clauses[0]
                    : { bool: { should: clauses, minimum_should_match: 1 } },
            ],
            must_not: [criticalLevelTerm()],
        },
    };
}
