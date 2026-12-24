// Size formatting: always KB/MB/GB (TB only above that), German decimal
// comma, never a raw byte count. Shared by the Wazuh health, storage and
// device panels so every size looks the same.

const UNITS: Array<{ size: number; label: string }> = [
    { size: 1024 ** 4, label: 'TB' },
    { size: 1024 ** 3, label: 'GB' },
    { size: 1024 ** 2, label: 'MB' },
    { size: 1024, label: 'KB' },
];

export function formatBytes(bytes: number | null | undefined): string {
    if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '—';
    for (const unit of UNITS) {
        if (bytes < unit.size) continue;
        const value = bytes / unit.size;
        const text =
            value >= 100 ? String(Math.round(value)) : value.toFixed(1).replace('.', ',');
        return `${text.replace(/,0$/, '')} ${unit.label}`;
    }
    // Below 1 KB still shows as KB (0,5 KB), never as a raw byte count.
    const value = bytes / 1024;
    const text = value >= 10 ? String(Math.round(value)) : value.toFixed(1).replace('.', ',');
    return `${text.replace(/,0$/, '')} KB`;
}
