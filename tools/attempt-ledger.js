// Pure local model. Only the tests implement storage, in a temporary bare repo.
import assert from "node:assert/strict";

export function attempt({
  operation,
  source,
  runId,
  artifactId,
  receiptDigest,
}) {
  assert(["tag", "draft", "publish", "finalize"].includes(operation));
  assert(typeof source === "string" && /^[a-f0-9]{40}$/.test(source));
  assert(
    typeof receiptDigest === "string" && /^[a-f0-9]{64}$/.test(receiptDigest),
  );
  for (const id of [runId, artifactId])
    assert(Number.isSafeInteger(id) && id > 0);
  // Source, artifact and run deliberately do not change the exclusion slot.
  const ref = "refs/attempts/takazudo/zudo-icons/0.1.0/" + operation;
  const record =
    JSON.stringify({
      schema: 1,
      package: "@takazudo/zudo-icons",
      version: "0.1.0",
      operation,
      source,
      runId,
      artifactId,
      receiptDigest,
    }) + "\n";
  return { ref, record };
}

// Read returns null only for confirmed absence. A timeout never yields a
// winning result, even if readback confirms our bytes. Never retry here.
export async function simulateAttempt(store, input, prior) {
  const { ref, record } = attempt(input);
  const classify = (value) =>
    value === record
      ? "RECORDED_HOLD"
      : value === null
        ? "UNKNOWN_HOLD"
        : "CONFLICT_HOLD";
  try {
    const current = await store.read(ref);
    if (current !== null || prior !== "fresh") return classify(current);
    try {
      const acknowledged = await store.create(ref, record);
      if (acknowledged !== true) return classify(await store.read(ref));
    } catch {
      return classify(await store.read(ref));
    }
    const after = await store.read(ref);
    return after === record ? "FIXTURE_CREATED" : classify(after);
  } catch {
    return "UNKNOWN_HOLD";
  }
}
