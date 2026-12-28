"""Meaningful offline recovery, ownership and real ffmpeg integration tests."""
import copy
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch
import sys
import types

sys.path.insert(0, str(Path(__file__).parent))
import film_builder as fb
from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image


class FakeRuntime:
    def __init__(self, root):
        self.app = root / 'wan'
        self.calls = []
        self.fail = None
        self.no_growth = False

    def images(self, job, scene, queue):
        fb.save(queue, {'kind': 'image'})
        return queue

    def base(self, job, scene, queue):
        fb.save(queue, {'kind': 'base'})
        return queue

    def continuation(self, job, prompt, source, queue):
        fb.save(queue, {'kind': 'dynamic', 'source': str(source), 'prompt': prompt})
        return queue

    def upscale(self, job, source, queue):
        fb.save(queue, {'kind': 'upscale', 'source': str(source)})
        return queue

    def run(self, job, queue, output):
        settings = json.loads(queue.read_text(encoding='utf-8'))
        self.calls.append(settings)
        if self.fail == len(self.calls):
            raise RuntimeError('simulated interruption')
        if settings['kind'] == 'image':
            Image.new('RGB', (32, 32)).save(output / 'image.png')
        else:
            duration = 5
            if 'source' in settings:
                duration = float(Path(settings['source']).read_text())
                if settings['kind'] == 'dynamic' and not self.no_growth:
                    duration += 5
            (output / 'video.mp4').write_text(str(duration))


class FilmTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        self.patches = [patch.object(fb, 'ROOT', self.root / 'jobs'), patch.object(fb, 'FILMS', self.root / 'Films')]
        for p in self.patches:
            p.start()
        self.runtime = FakeRuntime(self.root)
        self.payload = dict(name='ტესტი', quality=480, seconds=5,
            base='1. Mountain\n\n2. River', dynamic='1.1 Forward\n\n1.2 Clouds\n\n2.1 Water\n\n2.2 Back')
        self.info = patch.object(fb, 'media_info', side_effect=lambda p: dict(duration=float(Path(p).read_text()), width=832, height=480))
        self.info.start()

    def tearDown(self):
        self.info.stop()
        for p in self.patches:
            p.stop()
        self.tmp.cleanup()

    def run_worker(self, job, action):
        job['action'] = action
        fb.persist(job)
        with patch.object(fb, 'Runtime', return_value=self.runtime):
            fb.worker(job['id'])
        return fb.load(job['id'])

    def test_parser_rejects_orphans_and_duplicates(self):
        for change in ({'base': '2. Lost'}, {'dynamic': '1.1 A\n1.1 B'}, {'dynamic': '3.1 A'}, {'name': '../escape'}, {'name': 'CON'}, {'seconds': float('nan')}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                fb.create(self.payload | change)
        self.assertEqual(fb.numbered('1. First line\nsecond line\n\n2. Next')[1], 'First line\nsecond line')

    def test_pause_finishes_one_clip_releases_worker_and_resumes_exact_step(self):
        job = self.run_worker(fb.create(self.payload), 'bases')
        original = self.runtime.run
        def pause_after_clip(*args):
            result = original(*args)
            fb.queue_op(job, 'pause')
            return result
        with patch.object(self.runtime, 'run', side_effect=pause_after_clip):
            job = self.run_worker(job, 'chain')
        self.assertEqual(job['state'], 'paused')
        self.assertEqual(len(job['scenes'][0]['steps']), 1)
        with fb.idle_job(job['id']):
            pass  # Pause releases the OS lock instead of holding it forever.
        job['updated_at'] = 1
        fb.save(fb.job_dir(job['id']) / 'job.json', job)
        self.assertEqual(fb.status(job['id'])['state'], 'paused')
        scene = job['scenes'][0]
        first = scene['steps'][0]['path']
        fb.change(job['id'], 1, {'dynamic': [scene['dynamic'][0], 'Edited future prompt']}, False)
        with patch.object(fb, 'launch', side_effect=lambda j, a: j) as launch:
            app = FastAPI(); app.include_router(fb.router())
            r = TestClient(app).post(f'/film-builder/jobs/{job["id"]}/queue', json={'op': 'resume'})
            self.assertEqual(r.status_code, 200)
            launch.assert_called_once()
        before = len(self.runtime.calls)
        job = self.run_worker(fb.load(job['id']), 'chain')
        self.assertEqual(job['state'], 'ready')
        self.assertEqual(len(self.runtime.calls) - before, 3)
        self.assertEqual(job['scenes'][0]['steps'][0]['path'], first)
        self.assertIn('Edited future prompt', self.runtime.calls[before]['prompt'])

    def test_partial_regeneration_preserves_prefix_and_other_scene(self):
        job = self.run_worker(fb.create(self.payload), 'pilot')
        first = job['scenes'][0]['steps'][0]['path']
        second = copy.deepcopy(job['scenes'][1])
        old = job['scenes'][0]['steps'][1]['path']
        job = fb.change(job['id'], 1, {'regenerate_step': 2}, False)
        self.assertEqual(len(job['scenes'][0]['steps']), 1)
        self.assertTrue(fb.artifact(job, old).is_file())
        with self.assertRaises(ValueError):
            fb.change(job['id'], 1, {'dynamic': ['Change a completed prompt', 'Next']}, False)
        before = len(self.runtime.calls)
        job = self.run_worker(fb.load(job['id']), 'chain')
        self.assertEqual(len(self.runtime.calls) - before, 1)
        self.assertEqual(job['scenes'][0]['steps'][0]['path'], first)
        self.assertEqual(job['scenes'][1], second)
        self.assertNotEqual(job['scenes'][0]['steps'][1]['path'], old)

    def test_gallery_pagination_and_progress_500_scenes(self):
        job = fb.create(self.payload)
        root = fb.job_dir(job['id'])
        (root / 'preview.mp4').write_text('5')
        job['action'] = 'chain'
        job['start_mode'] = 'direct'
        job['scenes'] = [dict(number=n, prompt='Scene', dynamic=['Next'] * 10,
                             image='', base='preview.mp4', final='',
                             steps=[dict(path='preview.mp4', seconds=12, completed_at=i) for i in range(10)])
                         for n in range(1, 501)]
        fb.persist(job)
        app = FastAPI(); app.include_router(fb.router()); client = TestClient(app)
        page = client.get(f'/film-builder/jobs/{job["id"]}/gallery?offset=12').json()
        self.assertEqual(page['total'], 5500)
        self.assertEqual(len(page['items']), 12)
        self.assertEqual([e['completed_at'] for e in page['items']],
                         sorted((e['completed_at'] for e in page['items']), reverse=True))
        filtered = fb.gallery(job, scene=7)
        self.assertEqual(filtered['total'], 11)
        self.assertTrue(all(e['scene'] == 7 for e in filtered['items']))
        self.assertEqual(client.get(f'/film-builder/jobs/{job["id"]}/gallery?limit=5000').status_code, 400)
        summary = fb.progress_summary(job)
        self.assertEqual((summary['done'], summary['total'], summary['percent']), (5500, 5500, 100))
        job['scenes'][0]['steps'].pop()
        self.assertEqual(fb.progress_summary(job)['eta_seconds'], 12)

    def test_chain_recovery_uses_exact_predecessor_and_preserves_other_outputs(self):
        unrelated = self.runtime.app / 'outputs' / 'owner.mp4'
        unrelated.parent.mkdir(parents=True)
        unrelated.write_text('OWNER')
        job = self.run_worker(fb.create(self.payload), 'images')
        self.assertEqual(job['state'], 'review_images')
        job = self.run_worker(job, 'bases')
        self.assertEqual(job['state'], 'review_bases')
        self.runtime.fail = len(self.runtime.calls) + 2
        job = self.run_worker(job, 'chain')
        self.assertEqual(job['state'], 'error')
        self.assertEqual(len(job['scenes'][0]['steps']), 1)
        self.runtime.fail = None
        calls = len(self.runtime.calls)
        job = self.run_worker(job, 'chain')
        self.assertEqual(job['state'], 'ready')
        self.assertEqual(len(self.runtime.calls) - calls, 3)
        self.assertEqual([s['steps'][-1]['duration'] for s in job['scenes']], [15, 15])
        self.assertEqual(unrelated.read_text(), 'OWNER')
        self.assertTrue(list(fb.job_dir(job['id']).glob('basevideo*')))
        self.assertEqual(len(list(fb.FILMS.rglob('*.mp4'))), 2)
        before = len(self.runtime.calls)
        self.run_worker(job, 'chain')
        self.assertEqual(len(self.runtime.calls), before)
        for entry in job['scenes']:
            self.assertTrue(fb.artifact(job, entry['final']).exists())
            self.assertTrue(fb.artifact(job, entry['base']).exists())

    def test_no_growth_retains_media_and_does_not_finalize(self):
        job = self.run_worker(fb.create(self.payload), 'images')
        job = self.run_worker(job, 'bases')
        self.runtime.no_growth = True
        job = self.run_worker(job, 'chain')
        self.assertEqual(job['state'], 'error')
        self.assertIn('did not grow', job['error'])
        self.assertFalse(job['scenes'][0]['final'])
        self.assertTrue(list(fb.job_dir(job['id']).glob('work/dynamic_*/output/*.mp4')))

    def test_regenerate_creates_new_revision_and_rebuilds_once(self):
        job = self.run_worker(fb.create(self.payload), 'pilot')
        previous = fb.artifact(job, job['scenes'][0]['final']).read_bytes()
        job = fb.edit(job, {'scene': 1, 'regenerate': True})
        self.assertTrue(list((fb.job_dir(job['id']) / 'final').glob('old_*')))
        job = self.run_worker(job, 'bases')
        job = self.run_worker(job, 'chain')
        self.assertEqual(job['state'], 'ready')
        self.assertEqual(fb.artifact(job, job['scenes'][0]['final']).read_bytes(), previous)
        self.assertEqual(len(list(fb.FILMS.rglob('*.mp4'))), 3)

    def test_lock_rejects_concurrent_worker_or_edit(self):
        job = fb.create(self.payload)
        with fb.idle_job(job['id']):
            with self.assertRaises(OSError):
                with fb.idle_job(job['id']):
                    self.fail('lock was not held')

    def test_api_upload_shared_image_and_reject_traversal(self):
        app = FastAPI()
        app.include_router(fb.router())
        client = TestClient(app)
        response = client.post('/film-builder/jobs', json=self.payload)
        self.assertEqual(response.status_code, 200)
        job = response.json()
        image = self.root / 'ref.png'
        Image.new('RGB', (32, 32)).save(image)
        response = client.post(f'/film-builder/jobs/{job["id"]}/upload', data={'kind': 'reference', 'scene': '0'}, files={'file': ('ref.png', image.read_bytes(), 'image/png')})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len({s['reference'] for s in response.json()['scenes']}), 1)
        with self.assertRaises(ValueError):
            fb.artifact(job, '../escape')
        with fb.idle_job(job['id']):
            response = client.post(f'/film-builder/jobs/{job["id"]}/edit', json={'scene': 1, 'regenerate': True})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()['control']['pending'], [1])
            self.assertTrue(fb.read_control(job)['overrides']['1']['regenerate'])

    def test_direct_mode_uses_references_and_preserves_existing_image(self):
        runtime = fb.Runtime.__new__(fb.Runtime)
        runtime.app = self.runtime.app
        job = fb.create(self.payload | {'start_mode': 'direct'})
        image = fb.job_dir(job['id']) / 'reference.png'
        Image.new('RGB', (32, 32)).save(image)
        scene = job['scenes'][0]
        scene.update(reference='reference.png', image='reference.png')
        from unittest.mock import Mock
        build = Mock(return_value=self.root / 'q.zip')
        queue_module = types.SimpleNamespace(build_wan_queue=build)
        with patch.dict(sys.modules, {'generator': types.ModuleType('generator'), 'generator.wan_queue': queue_module}):
            runtime.base(job, scene, self.root / 'q.json')
            item = build.call_args.args[0][0]
            self.assertEqual(item['ref_images'], [str(image)])
            self.assertNotIn('start_image_file', item)
            fb.set_mode(job, 'generate')
            runtime.base(job, scene, self.root / 'q.json')
            self.assertEqual(build.call_args.args[0][0]['start_image_file'], str(image))
        self.assertEqual(scene['image'], 'reference.png')
        self.assertTrue(image.exists())

    def test_save_retries_windows_sharing_failures_and_preserves_previous_on_exhaustion(self):
        target = self.root / 'atomic.json'
        fb.save(target, {'old': True})
        denied = PermissionError('Access denied')
        denied.winerror = 5
        real_replace = os.replace
        with patch.object(fb.os, 'replace') as replace, patch.object(fb.time, 'sleep'):
            count = 0
            def flaky(src, dst):
                nonlocal count
                count += 1
                if count < 3:
                    raise denied
                return real_replace(src, dst)
            replace.side_effect = flaky
            fb.save(target, {'new': True})
            self.assertEqual(replace.call_count, 3)
        before = target.read_bytes()
        with patch.object(fb.os, 'replace', side_effect=denied) as replace, patch.object(fb.time, 'sleep'):
            with self.assertRaises(PermissionError):
                fb.save(target, {'lost': True})
            self.assertEqual(replace.call_count, 40)
        self.assertEqual(target.read_bytes(), before)
        self.assertEqual(list(self.root.glob('atomic.json.*.tmp')), [])
        with patch.object(fb.os, 'replace', side_effect=PermissionError('non-Windows failure')) as replace:
            with self.assertRaises(PermissionError):
                fb.save(target, {})
            self.assertEqual(replace.call_count, 1)

    def test_dead_worker_status_recovers_without_writing_or_mislabeling_live_worker(self):
        job = fb.create(self.payload)
        job['state'] = 'waiting_gpu'
        fb.persist(job)
        with patch.object(fb.time, 'time', return_value=job['updated_at'] + 60):
            with fb.idle_job(job['id']):
                self.assertEqual(fb.status(job['id'])['state'], 'waiting_gpu')
            with patch.object(fb, 'persist', side_effect=PermissionError('still denied')):
                self.assertEqual(fb.status(job['id'])['state'], 'error')
            self.assertEqual(fb.load(job['id'])['state'], 'waiting_gpu')
        self.assertEqual(fb.status(job['id'])['state'], 'waiting_gpu')

    def test_mode_endpoint_rejects_changes_after_base_generation(self):
        app = FastAPI()
        app.include_router(fb.router())
        client = TestClient(app)
        job = fb.create(self.payload)
        path = f'/film-builder/jobs/{job["id"]}/mode'
        self.assertEqual(client.post(path, json={'start_mode': 'direct'}).status_code, 200)
        self.assertEqual(fb.load(job['id'])['start_mode'], 'direct')
        self.assertEqual(client.post(path, json={'start_mode': 'invalid'}).status_code, 409)
        with fb.idle_job(job['id']):
            self.assertEqual(client.post(path, json={'start_mode': 'generate'}).status_code, 409)
        job = fb.load(job['id'])
        job['scenes'][0]['base'] = 'existing.mp4'
        fb.persist(job)
        self.assertEqual(client.post(path, json={'start_mode': 'generate'}).status_code, 409)

    def test_reference_upload_generates_all_scenes_and_manual_image_overrides(self):
        app = FastAPI()
        app.include_router(fb.router())
        client = TestClient(app)
        job = fb.create(self.payload)
        image = self.root / 'ref.png'
        Image.new('RGB', (32, 32)).save(image)
        def upload(kind, n):
            response = client.post(f'/film-builder/jobs/{job["id"]}/upload',
                data={'kind': kind, 'scene': str(n)},
                files={'file': ('ref.png', image.read_bytes(), 'image/png')})
            self.assertEqual(response.status_code, 200, response.text)
            return response.json()
        job = upload('reference', 0)
        self.assertTrue(all(not scene['image'] for scene in job['scenes']))
        job = self.run_worker(job, 'images')
        self.assertEqual(len(self.runtime.calls), 2)
        self.assertNotEqual(job['scenes'][0]['image'], job['scenes'][1]['image'])
        old = job['scenes'][1]['image']
        job = upload('image', 1)
        manual = job['scenes'][0]['image']
        job = upload('reference', 2)
        self.assertNotEqual(job['scenes'][0]['reference'], job['scenes'][1]['reference'])
        self.assertEqual(job['scenes'][0]['image'], manual)
        self.assertFalse(job['scenes'][1]['image'])
        self.assertTrue(fb.artifact(job, old).exists())
        before = len(self.runtime.calls)
        job = self.run_worker(job, 'images')
        self.assertEqual(len(self.runtime.calls) - before, 1)
        self.assertEqual(job['scenes'][0]['image'], manual)

    def test_arbitrary_numbers_large_projects_and_combined_prompt_preserved(self):
        job = fb.create(self.payload | {'base': '499. Mountain', 'dynamic': '499.06. Clouds'})
        self.assertEqual(job['order'], [499])
        self.assertEqual(fb.combined_prompt(job['scenes'][0], 0), 'Mountain. Clouds')
        job = fb.create(self.payload | {
            'base': '\n'.join(f'{n}. Scene' for n in range(1, 502)),
            'dynamic': '\n'.join(f'{n}.06. Move' for n in range(1, 502))})
        self.assertEqual(len(job['scenes']), 501)

    def test_pending_launch_prevents_second_click(self):
        job = fb.create(self.payload)
        with patch.object(fb.subprocess, 'Popen') as spawn:
            fb.launch(job, 'images')
            with self.assertRaises(ValueError):
                fb.launch(job, 'images')
            self.assertEqual(spawn.call_count, 1)

    def test_runtime_exact_settings_and_upscale(self):
        job = fb.create(self.payload)
        runtime = fb.Runtime.__new__(fb.Runtime)
        runtime.app = self.runtime.app
        defaults = runtime.app / 'defaults' / (fb.MODEL + '.json')
        fb.save(defaults, {'model': {'architecture': 'vace_14B'}, 'num_inference_steps': 10})
        original = defaults.read_bytes()
        queue = self.root / 'queue.json'
        runtime.continuation(job, 'Continue', Path('exact_previous.mp4'), queue)
        settings = json.loads(queue.read_text())
        self.assertEqual(settings['image_prompt_type'], 'V')
        self.assertEqual(settings['video_source'], 'exact_previous.mp4')
        self.assertEqual(settings['keep_frames_video_source'], '')
        self.assertEqual(settings['video_length'], 81)
        self.assertEqual(settings['model_type'], fb.MODEL)
        self.assertEqual(defaults.read_bytes(), original)
        runtime.upscale(job, Path('merged.mp4'), queue)
        self.assertEqual(json.loads(queue.read_text())['spatial_upsampling'], 'flashvsr*2')

    def test_installer_is_idempotent_and_registers_before_server_start(self):
        import install
        target = self.root / 'Program'
        target.mkdir()
        (target / 'main.py').write_text('app = object()\nif __name__ == "__main__":\n    print("serve")\n')
        (target / 'ui.html').write_text('<div>\n<div id="slideVideoBlock"></div>\n</div>\n\n<script>hi()</script>')
        with patch.object(install.time, 'strftime', return_value='first'):
            install.install(target)
        first = {name: (target / name).read_bytes() for name in ('main.py', 'ui.html')}
        with patch.object(install.time, 'strftime', return_value='second'):
            install.install(target)
        for name, content in first.items():
            self.assertEqual((target / name).read_bytes(), content)
        source = (target / 'main.py').read_text()
        self.assertLess(source.index('app.include_router'), source.index('if __name__'))

    def test_gpu_busy_retries_without_launching_parallel_cli(self):
        runtime = fb.Runtime.__new__(fb.Runtime)
        from unittest.mock import Mock
        runtime.cfg = Mock()
        runtime.cli = Mock()
        runtime.cli.start.side_effect = [RuntimeError('GPU is busy (100%)'), {'run_id': 'ok', 'done': True, 'state': 'ok'}]
        job = fb.create(self.payload)
        with patch.object(fb.time, 'sleep'):
            runtime.run(job, self.root / 'q.json', self.root / 'out')
        self.assertEqual(runtime.cli.start.call_count, 2)
        self.assertEqual(fb.load(job['id'])['state'], 'running')

    @unittest.skipUnless(shutil.which('ffmpeg') and shutil.which('ffprobe'), 'ffmpeg required')
    def test_real_trim_merge_duration_order_and_repeated_merge(self):
        self.info.stop()
        job = fb.create(self.payload)
        final = fb.job_dir(job['id']) / 'final'
        final.mkdir()
        for scene, color in zip(job['scenes'], ('red', 'blue')):
            path = final / f'{scene["number"]}.mp4'
            subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-n', '-f', 'lavfi', '-i', f'color={color}:s=64x48:r=16:d=2', '-c:v', 'libx264', str(path)], check=True, creationflags=fb.FLAGS)
            scene['final'] = path.relative_to(fb.job_dir(job['id'])).as_posix()
        fb.persist(job)
        job = fb.edit(job, {'scene': 1, 'trim': [0.5, 1.5]})
        self.assertAlmostEqual(fb.media_info(fb.artifact(job, job['scenes'][0]['final']))['duration'], 1, delta=.15)
        job = fb.merge(job, [2, 1])
        self.assertAlmostEqual(fb.media_info(fb.artifact(job, job['merged']))['duration'], 3, delta=.2)
        with self.assertRaises(ValueError):
            fb.merge(job, [1, 1])
        old = job['merged']
        job = fb.merge(job, [1, 2])
        self.assertNotEqual(old, job['merged'])
        self.assertTrue(fb.artifact(job, old).exists())


if __name__ == '__main__':
    unittest.main()
