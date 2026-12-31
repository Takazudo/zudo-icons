# Review the 400 proposed subjects

The [assignment table](../contract/expansion/assignments.txt) fixes 40 groups of ten IDs. Each line gives the batch, two assignment IDs and the subjects in source order. The first writer owns Fine line through Duotone, the second Folded through Prism, in [design order](../contract/design.json). Batches 16–35 each contain 20 subjects. The plan digest, ten families, original 240 identities and 80 disjoint sets of 50 paths are checked independently of the working tree.

The historical package and site use the original 240 subjects and 2,400 drawings. The expanded package build waits for admission. The original catalog stays at its historical path. Keep every i06 file, the seed records, the 2,250 older staged files, promotions and prior releases intact. The successor uses a separate registration and a supplemental ledger. Adding any of those files without its reviewed pin fails the build. No registration, drawing, ledger or review command switches the public set.

## Register the catalog once

Task 02 prepares a UTF-8 JSONL draft outside the contract. Include exactly 400 rows in ascending ASCII ID order. Use the [catalog fields](catalog.md), including the string batch and an explicit integer prismSlot from 0 through 5. Add one internal string field `compare` with the specified neighbor ID. Include that neighbor in the sorted, unique `near` array. Make new-to-new edges reciprocal. The tool appends reverse edges to older records in memory, keeping all old metadata and edges. Each language needs a label and at least two aliases, distinct after NFKC, case folding and whitespace normalization.

```sh
python3 -B tools/proposals.py --registration evidence/subjects.jsonl
```

Compare every fixed ID, batch, label, category and comparator with the supplied brief. Keep private drawing notes out of the repository. After independent review, add the exact file as `contract/expansion/subjects.jsonl` and pin its byte digest and the combined identity digest in `tools/expansion.py` as `REGISTRATION` and `IDENTITIES_640`. Run the full checks before freezing the common art base. The draft command only validates structure and computes proposed pins. It cannot establish that translated labels or meanings are correct.

## Draw one assignment

Start from the verified registered base. For I001 use branch `art/i001` and target `moya/icons-640-integration`. Substitute your assignment in both commands.

```sh
python3 -B tools/proposals.py --paths I001
python3 -B tools/proposals.py --owner I001
```

