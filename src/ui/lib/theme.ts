/**
 * Resolved value of a theme variable (styles.css :root). SVG and PNG exports leave the
 * page, so they cannot use var(): they read the value once, when the file is built.
 */
export function themeColor(token: string): string {
  if (typeof document === 'undefined') return 'currentColor'
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim() || 'currentColor'
}

/** Colours of an exported diagram, read from the current theme. */
export function diagramPalette() {
  return {
    surface: themeColor('--diagram-surface'),
    fill: themeColor('--diagram-fill'),
    border: themeColor('--diagram-border'),
    edge: themeColor('--diagram-edge'),
    label: themeColor('--diagram-label'),
    subtle: themeColor('--diagram-subtle'),
    text: themeColor('--diagram-text'),
    proposedBorder: themeColor('--status-proposed-border'),
    proposedFill: themeColor('--status-proposed-soft'),
  }
}

export type DiagramPalette = ReturnType<typeof diagramPalette>
