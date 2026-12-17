// Resolve the exact Sigstore verifier bundled with the pinned npm CLI.
import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
const npm = createRequire(realpathSync(process.argv[2]));
assert.equal(npm("../package.json").version, "11.9.0");
const { verify } = npm("sigstore");
const { X509Certificate } = npm("@sigstore/core");
const { bundle, extensions } = JSON.parse(readFileSync(0, "utf8"));
await verify(bundle, {
  tufCachePath: process.argv[3],
  certificateIdentityURI: extensions[9],
  certificateIssuer: "https://token.actions.githubusercontent.com",
  ctLogThreshold: 1,
  tlogThreshold: 1,
});
const cert = X509Certificate.parse(
  Buffer.from(bundle.verificationMaterial.certificate.rawBytes, "base64"),
);
for (const [id, value] of Object.entries(extensions)) {
  const bytes = Buffer.from(value);
  assert(bytes.length < 128);
  // Fulcio v2 extension values are DER UTF8String.
  assert.deepEqual(
    cert.extension("1.3.6.1.4.1.57264.1." + id).value,
    Buffer.concat([Buffer.from([12, bytes.length]), bytes]),
  );
}
