/**
 * Proposed, framework-agnostic design tokens for the Workforce Attendance UI.
 * This file is a design handoff; it is not yet consumed by production code.
 * Contrast must be rechecked after tokens are mapped to actual components.
 */
export const designTokens = {
  color: {
    canvas: "#090D0C",
    navigation: "#060908",
    surface: "#101615",
    surfaceRaised: "#171E1C",
    border: "#26302D",
    text: "#F2F5F4",
    textMuted: "#A3AEAA",
    textSubtle: "#82908B",
    primary: "#38BDF8",
    positive: "#22C987",
    warning: "#F4B740",
    negative: "#F87171",
    chartBlue: "#6285FF",
    chartMagenta: "#E84BAA",
    focus: "#38BDF8",
    onPrimary: "#090D0C",
  },
  typography: {
    family: '"Plus Jakarta Sans", "Segoe UI", Arial, sans-serif',
    familyNumeric: '"Segoe UI", Arial, sans-serif',
    size: {
      metadata: "0.75rem",
      compact: "0.875rem",
      body: "1rem",
      titleSmall: "1.125rem",
      title: "1.25rem",
      pageTitle: "1.875rem",
      metric: "2.25rem",
    },
    weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
    lineHeight: { body: 1.5, heading: 1.25, compact: 1.35 },
  },
  space: {
    1: "0.25rem",
    2: "0.5rem",
    3: "0.75rem",
    4: "1rem",
    6: "1.5rem",
    8: "2rem",
    12: "3rem",
  },
  radius: {
    control: "0.625rem",
    card: "1rem",
    dialog: "1.25rem",
    pill: "9999px",
  },
  target: { controlMinHeight: "2.75rem", pointerMinSize: "1.5rem" },
  motion: {
    fast: "120ms",
    standard: "180ms",
    easing: "cubic-bezier(0.2, 0, 0, 1)",
  },
} as const;

export type DesignTokens = typeof designTokens;
