"""Read-only DOCX intake. No network, database, git or publication side effects."""
import argparse
import datetime
import hashlib
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path
from zipfile import ZipFile, BadZipFile

NS = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
W = "{" + NS["w"] + "}"
ROOT = Path(__file__).resolve().parents[2]
META_LINE = re.compile(r"^(?:(?:ფაილი|წყარო(?:ები|ს სათაური)?|ტექსტის წყარო|შენიშვნა|თარგმანი|მთარგმნელი)\s*[:—–·-]|https?://|©)", re.I)
TRANSLATION = re.compile(r"თარგმ|მთარგმნ|translat", re.I)
MAX_DEATH_YEAR = 1955  # Owner's explicit publication ceiling, including future daily runs.
OWNER_PERMISSIONS = {"berdia-beriashvili": "owner 2026-12-12"}


def normalize(text):
    return "".join(c for c in unicodedata.normalize("NFC", text).casefold() if c.isalnum())


def slug(text):
    result = re.sub(r"[^\w]+", "-", unicodedata.normalize("NFC", text).lower(), flags=re.U).strip("-_")
    return result[:80] or "untitled"


def author_key(filename):
    return re.split(r"_(?:\d|Complete|Georgian|Poem|Full|Verified|Tamariani|Galoba|Kurtkheva|X_Century)", Path(filename).stem)[0].lower().replace("_", "-")


def paragraphs(path):
    with ZipFile(path) as archive:
        root = ET.fromstring(archive.read("word/document.xml"))
        styles = {}
        if "word/styles.xml" in archive.namelist():
            for style in ET.fromstring(archive.read("word/styles.xml")).findall("w:style", NS):
                name = style.find("w:name", NS)
                if name is not None and re.fullmatch(r"Heading[ _]?1|PoemTitle", name.get(W + "val", ""), re.I):
                    styles[style.get(W + "styleId")] = "Heading1"
    body = root.find("w:body", NS)
    if body is None:
        raise ValueError("Missing DOCX body")
    if body.findall("w:tbl", NS):
        raise ValueError("Tables require manual layout review")
    result = []
    for paragraph in body.findall("w:p", NS):
        if paragraph.findall(".//w:del", NS) or paragraph.findall(".//w:ins", NS):
            raise ValueError("Unresolved tracked changes")
        text = "".join((node.text or "") if node.tag == W + "t" else "\n" if node.tag in (W + "br", W + "cr") else "\t" if node.tag == W + "tab" else "" for node in paragraph.iter())
        style = paragraph.find("w:pPr/w:pStyle", NS)
        style_id = style.get(W + "val", "") if style is not None else ""
        result.append((text, styles.get(style_id, style_id)))
    return result


def parse_poems(rows, source):
    """Only explicit poem headings are trusted; TOC and source notes never become verse."""
    poems, title, lines, notes = [], None, [], []

    def close():
        if title and any(line.strip() for line in lines):
            # Keep internal whitespace, punctuation, Unicode and empty stanza paragraphs exactly.
            while lines and not lines[-1]:
                lines.pop()
            text = "\n".join(lines)
            digest = hashlib.sha256(text.encode("utf-8")).hexdigest()[:12]
            poems.append({"slug": slug(title) + "-" + digest, "title": title,
                          "text": text, "sourceFile": source, "sourceNotes": list(notes),
                          "translation": bool(TRANSLATION.search(" ".join(notes)))})

    for text, style in rows:
        if re.fullmatch(r"Heading[ _]?1|PoemTitle", style, re.I):
            close()
            title = text if text.strip() not in ("სარჩევი", "შინაარსი", "წყაროები") else None
            lines, notes = [], []
        elif title is not None:
            if META_LINE.search(text.strip()) or re.search(r"source|meta|note|toc", style, re.I):
                notes.append(text)
            else:
                lines.append(text)
    close()
    seen, unique = set(), []
    for poem in poems:
        identity = normalize(poem["text"])
        if identity not in seen:
            seen.add(identity)
            unique.append(poem)
    return unique


