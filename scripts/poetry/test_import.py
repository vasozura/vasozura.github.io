import importlib.util
import unittest
import tempfile
import json
from zipfile import ZipFile
from pathlib import Path

spec = importlib.util.spec_from_file_location("poetry_import", Path(__file__).with_name("import-poezia.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class IntakeTests(unittest.TestCase):
    def test_docx_breaks_and_tabs(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.docx"
            with ZipFile(path, "w") as archive:
                archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>ლექსი</w:t></w:r></w:p><w:p><w:r><w:t>ა</w:t><w:br/><w:t>ბ</w:t><w:tab/><w:t>გ</w:t></w:r></w:p></w:body></w:document>')
            poems = module.parse_poems(module.paragraphs(path), path.name)
            self.assertEqual(poems[0]["text"], "ა\nბ\tგ")

    def test_idempotence_filename_years_and_source_untouched(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            source = base / "source"
            source.mkdir()
            file = source / "Author_1800-1900_Poems.docx"
            with ZipFile(file, "w") as archive:
                archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>სათაური</w:t></w:r></w:p><w:p><w:r><w:t>ქართული ტექსტი</w:t></w:r></w:p></w:body></w:document>')
            before = file.read_bytes()
            metadata = base / "meta.json"
            metadata.write_text(json.dumps({"author": {"nameKa": "ავტორი", "nameEn": "Author", "translationStatus": "original"}}), encoding="utf-8")
            output = base / "out"
            module.run(source, output, metadata, base / "review.md", 2026)
            first = {p.name: p.read_bytes() for p in output.glob("*.json")}
            module.run(source, output, metadata, base / "review.md", 2026)
            self.assertEqual(first, {p.name: p.read_bytes() for p in output.glob("*.json")})
            self.assertEqual(json.loads((output / "poets.json").read_text(encoding="utf-8"))[0]["deathYear"], 1900)
            self.assertEqual(before, file.read_bytes())
            metadata.write_text("{}", encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "Stale output"):
                module.run(source, output, metadata, base / "review.md", 2026)
            self.assertEqual(first, {p.name: p.read_bytes() for p in output.glob("*.json")})

    def test_stanzas_exact_unicode_toc_and_dedupe(self):
        rows = [("პოეტი", "Title"), ("სარჩევი", "Heading1"), ("01 ლექსი", ""),
                ("ლექსი", "Heading1"), ("  ქართული, ", ""), ("", ""), ("მეორე\nხაზი", ""),
                ("წყარო: წიგნი", ""), ("ლექსი", "Heading1"), ("  ქართული, ", ""), ("", ""), ("მეორე\nხაზი", "")]
        poems = module.parse_poems(rows, "test.docx")
        self.assertEqual(len(poems), 1)
        self.assertEqual(poems[0]["text"], "  ქართული, \n\nმეორე\nხაზი")
        self.assertEqual(module.parse_poems(rows + [("სხვა", "Heading1"), ("სხვა ტექსტი", "")], "test.docx")[0]["slug"], poems[0]["slug"])

    def test_rights_cutoff_unknown_and_conflict(self):
        m = {"nameKa": "ა", "nameEn": "A", "deathYear": 1955, "translationStatus": "original"}
        p = {"title": "ლექსი"}
        self.assertIsNone(module.rights_reason(m, "file.docx", p, 2026))
        self.assertIsNotNone(module.rights_reason({**m, "deathYear": 1956}, "file.docx", p, 2026))
        self.assertIsNotNone(module.rights_reason({}, "file.docx", p, 2026))
        self.assertIsNotNone(module.rights_reason(m, "Author_1880-1954.docx", p, 2026))

    def test_translation_requires_translator_even_for_ancient(self):
        m = {"nameKa": "ა", "nameEn": "A", "category": "ancient", "translationStatus": "translation"}
        p = {"title": "ლექსი"}
        self.assertIsNotNone(module.rights_reason(m, "file.docx", p, 2026))
        self.assertIsNone(module.rights_reason({**m, "translator": {"name": "B", "deathYear": 1937}}, "file.docx", p, 2026))
        self.assertIsNotNone(module.rights_reason({**m, "translator": {"name": "B", "deathYear": 1970}}, "file.docx", p, 2026))

    def test_source_word_in_verse_is_not_a_source_label(self):
        rows = [("ლექსი", "Heading1"), ("წყაროს ჩხრიალი დაუცხრომელი,", ""),
                ("წყარო: წიგნი", ""), ("ტექსტის წყარო — არქივი", "")]
        poem = module.parse_poems(rows, "test.docx")[0]
        self.assertEqual(poem["text"], "წყაროს ჩხრიალი დაუცხრომელი,")
        self.assertEqual(len(poem["sourceNotes"]), 2)

    def test_owner_ceiling_survives_future_sync_and_inline_translation(self):
        m = {"nameKa": "ა", "nameEn": "A", "deathYear": 1956, "translationStatus": "original"}
        p = {"title": "ლექსი"}
        self.assertIsNotNone(module.rights_reason(m, "file.docx", p, 2030))
        m["deathYear"] = 1900
        self.assertIsNotNone(module.rights_reason(m, "file.docx", {**p, "text": "თარგმნა უცნობმა"}, 2026))
        self.assertIsNotNone(module.rights_reason({**m, "translationStatus": "translation",
            "translator": {"name": "B", "deathYear": 1956}}, "file.docx", p, 2030))
        self.assertIsNotNone(module.rights_reason(m, "file.docx", {"title": "რეალური საარქივო პორტრეტის წყარო"}, 2026))
        self.assertIsNotNone(module.rights_reason(m, "file.docx", {"title": "რეალური ფოტო-წყაროები"}, 2026))
        self.assertIsNone(module.rights_reason(m, "file.docx", {"title": "ავტოპორტრეტი"}, 2026))
        self.assertIsNone(module.rights_reason(m, "file.docx", {"title": "ცხრა წყარო"}, 2026))


if __name__ == "__main__":
    unittest.main()
