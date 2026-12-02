# ClipChain — PC2, 2026-12-02

ხუთივე საქაღალდის დამუშავება დასრულდა. გადამოწმდა 27,707 კლიპი, 5,870 სცენა და 27,707 ერთკლიპიანი ჯაჭვი. კლიპები ჯერ Wan2GP-ის პრომპტებით ჯგუფდება, შემდეგ კი DINOv2-ის ვიზუალური მსგავსებით იყოფა სცენებად და ლაგდება. დადასტურებული გაგრძელების ბმულები არ ყოფილა. ხუთივე გვერდი იხსნება PC2-ზე, პორტზე 8040.

## Verified counts

| Input | Indexed clips | Scenes | Chains | Prompt groups |
| --- | ---: | ---: | ---: | ---: |
| Existing pilot cache | 2,000 | 744 | 2,000 | 475 |
| EP1 | 14,354 | 3,654 | 14,354 | 847 |
| studio | 4,002 | 606 | 4,002 | 93 |
| EP6 | 3,443 | 910 | 3,443 | 207 |
| Salon | 3,039 | 305 | 3,039 | 34 |
| MG | 2,869 | 395 | 2,869 | 236 |
| **Full batch** | **27,707** | **5,870** | **27,707** | **1,417** |

The pilot used zero confirmed continuation edges. A separate check verified that a supplied edge stays adjacent and directed even when its clips have different prompts. The worker accepts existing confirmed links at `D:/ClipChainWork/<folder>-reviewed-links.json`.

Prompt grouping uses Unicode normalization, unigram/bigram TF-IDF and connected components at cosine similarity ≥0.70. Blank prompts share a bucket for visual subdivision. DINOv2 scene subdivision uses average linkage at cosine distance 0.28, with K-means partitioning for groups above 256 chains. The existing cheapest-insertion path TSP heuristic and directed 2-opt order whole chains. Junction scores are end-to-start cosine distances. These are provisional grouping thresholds for storyboard review.

## Detached worker and review

Worker PID `108952` finished the five ranked folders on 2026-11-28 at 15:56 local time. On 2026-12-02 all five HTML pages and JSON indexes returned HTTP 200 on port 8040. The clip, scene, chain and prompt group counts matched the worker log and the JSON entries. Each page contained the expected number of scene sections and embedded thumbnails. Indexing reported zero probe failures across the batch.

| Source | Output directory | Local preview |
| --- | --- | --- |
| `F:/Epizods/EP1` | `D:/ClipChainWork/EP1` | [EP1](http://127.0.0.1:8040/EP1/index.html) |
| `F:/Result/studio` | `D:/ClipChainWork/studio` | [studio](http://127.0.0.1:8040/studio/index.html) |
| `F:/Epizods/EP6` | `D:/ClipChainWork/EP6` | [EP6](http://127.0.0.1:8040/EP6/index.html) |
| `F:/Epizods/Salon` | `D:/ClipChainWork/Salon` | [Salon](http://127.0.0.1:8040/Salon/index.html) |
| `F:/Epizods/TMP/MG` | `D:/ClipChainWork/MG` | [MG](http://127.0.0.1:8040/MG/index.html) |

The completion log has one JSON count line per folder.

```powershell
Get-Process -Id 108952 -ErrorAction SilentlyContinue
Get-Content D:/ClipChainWork/content-20261128-143536-947.log -Tail 20
Get-Content D:/ClipChainWork/content-20261128-143536-947-errors.log -Tail 20
```
