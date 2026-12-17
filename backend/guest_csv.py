"""Strict public CSV boundary. Parse and validate the entire guest list before solving."""
import csv
import io
import re
import unicodedata

FIELDS = {"id", "name", "family", "side", "elder", "wheelchair", "rsvp", "never_together"}
LIMIT = 128 * 1024


def read_csv(text):
    if not isinstance(text, str) or len(text.encode()) > LIMIT or not text.strip():
        raise ValueError("Choose a non-empty UTF-8 CSV up to 128 KB.")
    reader = csv.reader(io.StringIO(text.removeprefix("\ufeff"), newline=""), strict=True)
    guests, ids, pairs = [], set(), {}
    try:
        header = [s.strip().lower() for s in next(reader)]
        if set(header) != FIELDS or len(header) != len(FIELDS):
            raise ValueError("Use the eight column headings in the sample CSV.")
        for cells in reader:
            line = reader.line_num
            if not cells:
                continue
            if len(guests) >= 400:
                raise ValueError("The venue has 400 seats. Include at most 400 guests, counting late RSVPs.")
            if len(cells) != len(header):
                raise ValueError(f"Row {line} needs eight columns. Put names with commas in quotes.")
            row = dict(zip(header, (s.strip() for s in cells)))
            key = row["id"]
            if not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9_-]{0,31}", key) or key in ids:
                raise ValueError(f"Row {line} needs a unique ID of 1–32 letters, digits, dashes or underscores.")
            ids.add(key)
            for field in ("name", "family"):
                value = row[field]
                if not 1 <= len(value) <= 64 or any(unicodedata.category(c) in ("Cc","Cs") for c in value):
                    raise ValueError(f"Row {line} needs a {field} of 1–64 characters.")
            for field, options in (("side", ("bride","groom")), ("rsvp", ("confirmed","late")),
                                   ("elder", ("1","0","yes","no","true","false")),
                                   ("wheelchair", ("1","0","yes","no","true","false"))):
                row[field] = row[field].lower()
                if row[field] not in options:
                    raise ValueError(f"Row {line} needs {' or '.join(options[:2])} in {field}.")
            guest = {k: row[k] for k in ("id","name","family","side")}
            for field in ("elder","wheelchair"):
                guest[field] = row[field] in ("1","yes","true")
            if row["rsvp"] == "late":
                guest["late"] = True
            guests.append(guest)
            if row["never_together"]:
                for other in row["never_together"].split("|"):
                    other = other.strip()
                    if other == key or not other:
                        raise ValueError(f"Row {line} needs a different guest ID in never_together.")
                    pairs.setdefault(tuple(sorted((key, other))), line)
                    if len(pairs) > 400:
                        raise ValueError("Use up to 400 unique keep-apart pairs.")
    except csv.Error:
        raise ValueError(f"Check the CSV quoting near row {reader.line_num}.") from None
    for pair, line in pairs.items():
        if not set(pair) <= ids:
            raise ValueError(f"Row {line} refers to an unknown guest in never_together.")
    if not any(not g.get("late") for g in guests):
        raise ValueError("Include at least one confirmed guest.")
    return guests, [list(pair) for pair in pairs]
