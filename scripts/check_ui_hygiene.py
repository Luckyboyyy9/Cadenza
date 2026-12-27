#!/usr/bin/env python3
"""
Automated UI Hygiene & Zero-Emoji check for Cadenza (adapted from KORA).
1. Verifies ZERO Unicode emojis appear in user-facing UI/copy files
   (components/, app/, lib/i18n/, lib/coach/) — per AGENTS.md Bagian 4.
2. Flags forbidden abbreviated technical jargon in visible JSX literals & i18n
   messages (PRD.md Bagian 4: CTL, ATL, TSB, LTHR, VDOT, Mgg, /bln, /thn).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent

# Unicode emoji & pictograph ranges (strictly excludes math symbols, arrows, middle dots)
EMOJI_PATTERN = re.compile(
    "["
    "\U0001F300-\U0001F5FF"  # Misc Symbols & Pictographs
    "\U0001F600-\U0001F64F"  # Emoticons
    "\U0001F680-\U0001F6FF"  # Transport & Map
    "\U0001F700-\U0001F77F"
    "\U0001F900-\U0001F9FF"  # Supplemental Symbols & Pictographs
    "\U0001FA70-\U0001FAFF"  # Symbols & Pictographs Extended-A
    "\U00002600-\U000026FF"  # Misc Symbols (sun, warning sign, etc.)
    "\U00002700-\U000027BF"  # Dingbats (check/sparkle pictographs)
    "]+"
)

# Forbidden abbreviations inside visible JSX / UI strings per PRD.md Section 4
FORBIDDEN_VISIBLE_TERMS: tuple[tuple[re.Pattern[str], str], ...] = (
    (re.compile(r"\b(?:CTL|ATL|TSB|LTHR|VDOT)\b"), "untranslated physiological acronym (PRD Section 4)"),
    (re.compile(r"\bMgg\b"), "abbreviated week label 'Mgg' (write 'Minggu')"),
    (re.compile(r"/(?:bln|thn|hr|mgg)\b", re.IGNORECASE), "slash time abbreviation (/bln, /thn, /hr, /mgg)"),
)

VISIBLE_EXTRACTORS = (
    re.compile(r"(?<![=\->])>([^<>{}\n]+)<(?![=])"),
    re.compile(
        r'(?:placeholder|title|label|aria-[a-zA-Z0-9_-]+)\s*=\s*["\']([^"\']+)["\']'
    ),
    re.compile(r'toast\.(?:success|error|warning|info)\s*\(\s*["\']([^"\']+)["\']'),
)


def scan_ui_hygiene(root: Path) -> list[str]:
    findings: list[str] = []
    scan_dirs = [
        root / "components",
        root / "app",
        root / "lib" / "i18n",
        root / "lib" / "coach",
    ]
    files: list[Path] = []
    for d in scan_dirs:
        if not d.exists():
            continue
        files.extend(d.rglob("*.tsx"))
        files.extend(d.rglob("*.ts"))

    for path in sorted(files):
        rel = path.relative_to(root).as_posix()
        # Exclude API routes from JSX text scanning; still check them for emojis
        is_api = rel.startswith("app/api/")
        text = path.read_text(encoding="utf-8", errors="ignore")
        for line_no, line in enumerate(text.splitlines(), start=1):
            if EMOJI_PATTERN.search(line):
                findings.append(
                    f"[FAIL] NO_EMOJI {rel}:{line_no} - Emoji detected; use Lucide icons instead"
                )
            if is_api or path.suffix != ".tsx":
                continue
            for extractor in VISIBLE_EXTRACTORS:
                for match in extractor.finditer(line):
                    visible = match.group(1).strip()
                    if not visible:
                        continue
                    for pat, reason in FORBIDDEN_VISIBLE_TERMS:
                        if pat.search(visible):
                            findings.append(
                                f"[FAIL] UI_GLOSSARY {rel}:{line_no} - '{visible}' uses {reason}"
                            )
    return findings


def main() -> int:
    findings = scan_ui_hygiene(ROOT_DIR)
    if not findings:
        print("PASS: Zero emojis and clean UI glossary across app, components, and copy.")
        return 0
    for f in findings:
        print(f)
    print(f"FAIL: {len(findings)} UI hygiene issue(s) found.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