def rights_reason(meta, filename, poem, year):
    dates = re.search(r"(?<!\d)(\d{4})[-–](\d{4})(?!\d)", filename)
    death = int(dates[2]) if dates else meta.get("deathYear")
    if dates and meta.get("deathYear") is not None and death != meta["deathYear"]:
        return "Conflicting death years"
    exempt = meta.get("category") in ("folk", "anonymous", "ancient")
    permission = OWNER_PERMISSIONS.get(author_key(filename))
    approved = permission is not None and meta.get("permission") == permission
    if not exempt and not approved and (not isinstance(death, int) or death > min(year - 71, MAX_DEATH_YEAR)):
        return "Unknown death year or outside requested year-71 cutoff"
    if not meta.get("nameKa") or not meta.get("nameEn"):
        return "Names and identity need review"
    if meta.get("translationStatus") not in ("original", "translation"):
        return "Original/translation status unverified"
    if not poem.get("_editorialReviewed") and re.search(r"პორტრეტ.*წყარო|რეალური.*(?:ფოტო|პორტრეტ)|ფოტო-წყარო|ბიოგრაფიული წყარო|ტექსტის წყარო|ქართული ლირიკა.*სრული ლექსი|^ლექსი სურათებით$", poem["title"], re.I):
        return "Heading appears to be editorial/source material; manual review required"
    translated = (meta.get("translationStatus") == "translation" or poem.get("translation")
                  or bool(TRANSLATION.search(filename))
                  or bool(re.search(r"თარგმნა|მთარგმნელი|ქართული თარგმანი", poem.get("text", ""), re.I)))
    if translated:
        translator = meta.get("translatorsByPoem", {}).get(poem["title"], meta.get("translator", {}))
        if not translator.get("name") or not isinstance(translator.get("deathYear"), int) or translator["deathYear"] > min(year - 71, MAX_DEATH_YEAR):
            return "Translation needs identified translator and eligible death year"
    return None


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    value = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
    if not path.exists() or path.read_text(encoding="utf-8") != value:
        path.write_text(value, encoding="utf-8")


def separate_editorial_tail(poem):
    """Retain labelled musical assessments as notes, never as the poem's verse."""
    marker = re.search(r"(?:^|\n)შეფასება\n", poem["text"])
    first_line = poem["text"][marker.end():].lstrip("\n").split("\n", 1)[0] if marker else ""
    if marker and re.search(r"\bBPM\b|ჟანრი|სასიმღერო|ჰუკი|მუსიკალური მიმართულება|^კლასი\s*[—:–-]", first_line, re.I):
        tail = poem["text"][marker.start():].strip("\n")
        poem["text"] = poem["text"][:marker.start()].rstrip("\n")
        poem["sourceNotes"].append(tail)
        # A translator credit in an assessment must still trigger the rights gate.
        poem["translation"] = poem["translation"] or bool(re.search(r"თარგმნა|ქართული თარგმანი", tail))
        poem["slug"] = slug(poem["title"]) + "-" + hashlib.sha256(poem["text"].encode("utf-8")).hexdigest()[:12]


