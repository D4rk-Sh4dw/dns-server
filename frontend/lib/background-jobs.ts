// Background jobs that run on the server
import fs from 'fs/promises';
import { setProtectionEnabled, setPauseState } from './adguard';
import { loadDynDnsRecords, updateDynDnsRecordIp } from './dyndns';
import { expireUnblocks } from './temporary-unblocks';
import { runNotificationCheck } from './notification-monitor';
import { reconcile as reconcileBlocks } from './response-actions';
import { runSecurityCheck } from './security-monitor';
import { runExposureDueChecks } from './exposure-runner';
import { isBuildPhase } from './build-phase';
import { runSensorsReconcile, stopSensors } from './sensors-runner';
import { runWazuhWatch } from './wazuh-watch-runner';
import { runResponseAutomation } from './response-automation-runner';
import { runWeeklyReportStep } from './weekly-report-runner';

const PAUSE_FILE = '/tmp/pause_state.json';

async function getPauseState(): Promise<number | null> {
    try {
        const data = await fs.readFile(PAUSE_FILE, 'utf-8');
        const { pauseUntil } = JSON.parse(data);
        return pauseUntil;
    } catch {
        return null;
    }
}

async function checkAndReenableProtection() {
    try {
        const pauseUntil = await getPauseState();

        if (pauseUntil && Date.now() >= pauseUntil) {
            console.log('[Background Job] Pause timer expired, re-enabling DNS protection...');
            await setProtectionEnabled(true);
            await setPauseState(null);
            console.log('[Background Job] DNS protection re-enabled successfully');
        }
    } catch (error) {
        console.error('[Background Job] Error checking pause state:', error);
    }
}

async function checkDynDnsRecords() {
    try {
        const records = await loadDynDnsRecords();
        const now = Date.now();
        const enabledRecords = records.filter(r => r.enabled);
        if (enabledRecords.length === 0) return;

        let checked = 0;
        let updated = 0;
        let errors = 0;

        for (const record of enabledRecords) {
            const lastChecked = record.lastCheckedAt ? new Date(record.lastCheckedAt).getTime() : 0;
            const intervalMs = record.intervalMinutes * 60 * 1000;
            if (now - lastChecked < intervalMs) continue;

            checked++;
            try {
                const result = await updateDynDnsRecordIp(record, false);
                if (result.updated) updated++;
                if (result.error) errors++;
            } catch (error) {
                console.error('[Background Job] DynDNS check failed for', record.zone, record.name, error);
                errors++;
            }
        }

        if (checked > 0) {
            console.log(`[Background Job] DynDNS checks: ${checked} checked, ${updated} updated, ${errors} errors`);
        }
    } catch (error) {
        console.error('[Background Job] Error checking DynDNS records:', error);
    }
}

async function reconcileResponseActions() {
    try {
        await reconcileBlocks();
    } catch {
        // Never log backend error texts (they may carry the OPNsense URL).
        console.error('[Background Job] Block reconcile failed');
    }
}

async function checkExpiredUnblocks() {
    try {
        const removed = await expireUnblocks();
        if (removed > 0) {
            console.log(`[Background Job] Expired ${removed} temporary DNS unblock(s)`);
        }
    } catch (error) {
        console.error('[Background Job] Error expiring temporary DNS unblocks:', error);
    }
}

type BackgroundJobsState = {
    timerJobInterval: NodeJS.Timeout | null;
    dyndnsJobInterval: NodeJS.Timeout | null;
    unblockJobInterval: NodeJS.Timeout | null;
    notificationJobInterval: NodeJS.Timeout | null;
    notificationJobTimeout: NodeJS.Timeout | null;
    securityJobInterval: NodeJS.Timeout | null;
    securityJobTimeout: NodeJS.Timeout | null;
    exposureJobInterval: NodeJS.Timeout | null;
    exposureJobTimeout: NodeJS.Timeout | null;
    sensorsJobInterval: NodeJS.Timeout | null;
    sensorsJobTimeout: NodeJS.Timeout | null;
    wazuhJobInterval: NodeJS.Timeout | null;
    wazuhJobTimeout: NodeJS.Timeout | null;
    blockJobInterval: NodeJS.Timeout | null;
    blockJobTimeout: NodeJS.Timeout | null;
    automationJobInterval: NodeJS.Timeout | null;
    automationJobTimeout: NodeJS.Timeout | null;
    weeklyReportJobInterval: NodeJS.Timeout | null;
    weeklyReportJobTimeout: NodeJS.Timeout | null;
    isInitialized: boolean;
};

