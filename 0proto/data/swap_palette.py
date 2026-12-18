#!/usr/bin/env python3
"""Swap the prototype palette to the approved four-colour set.

  Primary      #2563EB   (was --green    #245c49)
  Deep navy    #172554   (was --green-dark #193f33)
  Light slate  #F1F5F9   (was --canvas   #f5f6f2)
  Teal accent  #0D9488   (new token --teal; --lime becomes a bright tint of it,
                          because every existing --lime sits on a dark panel and
                          #0D9488 would fail contrast there)

Ordered pairs; each asserts how many times it must apply, so a mis-mapped
literal (e.g. hover vs base) fails loudly instead of silently recolouring.
"""
import sys

PATH = "index.html"
src = open(PATH, encoding="utf-8").read()
orig = src

# (old, new, expected_count)  -- expected 0 means "optional, don't assert"
PAIRS = [
    # --- gradient first (contains both dark greens as one string) -----------
    ("linear-gradient(135deg, #1a3d2f 0%, #2d5a47 100%)",
     "linear-gradient(135deg, #172554 0%, #2563EB 100%)", 1),
    # --- sign-in button hover must go darker than base, so base first -------
    (".btn-signin:hover {\n      background: #2d5a47;",
     ".btn-signin:hover {\n      background: #1D4ED8;", 1),

    # --- CSS root tokens ----------------------------------------------------
    (":root {", ":root {", 0),  # anchor only, no-op
    ("--ink: #1d2925;", "--ink: #172554;", 1),
    ("--ink-soft: #3a4a43;", "--ink-soft: #334155;", 1),
    ("--muted: #66736c;", "--muted: #64748B;", 1),
    ("--line: #e4e8e1;", "--line: #E2E8F0;", 1),
    ("--canvas: #f5f6f2;", "--canvas: #F1F5F9;", 1),
    ("--green: #245c49;", "--green: #2563EB;", 1),
    ("--green-dark: #193f33;", "--green-dark: #172554;", 1),
    ("--green-soft: #eaf3ed;", "--green-soft: #E7EEFC;", 1),
    ("--lime: #d7ed8a;", "--lime: #2DD4BF;      /* bright teal tint: on-dark use */\n"
     "      --teal: #0D9488;       /* approved teal accent, on light surfaces */\n"
     "      --teal-soft: #E6F6F4;", 1),
    ("--blue: #467396;", "--blue: #2563EB;", 1),
    ("--blue-soft: #ebf3f8;", "--blue-soft: #E7EEFC;", 1),
    ("--shadow: 0 10px 30px rgba(34, 50, 42, 0.055);",
     "--shadow: 0 10px 30px rgba(15, 23, 42, 0.055);", 1),
    ("--shadow-lg: 0 20px 50px rgba(22, 42, 33, 0.16);",
     "--shadow-lg: 0 20px 50px rgba(15, 23, 42, 0.16);", 1),

    # --- dark-panel greys (must read on navy) -------------------------------
    ("color: #c4d5cc;", "color: #A9B6D6;", 2),
    ("color: #c6d6ce;", "color: #B6C2DE;", 2),

    # --- light-surface greens -> blue/slate ---------------------------------
    (".pill.green { color: #246342; background: #eaf4ed; }",
     ".pill.green { color: #1D4ED8; background: #E7EEFC; }", 1),
    ("border: 1px solid #cde0d3;", "border: 1px solid #C7D2FE;", 1),
    ("border-color: #b8d3c1;", "border-color: #93C5FD;", 1),
    ("border-color: #cfe0d4;", "border-color: #C7D2FE;", 1),
    ("background: #f1f7f3;", "background: #EFF3FE;", 1),
    ("border-color: #a9c2b1;", "border-color: #93C5FD;", 1),
    ("background: #549469;", "background: #2563EB;", 1),
    ("border-color: #a9c1b0;", "border-color: #93C5FD;", 1),
    ('fill="${s.withinBudget ? "#2f7d5f" : "#d46a4f"}"',
     'fill="${s.withinBudget ? "#2563EB" : "#d46a4f"}"', 1),
    ('color: "#7ba98f"', 'color: "#60A5FA"', 1),

    # --- insight cards (paired bg+border string occurs once) ----------------
    ("background: #f7f9f5; border: 1px solid #e7ece4;",
     "background: #F8FAFC; border: 1px solid #E2E8F0;", 1),
    ("background: #eff6f1; border-color: #d6e7dc;",
     "background: #EFF6FF; border-color: #BFDBFE;", 1),
    # --- remaining standalone warm off-whites -> slate ----------------------
    ("background: #f7f9f5;", "background: #F8FAFC;", 2),
    ("background: #f5f7f2;", "background: #F1F5F9;", 1),
    ("border: 1px solid #e5eae1;", "border: 1px solid #E2E8F0;", 1),

    # --- onboarding / auth modal -------------------------------------------
    ("color: #a8e6a1;", "color: #2DD4BF;", 1),
    ("border-color: #2d5a47;", "border-color: #2563EB;", 1),
    ("rgba(45, 90, 71, 0.1)", "rgba(37, 99, 235, 0.12)", 1),
    ("color: #2d5a47;", "color: #2563EB;", 1),
    ("background: #1a3d2f;", "background: #2563EB;", 1),
    ("color: #1a3d2f;", "color: #2563EB;", 1),

    # --- markers / legend ---------------------------------------------------
    ("rgba(20, 48, 36, 0.32)", "rgba(15, 23, 42, 0.32)", 1),
    ("stroke=\"#245c49\"", "stroke=\"#2563EB\"", 2),
    ("background:#245c49;", "background:#2563EB;", 1),
    ("background:#193f33;", "background:#172554;", 1),
    ("border:2px solid #d7ed8a;", "border:2px solid #2DD4BF;", 1),
    ("color: #d7ed8a;", "color: #2DD4BF;", 1),

    # --- neutral off-whites -> slate ----------------------------------------
    ("background: linear-gradient(135deg, #eaf3ed, #f5f7f2);",
     "background: linear-gradient(135deg, #E7EEFC, #F1F5F9);", 1),
]

failures = []
for old, new, expect in PAIRS:
    if old == new:
        continue
    n = src.count(old)
    if expect and n != expect:
        failures.append(f"  expected {expect}, found {n}: {old[:70]!r}")
        continue
    if n:
        src = src.replace(old, new)

if failures:
    print("ABORT — count mismatch, no file written:\n" + "\n".join(failures))
    sys.exit(1)

open(PATH, "w", encoding="utf-8").write(src)
print(f"written: {len(orig)} -> {len(src)} bytes")

# residual green literals
import re
def is_green(h):
    r, g, b = int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)
    return g > r and g > b and (g - max(r, b)) > 12
left = [h for h in set(re.findall(r"#[0-9a-fA-F]{6}\b", src)) if is_green(h)]
print("residual green literals:", left if left else "none")
