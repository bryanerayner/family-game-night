import json, re
d = json.load(open('data/reindeer-games.json'))
plan = json.load(open('plans/2026-christmas.json'))
V = lambda x: x.get('value') if isinstance(x, dict) else x
def rng(x):
    if not isinstance(x, dict): return str(x)
    if 'min' in x: return f"{x['min']}" if x['min']==x['max'] else f"{x['min']}–{x['max']}"
    return f"{x.get('value')}"
def secs(x):
    if not isinstance(x, dict): return str(x)
    a,b=x.get('min'),x.get('max')
    f=lambda s: f"{s//60}m{s%60:02d}s" if s and s>=60 else f"{s}s"
    return f(a) if a==b else f"{f(a)}–{f(b)}"
G = {g['id']: g for g in d['games']}
planned = [r['id'] for r in plan['runOfShow'] if r['kind']=='game']
bench = [g['id'] for g in d['games'] if g['id'] not in planned]
L = []
w = L.append

w("""# HANDOFF: The Reindeer Games, church Christmas family game night
### Complete, authoritative brief (planning + shopping). Read top to bottom.

---

## 0. INSTRUCTIONS FOR THE ASSISTANT (read first)

You are helping **Bryan** (the host/MC) plan a church Christmas family game night. **He is driving to Walmart right now by voice** and the store closes at **11:00 PM tonight**. Be fast, short, and spoken-friendly.

**Your job, in this order:**
1. **Game approval (most important).** Walk through the 11 planned games in Section 6 **one at a time**. For each: say the name, explain it in 2–3 plain sentences (what players physically do, how you win), then say what must be bought for it. Ask: **"Keep, cut, or change?"** Record the answer. If he wants a change, suggest the simplest version that uses the same or fewer supplies. Then do the finale (Section 7). Mention the bench games (Section 8) only if he cuts something and wants a replacement.
2. **Read back** the final kept list in one sentence.
3. **Shopping list.** Using Section 10, build the list for **only the kept games plus the "always buy" items**, merged and de-duplicated, grouped by **Walmart section** (Seasonal/Christmas · Office & School · Crafts & Hardware · Electronics · Toys & Sports · Kitchen/Paper/Cleaning · Grocery). Read **one section at a time** and wait for "next." Give quantities. Suggest store-shelf substitutes when the catalog item is unusual (examples in Section 10).
4. **Do not** redesign the whole night, change the scoring system, or add new games unless asked. Scoring details, the order of segments, and the projector app are being finalized **later** with a different tool.
5. Never read big tables aloud; summarize.

**Headcount:** expecting about **5 families / ~20 people**. **Shop for about 30** (they're trying to boost attendance). **Game props do NOT scale with headcount**, because every game runs 5–8 players at a time (heats) and rotates. Only snacks, cups, name tags scale.

**Budget anchors:** the catalog's full list for this plan is $389.10 (props $272.90 / finale $55 / hospitality $61.20); the plan-specific pull list is $195.40 for game props + finale. Bryan **already owns the prizes** (Section 11), so center prizes and gift cards are NOT bought.

---

## 1. The event
""")
e = d['event']
w(f"- **Name:** {e['name']}\n- **Setting:** {e['setting']} (play circle about {V(e.get('playCircleDiameterFt'))} ft across, chairs around the edge facing in; folding table rolled into the middle when a game needs it)\n- **Host:** {e['host']}\n- **Ages:** {e['ages']}\n- **Players per game (heat):** {rng(e['contestantsPerHeat'])}\n- **Indoors only.** Carpet must stay clean (no water, no glitter, no loose food on the floor, no glass). **No throwing at people.**\n- **Food/drink:** {', '.join(e['foodAndDrink'])}, served from a table at the back wall, not in the circle.\n- **Sitting out is always allowed** and carries no penalty.\n- **Length:** about 2 hours: ~20 min arrival/mingle, ~5 min welcome, ~60–70 min of games with short sit-down interludes, ~10 min finale, ~5 min awards.\n- **A projector/laptop app** (already built) can show each game, a scoreboard, and keep score automatically. A paper poster scoreboard is the backup.\n")

