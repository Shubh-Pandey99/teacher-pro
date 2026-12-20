"""Execute the workflow shell steps offline with a fake gh and no credentials."""
from pathlib import Path
from tempfile import TemporaryDirectory
from textwrap import dedent
import re
import subprocess
import unittest

workflows = Path(".github/workflows")
preview = (workflows / "preview.yml").read_text()
exempt = (workflows / "preview-exempt.yml").read_text()
steps = dict(re.findall(r"      - name: (.+?)\n(?:        .*\n)*?        run: \|\n((?:          .*\n)+)", preview + "\n" + exempt + "\n"))

# Only fixture environment variables reach the shell. Prevent any fallback to
# a real gh command, external network clients or a user's credentials.
mock = r'''
gh() {
    echo "$*" >> "$LOG"
    case "$*" in
        */approvals*) echo "$REVIEWS" ;;
        *"/pulls/"*"--jq"*) echo "$HEAD_SHA" ;;
        *"/pulls/"*) echo "$PULL" ;;
        *"/matching-refs/"*) [[ "$REFS" != "error" ]] || return 1; echo "$REFS" ;;
        *"/commits/preview/status"*) echo "$STATE" ;;
        *"/git/commits/head"*) echo tree ;;
        *"POST repos/test/repo/git/commits"*) echo preview ;;
        *"POST "*|*"DELETE "*|*"PATCH "*|*"/labels/"*|*"/git/ref/"*) return 0 ;;
        *) echo "Unexpected gh invocation" >&2; return 2 ;;
    esac
}
sleep() { :; }
'''


class Preview(unittest.TestCase):
    def step(self, prefix, success=True, **values):
        matches = [v for k, v in steps.items() if k.startswith(prefix)]
        self.assertEqual(len(matches), 1, prefix)
        with TemporaryDirectory() as tmp:
            log = Path(tmp) / "requests"
            log.touch()
            env = dict(PATH=tmp, LOG=str(log), GITHUB_REPOSITORY="test/repo",
                       GITHUB_RUN_ID="123", GITHUB_RUN_ATTEMPT="1", GITHUB_OUTPUT=tmp + "/out",
                       PR="42", SHA="head", PREVIEW="preview", CHECK="Preview Validation",
                       MARKER="preview-required", RUN_URL="fixture", HEAD_SHA="head",
                       REVIEWS='[{"state":"approved","environments":[{"name":"Preview"}]}]',
                       PULL='{"state":"open","head":{"sha":"head"},"labels":[]}')
            env.update(values)
            Path(tmp, "jq").symlink_to("/usr/bin/jq")
            result = subprocess.run(["/bin/bash", "-eo", "pipefail", "-c", mock + dedent(matches[0])],
                                    env=env, cwd=tmp, capture_output=True, text=True)
            self.assertEqual(result.returncode == 0, success, (prefix, result.stdout, result.stderr))
            return log.read_text()

    def test_initial_and_retry(self):
        self.assertIn("state=success", self.step("Carry"))
        marked = '{"state":"open","head":{"sha":"head"},"labels":[{"name":"preview-required"}]}'
        self.assertIn("state=failure", self.step("Carry", PULL=marked))
        self.assertNotIn("POST", self.step("Carry", False, PULL=marked.replace(':"head"', ':"old"')))

    def test_approval_and_head(self):
        self.step("Verify approval")
        self.step("Verify approval", False, REVIEWS="[]")
        self.step("Verify approval", False, REVIEWS='[{"state":"rejected","environments":[]}]')
        self.step("Verify approval", False, HEAD_SHA="old")
        self.assertIn("state=pending", self.step("Block merging"))
        self.assertIn("preview-required", self.step("Block merging", False, HEAD_SHA="old"))

    def test_deploy_and_failure(self):
        self.assertIn("refs/heads/teacherpro-preview-42", self.step("Request the approved"))
        for state in ["success", "failure", "error", "pending"]:
            log = self.step("Confirm Vercel", state == "success", STATE=state)
            self.assertEqual(log.count("/commits/preview/status"), 48 if state == "pending" else 1)
        self.assertIn("state=failure", self.step("Keep unsuccessful"))
        self.assertIn("failure() || cancelled()", preview)
        self.assertNotIn("DELETE", self.step("Release only", False, HEAD_SHA="old"))
        self.assertIn("state=success", self.step("Release only"))

    def test_cleanup(self):
        for refs in ["[]", '[{"ref":"refs/heads/main"},{"ref":"refs/heads/teacherpro-preview-420"}]', "error"]:
            self.assertNotIn("DELETE", self.step("Remove the reserved", refs != "error", REFS=refs))
        log = self.step("Remove the reserved", REFS='[{"ref":"refs/heads/teacherpro-preview-42"}]')
        self.assertIn("DELETE repos/test/repo/git/refs/heads/teacherpro-preview-42", log)

    def test_event_guards(self):
        self.assertIn("!github.event.pull_request.draft", preview)
        self.assertIn("head.repo.full_name == github.repository", preview)
        self.assertIn("head.repo.full_name != github.repository", exempt)
        self.assertIn("dependabot[bot]", exempt)
        self.assertIn("merge_group", exempt)
        self.assertNotIn("actions/checkout", exempt)
        self.assertIn("state=success", self.step("Report preview exemption"))


if __name__ == "__main__":
    unittest.main()
