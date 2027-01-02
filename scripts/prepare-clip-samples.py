"""Offline, CPU-only preparation of a review set from clip_market's ranked CSV.

No networking, source edits, or publication. Completed items resume by source hash.
"""
import argparse
import csv
import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

RECIPE = "h264-crf23-1280wide-yuv420p-silent-poster-v1"


def sha256(file):
    digest = hashlib.sha256()
    with file.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def select(rows, root, limit, missing=None):
    root = root.resolve()
    selected, hashes, ids = [], set(), set()
    for row in sorted(rows, key=lambda item: int(item["rank"])):
        if row["people"].strip().lower() not in {"none", "one"}:
            continue
        if "kids" in re.split(r"[^a-z]+", row["mode"].lower()) or row["duplicate_of"].strip():
            continue
        source = (root / row["file"]).resolve()
        if not source.is_relative_to(root):
            raise ValueError("CSV source leaves the supplied clips root")
        if not source.is_file():
            if missing is not None:
                missing.append({"rank": int(row["rank"]), "id": row["id"], "reason": "missing source"})
                continue
            raise ValueError(f"Missing source at rank {row['rank']}; do not silently change selection")
        digest = sha256(source)
        if digest in hashes:
            continue
        clip_id = row["id"]
        if not clip_id or clip_id in ids:
            raise ValueError("Invalid or repeated clip id")
        hashes.add(digest)
        ids.add(clip_id)
        selected.append((row, source, digest))
        if len(selected) == limit:
            return selected
    raise ValueError(f"Only {len(selected)} eligible unique clips; requested {limit}")


def command(binary, args):
    result = subprocess.run([binary, *args], capture_output=True, timeout=300)
    if result.returncode:
        raise RuntimeError(result.stderr.decode("utf-8", errors="replace")[-2000:])
    return result.stdout


def inspect(file, ffprobe):
    data = json.loads(command(ffprobe, ["-v", "error", "-show_streams", "-show_format", "-of", "json", str(file)]))
    videos = [stream for stream in data["streams"] if stream["codec_type"] == "video"]
    if len(videos) != 1 or any(stream["codec_type"] == "audio" for stream in data["streams"]):
        raise ValueError("Preview must contain exactly one video stream and no audio")
    video = videos[0]
    seconds = float(data["format"]["duration"])
    if video["codec_name"] != "h264" or video["width"] != 1280 or video.get("pix_fmt") != "yuv420p" or not math.isfinite(seconds) or seconds <= 0:
        raise ValueError("Preview format or duration mismatch")
    return {"width": video["width"], "height": video["height"], "durationSeconds": round(seconds, 3)}


def prepare(row, source, digest, output, ffmpeg, ffprobe):
    folder = output / ("clip_" + digest[:24])
    receipt_file = folder / "receipt.json"
    video, poster = folder / "preview.mp4", folder / "poster.jpg"
    if folder.exists():
        if not receipt_file.is_file():
            raise ValueError(f"Incomplete existing output {folder.name}; review it or choose a fresh output root")
        receipt = json.loads(receipt_file.read_text(encoding="utf-8"))
        if receipt["sourceSha256"] != digest or receipt["recipe"] != RECIPE:
            raise ValueError("Existing source/recipe differs; choose a fresh output root")
        if sha256(video) != receipt["videoSha256"] or sha256(poster) != receipt["posterSha256"]:
            raise ValueError("Existing output hash mismatch")
        return receipt["probe"]
    folder.mkdir(parents=True)
    command(ffmpeg, ["-v", "error", "-nostdin", "-n", "-i", str(source), "-map", "0:v:0", "-an", "-sn", "-dn",
                     "-map_metadata", "-1", "-vf", "scale=1280:-2:flags=lanczos,setsar=1", "-c:v", "libx264",
                     "-threads", "2", "-preset", "fast", "-crf", "23", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(video)])
    info = inspect(video, ffprobe)
    command(ffmpeg, ["-v", "error", "-nostdin", "-n", "-ss", str(min(1, info["durationSeconds"] / 2)), "-i", str(video),
                     "-frames:v", "1", "-q:v", "3", "-update", "1", str(poster)])
    command(ffmpeg, ["-v", "error", "-nostdin", "-i", str(video), "-f", "null", "-"])
    receipt = {"sourceSha256": digest, "recipe": RECIPE, "videoSha256": sha256(video), "posterSha256": sha256(poster), "probe": info}
    with receipt_file.open("x", encoding="utf-8") as stream:
        json.dump(receipt, stream, indent=2)
    return info


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("csv", "clips-root", "output", "ffmpeg", "ffprobe"):
        parser.add_argument(f"--{name}", required=True)
    parser.add_argument("--limit", type=int, default=100)
    parser.add_argument("--skip-missing", action="store_true", help="Explicitly use available ranked sources, recording every missing source in exclusions.json")
    args = parser.parse_args()
    if not 1 <= args.limit <= 100:
        parser.error("limit must be between 1 and 100")
    output, root = Path(args.output).resolve(), Path(args.clips_root).resolve()
    if output.is_relative_to(root) or root.is_relative_to(output):
        parser.error("output and clips-root must be separate trees")
    missing = [] if args.skip_missing else None
    with open(args.csv, encoding="utf-8-sig", newline="") as stream:
        selection = select(list(csv.DictReader(stream)), root, args.limit, missing)
    output.mkdir(parents=True, exist_ok=True)
    exclusions = output / "exclusions.json"
    excluded_payload = json.dumps(missing or [], indent=2) + "\n"
    if exclusions.exists() and exclusions.read_text(encoding="utf-8") != excluded_payload:
        raise ValueError("Existing exclusions differ; choose a fresh output root")
    if not exclusions.exists():
        with exclusions.open("x", encoding="utf-8") as stream:
            stream.write(excluded_payload)
    catalog = {"version": 1, "licence": None, "clips": []}
    for row, source, digest in selection:
        info = prepare(row, source, digest, output, args.ffmpeg, args.ffprobe)
        catalog["clips"].append({"id": "clip_" + digest[:24], "rank": int(row["rank"]), "title": row["title"],
                                 "tags": list(dict.fromkeys(tag.strip() for tag in row["keywords"].split(",") if tag.strip())),
                                 "category": row["category"], "people": row["people"], **info})
        print(f"Prepared {len(catalog['clips'])}/{len(selection)}: {row['id']}", flush=True)
    payload = json.dumps(catalog, ensure_ascii=False, indent=2) + "\n"
    catalog_file = output / "catalog.json"
    if catalog_file.exists():
        if catalog_file.read_text(encoding="utf-8") != payload:
            raise ValueError("Existing catalog differs; choose a fresh output root")
    else:
        with catalog_file.open("x", encoding="utf-8") as stream:
            stream.write(payload)
    print(f"Local review catalog: {catalog_file}")


if __name__ == "__main__":
    main()
