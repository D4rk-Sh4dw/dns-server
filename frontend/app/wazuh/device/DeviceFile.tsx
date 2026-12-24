'use client';

import { useId, useRef, useState } from 'react';

import { useTranslation } from '@/lib/i18n-context';
import type { WazuhFindingGroup } from '@/lib/wazuh-types';
import { isOldAgentVersion } from '@/lib/wazuh-explain';
import type { AgentDetailResponse, DeviceResponse } from '../types';
import LoginsPanel from './LoginsPanel';
import OverviewPanel from './OverviewPanel';
import PortsPanel from './PortsPanel';
import SecurityPanel from './SecurityPanel';
import SoftwareServicesPanel from './SoftwareServicesPanel';
import UsersPanel from './UsersPanel';

const TABS = [
    { id: 'overview', key: 'wazuh.device.tab_overview' },
    { id: 'ports', key: 'wazuh.device.tab_ports' },
    { id: 'logins', key: 'wazuh.device.tab_logins' },
    { id: 'users', key: 'wazuh.device.tab_users' },
    { id: 'software', key: 'wazuh.device.tab_software' },
    { id: 'security', key: 'wazuh.device.tab_security' },
] as const;

type TabId = (typeof TABS)[number]['id'];

export default function DeviceFile({
    detail,
    device,
    deviceError,
    indexerConfigured,
    onMute,
    onException,
    onIgnoreFolder,
    muteBusyKey,
}: {
    detail: AgentDetailResponse;
    device: DeviceResponse | null;
    deviceError: string | null;
    indexerConfigured: boolean;
    onMute: (group: WazuhFindingGroup) => void;
    onException?: (group: WazuhFindingGroup) => void;
    onIgnoreFolder?: (group: WazuhFindingGroup) => void;
    muteBusyKey: string | null;
}) {
    const { t } = useTranslation();
    const [active, setActive] = useState<TabId>('overview');
    const baseId = useId();
    const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const onKeyDown = (event: React.KeyboardEvent, index: number) => {
        let next = index;
        if (event.key === 'ArrowRight') next = (index + 1) % TABS.length;
        else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = TABS.length - 1;
        else return;
        event.preventDefault();
        setActive(TABS[next].id);
        tabRefs.current[next]?.focus();
    };

    const noInventory = device?.noInventory ?? isOldAgentVersion(detail.agent.version);
    const showLearning = device?.learningUntil !== null && device?.learningUntil !== undefined;

    return (
        <div className="mt-3">
            {showLearning && (
                <p className="mb-3 break-words rounded-lg border border-blue-900/60 bg-blue-950/30 px-3 py-2 text-xs text-blue-200">
                    {t('wazuh.device.learning')}
                </p>
            )}
            <div role="tablist" aria-label={t('wazuh.device.tab_overview')} className="flex flex-wrap gap-1 border-b border-gray-900 pb-2">
                {TABS.map((tab, index) => (
                    <button
                        key={tab.id}
                        ref={el => {
                            tabRefs.current[index] = el;
                        }}
                        role="tab"
                        id={`${baseId}-tab-${tab.id}`}
                        aria-selected={active === tab.id}
                        aria-controls={`${baseId}-panel-${tab.id}`}
                        tabIndex={active === tab.id ? 0 : -1}
                        onClick={() => setActive(tab.id)}
                        onKeyDown={event => onKeyDown(event, index)}
                        className={`min-w-0 break-words rounded-t-lg px-3 py-2 text-xs font-medium ${
                            active === tab.id
                                ? 'bg-gray-900 text-white'
                                : 'text-gray-400 hover:text-gray-200'
                        }`}
                    >
                        {t(tab.key)}
                    </button>
                ))}
            </div>
            <div
                role="tabpanel"
                id={`${baseId}-panel-${active}`}
                aria-labelledby={`${baseId}-tab-${active}`}
                className="pt-3"
            >
                {active === 'security' ? (
                    <SecurityPanel
                        detail={detail}
                        indexerConfigured={indexerConfigured}
                        onMute={onMute}
                        onException={onException}
                        onIgnoreFolder={onIgnoreFolder}
                        muteBusyKey={muteBusyKey}
                    />
                ) : !device || deviceError ? (
                    <p className="break-words text-xs text-gray-400">
                        {deviceError ? t('wazuh.device.section_error') : t('wazuh.device.no_inventory')}
                    </p>
                ) : noInventory ? (
                    <p className="break-words text-xs text-gray-400">
                        {isOldAgentVersion(detail.agent.version)
                            ? t('wazuh.device.no_inventory_old')
                            : t('wazuh.device.no_inventory')}
                    </p>
                ) : active === 'overview' ? (
                    <OverviewPanel device={device} />
                ) : active === 'ports' ? (
                    <PortsPanel device={device} />
                ) : active === 'logins' ? (
                    <LoginsPanel device={device} />
                ) : active === 'users' ? (
                    <UsersPanel device={device} />
                ) : (
                    <SoftwareServicesPanel device={device} />
                )}
            </div>
        </div>
    );
}
