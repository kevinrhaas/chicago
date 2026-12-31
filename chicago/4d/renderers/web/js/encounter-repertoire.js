// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lines for a walk in town. All dialogue, props, markings and errands are dramatic
 * reconstruction. Settings follow data/scenes and data/treks (including the two
 * different 1893 districts). Trades draw on the card's calling or a known role.
 * No object or line is evidence about its bearer.
 */

// A short exchange tied to a sight the visitor can look for. Keep the first
// paragraph self-contained for people whose records say nothing of their life.
export const STREETS = {
  '1812': {
    date: '1812-08-14', marks: ['cord', 'wood', 'stone'],
    q: 'How do you read the river?',
    reply: 'Watch a bit of wood drift past you. The wind on the lake and the water in the river may have quite different ideas.',
    stories: [
      'I once made a little boat of bark and set it in the river. The wind caught it and brought it back to the very spot where I stood.',
      'I can tell the lake is near with my eyes shut. Even when the water lies still you hear the little stones draw back down the shore.',
      'There was a long silence on the river once. Then somebody dipped a paddle on the far bank and I could hear every drop come off it.',
    ],
    child: 'I found a piece of driftwood shaped like a little canoe. I gave it a sail made of a leaf.',
  },
  '1835': {
    date: '1835-07-01', marks: ['wood', 'cord', 'paper'],
    q: 'What are the Forks?',
    reply: 'The two branches of the river come together there. Say which bank you mean when you arrange to meet somebody!',
    stories: [
      'I once stood on one bank at the Forks, waving my hat. The person I wanted was on another bank doing just the same. Neither of us had thought to say which side.',
      'I tried to cross a muddy street on a loose board. Got across dry enough. My shoe went home with the board.',
      'I used to judge a load by the creak of the wagon. Then I heard an empty one squeal all the way up from the river.',
    ],
    child: 'I tried to follow a wagon without stepping in the mud. I got three steps. On the fourth I lost a shoe.',
  },
  '1871': {
    date: '1871-10-08', marks: ['ticket', 'cord', 'paper'],
    q: 'How do you get across town?',
    reply: 'Watch the horse cars. I look for the tracks first and ask the conductor where the car goes before I get aboard.',
    stories: [
      'The other day I made a race of it with a horse car. I was ahead for half a block. Then I had to stop to let a wagon pass.',
      'I thought I knew every sound on State Street. Yesterday I heard a bird above the wheels and bells and had to stop to listen.',
      'I had a parcel to fetch on Lake Street. I came home with a book as well. I ought to know better than to pass the booksellers with money in my pocket.',
    ],
    child: 'I count the horses on the street. If I see two white ones together I get to start all over again.',
  },
  '1893': {
    date: '1893-07-01', marks: ['guide', 'ticket', 'ribbon'],
    q: 'Where can I rest my feet?',
    reply: 'You can hire a rolling chair. A guide will push it for you if you pay a little more. I would ask the price first.',
    stories: [
      'I thought the fair would fit into a day. I spent half an hour just watching the other visitors by the Grand Basin.',
      'I folded my plan of the grounds so the place I meant to visit was on top. Now I need someone to tell me which way to hold it.',
      'When the sun catches the white buildings, I look down at their reflections in the water. There is a whole second fair in the basin.',
    ],
    child: 'I tried to draw the fair. I ran out of paper before I got halfway down the Midway.',
  },
  '1893_downtown': {
    date: '1893-07-01', marks: ['ticket', 'guide', 'paper'],
    q: 'How do I reach the fair?',
    reply: 'Look for the elevated train at Congress Street. It goes down to Jackson Park. Have a nickel ready.',
    stories: [
      'I was counting the cars on the elevated when a stranger asked for the way to the fair. I pointed straight up. We both laughed.',
      'I went down State Street looking for a friend in a straw hat. Every second person seemed to be wearing one.',
      'There is a great deal to see just standing by the river. I spent so long watching a little tug that I quite forgot the time.',
    ],
    child: 'I like the rumble of a train going over my head. You can feel it right down to your toes.',
  },
  '1904': {
    date: '1904-07-01', marks: ['card', 'ribbon', 'paper'],
    q: 'Why walk along Eighteenth?',
    reply: 'Look at the Glessner house from Prairie Avenue, then turn the corner. See how many doors you can find on Eighteenth.',
    stories: [
      'I had a letter for a house on Prairie Avenue. I walked the length of the front admiring the stone and went straight past the door.',
      'There is a stretch of Eighteenth Street where I always slow down. I like to see how a carriage gets through a doorway with inches to spare.',
      'I once gave directions by the sound of a piano coming through a window. Of course the playing stopped the minute I pointed.',
    ],
    child: 'I made a game of finding the biggest door on the street. The horses have us all beaten.',
  },
  '1933': {
    date: '1933-07-01', marks: ['guide', 'ticket', 'card'],
    q: 'How do I cross the lagoon?',
    reply: 'Look for the two tall towers of the Sky Ride. You can go across in a rocket car, or walk over by the Venetian Bridge at the south end.',
    stories: [
      'I meant to walk across to the island. Then a rocket car went sailing over my head and I spent ten minutes wondering how the view looked from up there.',
      'Somebody asked me to describe the fair in a letter. So far I have filled one whole page with the colors.',
      'I tried to make myself heard above the men calling out on the Midway. In the end I waved a folded program and my friends spotted me right away.',
    ],
    child: 'I wanted to ride in a rocket car. Then I saw how high up the cables were. I think I want to watch one go across first.',
  },
  other: {
    marks: ['stone', 'cord', 'wood'],
    q: 'How do you find your way?',
    reply: 'I look behind me when I turn a corner. That way I know what to look for on the way back.',
    stories: ['I once set out to find a friend and came back to the very place I had started. There was my friend, looking for me.'],
    child: 'I found a smooth stone. One side shines when you wet it.',
  },
};

