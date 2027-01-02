"""Routine Dependabot updates open as one batch pull request."""

from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def actions_rev() -> str:
    text = (ROOT / ".pre-commit-config.yaml").read_text(encoding="utf-8")
    match = re.search(
        r"repo: https://github.com/lx-software-ltd/actions\n\s+rev: ([0-9a-f]{40})",
        text,
    )
    if match is None:
        raise AssertionError(".pre-commit-config.yaml is missing the actions rev")
    return match.group(1)


def dependabot_updates() -> list[str]:
    text = (ROOT / ".github" / "dependabot.yml").read_text(encoding="utf-8")
    updates = text.split("\nupdates:\n", 1)[1]
    return re.split(r"(?m)^  - package-ecosystem: ", updates)[1:]


def dependabot_list(block: str, key: str, indent: int) -> list[str]:
    """Return the quoted items of one block list, skipping comments."""
    match = re.search(
        rf"(?m)^{' ' * indent}{key}:\n((?:{' ' * (indent + 2)}.*\n)*)", block
    )
    if match is None:
        return []
    return re.findall(r'(?m)^\s+- "([^"]+)"$', match.group(1))


class DependabotBatchWorkflowTest(unittest.TestCase):
    def test_workflow_opens_one_batch(self) -> None:
        text = (ROOT / ".github" / "workflows" / "dependabot-batch.yml").read_text(
            encoding="utf-8"
        )
        self.assertIn("name: Dependabot Batch\n", text)
        self.assertIn("workflow_dispatch:\n", text)
        self.assertIn('cron: "15 */2 * * 1-5"', text)
        self.assertIn("permissions:\n  contents: read\n", text)
        self.assertIn("group: dependabot-batch\n", text)
        self.assertIn("cancel-in-progress: false\n", text)
        self.assertIn("runs-on: ubuntu-26.04\n", text)
        self.assertIn("actions: write\n", text)
        self.assertIn("checks: read\n", text)
        self.assertIn("contents: write\n", text)
        self.assertIn("pull-requests: write\n", text)
        self.assertRegex(
            text,
            rf"uses: lx-software-ltd/actions/dependabot-batch@{actions_rev()}(?: # [^\n]+)?\n",
        )
        self.assertIn("mode: open\n", text)
        self.assertIn("start-gates: dispatch\n", text)
        self.assertNotIn("actions/checkout@", text)
        self.assertNotIn("mode: land", text)

    def test_org_action_pins_match_pre_commit(self) -> None:
        rev = actions_rev()
        mismatches: list[str] = []
        for path in sorted((ROOT / ".github" / "workflows").glob("*.yml")):
            for line in path.read_text(encoding="utf-8").splitlines():
                if "lx-software-ltd/actions/" not in line or "@" not in line:
                    continue
                if f"@{rev}" not in line:
                    mismatches.append(f"{path.name}: {line.strip()}")
        self.assertEqual(mismatches, [])

    def test_dependabot_groups_org_actions_with_pre_commit(self) -> None:
        text = (ROOT / ".github" / "dependabot.yml").read_text(encoding="utf-8")
        self.assertIn("actions-pin:", text)
        self.assertIn('multi-ecosystem-group: "actions-pin"', text)
        self.assertIn('package-ecosystem: "pre-commit"', text)
        self.assertIn('- "https://github.com/lx-software-ltd/actions"', text)
        self.assertIn('- "lx-software-ltd/actions/*"', text)
        self.assertIn('dependency-name: "lx-software-ltd/actions/*"', text)

    def test_every_dependabot_update_has_a_cooldown(self) -> None:
        updates = dependabot_updates()
        self.assertTrue(updates)
        for block in updates:
            with self.subTest(update=block.splitlines()[0]):
                match = re.search(
                    r"(?m)^    cooldown:\n      default-days: (\d+)$", block
                )
                self.assertIsNotNone(match)
                self.assertGreaterEqual(int(match.group(1)), 7)

    def test_only_the_org_actions_pin_skips_the_cooldown(self) -> None:
        excluded: list[str] = []
        for block in dependabot_updates():
            with self.subTest(update=block.splitlines()[0]):
                skip = dependabot_list(block, "exclude", 6)
                if 'multi-ecosystem-group: "actions-pin"' in block:
                    self.assertTrue(skip)
                    self.assertEqual(skip, dependabot_list(block, "patterns", 4))
                    excluded.extend(skip)
                else:
                    self.assertEqual(skip, [])
        self.assertCountEqual(
            excluded,
            ["lx-software-ltd/actions/*", "https://github.com/lx-software-ltd/actions"],
        )

    def test_decisions_do_not_merge_with_dependabot(self) -> None:
        text = (ROOT / "docs" / "architecture" / "decisions.md").read_text(
            encoding="utf-8"
        )
        self.assertNotIn("`@dependabot merge`", text)
        self.assertIn("one batch pull request", text)
        self.assertIn("The owner merges it", text)


if __name__ == "__main__":
    unittest.main()