w("## 2. Teams, name tags, and how people win\n")
w("- **Two teams:** " + ' vs '.join(f"**{t['name']}** ({t['nameTagColor']} tags, sits {t['roomSide']})" for t in d['teams']) + ".")
w("- **Split every family across both teams** and mix ages so each team has kids, teens, parents, grandparents.")
w(f"- **Name tags** show: {', '.join(d['nameTags']['fields'])}. Pre-fill them before the night so greeters just hand them out.")
w("- **Three ways to win:** **You** (win a game → pick from the prize table), **your family** (gold stars on a family poster), **your team** (points on the big board).")
w("- **House rule said out loud:** last place in a game is NOT out of the night; last place just scores 0 for that game. Anyone may sit any game out (scores 0, is not last).\n")
sm = d['scoringModel']
w("### Scoring model in the catalog (current draft; to be finalized later)")
for k in ['team','individual','family','sitOut']:
    w(f"- **{k.capitalize()}:** {sm[k]}")
w("\n**Idea under consideration (decide later, not tonight):** alternate every on-your-feet **team** game with a sit-down **family** round where each family takes equal turns answering (no buzzers; the app rotates turns so every family gets the same number of shots). A one-person family (a widower) would count as one family and could pass without penalty. Team points would earn the team some prize; family stars decide the $50 family prize.\n")

w("## 3. Arrival and the mingle (\"Get to know you\")\n")
mg = d['mingle']
w(f"While people arrive (~20 min) everyone gets cocoa and goes around asking each other these {len(mg['questions'])} questions (on a sign at the cocoa table and on the projector):")
for q in mg['questions']: w(f"- {q['prompt']}")
w("\n**Rule:** give everyone who asks you the **same answer** all night. Later in the night the host asks the room things like \"Whose favorite Christmas food is pecan pie?\" (the **Remember Me** rounds), and the first person who knows earns points. You can't answer about yourself or your own family.\n")

w("## 4. Run of show (the solver's 2026 order)\n")
w(f"Game budget {plan['constraints']['totalTimeS']//60} min, pace {plan['constraints']['pace']}, 5–8 players per heat, rating 4+, Candy Cane Grab locked first, finale outside the hour. Totals: {plan['totals']['gameCount']} games in {plan['totals']['gamesDurationS']/60:.1f} min of game time, then the finale; {plan['totals']['showDurationS']/60:.1f} min including the finale (arrival and awards are extra).\n")
w("| # | Kind | Segment | Prop group | Minutes | Running total |\n|---|---|---|---|---|---|")
for r in plan['runOfShow']:
    w(f"| {r['index']} | {r['kind']} | {r['title']} | {r.get('blockName','')} | {r.get('durationMin')} | {r.get('cumulativeMin')} |")
w("\nPlus: ~20 min arrival before, ~5 min welcome, ~5 min awards after. \"Setup\" rows are helpers setting out a prop group while the host talks.\n")

w("## 5. Prop blocks (games grouped by shared supplies)\n")
for b in d['blocks']:
    w(f"- **Block {b['order']}: {b['name']}**: games: {', '.join(G[i]['christmasName'] for i in b['gameIds'])}" + (f"; then interlude {b['interludeAfter']}" if b.get('interludeAfter') else ''))
w("")

