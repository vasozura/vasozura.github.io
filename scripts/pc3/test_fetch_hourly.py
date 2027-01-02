import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

from client import write_json
from fetch_hourly import fetch_one, run_cycle, state_lock


class HourlyTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.state = self.base / 'state'
        self.state.mkdir()
        self.share = self.base / 'share'
        for folder in ('inbox', 'running', 'done', 'failed', 'outbox', 'loras'):
            (self.share / folder).mkdir(parents=True)

    def job(self, name, status='waiting'):
        root = self.state / name
        root.mkdir()
        write_json(root / 'local.json', {'status': status, 'destination': str(self.base / name)})
        return root

    def test_rejected_job_is_never_copied_or_acknowledged(self):
        self.job('rejected')
        out = self.share / 'outbox' / 'rejected'
        out.mkdir()
        (out / 'REJECTED').touch()
        (out / 'DONE.json').write_text('not valid JSON', encoding='utf-8')
        self.assertEqual(fetch_one(self.share, self.state, 'rejected', 'ffprobe'), 'rejected')
        self.assertFalse((out / 'FETCHED').exists())
        self.assertFalse((self.base / 'rejected').exists())

    def test_offline_cycle_retains_state_and_does_not_send(self):
        root = self.job('pending')
        before = (root / 'local.json').read_bytes()
        report = run_cycle(self.base / 'missing-share', self.state)
        self.assertEqual(report['jobs'][0]['returncode'], 0)
        self.assertIn('offline', report['jobs'][0]['status'])
        self.assertEqual(before, (root / 'local.json').read_bytes())
        self.assertFalse((self.base / 'missing-share').exists())

    def test_bad_receipt_does_not_stop_later_completed_job(self):
        self.job('a-bad')
        self.job('b-complete', 'fetched')
        out = self.share / 'outbox' / 'a-bad'
        out.mkdir()
        (out / 'DONE.json').write_text('{}', encoding='utf-8')
        # Unknown remote jobs are never enumerated or fetched.
        (self.share / 'outbox' / 'unknown').mkdir()
        report = run_cycle(self.share, self.state)
        self.assertEqual(len(report['jobs']), 2)
        self.assertNotEqual(report['jobs'][0]['returncode'], 0)
        self.assertEqual(report['jobs'][1]['status'], 'fetched (already local)')
        self.assertFalse((out / 'FETCHED').exists())

    def test_timeout_is_pending_and_later_jobs_continue(self):
        self.job('a-stalled')
        self.job('b-later')
        with patch('fetch_hourly.subprocess.run', side_effect=[
                subprocess.TimeoutExpired('fetch', 1),
                subprocess.CompletedProcess([], 0, stdout='waiting', stderr='')]) as runner:
            report = run_cycle(self.share, self.state, job_timeout=1)
        self.assertEqual(report['jobs'][0]['status'], 'pending (fetch timed out)')
        self.assertEqual(report['jobs'][1]['status'], 'waiting')
        self.assertTrue(all('send' not in call.args[0] for call in runner.call_args_list))

    def test_os_lock_blocks_other_process_and_releases(self):
        runner = Path(__file__).with_name('fetch_hourly.py')
        command = [sys.executable, str(runner), '--share', str(self.share), '--state', str(self.state)]
        with state_lock(self.state) as acquired:
            self.assertTrue(acquired)
            result = subprocess.run(command, capture_output=True, text=True, check=True, timeout=10)
        self.assertIn('another hourly fetch', json.loads(result.stdout)['status'])
        self.assertEqual(run_cycle(self.share, self.state)['jobs'], [])

    def test_time_budget_defers_without_starting_subprocess(self):
        self.job('later')
        with patch('fetch_hourly.time.monotonic', side_effect=[0, 3]), patch('fetch_hourly.subprocess.run') as runner:
            report = run_cycle(self.share, self.state, budget=2)
        runner.assert_not_called()
        self.assertIn('deferred', report)

    def test_next_cycle_starts_after_last_attempted_job(self):
        self.job('a-stalled')
        self.job('b-next')
        write_json(self.state / 'fetch-hourly-latest.json', {'cursor': 'a-stalled'})
        report = run_cycle(self.share, self.state)
        self.assertEqual([row['job'] for row in report['jobs']], ['b-next', 'a-stalled'])


if __name__ == '__main__':
    unittest.main()