// A matched detail completes each exchange. The second speaker can identify it
// by inspection alone. They never claim to know a stranger or their history.
export const MARKS = {
  wood: {
    label: 'Wooden tally', clue: 'A deep middle notch',
    hint: 'Count the cuts on this stick. Three, with the middle one cut deep. Can you tell what made it?',
    give: 'Here. Run a thumb across the cuts and see what you make of them.',
    reply: 'There! The middle cut goes right across the grain. Somebody made that with a knife.',
    thanks: 'A knife cut, then! I thought the wood had split. Thank you for settling it.',
  },
  cord: {
    label: 'Knotted cord', clue: 'One knot conceals another',
    hint: 'This cord looks as if it has a knot at either end. Feel the thicker one. How many do you suppose there are?',
    give: 'Take the cord. Mind you leave the knots as they are.',
    reply: 'Three knots. The big one has a little one tucked inside it. Feel there, under my finger.',
    thanks: 'Three knots after all. I’ll remember that little trick. Much obliged.',
  },
  stone: {
    label: 'Striped pebble', clue: 'A stripe goes round the edge',
    hint: 'See the white line on this little stone? Turn it over and look where the line goes.',
    give: 'You can have it. Turn the pale side up.',
    reply: 'The stripe comes all the way around. Both ends meet right here.',
    thanks: 'A whole ring of white! I never saw where the ends came together. Thank you.',
  },
  paper: {
    label: 'Folded paper', clue: 'An ink blot has a twin',
    hint: 'I found two spots of ink on this paper. One is pale and one is dark. How do you account for that?',
    give: 'Here it is. Try folding it along the crease.',
    reply: 'The two spots meet when you fold it. The paper was shut while the ink was still wet.',
    thanks: 'Folded while it was wet. Of course! You’ve saved me a good deal of puzzling over that.',
  },
  card: {
    label: 'Calling card', clue: 'A faint line below the name',
    hint: 'There is a line under the name on this calling card. You have to hold it sideways to see it.',
    give: 'Here, hold the card by the edges. The marks take a good eye.',
    reply: 'That line is writing. Somebody wrote on a sheet of paper with this card underneath.',
    thanks: 'Someone must have used the card as a writing board. Well spotted, and thank you.',
  },
  ticket: {
    label: 'Ticket stub', clue: 'Only half a hole',
    hint: 'Have a look at the edge of this ticket. What do you suppose made that little half circle?',
    give: 'Here is the stub. You can see the mark more easily against the light.',
    reply: 'A ticket punch! The hole went across the place where they tore off the stub.',
    thanks: 'A punch through both halves! I’d been looking at the wrong edge. Thank you.',
  },
  guide: {
    label: 'Page from a guide', clue: 'Two pencil marks on a plan',
    hint: 'See the cross on this little plan of the fair? Somebody has marked a second place as well. I nearly missed it.',
    give: 'Take the plan. Open out that last fold carefully.',
    reply: 'There is a second cross under the fold. See the faint line joining the two?',
    thanks: 'A line between the crosses! Now I can see which two places went together. Thank you.',
  },
  ribbon: {
    label: 'Blue ribbon', clue: 'A dark patch in a fold',
    hint: 'This ribbon used to be a different shade of blue. Can you tell where I saw the old color?',
    give: 'Take the ribbon and smooth it out. Have a look inside the fold.',
    reply: 'The fold kept the sun off this bit. What a deep blue it was!',
    thanks: 'So the sun did it. I’ll put the rest of the ribbon away in a drawer. Thank you.',
  },
  swatch: {
    label: 'Cloth sample', clue: 'A row of little holes',
    hint: 'This bit of cloth looks quite plain until you hold it up to the light. What ran along that edge?',
    give: 'You may have the sample. Look at the edge where the thread is gone.',
    reply: 'A seam went along here. The stitches are out, but the holes are as regular as teeth.',
    thanks: 'The marks of an old seam! That explains why the edge was so straight. Much obliged.',
  },
  chalk: {
    label: 'Chalked scrap', clue: 'A smudge beside a figure',
    hint: 'This figure looks like a three. See that bit of chalk dust on the left?',
    give: 'Here, keep your fingers off the chalk. It rubs away so easily.',
    reply: 'That was an eight before it got rubbed. You can still see the left half.',
    thanks: 'An eight after all. Imagine what a difference that would make in a bill! Thank you.',
  },
};

