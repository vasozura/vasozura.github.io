import importlib.util
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("samples", Path(__file__).with_name("prepare-clip-samples.py"))
samples = importlib.util.module_from_spec(spec)
spec.loader.exec_module(samples)


class SelectionTests(unittest.TestCase):
    def test_order_filters_and_content_duplicates(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for name, data in [("a", b"one"), ("b", b"one"), ("c", b"two")]:
                (root / name).write_bytes(data)
            def row(rank, file, **extra):
                return {"rank": str(rank), "id": file, "file": file, "people": "none", "mode": "custom", "duplicate_of": "", **extra}
            rows = [row(8, "c"), row(2, "a", mode="kids"), row(3, "a", people="two"),
                    row(4, "a", duplicate_of="old"), row(5, "a"), row(6, "b")]
            self.assertEqual([item[0]["id"] for item in samples.select(rows, root, 2)], ["a", "c"])

    def test_traversal_and_missing_do_not_silently_change_selection(self):
        with tempfile.TemporaryDirectory() as directory:
            for file in ["../elsewhere.mp4", "missing.mp4"]:
                with self.assertRaises(ValueError):
                    samples.select([{"rank": "1", "id": "a", "file": file, "people": "one", "mode": "custom", "duplicate_of": ""}], Path(directory), 1)

    def test_explicit_missing_exclusions(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "present").write_bytes(b"clip")
            rows = [{"rank": str(rank), "id": name, "file": name, "people": "one", "mode": "custom", "duplicate_of": ""}
                    for rank, name in [(1, "missing"), (2, "present")]]
            missing = []
            self.assertEqual(samples.select(rows, root, 1, missing)[0][0]["rank"], "2")
            self.assertEqual(missing, [{"rank": 1, "id": "missing", "reason": "missing source"}])

    def test_resume_refuses_changed_source_without_writes(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            digest = "a" * 64
            folder = root / ("clip_" + digest[:24])
            folder.mkdir()
            receipt = folder / "receipt.json"
            original = '{"sourceSha256":"different","recipe":"old"}'
            receipt.write_text(original, encoding="utf-8")
            with self.assertRaises(ValueError):
                samples.prepare({}, Path("not-opened"), digest, root, "not-run", "not-run")
            self.assertEqual(receipt.read_text(encoding="utf-8"), original)


if __name__ == "__main__":
    unittest.main()
