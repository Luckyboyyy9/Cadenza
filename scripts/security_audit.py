#!/usr/bin/env python3
"""Repository security, hygiene, and verification-gate scanner for Cadenza.

Adapted from KORA's ECC AgentShield & verification-loop scanner, calibrated for
Cadenza's Next.js + Supabase + Vitest + TypeScript stack.
"""

from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
import re
import sys

SKIP_DIR_NAMES = frozenset({
    ".git",
    ".next",
    ".venv",
    "venv",
    "node_modules",
    "playwright-report",
    "test-results",
    "public",
    "supabase/.temp",
})

SKIP_FILE_NAMES = frozenset({
    "security_audit.py",
    "package-lock.json",
    ".env.example",
    ".env.local.example",
})

SCANNABLE_EXTENSIONS = frozenset({
    ".py",
    ".ts",
    ".tsx",
    ".js",
    ".jsx",
    ".mjs",
    ".cjs",
    ".sh",
    ".bash",
    ".zsh",
    ".sql",
    ".yml",
    ".yaml",
    ".json",
    ".md",
})

SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("Groq API key", re.compile(r"\bgsk_[A-Za-z0-9]{20,}\b")),
    ("Provider secret key", re.compile(r"\bsk-(?:proj-|ant-|live_)?[A-Za-z0-9_-]{20,}\b")),
    ("GitHub personal access token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{24,}\b")),
    ("Google API key", re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b")),
    ("Supabase secret key", re.compile(r"\bsb_secret_[A-Za-z0-9_-]{16,}\b")),
    (
        "Private key material",
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |PRIVATE )?PRIVATE KEY-----"),
    ),
)

FOCUSED_TEST_PATTERN = re.compile(r"\b(?:test|describe|it)\.only\s*\(")
UNCONDITIONAL_SKIP_PATTERN = re.compile(r"\b(?:test|describe|it)\.skip\s*\(")
REMOTE_PIPE_PATTERN = re.compile(r"(?:curl|wget)[^\n|]{0,160}\|\s*(?:sudo\s+)?(?:ba)?sh\b")


@dataclass(frozen=True)
class AuditFinding:
    """Single finding reported by the Cadenza security & hygiene audit."""

    rule_id: str
    path: str
    line: int
    message: str


def _is_test_file(rel_path: Path) -> bool:
    parts = set(rel_path.parts)
    name = rel_path.name
    return (
        "tests" in parts
        or "__tests__" in parts
        or ".test." in name
        or ".spec." in name
    )


def _should_scan_remote_pipe(rel_path: Path) -> bool:
    rel_str = rel_path.as_posix()
    return rel_str == "AGENTS.md" or rel_str.startswith(
        ("scripts/", ".agents/rules/", "app/", "components/", "services/", "lib/")
    )


def _check_gitignore(root: Path) -> list[AuditFinding]:
    gitignore = root / ".gitignore"
    if not gitignore.is_file():
        return []
    lines = {
        line.strip()
        for line in gitignore.read_text(encoding="utf-8", errors="ignore").splitlines()
        if line.strip() and not line.strip().startswith("#")
    }
    has_env_ignore = any(entry in lines for entry in (".env", ".env*", ".env.local"))
    if not has_env_ignore:
        return [
            AuditFinding(
                rule_id="GITIGNORE_ENV_MISSING",
                path=".gitignore",
                line=1,
                message=".gitignore must ignore .env / .env* / .env.local",
            )
        ]
    return []


def _scan_file_lines(file_path: Path, rel_path: Path) -> list[AuditFinding]:
    findings: list[AuditFinding] = []
    try:
        text = file_path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return findings

    rel_str = rel_path.as_posix()
    is_test = _is_test_file(rel_path)
    check_pipe = _should_scan_remote_pipe(rel_path)

    for line_no, line in enumerate(text.splitlines(), start=1):
        for label, pattern in SECRET_PATTERNS:
            if pattern.search(line):
                findings.append(
                    AuditFinding(
                        rule_id="SECRET_LEAK",
                        path=rel_str,
                        line=line_no,
                        message=f"Potential hardcoded {label} detected",
                    )
                )

        if is_test and FOCUSED_TEST_PATTERN.search(line):
            findings.append(
                AuditFinding(
                    rule_id="FOCUSED_TEST_ONLY",
                    path=rel_str,
                    line=line_no,
                    message="Focused .only() test leaves suite incomplete",
                )
            )

        if is_test and UNCONDITIONAL_SKIP_PATTERN.search(line):
            findings.append(
                AuditFinding(
                    rule_id="UNCONDITIONAL_TEST_SKIP",
                    path=rel_str,
                    line=line_no,
                    message="Unconditional .skip() disables test verification (use skipIf when gated by env)",
                )
            )

        if check_pipe and REMOTE_PIPE_PATTERN.search(line):
            findings.append(
                AuditFinding(
                    rule_id="UNSAFE_REMOTE_PIPE",
                    path=rel_str,
                    line=line_no,
                    message="Avoid piping unverified curl/wget output directly into sh/bash",
                )
            )

    return findings


def _iter_candidate_files(root: Path) -> list[tuple[Path, Path]]:
    results: list[tuple[Path, Path]] = []
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(root)
        if any(part in SKIP_DIR_NAMES for part in rel.parts):
            continue
        if path.name in SKIP_FILE_NAMES:
            continue
        if path.suffix not in SCANNABLE_EXTENSIONS and path.name != ".gitignore":
            continue
        results.append((path, rel))
    return results


def run_cadenza_security_audit(repo_root: Path) -> list[AuditFinding]:
    """Run repository security & verification hygiene audit across Cadenza."""
    findings = _check_gitignore(repo_root)
    for abs_path, rel_path in _iter_candidate_files(repo_root):
        findings.extend(_scan_file_lines(abs_path, rel_path))
    return findings


def main(argv: list[str] | None = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    target = Path(args[0]).resolve() if args else Path(__file__).resolve().parents[1]
    findings = run_cadenza_security_audit(target)
    if not findings:
        print(f"PASS: security audit clean ({target.name})")
        return 0

    for item in findings:
        print(f"[FAIL] {item.rule_id} {item.path}:{item.line} - {item.message}")
    print(f"FAIL: {len(findings)} security/hygiene issue(s) found.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