def run(source, output, metadata, review, year):
    if not source.is_dir():
        raise ValueError(f"Source directory absent: {source}")
    metas = json.loads(metadata.read_text(encoding="utf-8"))
    aliases = {}
    for canonical, meta in metas.items():
        for alias in meta.get("sourceKeys", []):
            if alias in metas or alias in aliases:
                raise ValueError("Ambiguous source author alias: " + alias)
            aliases[alias] = canonical
    held, groups, inputs, excluded = [], {}, [], []
    for path in sorted(source.glob("*.docx")):
        if path.name.startswith("~$") or path.name.startswith("სარჩევი"):
            continue
        inputs.append(path.name)
        key = author_key(path.name)
        key = aliases.get(key, key)
        meta = metas.get(key, {})
        try:
            rows = paragraphs(path)
            poems = parse_poems(rows, path.name)
            if not poems:
                held.append((path.name, "No trusted Heading1/PoemTitle poem boundaries"))
            for poem in poems:
                digest = hashlib.sha256(poem["text"].encode("utf-8")).hexdigest()
                if any(item.get("sourceFile") == path.name and item.get("title") == poem["title"]
                       and item.get("sha256") == digest and item.get("reason")
                       for item in meta.get("excludedEditorial", [])):
                    excluded.append((path.name, poem["title"]))
                    continue
                for item in meta.get("reviewedPoems", []):
                    if (item.get("sourceFile") == path.name and item.get("title") == poem["title"]
                            and item.get("sha256") == digest and item.get("reason")
                            and isinstance(item.get("textEnd"), int) and 0 < item["textEnd"] <= len(poem["text"])):
                        poem["text"] = poem["text"][:item["textEnd"]]
                        poem["slug"] = slug(poem["title"]) + "-" + hashlib.sha256(poem["text"].encode("utf-8")).hexdigest()[:12]
                        poem["_editorialReviewed"] = True
                separate_editorial_tail(poem)
                if not poem["text"].strip():
                    held.append((path.name, poem["title"] + ": No verse before editorial assessment"))
                    continue
                reason = rights_reason(meta, path.name, poem, year)
                if reason:
                    held.append((path.name, poem["title"] + ": " + reason))
                    continue
                poem.pop("_editorialReviewed", None)
                dates = re.search(r"(?<!\d)(\d{4})[-–](\d{4})(?!\d)", path.name)
                poet = groups.setdefault(key, {"slug": key, "name": {"ka": meta["nameKa"], "en": meta["nameEn"]},
                    "birthYear": int(dates[1]) if dates else meta.get("birthYear"), "deathYear": int(dates[2]) if dates else meta.get("deathYear"),
                    "bio": {"ka": meta.get("bioKa", ""), "en": meta.get("bioEn", "")},
                    "sources": meta.get("sources", []), "poems": []})
                if not any(normalize(p["text"]) == normalize(poem["text"]) for p in poet["poems"]):
                    poet["poems"].append(poem)
        except (ValueError, ET.ParseError, OSError, BadZipFile) as error:
            held.append((path.name, str(error)))
    # Validate the complete target set before changing any existing generated files.
    active = {key + ".json" for key in groups} | {"poets.json"}
    stale = [p.name for p in output.glob("*.json") if p.name not in active]
    if stale:
        raise ValueError("Stale output requires owner review; use a fresh staging directory: " + ", ".join(stale))
    index = []
    for poet in groups.values():
        poet["poems"].sort(key=lambda p: (p["title"], p["slug"]))
        poet["poemCount"] = len(poet["poems"])
        write_json(output / (poet["slug"] + ".json"), poet)
        index.append({k: v for k, v in poet.items() if k != "poems"})
    index.sort(key=lambda p: p["name"]["ka"])
    write_json(output / "poets.json", index)
    review.parent.mkdir(parents=True, exist_ok=True)
    review.write_text("# Poetry intake review\n\nRequested cutoff: death year <= " + str(min(year - 71, MAX_DEATH_YEAR)) + ". No legal clearance claim.\n\n" + "\n".join("- " + f + " — " + reason for f, reason in held) + "\n", encoding="utf-8")
    summary = {"sourceFiles": len(inputs), "eligiblePoets": len(index), "eligiblePoems": sum(p["poemCount"] for p in index),
               "heldFiles": len({f for f, _ in held}), "heldItems": len(held), "reviewedEditorialExcluded": len(excluded),
               "cutoff": min(year - 71, MAX_DEATH_YEAR)}
    print(json.dumps(summary))
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("D:/Poezia"))
    parser.add_argument("--output", type=Path, required=True, help="Use local staging until publication is approved")
    parser.add_argument("--metadata", type=Path, default=Path(__file__).with_name("poets-meta.json"))
    parser.add_argument("--review", type=Path, default=ROOT / "docs/poetry/REVIEW.md")
    parser.add_argument("--year", type=int, default=datetime.date.today().year)
    args = parser.parse_args()
    run(args.source, args.output, args.metadata, args.review, args.year)
