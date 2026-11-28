"""Buy, borrow, and hospitality quantities for a 6-player heat.

Costs are estimated 2026 US shelf prices, in cents, so totals stay exact.
"""

from __future__ import annotations

# id, name, category, buy, unit_cents, L, W, H, oz, reusable, consumable,
# count_conf, cost_conf, smin, smax
RAW = [
    ("chairs", "Sanctuary chairs", "borrow", 40, 0, 18, 20, 36, 160, True, False, "estimated", "source", None, None),
    ("folding-tables", "Folding tables", "borrow", 3, 0, 72, 30, 29, 240, True, False, "estimated", "source", 2, 3),
    ("speaker", "Phone or sanctuary speaker", "borrow", 1, 0, 8, 4, 2, 12, True, False, "source", "source", None, None),
    ("microphone", "Microphone", "borrow", 1, 0, 8, 1, 1, 6, True, False, "estimated", "source", None, None),
    ("scoreboard", "Poster or whiteboard scoreboard", "borrow", 1, 0, 24, 18, 0.1, 8, True, False, "source", "source", None, None),
    ("markers", "Markers", "borrow", 4, 0, 5, 0.5, 0.5, 0.4, True, True, "estimated", "source", None, None),
    ("scissors", "Scissors, host only", "borrow", 1, 0, 8, 3, 0.4, 2, True, False, "source", "source", None, None),
    ("trash-bags", "Trash bags", "borrow", 10, 0, 24, 24, 0.1, 1, False, True, "estimated", "source", None, None),
    ("candy-canes", "Candy canes", "prop", 24, 15, 5.5, 0.5, 0.15, 0.4, True, True, "estimated", "estimated", 12, 24),
    ("hook-poles", "Hooked poles, 18–24 in", "prop", 6, 150, 21, 0.75, 0.75, 3, True, False, "source", "estimated", None, None),
    ("paperclip-hooks", "Blunt paperclip hooks", "prop", 20, 2, 1.5, 0.4, 0.1, 0.05, True, False, "estimated", "estimated", None, None),
    ("waist-hooks", "Large plastic waist hooks", "prop", 6, 60, 4, 1.5, 0.3, 0.8, True, False, "source", "estimated", None, None),
    ("waist-ribbons", "Waist ribbons, 3–4 ft", "prop", 6, 40, 48, 1, 0.05, 0.3, True, False, "source", "estimated", None, None),
    ("ornaments", "Looped plastic ornaments", "prop", 24, 50, 2.5, 2.5, 2.5, 0.6, True, False, "source", "estimated", None, None),
    ("baskets", "Small baskets or gift bags", "prop", 6, 125, 8, 8, 4, 3, True, False, "source", "estimated", None, None),
    ("oven-mitts", "Oven mitts, adult pairs", "prop", 6, 250, 12, 6, 1, 4, True, False, "source", "estimated", None, None),
    ("kid-mittens", "Child winter mittens, pairs", "prop", 2, 150, 8, 4, 0.5, 1.5, True, False, "estimated", "estimated", None, None),
    ("jingle-bells", "Large jingle bells, 3 colors", "prop", 120, 8, 1, 1, 1, 0.15, True, False, "estimated", "estimated", 100, 120),
    ("plastic-cups", "Plastic cups", "prop", 40, 8, 3.5, 3.5, 4.5, 0.3, True, False, "source", "estimated", None, None),
    ("small-gift-boxes", "Small gift boxes", "prop", 6, 75, 4, 4, 2, 2, True, False, "source", "estimated", None, None),
    ("wrapping-paper", "Wrapping paper roll", "prop", 1, 400, 180, 30, 2, 8, True, True, "source", "estimated", None, None),
    ("clear-tape", "Clear tape roll", "prop", 1, 250, 600, 0.75, 2, 3, True, True, "source", "estimated", None, None),
    ("bows", "Bows", "prop", 6, 25, 3, 3, 0.5, 0.1, True, True, "source", "estimated", None, None),
    ("gift-boxes", "Empty lightweight gift boxes", "prop", 24, 85, 8, 8, 4, 3, True, False, "source", "estimated", None, None),
    ("curling-stones", "Medium wrapped curling boxes", "prop", 3, 150, 12, 10, 4, 8, True, False, "source", "estimated", None, None),
    ("painters-tape", "Painter's tape rolls", "prop", 2, 450, 2160, 1, 3, 6, True, True, "source", "estimated", None, None),
    ("ribbon-spools", "Empty wrapping-paper tubes", "prop", 3, 0, 12, 2, 2, 2, True, False, "source", "estimated", None, None),
    ("long-ribbons", "Long ribbons, 8–12 ft", "prop", 3, 120, 120, 1, 0.05, 0.8, True, False, "source", "estimated", None, None),
    ("lasso-ropes", "Soft lasso ropes, 8–10 ft", "prop", 3, 300, 120, 0.375, 0.375, 6, True, False, "source", "estimated", None, None),
    ("cotton-balls", "Cotton balls", "prop", 200, 2, 1.5, 1.5, 1.5, 0.02, True, False, "source", "estimated", 200, 200),
    ("bowls", "Large bowls or buckets", "prop", 2, 200, 12, 12, 6, 6, True, False, "source", "estimated", None, None),
    ("cardboard-yokes", "Cardboard pieces with arm holes", "prop", 2, 0, 72, 12, 0.15, 8, True, False, "source", "source", None, None),
    ("sponges", "Dry sponges or washcloths", "prop", 12, 50, 4.5, 3, 1, 0.5, True, False, "source", "estimated", None, None),
    ("bins", "Bins or laundry baskets", "prop", 2, 400, 18, 14, 10, 16, True, False, "source", "estimated", None, None),
    ("balloons", "Balloons, air only", "prop", 50, 8, 9, 2, 0.1, 0.1, False, True, "source", "estimated", None, None),
    ("cocoa-cans", "Empty clean cocoa or coffee cans", "prop", 24, 0, 4, 4, 7, 2, True, False, "estimated", "source", 12, 24),
    ("rulers", "12-inch rulers", "prop", 6, 60, 12, 1.2, 0.1, 0.6, True, False, "source", "estimated", None, None),
    ("paper-plates", "Paper plates", "prop", 12, 15, 9, 9, 0.1, 0.3, True, True, "source", "estimated", None, None),
    ("ping-pong-balls", "White ping-pong balls", "prop", 12, 35, 1.57, 1.57, 1.57, 0.1, True, False, "source", "estimated", None, None),
    ("magnets", "Large fridge magnets", "prop", 48, 30, 2, 2, 0.25, 0.4, True, False, "estimated", "estimated", 36, 48),
    ("bubble-sheets", "Bubble-wrap sheets, 12×16 in", "prop", 8, 100, 16, 12, 0.25, 0.4, True, True, "source", "estimated", None, None),
    ("flashlights", "Matching flashlights", "prop", 6, 150, 6, 1.5, 1.5, 3, True, False, "source", "estimated", None, None),
    ("batteries", "AA batteries", "prop", 24, 45, 1.97, 0.57, 0.57, 0.8, True, False, "source", "estimated", None, None),
    ("totes", "Strap totes or gift bags", "prop", 6, 125, 12, 12, 6, 4, True, False, "source", "estimated", None, None),
    ("foam-balls", "Soft foam balls", "prop", 12, 85, 4, 4, 4, 1, True, False, "source", "estimated", None, None),
    ("domino-sets", "Double-six domino sets", "added", 2, 500, 1.75, 0.875, 0.25, 8, True, False, "source", "estimated", None, None),
    ("towels", "Towels or floor cloths", "added", 6, 100, 30, 20, 0.2, 6, True, False, "estimated", "estimated", None, None),
    ("printed-list", "Printed host list", "interlude", 1, 50, 11, 8.5, 0.01, 0.2, True, True, "source", "estimated", None, None),
    ("trivia-sheet", "Printed trivia sheet", "interlude", 1, 20, 11, 8.5, 0.01, 0.2, True, True, "source", "estimated", None, None),
    ("index-cards", "Index cards", "interlude", 20, 2, 5, 3, 0.01, 0.05, True, True, "estimated", "estimated", None, None),
    ("finale-wrap", "Extra wrapping paper rolls", "finale", 3, 400, 180, 30, 2, 8, False, True, "estimated", "estimated", None, None),
    ("finale-tape", "Extra tape for parcels", "finale", 2, 250, 600, 0.75, 2, 3, False, True, "estimated", "estimated", None, None),
    ("finale-boxes", "Parcel base boxes", "finale", 2, 100, 12, 10, 6, 8, False, False, "source", "estimated", None, None),
    ("finale-prizes", "Center prizes", "finale", 2, 1500, 6, 4, 1, 2, False, True, "source", "estimated", None, None),
    ("finale-chocolates", "Wrapped chocolates for layers", "finale", 24, 25, 1.5, 1, 0.4, 0.3, False, True, "estimated", "estimated", None, None),
    ("hot-chocolate", "Hot chocolate servings", "hospitality", 40, 40, 0, 0, 0, 8, False, True, "estimated", "estimated", None, None),
    ("coffee", "Coffee servings", "hospitality", 20, 35, 0, 0, 0, 6, False, True, "estimated", "estimated", None, None),
    ("cookies", "Cookies", "hospitality", 48, 40, 3, 3, 0.5, 0.6, False, True, "estimated", "estimated", None, None),
    ("drink-cups", "Drink cups", "hospitality", 50, 10, 3.5, 3.5, 5, 0.3, False, True, "estimated", "estimated", None, None),
    ("napkins", "Napkins", "hospitality", 50, 2, 8, 8, 0.02, 0.1, False, True, "estimated", "estimated", None, None),
    ("marshmallows", "Mini marshmallows, bag", "hospitality", 1, 400, 8, 6, 3, 10, False, True, "estimated", "estimated", None, None),
    ("whipped-cream", "Whipped cream cans", "hospitality", 2, 300, 8, 2.5, 2.5, 14, False, True, "estimated", "estimated", None, None),
    ("creamer", "Coffee creamer", "hospitality", 1, 300, 8, 3, 3, 24, False, True, "estimated", "estimated", None, None),
    ("name-tags", "Name tags, name family team", "scoring", 40, 10, 3.5, 2.25, 0.01, 0.05, True, True, "estimated", "estimated", None, None),
    ("gold-stars", "Gold star stickers", "scoring", 200, 2, 0.75, 0.75, 0.01, 0.01, True, True, "estimated", "estimated", None, None),
    ("prize-table", "Small prize-table items", "scoring", 24, 100, 6, 2, 0.5, 1.5, False, True, "estimated", "estimated", None, None),
]


def load_shop():
    items = {}
    for row in RAW:
        (
            ident, name, category, buy, cents, length, width, height, ounces,
            reusable, consumable, count_conf, cost_conf, smin, smax,
        ) = row
        items[ident] = {
            "id": ident,
            "name": name,
            "category": category,
            "buy": buy,
            "unit_cents": cents,
            "length": length,
            "width": width,
            "height": height,
            "oz": ounces,
            "reusable": reusable,
            "consumable": consumable,
            "count_conf": count_conf,
            "cost_conf": cost_conf,
            "smin": smin,
            "smax": smax,
        }
    return items