function getBackgroundJobsState(): BackgroundJobsState {
    const scopedGlobal = globalThis as typeof globalThis & {
        __dnsBackgroundJobsState?: BackgroundJobsState;
    };

    if (!scopedGlobal.__dnsBackgroundJobsState) {
        scopedGlobal.__dnsBackgroundJobsState = {
            timerJobInterval: null,
            dyndnsJobInterval: null,
            unblockJobInterval: null,
            notificationJobInterval: null,
            notificationJobTimeout: null,
            securityJobInterval: null,
            securityJobTimeout: null,
            exposureJobInterval: null,
            exposureJobTimeout: null,
            sensorsJobInterval: null,
            sensorsJobTimeout: null,
            wazuhJobInterval: null,
            wazuhJobTimeout: null,
            blockJobInterval: null,
            blockJobTimeout: null,
            automationJobInterval: null,
            automationJobTimeout: null,
            weeklyReportJobInterval: null,
            weeklyReportJobTimeout: null,
            isInitialized: false,
        };
    }

    return scopedGlobal.__dnsBackgroundJobsState;
}

export function initBackgroundJobs() {
    // `next build` imports the server modules; no listener and no timer may
    // start there.
    if (isBuildPhase()) return;

    const state = getBackgroundJobsState();

    // Prevent multiple instances
    if (state.isInitialized) {
        return;
    }

    state.isInitialized = true;
    console.log('[Background Jobs] Starting protection timer job (checks every 30 seconds)');
    console.log('[Background Jobs] Starting DynDNS job (checks every 60 seconds)');
    console.log('[Background Jobs] Starting temporary unblock expiry job (checks every 30 seconds)');
    console.log('[Background Jobs] Starting notification monitor (every 60 seconds, first run in 30 seconds)');
    console.log('[Background Jobs] Starting security monitor (every 60 seconds, first run in 20 seconds)');
    console.log('[Background Jobs] Starting exposure check (every 5 minutes, first run in 2 minutes)');
    console.log('[Background Jobs] Starting sensors (every 10 seconds, first run in 15 seconds)');
    console.log('[Background Jobs] Starting Wazuh watch (every 5 minutes, first run in 90 seconds)');
    console.log('[Background Jobs] Starting block reconcile (every 60 seconds)');
    console.log('[Background Jobs] Starting response automation (every 60 seconds)');
    console.log('[Background Jobs] Starting weekly report check (every 60 seconds)');

    // Check immediately on startup
    checkAndReenableProtection();
    checkDynDnsRecords();
    checkExpiredUnblocks();

    // Then check periodically
    state.timerJobInterval = setInterval(checkAndReenableProtection, 30 * 1000);
    state.dyndnsJobInterval = setInterval(checkDynDnsRecords, 60 * 1000);
    state.unblockJobInterval = setInterval(checkExpiredUnblocks, 30 * 1000);

    // First notification run shortly after startup, then every minute.
    state.notificationJobTimeout = setTimeout(() => {
        state.notificationJobTimeout = null;
        runNotificationCheck();
    }, 30 * 1000);
    state.notificationJobInterval = setInterval(runNotificationCheck, 60 * 1000);

    // First security run shortly after startup, then every minute.
    state.securityJobTimeout = setTimeout(() => {
        state.securityJobTimeout = null;
        runSecurityCheck();
    }, 20 * 1000);
    state.securityJobInterval = setInterval(runSecurityCheck, 60 * 1000);

    // Exposure check: five-minute checks, each part decides on its own if due.
    state.exposureJobTimeout = setTimeout(() => {
        state.exposureJobTimeout = null;
        void runExposureDueChecks();
    }, 2 * 60 * 1000);
    state.exposureJobInterval = setInterval(() => {
        void runExposureDueChecks();
    }, 5 * 60 * 1000);

    // Sensors: reconcile listeners and flush counters every ten seconds.
    state.sensorsJobTimeout = setTimeout(() => {
        state.sensorsJobTimeout = null;
        void runSensorsReconcile();
    }, 15 * 1000);
    state.sensorsJobInterval = setInterval(() => {
        void runSensorsReconcile();
    }, 10 * 1000);

    // Wazuh insights: first run after 90 s, then every five minutes.
    state.wazuhJobTimeout = setTimeout(() => {
        state.wazuhJobTimeout = null;
        void runWazuhWatch();
    }, 90 * 1000);
    state.wazuhJobInterval = setInterval(() => {
        void runWazuhWatch();
    }, 5 * 60 * 1000);

    // Expiry, retries and DHCP changes of manual blocks.
    state.blockJobTimeout = setTimeout(() => {
        state.blockJobTimeout = null;
        reconcileResponseActions();
    }, 40 * 1000);
    state.blockJobInterval = setInterval(reconcileResponseActions, 60 * 1000);

    // Weekly report: off by default, one scheduled check per minute.
    state.weeklyReportJobTimeout = setTimeout(() => {
        state.weeklyReportJobTimeout = null;
        void runWeeklyReportStep();
    }, 45 * 1000);
    state.weeklyReportJobInterval = setInterval(() => {
        void runWeeklyReportStep();
    }, 60 * 1000);

    // Response automation: off by default, one guarded round per minute.
    state.automationJobTimeout = setTimeout(() => {
        state.automationJobTimeout = null;
        void runResponseAutomation();
    }, 50 * 1000);
    state.automationJobInterval = setInterval(() => {
        void runResponseAutomation();
    }, 60 * 1000);
}

