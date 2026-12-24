'use client';

import {
    Activity,
    Bug,
    Cloud,
    Database,
    FileText,
    Globe,
    LayoutDashboard,
    Layers,
    LogOut,
    Menu,
    MonitorSmartphone,
    Network,
    Radar,
    Search,
    Settings,
    Shield,
    ShieldAlert,
    ShieldCheck,
    PackageCheck,
    Stethoscope,
    Users,
    Wifi,
    X,
    type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslation } from '@/lib/i18n-context';
import { countNewDevices } from '@/lib/overview-status';
import { isNavActiveExclusive as isNavActive, SIDEBAR_NAV_GROUPS, type SidebarNavItem } from '@/lib/sidebar-nav';

const ICONS: Record<string, LucideIcon> = {
    '/': LayoutDashboard,
    '/security': ShieldAlert,
    '/devices': MonitorSmartphone,
    '/wazuh': ShieldCheck,
    '/wazuh/search': Search,
    '/patchmon': PackageCheck,
    '/exposure': Radar,
    '/sensors': Bug,
    '/logs': FileText,
    '/stream': Activity,
    '/filtering': Shield,
    '/services': Layers,
    '/clients': Users,
    '/forwarding': Network,
    '/zones': Globe,
    '/cloudflare': Cloud,
    '/dhcp': Wifi,
    '/topology': Network,
    '/cache': Database,
    '/diagnose': Stethoscope,
    '/advanced': Layers,
    '/settings': Settings,
};

const STORAGE_KEY = 'sidebar-collapsed-groups';

