// What the CROWD reads on the rules slide. Short, friendly, and true to how the app scores:
// the winner's TEAM wins the game and every family on that team gets +1.
// (The planning catalog's rules are kept in the host-only notes.)
export const WIN_LINE = 'Your team wins → every family on your team gets +1'
export const CROWD_RULES = {
  'candy-cane-grab': ['Walk around the table while the music plays (walk, don’t run!)', 'Music stops → grab ONE candy cane and hold it up', 'No cane? You’re out (just this game!) · no pushing, diving or pulling', 'Last one holding a cane wins it for their team'],
  'hook-the-ornaments': ['Kids hook with the mini candy canes, grown-ups with the JUMBO ones', 'Hook an ornament (no hands!) and carry it to your team’s box', 'One ornament per trip · dropped it? Hook it again', 'Most ornaments in your team’s box wins it for the team'],
  'squat-a-duck': ['Hook 3 ornaments off the floor, ribbon tied at your waist', 'Hands steady the ribbon, no steering', 'Little kids need just 2 · chairs are fine', 'First to finish wins it for their team'],
  'jingle-bell-sort': ['Sort the bells into cups by color', 'Oven mitts on the whole time!', 'Wrong color in a cup? That cup goes back in the pile', 'First to finish wins it for their team'],
  'oven-mitt-unwrap': ['Unwrap the gift with oven mitts on', 'Mitts stay on, even for the tape', 'Hold the gift up high when you’re done', 'First gift in the air wins it for their team'],
  'bottom-up-gift-tower': ['Build a tower of boxes from the bottom up', 'It has to stand on its own', 'Little kids build 5 boxes', 'First tower standing wins it for their team'],
  'present-curling': ['Slide your present toward the X. Push it, don’t throw it!', 'One slide each, no running start · little kids slide from the closer line', 'Closest to the X wins it for their team'],
  'reel-in-the-gift': ['Pairs: wind the spool to reel the gift across the line', 'Only the spool moves the gift', 'Kids turn, grown-ups hold the table', 'First pair home wins it for their team'],
  'lasso-the-gift': ['Pairs: toss the loop underhand over your gift box', 'It has to land from your line, no walking it over', 'Missed? Reel it in and toss again', 'First pair to pull the box back over the line wins it for their team'],
  'pass-the-snowballs': ['Front of the line scoops snowballs into a cup', 'Pass it back, over your head or side to side', 'Last person dumps it in the bowl · dropped ones go back', 'First line to the tape mark wins it for their team'],
  'snow-sponge-pass': ['Hands through the cardboard, and they stay there!', 'Pass the sponges down the line into your bin', 'Dropped one? A helper puts it back at the start', 'First line with 6 in the bin wins it for their team'],
  'balloon-cup-carry': ['Blow up a balloon inside a cup and carry the cup across', 'No hands on the cup!', 'Little kids move 3 cups', 'First to land 4 cups wins it for their team'],
  'no-mean-feet': ['Stack 5 cups using only your feet', 'It has to stand on its own', 'Kids stack 3 · sitting out is fine', 'First tower standing wins it for their team'],
  'cocoa-can-tower': ['Stack 4 cans without touching them', 'It has to stand on its own', 'Kids stack 3', 'First tower standing wins it for their team'],
  'christmas-domino-run': ['Place one domino, run to the back of the line', 'Knocked it over? Rebuild from the break', 'Tip it over to finish', 'First clean run wins it for their team'],
  'snowball-on-a-plate': ['Carry the snowball on a plate down the path', 'No hands holding the ball! Dropped it? Put it back and keep going', 'Set it on the gift box at the end', 'First one to make it stay wins it for their team'],
  'spaced-out-snowflakes': ['Spread the magnets out on your plate', 'Not one may touch another', 'Kids get fewer magnets', 'First to finish wins it for their team'],
  'pop-the-wrap': ['Pop every bubble on your sheet, fingers only', 'Done? Hold it up high, the host checks it', 'Little kids get a half sheet', 'First to finish wins it for their team'],
  'let-there-be-light': ['Put the flashlight together', 'Make it shine!', 'Never shine it in anyone’s eyes', 'First light on wins it for their team'],
  'stocking-dunk': ['Pairs: toss a ball into the stocking', 'Underhand only · switch tossers anytime', 'Kids stand closer', 'First pair to land one wins it for their team'],
  'pizza-stack': ['Pairs: carry the stack of boxes along the path', 'Drop it? Stack it and keep going', 'First pair home wins it for their team'],
}
export const FINALE_RULES = ['Pass the present while the music plays. Don’t throw it!', 'Music stops → whoever holds it tears off ONE layer', 'Find a chocolate? It’s yours!', 'First team to the middle wins: +3 for every family on that team']

/** Host scripts are read aloud: make their scoring line match the app. */
export function fixScript(text = '', id = '') {
  return text
    .replace(/(?:The )?[Ll]ast [^.]*?scores no points this round\./g, id === 'present-curling' ? 'Closest to the center wins it for their team!' : 'First one done wins it for their team!')
    .replace(/Whoever ends up farthest from the center scores no points this round\./g, 'Closest to the center wins it for their team!')
    .replace(/Then the two or three farthest from the center slide again\. ?/g, '')
    .replace(/wins 20 points\./g, 'wins, and every family on that team gets 3 points.')
}