Change exactly those 50 JSON files. Use the [six source fields](../CONTRIBUTING.md#contribute-drawings). Give a real author credit. Begin `origin` with the assignment ID and a space, then describe the original work, tools, modifications and permission. Do not edit shared files or pins. Follow the [grammar](delivery.md), [drawing rules](drawing.md) and [family recipes](../site/recipes.json). For new stroked paths use square/miter in Fine line, butt/miter in Chisel and Folded, and round/round for the other stroked families. Pixel uses opaque whole-cell orthogonal runs with a clear outer ring. Reverse needs an evenodd cutout. Copper needs both roles. Duotone, Folded and Prism need opaque and translucent components.

The owner check requires all 50 and validates every available peer and old source. It checks duplicate masks across families, IDs and batches, repeated geometry under paint changes, painted bounds and the clear 384 px gutter. Other owners may still be missing. The regular build requires every started assignment to be complete. CI compares the art PR's entire changed path set with its branch assignment, checks the combined tree and runs normal package, consumer, offline rehearsal and site checks. For local verification of a committed art branch, run `python3 -B tools/proposals.py --pr art/i001 BASE_SHA HEAD_SHA` with full commit IDs and both histories present.

After all 4,000 proposals are present at the PR merge base and before successor admission, use `art/i001-final-contrast` for final contrast corrections (substitute the owning assignment). Modify 1–49 of that assignment’s existing regular JSON files and nothing else. Both trees must retain the full registered inventory. Ordinary `art/i001` branches still require exactly 50 additions. Run the same `--pr` check with the correction branch name and repeat independent code, pixel and rights review for affected inputs.

The owner check writes a fresh directory under ignored `evidence/expansion/`. Inspect the 48 unlabeled PNGs first. Each of ten rows shows five pairs, proposal on the left, specified neighbor on the right. Rows and family columns use ASCII order. Sheets cover 14, 16, 18, 24, 32 and 96 px, 1× and 2×, light and dark, mono and color. An unavailable neighbor leaves a blank and produces `missing-new-comparator` in the console and `review.json`. Only a complete comparison set produces an `inputsSHA256` binding. The report also supplies the commit, dirty state, assignment digest, mapping, gutter and coverage. Repeat at a clean exact head and again after all neighbors arrive. Do not accept a missing comparison. Review code, actual consumer pixels and rights independently. Automation cannot judge recognition, originality, reviewer independence or permission.

## Qualify the successor

Only the integration owner handles this step. Keep a separate review record per assignment. Recheck the integrated set after any source change.

```sh
python3 -B tools/proposals.py --inventory
python3 -B tools/proposals.py --review evidence/reviews.jsonl
python3 -B tools/proposals.py --complete
```

1. Inventory requires the exact 4,000 cells. It writes a proposed `selections.jsonl` and `groups.json` containing the SHA-256 of each assignment's ordered selection lines. Review all 80 assignments again with their comparators present.
2. Supply 80 ordered JSON lines, I001–I080, with `owner`, full reviewed Git commit `head`, `selectionSHA256`, `inputsSHA256`, `reviewer`, `evidenceSHA256` and independent `code`, `pixels` and `rights` decisions. Only the literal decision `accepted` qualifies. Keep the actual evidence beside this input as `I001.evidence` through `I080.evidence`. Each evidence file is a JSON object carrying the complete clean report’s `owner`, `commit`, `selectionSHA256`, `inputsSHA256`, `missing` (zero) and `dirty` (false), plus the independent `reviewer` and their nonempty `code`, `pixels` and `rights` review notes. The command checks those bytes and rejects matching author and reviewer names. Both review and complete checks need the reviewed Git commits available locally. They compare registration, design, historical selections, the 50 owned files and every selected comparison source with the integrated versions. Re-review any changed input. A partial planning sheet cannot qualify. It writes proposed selections and a receipt under ignored evidence. It cannot issue any review decision.
3. After verifying the decisions and evidence, add the exact reviewed `reviews.jsonl`, generated `selections.jsonl` and generated `receipt.json` under `contract/expansion/` together with the reviewed `RECEIPT` digest in `tools/expansion.py`. Keep private evidence external. The receipt binds both prior i06 digests, plan, registration, identities, reviews and supplemental ledger. Builds recompute the exact ledger from source bytes and verify the pinned receipt. The complete check requires the entire 640 × 10 product and fails on any missing admission.

## Package and site migration

The release stays on hold for this expansion. The current i06 archive continues to verify against its existing manifest. Task 24 uses `generate.successor()` and requires a separate new candidate pin from two clean builds. See [package verification](package.md) for the isolated fixture and the steps after admission. With the current layout the independent targets are 19,232 files and 12,814 exports. Keep the old manifest chain and rehearse changed bytes under the nonpublishing development version.

Task 25 must check all 640 gallery rows, search entries, recipes, localized copy, comparisons and no-script behavior on both mounts. With the existing routes the site would contain 694 assets before adding headers. Recheck the actual inventory and size limits. Task 26 verifies the exact integrated head and rehearsal. This procedure creates no release manifest, tag, publication or deployment.

## Second expansion to 740 subjects

[`contract/expansion-740/`](../contract/expansion-740) holds 100 more subjects: a fixed [assignment table](../contract/expansion-740/assignments.txt) for I081–I100, the [registration](../contract/expansion-740/subjects.jsonl) and one drawing per family under `staged/<id>/<family>.json`. Batches 36–40 contain 20 subjects each. The first expansion and its receipt stay unchanged.

The owner accepted the drawings, their AI origin and MIT publication on 2026-12-31. `RECEIPT` in `tools/expansion_740.py` admits them. If it is unset, the package build stops while the checks still validate every drawing against the whole library.

```sh
python3 -B tools/expansion_740.py --pins
python3 -B tools/expansion_740.py --check
python3 -B tools/test_expansion_740.py
```

Admission needs 20 ordered review records with the fields described above. Keep each owner's evidence beside them as `I081.evidence` through `I100.evidence`. The reviewer cannot be the author, and `rights` needs the owner's decision. `--review <file>` checks the records against their Git commit, writes the ledger, reviews and receipt beside the registration and prints the digest to pin. Admission also needs new subject dates, a new candidate pin, and the new counts in the consumer, site and package guides.
