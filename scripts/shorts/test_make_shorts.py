"""Safety regressions for selection and metadata, without video rendering."""
import json
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import make_shorts as shorts


class SelectionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.library = Path(self.temp.name)
        for name in ('outputs/final', 'outputs/clips', 'outputs/jobs',
                     '_agent/catalog', '_agent/kids'):
            (self.library / name).mkdir(parents=True)
        (self.library / '_agent/kids/kids_plan.md').write_text(
            '| 1 | აბა ჩქარა! | გიორგი ქუჩიშვილი |', encoding='utf-8')
        shorts.save(self.library / '_agent/catalog/songs.json', {'songs': [
            {'title': 'აბა ჩქარა!', 'poet': 'გიორგი ქუჩიშვილი'},
            {'title': 'საფიცარი', 'poet': 'ბერდია ბერიაშვილი'},
            {'title': 'რა მოგდის, ქალავ?', 'poet': ''},
        ]})

    def final(self, name, title='ბერდია ბერიაშვილი - საფიცარი'):
        path = self.library / 'outputs/final' / (name + '.mp4')
        path.write_bytes(b'video')
        shorts.save(self.library / 'outputs/jobs' / (shorts.clip_id(path) + '.json'),
                    {'title': title})
        return path

    def test_best_variant_and_test_exclusion(self):
        self.final('abc')
        self.final('abc_mix')
        best = self.final('abc_mix_FHD')
        self.final('abc_slides')
        self.final('abc_hd_test')
        self.assertEqual(shorts.discover(self.library), [best])

    def test_kids_with_author_embedded_are_excluded(self):
        source = self.final('kids', 'აბა ჩქარა! გიორგი ქუჩიშვილი')
        self.assertIn('skip', shorts.metadata(self.library, source))

    def test_author_prefix_and_punctuation_normalize(self):
        source = self.final('abc')
        meta = shorts.metadata(self.library, source)
        self.assertEqual((meta['title'], meta['poet']), ('საფიცარი', 'ბერდია ბერიაშვილი'))
        self.assertEqual(shorts.normal('სიგიჟემდის_მიყვარდი, მაშინ'),
                         shorts.normal('სიგიჟემდის მიყვარდი მაშინ'))

    def test_empty_catalog_author_does_not_lose_explicit_job_author(self):
        source = self.final('abc', '001_ ბერდია ბერიაშვილი - რა მოგდის, ქალავ?')
        meta = shorts.metadata(self.library, source)
        self.assertEqual((meta['title'], meta['poet']),
                         ('რა მოგდის, ქალავ?', 'ბერდია ბერიაშვილი'))

    def test_distinct_ids_same_song_plan_once(self):
        self.final('aaa')
        self.final('bbb_FHD')
        output = self.library / 'out'
        with patch.object(sys, 'argv', ['make_shorts', '--library', str(self.library),
                                       '--output', str(output), '--plan']), \
                patch.object(shorts, 'run', side_effect=lambda args: str(args[5]).encode()):
            shorts.main()
        index = shorts.read(output / 'index.json')
        self.assertEqual(index['aaa']['status'], 'skipped-duplicate-song')
        self.assertEqual(index['bbb']['status'], 'planned')
        self.assertFalse((output / 'bbb').exists())

    def test_existing_unmanaged_output_never_modified(self):
        self.final('abc')
        output = self.library / 'out'
        folder = output / 'abc'
        folder.mkdir(parents=True)
        (folder / 'short1.mp4').write_bytes(b'owner-file')
        with patch.object(sys, 'argv', ['make_shorts', '--library', str(self.library),
                                       '--output', str(output), '--plan']), \
                patch.object(shorts, 'run', return_value=b'sha'):
            shorts.main()
        self.assertEqual((folder / 'short1.mp4').read_bytes(), b'owner-file')
        self.assertFalse((folder / 'work.json').exists())

    def test_missing_identity_is_error_instead_of_hash_title(self):
        path = self.library / 'outputs/final/deadbeef.mp4'
        path.write_bytes(b'video')
        with self.assertRaisesRegex(ValueError, 'Missing song title'):
            shorts.metadata(self.library, path)

    def test_recovered_identity_requires_matching_video_hash(self):
        path = self.library / 'outputs/final/deadbeef.mp4'
        path.write_bytes(b'video')
        record = {'title': 'Recovered song', 'poet': 'Known author',
                  'source_sha256': hashlib.sha256(b'video').hexdigest()}
        shorts.save(self.library / '_agent/shorts/song_metadata.json', {'deadbeef': record})
        self.assertEqual(shorts.metadata(self.library, path)['title'], 'Recovered song')
        path.write_bytes(b'replaced-video')
        with self.assertRaisesRegex(ValueError, 'hash differs'):
            shorts.metadata(self.library, path)


if __name__ == '__main__':
    unittest.main()
