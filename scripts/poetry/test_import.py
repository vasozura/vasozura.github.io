import importlib.util
import unittest
import tempfile
import json
import hashlib
from zipfile import ZipFile
from pathlib import Path

spec = importlib.util.spec_from_file_location("poetry_import", Path(__file__).with_name("import-poezia.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class IntakeTests(unittest.TestCase):
    def test_labelled_assessment_is_kept_as_notes_and_translator_credit_stays_gated(self):
        poem = {"title": "ლექსი", "text": "  ქართული, \n\nშეფასება\nჟანრი — ბალადა | 76 BPM\nთარგმნა უცნობმა",
                "sourceNotes": [], "translation": False}
        module.separate_editorial_tail(poem)
        self.assertEqual(poem["text"], "  ქართული, ")
        self.assertIn("76 BPM", poem["sourceNotes"][0])
        self.assertTrue(poem["translation"])
        self.assertIsNotNone(module.rights_reason({"nameKa": "ა", "nameEn": "A", "deathYear": 1900,
                                                  "translationStatus": "original"}, "Author_1.docx", poem, 2026))
        ordinary = {"title": "ლექსი", "text": "ქართული\nშეფასება\nუბრალო სტრიქონი", "sourceNotes": [], "translation": False}
        module.separate_editorial_tail(ordinary)
        self.assertEqual(ordinary["text"], "ქართული\nშეფასება\nუბრალო სტრიქონი")
        continuation = {"title": "ლექსი", "text": "ქართული\nშეფასება\nკიდევ ერთი სტრიქონი\nჟანრი — 76 BPM", "sourceNotes": [], "translation": False}
        module.separate_editorial_tail(continuation)
        self.assertIn("კიდევ ერთი სტრიქონი\nჟანრი", continuation["text"])

    def test_numeric_word_style_is_resolved_by_explicit_heading_name(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.docx"
            with ZipFile(path, "w") as archive:
                archive.writestr("word/styles.xml", '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:style w:styleId="1"><w:name w:val="heading 1"/></w:style></w:styles>')
                archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="1"/></w:pPr><w:r><w:t>სათაური</w:t></w:r></w:p><w:p><w:r><w:t>ქართული ტექსტი</w:t></w:r></w:p></w:body></w:document>')
            self.assertEqual(module.parse_poems(module.paragraphs(path), path.name)[0]["title"], "სათაური")

    def test_owner_permission_is_author_specific_and_does_not_clear_translations(self):
        meta = {"nameKa": "ბერდია ბერიაშვილი", "nameEn": "Berdia Beriashvili",
                "translationStatus": "original", "permission": "owner 2026-12-12"}
        poem = {"title": "ლექსი"}
        file = "Berdia_Beriashvili_63_leqsi.docx"
        self.assertIsNone(module.rights_reason(meta, file, poem, 2026))
        self.assertIsNotNone(module.rights_reason(meta, "Another_Author_1.docx", poem, 2026))
        self.assertIsNotNone(module.rights_reason({**meta, "permission": "yes"}, file, poem, 2026))
        self.assertIsNotNone(module.rights_reason(meta, file, {**poem, "translation": True}, 2026))

    def test_editorial_review_is_bound_to_exact_source_and_keeps_real_verse(self):
        with tempfile.TemporaryDirectory() as directory:
            base = Path(directory)
            source = base / "source"
            source.mkdir()
            filename = "Alias_1.docx"
            title = "ლექსი სურათებით"
            verse = "ქართული ტექსტი"
            body = verse + "\n\nშეფასება\nმთარგმნელი უცნობია"
            with ZipFile(source / filename, "w") as archive:
                archive.writestr("word/document.xml", '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>' + title + '</w:t></w:r></w:p><w:p><w:r><w:t>' + body + '</w:t></w:r></w:p></w:body></w:document>')
            review = {"sourceFile": filename, "title": title, "sha256": hashlib.sha256(body.encode()).hexdigest(),
                      "textEnd": len(verse), "reason": "Reviewed verse before appended notes"}
            meta = {"author": {"sourceKeys": ["alias"], "nameKa": "ავტორი", "nameEn": "Author",
                               "deathYear": 1900, "translationStatus": "original", "reviewedPoems": [review]}}
            metadata = base / "meta.json"
            metadata.write_text(json.dumps(meta), encoding="utf-8")
            summary = module.run(source, base / "out", metadata, base / "review.md", 2026)
            self.assertEqual(summary["eligiblePoems"], 1)
            poem = json.loads((base / "out/author.json").read_text(encoding="utf-8"))["poems"][0]
            self.assertEqual(poem["text"], verse)
            self.assertNotIn("_editorialReviewed", poem)
            self.assertTrue(poem["slug"].endswith(hashlib.sha256(verse.encode()).hexdigest()[:12]))
            review["sha256"] = "changed"
            metadata.write_text(json.dumps(meta), encoding="utf-8")
            summary = module.run(source, base / "changed", metadata, base / "changed-review.md", 2026)
            self.assertEqual(summary["eligiblePoems"], 0)
            self.assertEqual(summary["heldItems"], 1)

            # A reviewed source-credit exclusion must also stop matching changed content.
            meta["author"]["reviewedPoems"] = []
            meta["author"]["excludedEditorial"] = [{**review, "sha256": hashlib.sha256(body.encode()).hexdigest()}]
            metadata.write_text(json.dumps(meta), encoding="utf-8")
            summary = module.run(source, base / "excluded", metadata, base / "excluded-review.md", 2026)
            self.assertEqual(summary["reviewedEditorialExcluded"], 1)
            self.assertEqual(summary["heldItems"], 0)
            meta["author"]["excludedEditorial"][0]["sha256"] = "changed"
            metadata.write_text(json.dumps(meta), encoding="utf-8")
            summary = module.run(source, base / "changed-exclusion", metadata, base / "changed-exclusion-review.md", 2026)
            self.assertEqual(summary["reviewedEditorialExcluded"], 0)
            self.assertEqual(summary["heldItems"], 1)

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
