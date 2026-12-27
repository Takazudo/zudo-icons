// The metadata array always has the standard order, even after an in-place
// style switch leaves the DOM in a previous date order. Sort a copy stably.
export function orderedSubjects(subjects, mode) {
  if (!mode) return subjects;
  const key = mode.startsWith("created-") ? "createdDate" : "updatedDate";
  const direction = mode.endsWith("-asc") ? 1 : -1;
  return subjects.toSorted((a, b) => {
    const left = a[key],
      right = b[key];
    if (left === right) return 0;
    if (left === null) return 1;
    if (right === null) return -1;
    return left < right ? -direction : direction;
  });
}
