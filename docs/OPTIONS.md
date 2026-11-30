# Options to pick from

Everything below is built, tested and live. Each choice is switchable on the night, so nothing needs deciding ahead of time.

Live site: https://bryanerayner.github.io/family-game-night/

## 1. How the gift cards go out ($50, 3×$25, 5×$10)

The **Prize Ceremony** slide comes right before Goodnight. Press **J** before the first reveal to cycle the plans. Press **Space** to reveal one card at a time, smallest first, with the $50 last. The plan freezes at the first reveal. No envelopes needed: each card is revealed on screen. Hand it over as it flips. (Two-screen setup? The console shows the full list if you'd rather pre-stuff envelopes.) A dead-even tie gets a ready-made sudden-death question on screen: press the number of the family that answers first, or **C** for a coin flip.

| Plan | How it works | Best when |
|---|---|---|
| **Everybody Wins** (default) | The top 4 by points get the $50 and the three $25s. Every other family gets a $10 named for what it did best ("Trivia Titans", "Memory Masters", "Team Players"). Last place gets "Never Give Up". Leftover $10s go to category champions, then to **Host's Choice** cards (Good Sport, Crowd Favorite), and you type a name for those with **N**. | You want every family to leave with a card and a reason. **Recommended.** |
| **Podium** | A straight ranking: the biggest cards go to the highest scores. | It's a competitive crowd. |
| **Spotlight** | The $50 goes to the overall winner. The $25s go to the Trivia, Memory and Team champions. $10s cover the rest. | You want different kinds of play rewarded. |
| **Lucky Draw** (added after the event) | The top 3 by points get the $50 and two $25s. The last $25 is a 🍀 lucky draw among every other family, and the same scoreboard always draws the same family. $10s cover the rest. | You want a big surprise for a family that wasn't near the top. |

With 5 families, every family gets at least one card under all three plans, and the 9 cards always cover up to 9 families. In the Thanksgiving, Camp and New Year's shows, the ceremony already uses different prize sets. You set those in the show file.

## 2. Recording points fast: the Score Pad

Press **=**, or click ⚡ in the header, to open the score pad. You get a big tile for every family.

- Click a tile, or press **1–9**, for **+1**.
- **Shift**+click, right-click, or the −1 link removes a point.
- **Z** or **Backspace** undoes.
- **Shift+Q** / **Shift+W** (anywhere) give a team win to the left or right team. Plain Q/W do nothing, so a kid can't score by mashing.
- **Esc** or **=** closes the pad.

Trivia, Remember Me, contests and races already score themselves from the normal Space/N flow. The pad is for anything off-script, like a bonus point or a correction. Every change shows on screen and can be undone (**←** or **⌫**, up to 30 steps).

## 2b. Remember Me (after every trivia round)

- **Arrival:** the first slide, "Ask everyone!", shows all four questions while people come in.
- **Spotlight:** Space, then type 2–3 letters of a name and press Enter. Arrows or a click work too, and Enter on an empty box picks someone at random.
- **The point:** when someone shouts the right answer, press **their family's number** (the numbered chips on screen). One key. Want their name on screen? Space, their name, then Enter. **X** means nobody knew.
- **Own family:** the spotlight person's own family is greyed out and can't score.
- **One laptop:** in one-laptop present mode the picker is a slim strip along the bottom, so the room can't read it and nothing is spoiled.

## 2c. Host cue sheet

Press Ctrl+K and choose **"Print host cue sheet"**. It prints every trivia question *with its answer* in run order, plus what to press at each step. In one-laptop mode it's the only place you can see an answer before you judge it.

## 3. Looks (themes)

Press **Ctrl+K** (or **/**) for the command palette and type "Look". The choice is saved on this computer.

- **Keynote**: dark, bokeh lights and clean type. The current default.
- **Aurora**: a slow cyan and violet northern-lights sweep. Very calm on a big screen.
- **Storybook**: string lights, candy-cane bars and rounded type. The most "kids' Christmas" of the three.

## 4. Extra trivia (the "vault")

There are 23 bonus rounds in the library, marked *optional*. Two are already in the run order: **Movie Quotes** after the mid-show board, and **Finish the Carol** before Pass the Present. Skip either one with **]** if time is short. The rest can be added anywhere by putting their id in `shows/2026-christmas.json`:

`nativity-trivia`, `around-the-world`, `emoji-christmas`, `by-the-numbers`, `reindeer-trivia`, `kids-trivia-2`, `carol-stories` (who wrote the carols), `movie-characters`, `kids-trivia-3`, `christmas-scripture` (finish the verse), `santa-names` (Santa around the world), `christmas-treats`, `christmas-music` (Nutcracker, Messiah, carols), `christmas-people` (Simeon, Anna, Zechariah…), `winter-wonders` (kids), `tradition-origins` (Christmas history), `church-calendar` (Advent to Epiphany), `polar-animals` (kids), `around-the-house`, `snowman-fun` (kids), `christmas-colors` (littlest kids). Added on the night: `charlie-brown-christmas` (the 1965 special), `polar-express` (book + movie), `elf-movie` (Buddy the Elf), `song-characters` (who’s in the song, good for kids), `toy-box` (classic toys), `name-the-movie` (name it from the plot), `bible-animals` (kids), `parables` (stories Jesus told), `bible-who-am-i`, `christmas-math` (kids), `fruit-of-the-spirit`, `snack-attack` (food), plus `finish-the-carol-2`, `lights-of-christmas`, `winter-weather` and `all-about-rudolph`. All of them are in the `2026-christmas-trivia` lineup, and every answer is on the printable cue sheet.

## 4b. Helper phone (added the night of the event)

`?view=helper` (https://bryanerayner.github.io/family-game-night/?view=helper) is a read-only run sheet for a second person's phone. It shows:

- the timeline, with the physical games highlighted
- for each segment: SET UP, PROPS, who plays and the rules, in big text, plus the host notes
- Prev/Next buttons and swipe, search by name, and **⏭ Next game to set up**

It never touches the show. Open it in the same browser as the host and it also shows "Now playing".

## 4c. Fixes from the per-game QA pass

**Live on the night:**
- **Fast clicks:** no more blank or stuck slides when you click quickly through a transition.
- **Candy Cane Grab:** Enter on an empty player count keeps the current count.
- **Mouse and keys:** a double-click counts once, and a held key fires once. Right-click never opens the browser menu.
- **Timers:** the clock shows **TIME!** at 0:00.
- **Pass the Present:** a tie is now Shift+V.
- **Standings:** the headline names the team that won the most heats.
- **Trivia:** Home Alone, Grown-ups and Nativity questions corrected.

**On the branch afterwards:**
- **Remember Me:**
  - random picks never repeat a person, and the question is drawn separately
  - E spins only the question
  - no scoring until the reels land
  - a "Nobody remembered!" end state
- **Pass the Present:** clickable team columns with 1 and 2 badges.
- **Finish the Jingle:** the "Eggo" jingle, which gave itself away, is replaced.
- **Candy Cane Grab:** the counter reads "N still in" (no more "2 player left" while it animates). The winner's name stays up in later heats ("Heat 2 · Ava wins!"). The heading no longer says "5–8 players".
- **No double standings:** when the next slide is the big board, the in-between standings screen is skipped. The board animates the new points itself.
- **Pass the Present tie:** if both teams tear their last layer on the same stop, press 1 then 2 (or 2 then 1) within about 5 seconds and both teams win. Shift+V still works too.
- **T timer:** during a game with its own clock, the T chip sits below that clock instead of on top of it. It says TIME! at zero, then leaves the screen after a few seconds. Team tiles show the team name once, not twice.
- **Typed line-ups:** a cut-off name ("Wal") finds the right person. Anyone not on tonight's family list gets a host-only warning that their team was guessed, and the prompt says how to fix it ("Name:R").
- **One-press scoring:** in every timed contest, press the winner's number (or click their tile) the moment it's decided. That stops the clock and scores in one press, with no Space first. The +1 badge now shows only on the actual winner's tile.
- **Gift cards:** a champion title (Trivia Titans, Memory Masters, Team Players) now goes only to the family that really led that stat. Runner-ups get an honest title (Quiz Whizzes, Great Listeners, Team Spirit), no family gets a third card, and "Best Last Place" is gone from the host's-choice titles.

## 5. Other shows (the engine works beyond Christmas)

Press **Ctrl+K**, type "Open show". Each show has its own teams, look, decorations, games and prize plan.

| Show | Look | Highlights |
|---|---|---|
| `2026-christmas` | Keynote | Tonight's show |
| `2026-christmas-short` | Keynote | **Express lineup, about 60 min**: 6 team games, 4 trivia rounds, 2 Remember Me, ceremony |
| `2026-christmas-trivia` | Keynote | **Sit-down trivia night**: 12 trivia rounds, 3 Remember Me, just 2 active games (good for a small room or bad weather) |
| `summer-camp-olympics` | Aurora | Red Foxes vs Blue Bears: egg & spoon, three-legged race, tug of war, musical beach towels, camp trivia, relay |
| `thanksgiving-feast-games` | Storybook | Gobblers vs Pie Crusts: pass the pumpkin, cranberry toss, harvest trivia, a thankful moment |
| `youth-bible-bowl` | Keynote | Lions vs Lambs: sword drill, books in order, Old/New Testament and "Who said it?" trivia, verse relay |
| `new-years-eve` | Aurora | Sparklers vs Confetti: balloon keep-up, cup stack, year-in-review trivia, "Whose resolution?" memory round |
| `easter-family-games` | Storybook | Lilies vs Lambs: Egg Grab (the Candy Cane Grab engine with eggs), egg & spoon, bunny-hop pairs, the Easter story, spring trivia, egg-hunt relay finale |
| `backyard-field-day` | Aurora | Watermelons vs Lemonades (church picnic): sack race, water balloon toss, frisbee golf, musical hula hoops, summer and Genesis trivia, picnic relay |
| `valentines-family-social` | Storybook | Sweethearts vs Cupids: candy-heart tower, cupid’s arrow toss, pass the heart (straws), musical hearts, “Love one another” Bible round, unwrap-the-valentine finale |
| `vbs-kickoff` | Aurora | Shields of Faith vs Swords of the Spirit (VBS family night): cape relay, David’s stone toss, Walls of Jericho cup build, Hero Freeze (the musical-chairs engine with a “🧊 FREEZE!” call), Bible heroes and Armor of God trivia, hero relay |

Switching between the three Christmas lineups keeps your family roster (scores start fresh), so you can change your mind on the day without retyping names. Every show is played start to finish and fuzzed with random key mashing in the automated tests, so a new show file that passes `npm test` is safe to use.

## 6. If something goes wrong

- **Reload the page.** Scores, teams and position all come back.
- **B** blacks out the projector. **←** undoes the last step or scoring change. **?** shows every key.
- The site works offline after the first visit.