// A working detail for an explicit occupation. No matching by name, sex,
// community or wardrobe. Specific trades precede broader library roles.
export const TRADES = [
  [/\b(boatman|engage|sailor|vessel|tugman|tug captain|seaman|bridge tender)\b/, 'cord',
    'A wet rope will tell you at once if you tied a poor knot. Getting a good one undone with cold hands is the real trick.'],
  [/\b(longshoreman|laborer|labourer|porter|freight handler|lumber shover)\b/, 'wood',
    'Two people can lift a good deal if they lift together. I always ask which one is going to give the word.'],
  [/\b(carpenter|joiner|cooper|cabinetmaker|wheelwright|woodworker)\b/, 'wood',
    'I save the little offcuts. A scrap of wood under a short leg can make a whole table sit still.'],
  [/\b(soldier|private|corporal|sergeant|militia|army officer)\b/, 'wood',
    'Stand still long enough on watch and you learn to tell one footfall from another. I can hear a loose sole a good way off.'],
  [/\b(blacksmith|smith|machinist|moulder|stonecutter|mechanic)\b/, 'chalk',
    'I like a tool with a worn handle. Pick it up and your hand falls just where the last fellow kept his.'],
  [/\b(dressmaker|milliner|tailor|laundress|needlewoman|seamstress|clothier|ladies maid)\b/, 'swatch',
    'When I have two bits of cloth to match, I take them to the window. A poor light can make the worst match look perfect.'],
  [/\b(groom|coachman|drayman|teamster|horseman|driver|stableman)\b/, 'cord',
    'I go over the harness with my fingers. You can feel a weak place in a strap long before you can see it.'],
  [/\b(teacher|schoolteacher|governess|tutor)\b/, 'chalk',
    'A pupil once asked me how many grains of chalk it took to write a word. That kept us both thinking.'],
  [/\b(printer|editor|newsboy|newspaperman)\b/, 'paper',
    'The smell of fresh ink clings to everything. I found the print of my thumb on a clean collar once.'],
  [/\b(innkeeper|hotel keeper|boarding keeper|tavern keeper|baker|cook|waitress|waiter|refreshments)\b/, 'swatch',
    'The moment you set a plate down, somebody wants a different one. I like the quiet after the last dish is put away.'],
  [/\b(maid|housemaid|chambermaid|domestic|butler|housekeeper|servant|steward|valet|footman)\b/, 'swatch',
    'A room can look quite clean until the sun comes in low. Then every speck of dust puts on a little show.'],
  [/\b(clerk|bookkeeper|merchant|grocer|trader|salesman|postmaster|attorney|lawyer)\b/, 'paper',
    'An extra stroke of the pen can make a one into a seven. I like to read a figure back aloud before I put the book away.'],
  [/\b(ticket seller|ticket|conductor|usher|gate attendant|ride attendant|operator)\b/, 'ticket',
    'People have a habit of putting tickets in the safest possible pocket. Then they have to remember which pocket that was.'],
  [/\b(guard|police|policeman|guide|chair attendant|grounds worker)\b/, 'cord',
    'People ask the way most often just as they come in sight of the place. It is a pleasure to turn them round and point.'],
];

