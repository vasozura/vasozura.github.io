import json
from pathlib import Path
import tempfile
import shutil
import subprocess
import unittest
from unittest.mock import patch
import zipfile

from client import Client, digest, queue_loras


class TransportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.base = Path(self.temp.name)
        self.share = self.base / 'share'
        for folder in ('inbox', 'running', 'done', 'failed', 'outbox', 'loras'):
            (self.share / folder).mkdir(parents=True)
        self.queue = self.base / 'input.zip'
        self.make_queue()
        self.client = Client(self.share, self.base / 'state')

    def make_queue(self, **params):
        with zipfile.ZipFile(self.queue, 'w') as z:
            z.writestr('queue.json', json.dumps([dict(id=1, params=dict(
                model_type='i2v_2_2', image_start='frame.png', video_length=81,
                seed=1234, **params))]))
            z.writestr('frame.png', b'example')

    def prepare(self):
        return self.client.prepare(self.queue, 'pilot1', 'pipeline_studio', self.base / 'fetched')

    def done(self, root, files=None):
        out = self.share / 'outbox' / root.name
        out.mkdir()
        (out / 'one.mp4').write_bytes(b'video')
        (out / 'DONE.json').write_text(json.dumps(dict(job_id=root.name,
            files=files or ['one.mp4'], errors=[])), encoding='utf-8')
        return out

    def test_offline_then_retry_identical_queue_ready_last_and_idempotent(self):
        root = self.prepare()
        with patch.object(self.client, 'online', return_value=False):
            self.assertIn('offline', self.client.send(root))
        self.assertFalse((self.share / 'inbox' / root.name).exists())
        original_touch = Path.touch

        def checked_touch(path, *a, **kw):
            if path.name == 'READY':
                self.assertEqual(digest(path.parent / 'queue.zip'), digest(self.queue))
                self.assertTrue((path.parent / 'job.json').is_file())
            return original_touch(path, *a, **kw)

        with patch.object(Path, 'touch', checked_touch):
            self.assertEqual(self.client.send(root), 'waiting')
        before = (self.share / 'inbox' / root.name / 'READY').stat().st_mtime_ns
        self.assertEqual(self.client.send(root), 'waiting')
        self.assertEqual(before, (self.share / 'inbox' / root.name / 'READY').stat().st_mtime_ns)

    def test_missing_asset_and_path_traversal_rejected(self):
        self.make_queue(image_end='../outside.png')
        with self.assertRaises(ValueError):
            queue_loras(self.queue)
        self.make_queue(image_end='missing.png')
        with self.assertRaises(ValueError):
            queue_loras(self.queue)

    def test_lora_hash_conflict_prevents_ready_and_preserves_remote(self):
        self.make_queue(activated_loras=['test.safetensors'])
        loras = self.base / 'loras'
        loras.mkdir()
        (loras / 'test.safetensors').write_bytes(b'local')
        root = self.client.prepare(self.queue, 'pilot1', 'musictovideo',
                                   self.base / 'fetch', loras)
        remote = self.share / 'loras' / 'test.safetensors'
        remote.write_bytes(b'existing')
        with self.assertRaises(ValueError):
            self.client.send(root)
        self.assertEqual(remote.read_bytes(), b'existing')
        self.assertFalse((self.share / 'inbox' / root.name / 'READY').exists())

    def test_failed_probe_never_acknowledges(self):
        root = self.prepare()
        out = self.done(root)
        with patch('client.subprocess.run', side_effect=OSError('probe failed')):
            with self.assertRaises(OSError):
                self.client.fetch(root)
        self.assertFalse((out / 'FETCHED').exists())

    def test_fetch_verified_before_acknowledgement_and_preserves_remote(self):
        root = self.prepare()
        out = self.done(root)
        probe = dict(streams=[dict(codec_type='video', width=832, height=480)],
                     format=dict(duration='3.375'))
        with patch('client.subprocess.run') as run:
            run.return_value.stdout = json.dumps(probe)
            self.assertEqual(self.client.fetch(root), 'fetched')
            self.assertEqual(self.client.fetch(root), 'fetched')
        self.assertTrue((out / 'FETCHED').is_file())
        self.assertEqual((out / 'one.mp4').read_bytes(), b'video')
        self.assertEqual((self.base / 'fetched' / 'one.mp4').read_bytes(), b'video')

    def test_unsafe_receipt_never_copies_or_acknowledges(self):
        root = self.prepare()
        out = self.done(root, ['../one.mp4'])
        with self.assertRaises(ValueError):
            self.client.fetch(root)
        self.assertFalse((out / 'FETCHED').exists())

    def test_conflicting_destination_is_not_overwritten(self):
        root = self.prepare()
        out = self.done(root)
        dest = self.base / 'fetched'
        dest.mkdir()
        (dest / 'one.mp4').write_bytes(b'owner data')
        with self.assertRaises(ValueError):
            self.client.fetch(root)
        self.assertEqual((dest / 'one.mp4').read_bytes(), b'owner data')
        self.assertFalse((out / 'FETCHED').exists())

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'needs ffmpeg/ffprobe')
    def test_real_media_roundtrip_with_local_worker_fixture(self):
        root = self.prepare()
        self.client.send(root)
        inbox = self.share / 'inbox' / root.name
        running = self.share / 'running' / root.name
        inbox.rename(running)
        out = self.share / 'outbox' / root.name
        out.mkdir()
        subprocess.run(['ffmpeg', '-v', 'error', '-f', 'lavfi', '-i',
            'color=c=blue:s=160x96:r=24', '-frames:v', '81', '-c:v', 'libx264',
            str(out / 'one.mp4')], check=True, capture_output=True, timeout=60)
        (out / 'DONE.json').write_text(json.dumps(dict(job_id=root.name,
            files=['one.mp4'], errors=[])), encoding='utf-8')
        self.assertEqual(self.client.fetch(root), 'fetched')
        self.assertEqual(self.client.status(root), 'fetched')
        audit = json.loads((self.base / 'fetched' / 'PC3_FETCH.json').read_text(encoding='utf-8'))
        self.assertEqual(audit['files'][0]['probe']['streams'][0]['nb_frames'], '81')
        self.assertEqual(digest(out / 'one.mp4'), audit['files'][0]['sha256'])


if __name__ == '__main__':
    unittest.main()