export function stopBackgroundJobs() {
    const state = getBackgroundJobsState();

    if (state.timerJobInterval) {
        clearInterval(state.timerJobInterval);
        state.timerJobInterval = null;
    }
    if (state.dyndnsJobInterval) {
        clearInterval(state.dyndnsJobInterval);
        state.dyndnsJobInterval = null;
    }
    if (state.unblockJobInterval) {
        clearInterval(state.unblockJobInterval);
        state.unblockJobInterval = null;
    }
    if (state.notificationJobInterval) {
        clearInterval(state.notificationJobInterval);
        state.notificationJobInterval = null;
    }
    if (state.notificationJobTimeout) {
        clearTimeout(state.notificationJobTimeout);
        state.notificationJobTimeout = null;
    }
    if (state.securityJobInterval) {
        clearInterval(state.securityJobInterval);
        state.securityJobInterval = null;
    }
    if (state.securityJobTimeout) {
        clearTimeout(state.securityJobTimeout);
        state.securityJobTimeout = null;
    }
    if (state.exposureJobInterval) {
        clearInterval(state.exposureJobInterval);
        state.exposureJobInterval = null;
    }
    if (state.exposureJobTimeout) {
        clearTimeout(state.exposureJobTimeout);
        state.exposureJobTimeout = null;
    }
    if (state.sensorsJobInterval) {
        clearInterval(state.sensorsJobInterval);
        state.sensorsJobInterval = null;
    }
    if (state.sensorsJobTimeout) {
        clearTimeout(state.sensorsJobTimeout);
        state.sensorsJobTimeout = null;
    }
    if (state.wazuhJobInterval) {
        clearInterval(state.wazuhJobInterval);
        state.wazuhJobInterval = null;
    }
    if (state.wazuhJobTimeout) {
        clearTimeout(state.wazuhJobTimeout);
        state.wazuhJobTimeout = null;
    }
    if (state.blockJobInterval) {
        clearInterval(state.blockJobInterval);
        state.blockJobInterval = null;
    }
    if (state.blockJobTimeout) {
        clearTimeout(state.blockJobTimeout);
        state.blockJobTimeout = null;
    }
    if (state.automationJobInterval) {
        clearInterval(state.automationJobInterval);
        state.automationJobInterval = null;
    }
    if (state.automationJobTimeout) {
        clearTimeout(state.automationJobTimeout);
        state.automationJobTimeout = null;
    }
    if (state.weeklyReportJobInterval) {
        clearInterval(state.weeklyReportJobInterval);
        state.weeklyReportJobInterval = null;
    }
    if (state.weeklyReportJobTimeout) {
        clearTimeout(state.weeklyReportJobTimeout);
        state.weeklyReportJobTimeout = null;
    }
    state.isInitialized = false;
    void stopSensors();
    console.log('[Background Jobs] Stopped');
}

// Auto-initialize on module load in Node.js environment
if (typeof window === 'undefined') {
    // Small delay to ensure all modules are loaded
    setTimeout(() => {
        if (!isBuildPhase()) initBackgroundJobs();
    }, 1000);
}
