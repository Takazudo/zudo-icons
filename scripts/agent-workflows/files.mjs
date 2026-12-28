import assert from "node:assert/strict";
import {
  closeSync,
  constants,
  fstatSync,
  ftruncateSync,
  lstatSync,
  mkdirSync,
  openSync,
  writeSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";

export const stat = (path) =>
  lstatSync(path, { bigint: true, throwIfNoEntry: false });

// Check each component without following even a dangling link.
export function directories(root, dir, create = false) {
  let current = resolve(root);
  assert(stat(current)?.isDirectory(), current);
  for (const part of relative(current, dir).split(sep).filter(Boolean)) {
    assert.notEqual(part, "..");
    current = join(current, part);
    if (!stat(current) && create) mkdirSync(current);
    const info = stat(current);
    if (!info) return false;
    assert(info.isDirectory(), current);
  }
  return true;
}

function identity(info, path) {
  assert(info.isFile() && info.nlink === 1n, path);
  return [info.dev, info.ino, info.ctimeNs].join(":");
}
export function inspect(root, path) {
  if (!directories(root, dirname(path))) return;
  const info = stat(path);
  if (info) return identity(info, path);
}

// Hold checked descriptors until the whole batch passes. Never reopen a path for truncation.
export function replaceReviewed(root, entries) {
  const handles = [];
  try {
    for (const entry of entries) {
      const { path, id, raw, body } = entry;
      assert.equal(inspect(root, path), id, path);
      if (!id) continue;
      const fd = openSync(
        path,
        constants.O_NOFOLLOW |
          constants.O_NONBLOCK |
          (body === undefined ? constants.O_RDONLY : constants.O_RDWR),
      );
      handles.push({ fd, entry });
      assert.equal(identity(fstatSync(fd, { bigint: true }), path), id, path);
      assert.equal(readFileSync(fd, "utf8"), raw, path);
    }
    for (const { path, id } of entries)
      assert.equal(inspect(root, path), id, path);
    for (const {
      fd,
      entry: { body, raw, path, id },
    } of handles) {
      if (body === undefined || body === raw) continue;
      assert.equal(inspect(root, path), id, path);
      const bytes = Buffer.from(body);
      let offset = 0;
      while (offset < bytes.length) {
        const written = writeSync(
          fd,
          bytes,
          offset,
          bytes.length - offset,
          offset,
        );
        assert(written > 0);
        offset += written;
      }
      ftruncateSync(fd, bytes.length);
    }
    for (const { path, id, body } of entries)
      if (!id) {
        directories(root, dirname(path), true);
        writeFileSync(path, body, { flag: "wx" });
      }
  } finally {
    for (const { fd } of handles) closeSync(fd);
  }
}