def game(g, num=None):
    t=g['time']; p=g['people']; tg=g['target']; ld=g['load']; sp=g['space']; aa=g.get('ageAdjustments',{}); sc=g['scoring']['teamPoints']
    w(f"### {str(num)+'. ' if num else ''}{g['christmasName']}  (`{g['id']}`)")
    o=g.get('original',{})
    w(f"- **Format:** {g['format']} · **Players:** {V(p['minPlayers'])}–{V(p['maxPlayers'])} (ideal {V(p['idealPlayers'])}) · **Helpers:** {V(p['helpers'])} · **Judges:** {V(p['judges'])} · **Fun to watch:** {V(p['spectatorFriendly'])}/5 · **Bryan's rating:** {g['userRating']['mark']}")
    w(f"- **Time:** explain {secs(t['explainS'])}, setup {secs(t['setupS'])}, play per heat {secs(t['playHeatS'])} (rounds {rng(t['rounds'])}, each {secs(t['playPerRoundS'])}), reset {secs(t['resetS'])}" + (f", attempt limit {secs(t['attemptLimitS'])}" if t.get('attemptLimitS') else ''))
    w(f"- **Goal:** {tg['name']} (target {V(tg['threshold'])}) · difficulty {V(tg['difficulty'])}/5 · expected success: under-8 {V(tg['successPercent']['under8'])}%, 8–12 {V(tg['successPercent']['age8to12'])}%, teens {V(tg['successPercent']['teens'])}%, adults {V(tg['successPercent']['adults'])}%, 65+ {V(tg['successPercent']['seniors65'])}%")
    w(f"- **Physical:** demand {V(ld['physicalDemand'])}/5, standing {'yes' if ld['requiresStanding'] else 'no'}, bending {'yes' if ld['requiresBending'] else 'no'}, walking ~{V(ld['walkingDistanceFt'])} ft, noise {V(ld['noise'])}/5, mess {V(ld['mess'])}, energy {V(ld['energy'])}/5")
    w(f"- **Space:** ~{V(sp['footprintSqFt'])} sq ft (up to {V(sp['footprintAtMaxSqFt'])}), tables {V(sp['tableCount'])}, start line {V(sp['startLineDistanceFt'])} ft, keep {V(sp['clearanceFromChairsFt'])} ft clear of chairs")
    if aa: w(f"- **Age adjustments:** kids under 8 target {V(aa.get('under8Threshold'))}, seniors target {V(aa.get('seniorThreshold'))}; kid start line {V(aa.get('under8StartLineFt'))} ft, senior start line {V(aa.get('seniorStartLineFt'))} ft; seniors may sit: {aa.get('seniorMaySit')}")
    w(f"- **Team points:** first {V(sc['first'])}, everyone-but-last {V(sc['nonLast'])}, middle {V(sc['middle'])} (applies: {sc['middleApplies']}), last {V(sc['last'])}")
    w(f"- **Win condition:** {g['winCondition']}")
    w("- **Rules:**"); [w(f"  - {r}") for r in g['rules']]
    w(f"- **Host script (read aloud):** \"{g['hostScript']}\"")
    w("- **Setup steps:**"); [w(f"  - {s}") for s in g['setupSteps']]
    w("- **Reset steps:**"); [w(f"  - {s}") for s in g['resetSteps']]
    w("- **Safety / carpet:**"); [w(f"  - {s}") for s in g.get('carpetAndSafety',[])]
    w("- **Materials (total needed · per station · size · est. cost):**")
    for m in g['materials']:
        size = ' × '.join(f"{V(m[k])}in" for k in ('lengthIn','widthIn','heightIn') if m.get(k) and V(m[k]))
        w(f"  - {m['name']}: **{V(m['total'])}** total, {V(m.get('perStation'))} per station" + (f", {V(m.get('perPlayer'))} per player" if V(m.get('perPlayer')) else '') + (f" · {size}" if size else '') + f" · ${V(m.get('lineCostUsd')) or 0:.2f}" + (" · reusable" if m.get('reusable') else '') + (" · used up" if m.get('consumable') and not m.get('reusable') else ''))
    if o: w(f"- **Inspired by:** *99 to Beat*, \"{o.get('name')}\" ({o.get('episode')} {o.get('episodeTitle','')}). On TV: {o.get('showDescription','')} **How tonight differs:** {o.get('howThisNightDiffers','')}")
    if g.get('interludeSuggestions'): w("- **Good interlude after it:** " + '; '.join(f"{s['id']}: {s['why']}" for s in g['interludeSuggestions']))
    if g.get('holdNote'): w(f"- **On hold:** {g['holdNote']}")
    w("")

w("## 6. THE 11 PLANNED GAMES (need Bryan's approval: keep / cut / change)\n")
w("Plain-English one-liners first, then the full detail for each.\n")
plain = {
 'candy-cane-grab': "Musical chairs with candy canes: 6 around a table, 5 canes; grab one on 'go', empty-handed is out; one fewer cane each round down to the last.",
 'hook-the-ornaments': "Each player has a stick with a bent paperclip hook; hook 3 looped plastic ornaments off the table into your own basket, no hands.",
 'squat-a-duck': "A ribbon around your waist with a hook dangling in front; squat to catch ornaments off a towel at your feet and walk them to your basket. Hilarious to watch.",
 'pass-the-snowballs': "Team relay: seated line passes a cup of cotton balls back over their heads; last person fills a bowl to a tape line. First team wins.",
 'snow-sponge-pass': "Team relay: hands poke through a cardboard sheet with arm holes; pass 6 dry sponges down the line into a bin. First team wins.",
 'snowball-on-a-plate': "Carry a ping-pong ball on a paper plate ~10 ft and set it on a box; drop it, pick it up, keep going.",
 'spaced-out-snowflakes': "Pull 8 strong magnets apart on a plate so none snap back together.",
 'pop-the-wrap': "Race to pop every bubble on a same-size sheet of bubble wrap, fingers only. Loud and funny.",
 'let-there-be-light': "Assemble a taken-apart flashlight and its batteries and turn it on.",
 'present-curling': "Carpet curling: slide (push, don't throw) a wrapped box from a tape line toward a tape X ~10 ft away; closest wins.",
 'lasso-the-gift': "Pairs toss a soft rope loop underhand over a wrapped box ~7 ft away and pull it back across the line.",
}
for n,i in enumerate(planned,1): w(f"{n}. **{G[i]['christmasName']}**: {plain.get(i,'')}")
w("\n**Easiest cuts if short on time/money:** Let There Be Light (flashlights + batteries ≈ $20), Spaced-Out Snowflakes (magnets ≈ $14), Squat a Duck (longest at ~6 min).\n")
for n,i in enumerate(planned,1): game(G[i], n)

