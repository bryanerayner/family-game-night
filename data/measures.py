"""Number helpers for the Reindeer Games catalog.

Every exported quantity is a measure or a span: a number, a unit, and
confidence "source" or "estimated".
"""

from __future__ import annotations


def measure(value, unit, confidence, source_min=None, source_max=None):
    item = {"value": value, "unit": unit, "confidence": confidence}
    if source_min is not None:
        item["sourceMin"] = source_min
        item["sourceMax"] = source_max
    return item


def span(low, high, unit, confidence):
    if low > high:
        raise ValueError(f"span min {low} > max {high} ({unit})")
    return {"min": low, "max": high, "unit": unit, "confidence": confidence}


def usd_cents(cents, confidence):
    return measure(round(cents / 100, 2), "usd", confidence)


def rating(value, confidence="estimated"):
    return measure(int(value), "rating", confidence)


def score(value, confidence="estimated"):
    return measure(int(value), "score", confidence)


def pct(value):
    return measure(int(value), "percent", "estimated")


def points(value, confidence):
    return measure(value, "point", confidence)


def count(value, confidence="source", source_min=None, source_max=None):
    return measure(value, "count", confidence, source_min, source_max)


def seconds(low, high, confidence):
    return span(low, high, "s", confidence)


def split_setup_reset(low, high, share=0.6):
    """Split one source setup/reset figure into two estimated spans that add back up."""
    setup_low = int(round(low * share))
    setup_high = int(round(high * share))
    reset_low = low - setup_low
    reset_high = high - setup_high
    if reset_low > reset_high:
        reset_low, reset_high = reset_high, reset_low
    return seconds(setup_low, setup_high, "estimated"), seconds(reset_low, reset_high, "estimated")
