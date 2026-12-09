#!/usr/bin/env bash
set -euo pipefail

echo "==> [1/6] Prettier Format Check"
npm run format:check

echo "==> [2/6] ESLint"
npm run lint

echo "==> [3/6] TypeScript Typecheck"
npm run typecheck

echo "==> [4/6] Static Hygiene (No eslint-disable, No hardcoded hex in TSX)"
if grep -rn "eslint-disable" app components lib tests hooks stores services types utils 2>/dev/null; then
  echo "ERROR: eslint-disable ditemukan!"
  exit 1
fi
if grep -rnE "#[0-9a-fA-F]{3,8}" components app --include="*.tsx" 2>/dev/null; then
  echo "ERROR: Hardcoded hex ditemukan di komponen TSX!"
  exit 1
fi

echo "==> [5/6] Vitest Suite (Unit, Contrast, Auth Security, Live RLS)"
npm run test

echo "==> [6/6] Production Build"
npm run build

echo "ALL CADENZA QUALITY GATES PASSED."
