import { describe, it, expect, beforeAll } from "vitest";
import * as fs from "fs";
import * as path from "path";

function hexToRgb(hex: string): [number, number, number] {
  hex = hex.replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const num = parseInt(hex, 16);
  return [num >> 16, (num >> 8) & 255, num & 255];
}

function luminance(r: number, g: number, b: number): number {
  const a = [r, g, b].map((v) => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return a[0] * 0.2126 + a[1] * 0.7152 + a[2] * 0.0722;
}

function contrast(hex1: string, hex2: string): number {
  const rgb1 = hexToRgb(hex1);
  const rgb2 = hexToRgb(hex2);
  const lum1 = luminance(...rgb1);
  const lum2 = luminance(...rgb2);
  const brightest = Math.max(lum1, lum2);
  const darkest = Math.min(lum1, lum2);
  return (brightest + 0.05) / (darkest + 0.05);
}

const tokens: Record<"light" | "dark", Record<string, string>> = {
  light: {},
  dark: {},
};

function parseCssVariables(cssContent: string) {
  const rootMatch = cssContent.match(/:root\s*{([^}]+)}/);
  if (rootMatch) {
    const vars = rootMatch[1].matchAll(
      /--([a-zA-Z0-9-]+)\s*:\s*(#[0-9a-fA-F]+)/g,
    );
    for (const match of vars) {
      tokens.light[match[1]] = match[2];
    }
  }

  const darkMatch = cssContent.match(/\[data-theme="dark"\]\s*{([^}]+)}/);
  if (darkMatch) {
    const vars = darkMatch[1].matchAll(
      /--([a-zA-Z0-9-]+)\s*:\s*(#[0-9a-fA-F]+)/g,
    );
    for (const match of vars) {
      tokens.dark[match[1]] = match[2];
    }
  }
}

describe("Design System Contrast (1B Volt x Azure KORA — WCAG 2.1 AA)", () => {
  beforeAll(() => {
    const cssPath = path.resolve(__dirname, "../app/globals.css");
    const cssContent = fs.readFileSync(cssPath, "utf-8");
    parseCssVariables(cssContent);
  });

  describe("Light Mode Contrasts", () => {
    it("Foreground text passes 4.5:1 on background, surface, and surface-2", () => {
      expect(
        contrast(tokens.light.foreground, tokens.light.background),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.foreground, tokens.light.surface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.foreground, tokens.light["surface-2"]),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("Muted text passes 4.5:1 on background, surface, and surface-2", () => {
      expect(
        contrast(tokens.light.muted, tokens.light.background),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.muted, tokens.light.surface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.muted, tokens.light["surface-2"]),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("Primary, secondary, and danger buttons pass 4.5:1 with semantic foreground tokens", () => {
      expect(
        contrast(tokens.light["on-primary"], tokens.light.primary),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light["on-accent"], tokens.light.accent),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.accent, tokens.light.surface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light["border-strong"], tokens.light.surface),
      ).toBeGreaterThanOrEqual(3.0);
      expect(
        contrast(tokens.light["on-secondary"], tokens.light.secondary),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light["on-danger"], tokens.light.danger),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("Ink text passes 4.5:1 on volt, highlight, success, tangerine, aqua, and warning", () => {
      expect(
        contrast(tokens.light.ink, tokens.light.volt),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.ink, tokens.light.highlight),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.ink, tokens.light.success),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.ink, tokens.light.tangerine),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.ink, tokens.light.aqua),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.light.ink, tokens.light.warning),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("Zone chips pass 4.5:1 and strong variants pass 3.0:1 on background", () => {
      expect(
        contrast(
          tokens.light["zone-strength-fg"],
          tokens.light["zone-strength"],
        ),
      ).toBeGreaterThanOrEqual(4.5);

      const nonTextStrong = [
        tokens.light["zone-easy-strong"],
        tokens.light["zone-steady-strong"],
        tokens.light["zone-tempo-strong"],
        tokens.light["zone-hard-strong"],
        tokens.light["zone-strength-strong"],
        tokens.light["zone-mobility-strong"],
        tokens.light["zone-rest-strong"],
        tokens.light["aqua-strong"],
        tokens.light["warning-strong"],
        tokens.light["success-strong"],
      ];

      for (const color of nonTextStrong) {
        expect(color).toBeTruthy();
        expect(contrast(color, tokens.light.background)).toBeGreaterThanOrEqual(
          3.0,
        );
      }
    });
  });

  describe("Dark Mode Contrasts", () => {
    it("Foreground and muted text pass 4.5:1 on OLED background, surface, and surface-2", () => {
      expect(
        contrast(tokens.dark.foreground, tokens.dark.background),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark.foreground, tokens.dark.surface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark.muted, tokens.dark.background),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark.muted, tokens.dark.surface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark.muted, tokens.dark["surface-2"]),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("Primary (Volt), secondary (Cyan), and danger buttons pass 4.5:1", () => {
      expect(
        contrast(tokens.dark["on-primary"], tokens.dark.primary),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark["on-accent"], tokens.dark.accent),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark.accent, tokens.dark.surface),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark["border-strong"], tokens.dark.surface),
      ).toBeGreaterThanOrEqual(3.0);
      expect(
        contrast(tokens.dark["on-secondary"], tokens.dark.secondary),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(tokens.dark["on-danger"], tokens.dark.danger),
      ).toBeGreaterThanOrEqual(4.5);
    });

    it("Zone colors pass 3.0:1 on OLED dark background and 4.5:1 with label foreground", () => {
      expect(
        contrast(tokens.dark["zone-strength-fg"], tokens.dark["zone-strength"]),
      ).toBeGreaterThanOrEqual(4.5);

      const darkZones = [
        tokens.dark["zone-easy"],
        tokens.dark["zone-steady"],
        tokens.dark["zone-tempo"],
        tokens.dark["zone-hard"],
        tokens.dark["zone-strength"],
        tokens.dark["zone-mobility"],
        tokens.dark["zone-rest"],
      ];

      for (const color of darkZones) {
        expect(contrast(color, tokens.dark.background)).toBeGreaterThanOrEqual(
          3.0,
        );
        expect(contrast(tokens.dark.ink, color)).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
});
