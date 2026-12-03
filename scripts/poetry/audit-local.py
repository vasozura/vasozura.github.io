"""Re-import and verify byte-identical candidates and source DOCX files."""
import hashlib
import importlib.util
import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("intake", Path(__file__).with_name("import-poezia.py"))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def hashes(folder, pattern):
    return {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in sorted(folder.glob(pattern))}


sources = hashes(Path("D:/Poezia"), "*.docx")
output = root / "public/data/poetry"
before = hashes(output, "*.json")
summary = module.run(Path("D:/Poezia"), output, Path(__file__).with_name("poets-meta.json"), root / "docs/poetry/REVIEW.md", 2026)
assert sources == hashes(Path("D:/Poezia"), "*.docx"), "Source files changed during audit"
assert before == hashes(output, "*.json"), "Candidate output is not idempotent"
poets = json.loads((output / "poets.json").read_text(encoding="utf-8"))
for poet in poets:
    data = json.loads((output / (poet["slug"] + ".json")).read_text(encoding="utf-8"))
    assert len({poem["slug"] for poem in data["poems"]}) == poet["poemCount"]
receipt = {"date": "2026-12-03", "summary": summary, "publishedPoets": 0, "generatedCorpusCommitted": False,
           "sourceSha256": sources, "candidateSha256": before, "sourceUnchanged": True, "idempotent": True}
(root / "docs/poetry/2026-12-03-audit.json").write_text(json.dumps(receipt, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