f = d['finale']
w("## 7. FINALE: Pass the Present (whole teams)\n")
w(f"- **Format:** {f['format']}, whole room: {f['wholeRoom']}; outside the 60-minute game budget. Players {V(f['people']['minPlayers'])}–{V(f['people']['maxPlayers'])} (ideal {V(f['people']['idealPlayers'])}); helpers {V(f['people']['helpers'])}; judges {V(f['people']['judges'])}.")
w(f"- **Time:** explain {secs(f['time']['explainS'])}, setup {secs(f['time']['setupS'])}, play {secs(f['time']['playHeatS'])}, {rng(f['time']['rounds'])} music stops of {secs(f['time']['playPerRoundS'])} each.")
w(f"- **Win condition:** {f['winCondition']}")
w("- **Rules:**"); [w(f"  - {r}") for r in f['rules']]
w(f"- **Host script:** \"{f['hostScript']}\"")
w("- **Materials:**")
for m in f['materials']: w(f"  - {m['name']}: **{V(m['total'])}** · ${V(m.get('lineCostUsd')) or 0:.2f}")
w("- **Prep (do ahead, takes a while):** wrap TWO identical parcels: a small box core holding the prize (Bryan: one **$25 gift card** in each), then 14 layers of paper (12–15 OK), a wrapped chocolate between some layers (e.g. layers 3, 6, 9, 12), tape each layer. Same number of layers and chocolates in both. Music: phone + speaker; stop every 5–10 s for both teams at once.\n")

w("## 8. BENCH: approved games NOT in tonight's plan (swap-ins if Bryan cuts something)\n")
for i in bench:
    g=G[i]; w(f"- **{g['christmasName']}** ({g['format']}, {V(g['people']['minPlayers'])}–{V(g['people']['maxPlayers'])} players, play {secs(g['time']['playHeatS'])}, status {g['status']}, rating {g['userRating']['mark']}): {g['rules'][0]} Needs: " + '; '.join(f"{m['name']} ×{V(m['total'])}" for m in g['materials']))
w("\n(Full details for bench games are in the repo catalog `data/reindeer-games.json`.)\n")

w("## 9. SIT-DOWN INTERLUDES (between blocks; helpers reset props while these run)\n")
for it in d['interludes']:
    inplan = it['id'] in [r['id'] for r in plan['runOfShow']]
    status = "IN tonight's plan" if inplan else 'not in plan, available'
    w(f"### {it['letter']}. {it['name']} ({status})")
    w(f"- Kind: {it['kind']} · after {it['afterBlockId']} · {secs(it['durationS'])} · {V(it['teamPointsPerCorrect'])} team point(s) per correct answer")
    w(f"- Host script: \"{it['hostScript']}\"")
    if it['sampleQuestions']:
        w("- Questions:"); [w(f"  {q['n']}. {q['prompt']} **Answer:** {q['answer']}") for q in it['sampleQuestions']]
    if it['songTitles']: w("- Songs: " + ', '.join(it['songTitles']))
    w("")
