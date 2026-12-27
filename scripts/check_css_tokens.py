#!/usr/bin/env python3
"""
Automated check (adapted from KORA) to verify that every var(--...) CSS
design token referenced across app/, components/, and lib/ is defined in
app/globals.css or app/layout.tsx. Exits with code 1 if any undefined token
is detected.
"""
import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent


def check_css_tokens() -> int:
    globals_css = ROOT_DIR / "app" / "globals.css"
    if not globals_css.is_file():
        print(f"ERROR: {globals_css} not found.")
        return 1

    defined_vars: set[str] = set()
    for css_root in (ROOT_DIR / "app", ROOT_DIR / "components"):
        if not css_root.exists():
            continue
        for css_file in css_root.rglob("*.css"):
            content = css_file.read_text(encoding="utf-8", errors="ignore")
            defined_vars.update(re.findall(r"(--[a-zA-Z0-9_-]+)\s*:", content))

    layout_tsx = ROOT_DIR / "app" / "layout.tsx"
    if layout_tsx.is_file():
        layout_content = layout_tsx.read_text(encoding="utf-8", errors="ignore")
        defined_vars.update(
            re.findall(r'variable\s*:\s*["\'](--[a-zA-Z0-9_-]+)["\']', layout_content)
        )

    used_vars: dict[str, list[str]] = {}
    scan_roots = [ROOT_DIR / "app", ROOT_DIR / "components", ROOT_DIR / "lib"]
    files_to_check: list[Path] = []
    for base in scan_roots:
        if not base.exists():
            continue
        files_to_check.extend(base.rglob("*.css"))
        files_to_check.extend(base.rglob("*.tsx"))
        files_to_check.extend(base.rglob("*.ts"))

    for file_path in sorted(files_to_check):
        content = file_path.read_text(encoding="utf-8", errors="ignore")
        for var in re.findall(r"var\(\s*(--[a-zA-Z0-9_-]+)", content):
            if var not in defined_vars:
                used_vars.setdefault(var, []).append(
                    str(file_path.relative_to(ROOT_DIR))
                )

    if used_vars:
        print(f"FAIL: Found {len(used_vars)} undefined CSS variable(s):")
        for var, occurrences in sorted(used_vars.items()):
            print(f"  - {var} used in {len(occurrences)} location(s):")
            for occ in occurrences[:3]:
                print(f"      * {occ}")
            if len(occurrences) > 3:
                print(f"      * ... and {len(occurrences) - 3} more")
        return 1

    print(
        f"PASS: All {len(defined_vars)} CSS design tokens defined. 0 undefined variables."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(check_css_tokens())