function NavItem({
    href,
    icon: Icon,
    label,
    active,
    badge,
}: {
    href: string;
    icon: ComponentType<{ size?: number }>;
    label: string;
    active: boolean;
    badge?: number;
}) {
    return (
        <Link
            href={href}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 ${
                active ? 'bg-blue-600/10 text-blue-400' : 'text-gray-400 hover:bg-gray-800 hover:text-white'
            }`}
        >
            <Icon size={18} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{label}</span>
            {typeof badge === 'number' && badge > 0 && (
                <span className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
                    {badge > 99 ? '99+' : badge}
                </span>
            )}
        </Link>
    );
}

function usePollingBadge(load: () => Promise<void>, intervalMs = 60_000) {
    const loadRef = useRef(load);
    useEffect(() => {
        loadRef.current = load;
    }, [load]);
    useEffect(() => {
        let cancelled = false;
        const run = () => {
            if (!cancelled) void loadRef.current();
        };
        run();
        const timer = window.setInterval(() => {
            if (!document.hidden) run();
        }, intervalMs);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, [intervalMs]);
}

function SecurityNavItem({ active }: { active: boolean }) {
    const { t } = useTranslation();
    const [openHigh, setOpenHigh] = useState(0);
    usePollingBadge(async () => {
        try {
            const res = await fetch('/api/security', { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            const value = data?.counts?.openHigh;
            setOpenHigh(typeof value === 'number' ? value : 0);
        } catch {
            // Badge is decoration; failures stay silent.
        }
    });
    return <NavItem href="/security" icon={ShieldAlert} label={t('nav.security')} active={active} badge={openHigh} />;
}

function DevicesNavItem({ active }: { active: boolean }) {
    const { t } = useTranslation();
    const [newDevices, setNewDevices] = useState(0);
    usePollingBadge(async () => {
        try {
            const res = await fetch('/api/devices', { cache: 'no-store' });
            if (!res.ok) return;
            setNewDevices(countNewDevices(await res.json()));
        } catch {
            // Badge is decoration; failures stay silent.
        }
    });
    return <NavItem href="/devices" icon={MonitorSmartphone} label={t('nav.devices')} active={active} badge={newDevices} />;
}

function QuickSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { t } = useTranslation();
    const router = useRouter();
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    const [activeIndex, setActiveIndex] = useState(0);

    const items = SIDEBAR_NAV_GROUPS.flatMap(group => group.items).filter(item => {
        const label = t(item.labelKey).toLowerCase();
        return label.includes(query.trim().toLowerCase());
    });

    useEffect(() => {
        if (!open) return;
        // Resetting search state when the dialog opens is intentional.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setQuery('');
        setActiveIndex(0);
        const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
        return () => window.clearTimeout(timer);
    }, [open]);

    useEffect(() => {
        // Reset the highlight when the filter text changes.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setActiveIndex(0);
    }, [query]);

    if (!open) return null;

    const choose = (item: SidebarNavItem) => {
        onClose();
        router.push(item.href);
    };

    const onKeyDown = (event: React.KeyboardEvent) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
            return;
        }
        if (event.key === 'Tab') {
            event.preventDefault();
            inputRef.current?.focus();
            return;
        }
        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex(index => Math.min(index + 1, Math.max(items.length - 1, 0)));
        } else if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex(index => Math.max(index - 1, 0));
        } else if (event.key === 'Enter' && items[activeIndex]) {
            event.preventDefault();
            choose(items[activeIndex]);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/70 px-4 pt-20 sm:pt-24" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
            <div
                role="dialog"
                aria-modal="true"
                aria-label={t('nav.search_title')}
                className="w-full max-w-lg overflow-hidden rounded-[12px] border border-gray-700 bg-gray-800 shadow-2xl focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500"
                onKeyDown={onKeyDown}
            >
                <div className="flex items-center gap-2 border-b border-gray-700 px-4">
                    <Search size={18} className="flex-shrink-0 text-gray-400" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={event => setQuery(event.target.value)}
                        placeholder={t('nav.search_placeholder')}
                        aria-label={t('nav.search_placeholder')}
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="quick-search-listbox"
                        aria-activedescendant={items[activeIndex] ? `quick-search-option-${items[activeIndex].href}` : undefined}
                        className="h-12 w-full bg-transparent text-sm text-white placeholder-gray-500 outline-none focus:outline-none focus-visible:outline-none"
                    />
                    <button type="button" onClick={onClose} aria-label={t('ui.close_dialog')} className="rounded-lg p-1 text-gray-400 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500">
                        <X size={18} />
                    </button>
                </div>
                {items.length === 0 ? (
                    <p className="px-4 py-6 text-center text-sm text-gray-400">{t('nav.search_no_results')}</p>
                ) : (
                    <ul id="quick-search-listbox" role="listbox" aria-label={t('nav.search_title')} className="max-h-80 overflow-y-auto p-2">
                        {items.map((item, index) => (
                            <li
                                key={item.href}
                                id={`quick-search-option-${item.href}`}
                                role="option"
                                aria-selected={index === activeIndex}
                                onMouseEnter={() => setActiveIndex(index)}
                                onMouseDown={event => { event.preventDefault(); choose(item); }}
                                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm focus-visible:ring-2 focus-visible:ring-blue-500 ${index === activeIndex ? 'bg-blue-600/10 text-white' : 'text-gray-300'}`}
                            >
                                {(() => { const Icon = ICONS[item.href] ?? LayoutDashboard; return <Icon size={16} />; })()}
                                <span className="min-w-0 truncate">{t(item.labelKey)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

function SidebarContent({ pathname, onOpenSearch, collapsed, onToggleGroup }: { pathname: string; onOpenSearch: () => void; collapsed: Record<string, boolean>; onToggleGroup: (id: string) => void }) {
    const { t } = useTranslation();
    return (
        <nav className="flex-1 overflow-y-auto p-4" aria-label={t('nav.main_menu')}>
            <button
                type="button"
                onClick={onOpenSearch}
                className="mb-4 flex h-10 w-full items-center gap-2 rounded-lg border border-gray-700 bg-gray-900 px-3 text-sm text-gray-400 transition-colors hover:bg-gray-800 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500"
            >
                <Search size={16} className="flex-shrink-0" />
                <span className="min-w-0 flex-1 truncate text-left">{t('nav.search_placeholder')}</span>
                <kbd className="flex-shrink-0 rounded border border-gray-700 px-1.5 py-0.5 text-[10px] text-gray-500">Ctrl+K</kbd>
            </button>
            <div className="space-y-1">
                {SIDEBAR_NAV_GROUPS.map(group => {
                    if (group.id === 'overview') {
                        return (
                            <div key={group.id} className="space-y-1">
                                {group.items.map(item => {
                                    const Icon = ICONS[item.href] ?? LayoutDashboard;
                                    return <NavItem key={item.href} href={item.href} icon={Icon} label={t(item.labelKey)} active={isNavActive(pathname, item.href)} />;
                                })}
                            </div>
                        );
                    }
                    const isActiveGroup = group.items.some(item => isNavActive(pathname, item.href));
                    const open = isActiveGroup || !collapsed[group.id];
                    const panelId = `sidebar-group-${group.id}`;
                    return (
                        <div key={group.id} className="pt-1">
                            <button
                                type="button"
                                aria-expanded={open}
                                aria-controls={panelId}
                                aria-disabled={isActiveGroup || undefined}
                                onClick={() => onToggleGroup(group.id)}
                                className="flex w-full items-center justify-between rounded-lg px-2 py-2 text-xs font-semibold uppercase tracking-wider text-gray-500 transition-colors hover:text-gray-300 focus-visible:ring-2 focus-visible:ring-blue-500"
                            >
                                <span className="truncate">{t(group.labelKey)}</span>
                                <span aria-hidden="true" className={`flex-shrink-0 transition-transform ${open ? 'rotate-90' : ''}`}>›</span>
                            </button>
                            {open && (
                                <div id={panelId} className="space-y-1">
                                    {group.items.map(item => {
                                        const active = isNavActive(pathname, item.href);
                                        if (item.href === '/security') return <SecurityNavItem key={item.href} active={active} />;
                                        if (item.href === '/devices') return <DevicesNavItem key={item.href} active={active} />;
                                        const Icon = ICONS[item.href] ?? LayoutDashboard;
                                        return <NavItem key={item.href} href={item.href} icon={Icon} label={t(item.labelKey)} active={active} />;
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </nav>
    );
}

function LanguageSwitcher() {
    const { language, setLanguage } = useTranslation();
    return (
        <div className="mb-2 flex rounded-lg bg-gray-800 p-1">
            {(['en', 'de'] as const).map(code => (
                <button
                    key={code}
                    type="button"
                    onClick={() => setLanguage(code)}
                    aria-pressed={language === code}
                    className={`flex-1 rounded py-1 text-xs font-medium uppercase transition-colors focus-visible:ring-2 focus-visible:ring-blue-500 ${language === code ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white'}`}
                >
                    {code}
                </button>
            ))}
        </div>
    );
}

function AuthUserSection() {
    const { t } = useTranslation();
    const authDisabled = process.env.NEXT_PUBLIC_AUTH_DISABLED === 'true';
    return (
        <div className="mt-4 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">AD</div>
                <div className="min-w-0 text-sm">
                    <p className="truncate font-medium text-white">{t('user.admin')}</p>
                    <p className="truncate text-xs text-gray-500">admin@local</p>
                </div>
            </div>
            {!authDisabled && (
                <button
                    type="button"
                    aria-label={t('user.logout')}
                    title={t('user.logout')}
                    onClick={() => {
                        import('next-auth/react').then(({ signOut }) => {
                            signOut({ redirect: false }).then(() => { window.location.href = '/login'; });
                        });
                    }}
                    className="rounded-lg p-2 text-gray-400 transition-colors hover:bg-gray-800 hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    <LogOut size={18} />
                </button>
            )}
        </div>
    );
}

export default function Sidebar() {
    const pathname = usePathname();
    const { language, t } = useTranslation();
    const [isMobileOpen, setIsMobileOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
    const menuButtonRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        document.documentElement.lang = language;
    }, [language]);

    useEffect(() => {
        try {
            const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, boolean>;
            // Hydrate collapsed groups from localStorage once on mount.
            // eslint-disable-next-line react-hooks/set-state-in-effect
            if (stored && typeof stored === 'object') setCollapsed(stored);
        } catch { /* ignore malformed storage */ }
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
                event.preventDefault();
                setSearchOpen(open => !open);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);

    const closeMobile = useCallback(() => {
        setIsMobileOpen(false);
        menuButtonRef.current?.focus();
    }, []);

    useEffect(() => {
        // Closing the mobile drawer is a deliberate reaction to a route change.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setIsMobileOpen(false);
    }, [pathname]);

    useEffect(() => {
        if (!isMobileOpen || !window.matchMedia('(max-width: 1023px)').matches) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') closeMobile();
        };
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = previous;
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [isMobileOpen, closeMobile]);

    const toggleGroup = (id: string) => {
        if (SIDEBAR_NAV_GROUPS.find(group => group.id === id)?.items.some(item => isNavActive(pathname, item.href))) return;
        setCollapsed(prev => {
            const next = { ...prev, [id]: !prev[id] };
            try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* ignore */ }
            return next;
        });
    };

    return (
        <>
            <header className="sticky top-0 z-50 flex h-16 items-center justify-between border-b border-gray-800 bg-gray-900 px-4 lg:hidden">
                <div className="flex items-center">
                    <img src="/logo.png" alt="Logo" className="mr-2 h-8 w-8" />
                    <span className="text-lg font-bold text-white">UnifiedDNS</span>
                </div>
                <button
                    ref={menuButtonRef}
                    type="button"
                    onClick={() => (isMobileOpen ? closeMobile() : setIsMobileOpen(true))}
                    aria-label={isMobileOpen ? t('nav.close_menu') : t('nav.open_menu')}
                    aria-expanded={isMobileOpen}
                    className="rounded-lg p-2 text-gray-400 transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                    {isMobileOpen ? <X size={24} /> : <Menu size={24} />}
                </button>
            </header>

            {isMobileOpen && (
                <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" onClick={closeMobile} />
            )}

            <aside
                className={`fixed inset-y-0 left-0 z-50 flex h-full min-h-0 w-64 flex-shrink-0 flex-col border-r border-gray-800 bg-gray-900 transition-transform duration-300 ease-in-out lg:relative lg:h-full lg:translate-x-0 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
            >
                <div className="hidden h-16 items-center border-b border-gray-800 px-6 lg:flex">
                    <img src="/logo.png" alt="Logo" className="mr-3 h-8 w-8" />
                    <span className="text-lg font-bold text-white">UnifiedDNS</span>
                </div>
                <SidebarContent
                    pathname={pathname}
                    onOpenSearch={() => { setSearchOpen(true); }}
                    collapsed={collapsed}
                    onToggleGroup={toggleGroup}
                />
                <div className="flex-shrink-0 border-t border-gray-800 p-4">
                    <LanguageSwitcher />
                    <AuthUserSection />
                </div>
            </aside>

            <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
        </>
    );
}