w("""### Extra question bank (from the earlier slide deck; useful for family-turn rounds)
**Kids' Christmas trivia:** In what town was Jesus born? (Bethlehem) · What three gifts did the wise men bring? (Gold, frankincense, myrrh) · What brought Frosty the Snowman to life? (A magic hat) · What did the Grinch use as a reindeer? (His dog, Max) · How many reindeer pull the sleigh, with Rudolph? (Nine) · What does Santa leave for naughty kids? (Coal)

**Grown-ups' trivia:** At the Council of Nicaea, who did St. Nicholas famously slap? (Arius) · Which country started the Christmas tree tradition? (Germany) · "Silent Night" was first written in what language? (German) · Total gifts in all of "The Twelve Days of Christmas"? (364) · Best-selling single of all time? ("White Christmas") · In *Elf*, the four main food groups? (Candy, candy canes, candy corn, syrup)

**Home Alone trivia:** What city does Kevin's family fly to? (Paris) · What do the burglars call themselves? (The Wet Bandits) · What does Kevin order for dinner? (A cheese pizza) · Buzz's pet tarantula? (Axl) · Gangster movie Kevin watches? (*Angels with Filthy Souls*) · Kevin's last name? (McCallister) · Bonus: who plays Kevin? (Macaulay Culkin) · Where does Kevin end up in Home Alone 2? (New York City)

**Finish the Jingle:** "The best part of wakin' up is…" (Folgers in your cup) · "Easy, breezy, beautiful…" (CoverGirl) · "Like a good neighbor…" (State Farm is there) · "Plop, plop, fizz, fizz…" (Oh, what a relief it is) · "Melts in your mouth…" (not in your hands, M&M's) · "Every kiss begins with…" (Kay) · "Ba da ba ba ba…" (I'm lovin' it) · "Gimme a break…" (Kit Kat) · "Silly rabbit…" (Trix are for kids) · "Snap! Crackle!…" (Pop! Rice Krispies) · "Nationwide is…" (on your side) · "They're…" (Gr-r-reat! Frosted Flakes)
""")

w("## 10. SHOPPING\n")
w("### 10a. Plan pull list (game props + finale for tonight's 11 games, from the solver)\n")
w(re.search(r"(\| Item \| Buy \|.*?\*\*Listed cost\*\*.*?\n)", open('plans/2026-christmas.md').read(), re.S).group(1))
w("\nUsed by (which games need each item):")
s = d['shoppingList']
for it in s['items']:
    if it['category'] in ('prop','added','finale') and any(u in planned+['pass-the-present'] for u in it.get('usedBy',[])):
        w(f"- {it['name']}: {V(it['total'])} · ${V(it['lineCostUsd']):.2f} · used by {', '.join(G[u]['christmasName'] if u in G else u for u in it['usedBy'])}")
w("\n### 10b. Store-shelf substitutes (what to actually grab at Walmart)")
w("""- **Hooked poles** → 6 wooden dowels 18–24" (craft aisle) or paint stir sticks; tape a jumbo paperclip bent into a hook to the end; tape over the point.
- **Blunt paperclip hooks** → 1 box jumbo paperclips.
- **Looped plastic ornaments** → shatterproof ornaments with hanger loops/caps (Seasonal). 24.
- **Small baskets or gift bags** → 6 small gift bags or dollar baskets (Seasonal).
- **Large plastic waist hooks** → plastic S-hooks or shower-curtain rings/hooks (Bath or Hardware). 6.
- **Waist ribbons 3–4 ft** → any ribbon spool or curling ribbon (Seasonal/Crafts).
- **Towels or floor cloths** → 6 cheap dish towels or washcloths.
- **Cotton balls** → big bag, 200+ (Health/Beauty).
- **Large bowls or buckets** → 2 mixing bowls or sand buckets.
- **Cardboard with arm holes** → 2 flattened shipping boxes (free; ask at the front or use one from home), cut two holes each.
- **Dry sponges or washcloths** → 12 kitchen sponges (Cleaning).
- **Bins or laundry baskets** → 2 small laundry baskets or storage bins.
- **Ping-pong balls** → Sporting goods (white, 12).
- **Large fridge magnets** → 48 strong round craft/locker magnets, at least quarter-size (Crafts/Office). Not flat fridge-magnet sheets.
- **Bubble-wrap sheets 12×16** → 1 roll of bubble wrap (Office/Shipping), cut into 8 equal sheets.
- **Matching flashlights** → 6 identical cheap AA flashlights (Electronics/Hardware) + 24 AA batteries.
- **Painter's tape** → 2 rolls blue painter's tape (carpet-safe; not duct tape).
- **Medium wrapped curling boxes** → 3 light boxes (shoebox size), stuffed with paper, wrapped.
- **Soft lasso ropes 8–10 ft** → ~30 ft soft clothesline or cotton rope; cut into 3, tie a loop in each.
- **Parcel base boxes** → 2 small boxes (shoebox/tissue box).
- **Wrapped chocolates** → Hershey's Kisses/miniatures, individually wrapped, 24+.
""")
w("### 10c. ALWAYS BUY (regardless of game cuts), sized for ~30 people")
w("""- Hot cocoa mix (~30 servings), coffee (~12–15 servings) + creamer, ~2½–3 dozen cookies, 1 bag mini marshmallows, 1 can whipped cream, ~40 hot cups, napkins, stir sticks.
- Name tags ×30 (plus red and blue dot stickers or markers for team color).
- Gold star stickers (1–2 packs) for family stars.
- Index cards (1 pack) for questions/host notes.
- Optional: 2 poster boards (paper scoreboard + family-star poster) as a backup to the projector app.
- Wrapping paper: 3 rolls for the finale parcels + 1 for the curling boxes; clear tape 2–3 rolls.
- Optional: candy bars ONLY if Bryan's kitschy prize pile is under ~20 items.
""")
w("### 10d. BORROW from the church (do NOT buy)")
for it in s['items']:
    if it['category']=='borrow': w(f"- {it['name']}: {V(it['total'])}")
