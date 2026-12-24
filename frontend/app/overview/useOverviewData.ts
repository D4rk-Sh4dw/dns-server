'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
    buildOverviewStatusInput,
    type HttpResult,
    type OverviewFetchResults,
    type OverviewStatusInput,
} from '@/lib/overview-status';
import type { AdGuardData, TechnitiumData } from './types';

export interface OverviewData {
    adguard: AdGuardData | null;
    technitium: TechnitiumData | null;
    /** True only until the first load completes. */
    firstLoading: boolean;
    /** True while any load is in flight. */
    loading: boolean;
    statusInput: OverviewStatusInput;
    apiOperational: boolean;
}

async function fetchStatus(url: string): Promise<HttpResult> {
    try {
        const res = await fetch(url, { cache: 'no-store' });
        const data = res.ok ? ((await res.json().catch(() => null)) as Record<string, unknown> | null) : null;
        return { status: res.status, data };
    } catch {
        return { status: null, data: null };
    }
}

function wazuhIsConfigured(result: HttpResult): boolean {
    return Boolean(result.data?.apiUrl && result.data?.hasApiPassword && result.data?.agentAddress);
}

const INITIAL_STATUS_INPUT: OverviewStatusInput = {
    adguardReachable: null,
    protectionEnabled: null,
    technitiumReachable: null,
    openHighIncidents: null,
    openMediumIncidents: null,
    newDevices: null,
    wazuhConfigured: false,
    wazuhReachable: null,
    wazuhRedDevices: null,
    wazuhHealthProblem: null,
};

export function useOverviewData() {
    const [data, setData] = useState<OverviewData>({
        adguard: null,
        technitium: null,
        firstLoading: true,
        loading: true,
        statusInput: INITIAL_STATUS_INPUT,
        apiOperational: false,
    });
    const inFlightRef = useRef(false);
    const firstLoadRef = useRef(true);

    const refresh = useCallback(async () => {
        if (inFlightRef.current) return;
        inFlightRef.current = true;
        setData(prev => ({ ...prev, loading: true }));
        try {
            const [adguard, technitium, security, devices, wazuhConfig] = await Promise.all([
                fetchStatus('/api/adguard'),
                fetchStatus('/api/technitium/status'),
                fetchStatus('/api/security'),
                fetchStatus('/api/devices'),
                fetchStatus('/api/wazuh/config'),
            ]);

            const results: OverviewFetchResults = { adguard, technitium, security, devices, wazuhConfig };
            if (wazuhConfig.status !== null && wazuhConfig.status >= 200 && wazuhConfig.status < 300 && wazuhIsConfigured(wazuhConfig)) {
                results.wazuhOverview = await fetchStatus('/api/wazuh/overview');
                results.wazuhHealth = await fetchStatus('/api/wazuh/health');
            }

            const statusInput = buildOverviewStatusInput(results);
            const isOk = (result: HttpResult) => result.status !== null && result.status >= 200 && result.status < 300;
            setData({
                adguard: isOk(adguard) ? (adguard.data as AdGuardData) : null,
                technitium: isOk(technitium) ? (technitium.data as TechnitiumData) : null,
                firstLoading: false,
                loading: false,
                statusInput,
                apiOperational: isOk(adguard) || isOk(technitium) || isOk(security) || isOk(devices),
            });
        } catch {
            setData(prev => ({ ...prev, firstLoading: false, loading: false, apiOperational: false }));
        } finally {
            inFlightRef.current = false;
            firstLoadRef.current = false;
        }
    }, []);

    useEffect(() => {
        void refresh();
        const interval = window.setInterval(() => {
            if (!document.hidden) void refresh();
        }, 60_000);
        return () => window.clearInterval(interval);
    }, [refresh]);

    return { data, refresh };
}
