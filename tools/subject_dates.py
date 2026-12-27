"""Join subject dates to a reviewed catalog without editing registration records."""
from datetime import date
import re

from check import read_json, unique


def dated_subjects(subjects, raw, *, legacy):
    dates = unique((row['id'], row) for row in map(read_json, raw.decode('utf8').splitlines()))
    assert list(dates) == sorted(subjects), 'expected one date row per subject in ASCII order'
    for key, row in dates.items():
        assert set(row) == {'id', 'createdDate', 'updatedDate'}, key
        created, updated = row['createdDate'], row['updatedDate']
        for value in (created, updated):
            if value is None and key in legacy:
                continue
            assert isinstance(value, str) and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}', value), key
            date.fromisoformat(value)  # Reject nonexistent days, including year zero.
        if created is not None and updated is not None:
            assert created <= updated, key
    return {key: subject | dates[key] for key, subject in subjects.items()}