w("\n### 10e. Full catalog shopping list (every item, all approved games; for reference)\n")
w("| Category | Item | Qty | Unit $ | Line $ |\n|---|---|---|---|---|")
for it in s['items']:
    w(f"| {it['category']} | {it['name']} | {V(it['total'])} | {V(it['unitCostUsd']):.2f} | {V(it['lineCostUsd']):.2f} |")
w(f"\nCatalog totals: props ${V(s['propCostUsd']):.2f} · finale ${V(s['finaleCostUsd']):.2f} · hospitality ${V(s['hospitalityCostUsd']):.2f} · **grand total ${V(s['grandTotalUsd']):.2f}** (catalog hospitality was sized for 40 people; tonight ~30). Tonight's realistic spend with prizes already owned: **about $215** if all 11 games are kept, less with cuts.\n")

w("""## 11. PRIZES (ALREADY OWNED, do not buy)
- **$50 gift card** → the family with the most gold stars ("Family of the night").
- **$25 + $25 gift cards** → sealed in the center of each Pass the Present parcel (identical prize both sides, so a tie still works).
- **$25 gift card** → the winning team.
- **5 × $10 Starbucks** → best memory (most Remember Me answers), Candy Cane Grab champion, and 3 host picks (good sport, best last place, crowd favorite).
- **Kitschy items** → prize table: win a game, pick one.

## 12. ROLES (about 5 helpers)
- **Host/announcer:** Bryan (does not play)
- **Door / name tags:** 1
- **Cocoa, coffee, cookies:** 1
- **Scoreboard + family-star poster** (or runs the laptop): 1
- **Props / setup / reset / floor sweep:** 2
- **Projector & music** (laptop, speaker, playlist; stops the music for musical games): can be the scoreboard person.

## 13. BEFORE THE NIGHT
- Confirm date/time with the church; permission to move sanctuary chairs into a circle.
- Get RSVPs → assign teams (split families, mix ages) → pre-fill name tags.
- Shop (Section 10). Wrap the two Pass the Present parcels early (slow job).
- Make the 4-question mingle sign; prepare scoreboard + family-star poster (backup).
- Make hook poles (dowel + taped paperclip), cardboard arm-hole boards, cut bubble wrap into equal sheets, cut 3 lasso ropes and tie loops, wrap 3 curling boxes, pre-test the 6 flashlights then take them apart.
- Build a Christmas music playlist (for Candy Cane Grab and Pass the Present).
- Run the projector app once on the real screen.

## 14. DAY OF
- Make cocoa ahead (dispenser/thermos); coffee; cookies on a tray; cocoa table at the back, not in the circle.
- Chairs into one big circle; center table with a cloth.
- Stage props in labeled bins by block (Block 1–4 + Finale).
- Test projector, sound, flashlights. Trash can by the door. Sweep the floor after cotton, magnets, tape, wrappers.

## 15. OPEN DECISIONS (later, not tonight)
1. Final scoring regime: team points vs family stars; what the winning team receives.
2. Whether to alternate on-your-feet team games with sit-down family-turn rounds (equal turns per family, no buzzers).
3. How a one-person family takes turns (pass without penalty, or pick a helper).
4. Exact order of games and interludes after approvals/cuts.

## 16. Catalog assumptions (what numbers were estimated)
""")
for a in d['assumptions']: w(f"- **{a['id']}** ({a['topic']}): {a['what']}")
w("\n---\nSource: github.com/bryanerayner/family-game-night (branch `claude/youthful-carson-pi1uqh`): `data/reindeer-games.json` (catalog), `plans/2026-christmas.json` (order), `docs/narrative-2026-christmas.md` (screenplay walkthrough of the whole night), `app/` (projector + scoring app).\n")
open('docs/HANDOFF-for-voice-assistant.md','w').write('\n'.join(L))
print(len(L), 'lines')
