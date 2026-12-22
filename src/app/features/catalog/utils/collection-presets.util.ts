/**
 * Curated collection chip presets — never a free-form color/icon picker. Colors map to
 * existing semantic design tokens (never hardcoded hex) so chips stay correct in both
 * dark and light themes; icons are PrimeIcons already used elsewhere in the admin.
 */
export interface CollectionColorPreset {
  readonly key: string;
  readonly label: string;
}

export const COLLECTION_COLOR_PRESETS: readonly CollectionColorPreset[] = [
  { key: 'primary', label: 'Primary' },
  { key: 'success', label: 'Green' },
  { key: 'warning', label: 'Amber' },
  { key: 'danger', label: 'Red' },
  { key: 'info', label: 'Blue' },
  { key: 'price-green', label: 'Mint' },
  { key: 'price-blue', label: 'Sky' },
  { key: 'price-peach', label: 'Peach' },
];

export const COLLECTION_ICON_PRESETS: readonly string[] = [
  'pi pi-folder',
  'pi pi-tag',
  'pi pi-star',
  'pi pi-bolt',
  'pi pi-truck',
  'pi pi-megaphone',
  'pi pi-eye-slash',
  'pi pi-language',
  'pi pi-flag',
  'pi pi-box',
];

/** A colour of the admin's own, which only an imported sheet can set. */
export function isHexColor(color: string): boolean {
  return /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color.trim());
}

/** Resolves a stored `color` (a preset's key or name, see `COLLECTION_COLOR_PRESETS`, or #rrggbb) to
 * the CSS that renders it — falls back to the neutral text-muted token for unknown/absent values. */
export function collectionColorVar(color: string | null | undefined): string {
  if (!color) {
    return 'var(--admin-text-muted)';
  }

  const text = color.trim().toLowerCase();
  const preset = COLLECTION_COLOR_PRESETS.find((item) => item.key === text || item.label.toLowerCase() === text);
  if (preset) {
    return `var(--color-${preset.key})`;
  }
  return isHexColor(color) ? color.trim() : 'var(--admin-text-muted)';
}
