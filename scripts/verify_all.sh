#!/usr/bin/env bash
set -euo pipefail

echo "==> [1/8] Prettier Format Check"
npm run format:check

echo "==> [2/8] ESLint"
npm run lint

echo "==> [3/8] TypeScript Typecheck"
npm run typecheck

echo "==> [4/8] Static Hygiene (No eslint-disable, No hardcoded hex in TSX)"
if grep -rn "eslint-disable" app components lib tests hooks stores services types utils 2>/dev/null; then
  echo "ERROR: eslint-disable ditemukan!"
  exit 1
fi
if grep -rnE "#[0-9a-fA-F]{3,8}" components app --include="*.tsx" 2>/dev/null; then
  echo "ERROR: Hardcoded hex ditemukan di komponen TSX!"
  exit 1
fi

echo "==> [5/8] Repository Security & Shield Audit (KORA AgentShield)"
if command -v python3 >/dev/null 2>&1; then
  python3 scripts/security_audit.py
else
  echo "Notice: python3 not found, skipping security_audit.py."
fi

echo "==> [6/8] CSS Design Tokens & UI Zero-Emoji Hygiene (KORA Gates)"
if command -v python3 >/dev/null 2>&1; then
  python3 scripts/check_css_tokens.py
  python3 scripts/check_ui_hygiene.py
else
  echo "Notice: python3 not found, skipping CSS token and UI hygiene checks."
fi

echo "==> [7/8] Vitest Suite (Unit, Contrast, Auth Security, Live RLS)"
npm run test

echo "==> [8/8] Production Build"
npm run build

echo "ALL CADENZA QUALITY GATES PASSED."
