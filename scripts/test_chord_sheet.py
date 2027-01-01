import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("chord_sheet", Path(__file__).with_name("chord-sheet.py"))
sheet = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sheet)


class ChordSheetTests(unittest.TestCase):
    def test_all_voicings_contain_exact_chord_pitch_classes(self):
        intervals = {"": {0, 4, 7}, "m": {0, 3, 7}, "7": {0, 4, 7, 10},
                     "m7": {0, 3, 7, 10}, "maj7": {0, 4, 7, 11},
                     "dim7": {0, 3, 6, 9}, "aug": {0, 4, 8},
                     "sus2": {0, 2, 7}, "sus4": {0, 5, 7}}
        tuning = [4, 9, 2, 7, 11, 4]
        for root, pitch in [("C", 0), ("Db", 1), ("D", 2), ("Eb", 3), ("E", 4),
                            ("F", 5), ("F#", 6), ("G", 7), ("Ab", 8), ("A", 9), ("Bb", 10), ("B", 11)]:
            for quality, tones in intervals.items():
                frets = sheet.chord_shape(root + quality)
                actual = [(open_pitch + fret - pitch) % 12
                          for open_pitch, fret in zip(tuning, frets) if fret is not None]
                self.assertEqual(set(actual), tones, root + quality)
                self.assertEqual(actual[0], 0, root + quality)
                positive = [f for f in frets if f is not None and f > 0]
                self.assertLessEqual(max(positive) - min(positive), 4)

    def test_georgian_word_anchors_and_plain_lines(self):
        rows, symbols = sheet.parse_text("Am    F\nმზეა  აქ\n\nუბრალო ტექსტი\n")
        self.assertEqual(rows[0], [("Am", "მზეა"), ("F", "აქ")])
        self.assertEqual(rows[-1], [("", "უბრალო"), ("", "ტექსტი")])
        self.assertEqual(symbols, ["Am", "F"])

    def test_rejects_ambiguous_anchor_and_unsupported_harmony(self):
        with self.assertRaisesRegex(ValueError, "boundaries"):
            sheet.parse_text("  Am\nმზეა აქ")
        with self.assertRaisesRegex(ValueError, "Unsupported"):
            sheet.parse_text("C/E\nტექსტი")
        with self.assertRaisesRegex(ValueError, "followed"):
            sheet.parse_text("Am")

    def test_stradella_does_not_substitute_major_for_major_seventh(self):
        self.assertEqual(sheet.stradella("Dbm"), "Db bass + m")
        self.assertEqual(sheet.stradella("Bdim7"), "B bass + dim")
        self.assertIn("No single", sheet.stradella("Cmaj7"))

    def test_a4_georgian_multipage_pdf(self):
        import pymupdf
        text = ("Am    F\nმზეა  აქ\n\n" * 55)
        document = pymupdf.open(stream=sheet.render(text, "სასწავლო მაგალითი", Path("C:/Windows/Fonts/sylfaen.ttf")), filetype="pdf")
        self.assertGreater(len(document), 1)
        self.assertEqual("".join(p.get_text() for p in document).count("მზეა"), 55)
        for page in document:
            self.assertAlmostEqual(page.rect.width, 595.28, delta=1)
            self.assertIn("Music: Zura Alexandria · zuraalexandria.com", page.get_text())
            for word in page.get_text("words"):
                self.assertGreaterEqual(word[0], 0)
                self.assertLessEqual(word[2], page.rect.width)
                self.assertLessEqual(word[3], page.rect.height)


if __name__ == "__main__":
    unittest.main()