// Phrases visitors may use instead of the printed question. Every alias
// points into the speaker's already-filtered list. It grants no new lines.
export const ASK_TERMS = {
  'a12-so-boredom': /\b(drill|soldiers? duties)\b/,
  'a12-so-food': /\b(feed|rations?|soldiers? food)\b/,
  'a12-pw-rice': /\bwild rice\b/,
  'a12-pm-sugar': /\b(sugar|maple)\b/,
  'a12-pm-river-mouth': /\b(name of the river|river called|river name)\b/,
  'a35-mark-sauganash': /\b(sauganash|hotel|billy caldwell)\b/,
  'a35-mark-ferry': /\b(ferry|scow)\b/,
  'a35-allen-sand': /\b(sand|harbou?r|dredg\w*|piers?)\b/,
  'a35-juliette-supper': /\b(suppers?|dinner guests?)\b/,
  'a35-juliette-mother': /\b(mother in law|husbands mother|old fort)\b/,
  'a35-johnh-agent': /\b(agent|annuity|removal)\b/,
  'a35-flynn-brothers': /\bbrothers?\b/,
  'a35-mahoney-medal': /\bmedal\b/,
  'a35-caldwell-justice': /\bjustice\b/,
  'a35-hogan-letters': /\bletters?\b/,
  'a35-newberry-north': /\b(buy\w* land|land purchase)\b/,
  'a35-couch-tremont': /\btremont\b/,
  'a35-greene-desertion': /\bdesert(ion|ers?)\b/,
  'a35-robinson-mackinac': /\bmackinac\b/,
  'a35-clybourne-treaty': /\b(feeding|treaty)\b/,
  'a35-tm-canal': /\bcanal\b/,
  'a35-tm-mud': /\bmud(dy)?\b/,
  'a35-tm-stage': /\bstage ?coach(es)?\b/,
  'a35-tm-frame': /\b(framing|building houses|build houses)\b/,
  'a35-tw-washing': /\b(washing|laundry)\b/,
  'a35-tw-prices': /\b(prices|cost of living)\b/,
  'a35-so-pay': /\b(pay|wage|wages|earn)\b/,
  'a71-gm-palmer': /\b(palmer|new hotel)\b/,
  'a71-gm-dry': /\b(rain|dry|drought)\b/,
  'a71-ts-car': /\bhorse ?cars?\b/,
  'a04-frances-journal': /\b(journal|diary)\b/,
  'a04-frances-silver': /\b(silver|silversmithing|needlework)\b/,
  'a04-md-bells': /\bbells?\b/,
  'a04-ck-ice': /\b(ice|refrigeration)\b/,
  'a04-ld-irons': /\biron(s|ing)?\b/,
};
