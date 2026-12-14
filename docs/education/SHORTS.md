# Script of Play: short video ideas

Ideas for a regular series of vertical short videos (Instagram Reels, YouTube
Shorts, TikTok) that take one exercise from a game design textbook and act it
out with a game made in Natyalipi. One idea, one game, under 60 seconds.

The books are named so viewers can go and read them; the videos describe the
idea in their own words and do not quote or reproduce the books. Every game
named here is playable on [natyalipi.com](https://natyalipi.com), so each
video ends on a link where the viewer can try the exercise themselves.

## The format

- **Length:** 30 to 55 seconds. 9:16, 1080 x 1920.
- **Layout:** the games are landscape, so stack them: the game fills the top
  two thirds, captions and a running "exercise card" the bottom third. For
  before/after ideas, stack the two versions on top of each other.
- **Shape of every episode:** a hook in the first two seconds (a question or a
  surprising before/after), the idea in one sentence, the game showing it, the
  exercise for the viewer, and the book on the end card.
- **Recording:** open `natyalipi.com/examples/play.html?demo=<id>&splash=0` to
  skip the intro, size the browser so the canvas is 1080 wide, and screen
  record. The tutorials (`/examples/learn.html`) are good for live-coding
  episodes, because the code and the stage sit side by side.
- **Captions on.** Most short video is watched muted; every beat needs its
  words on screen. Chiptune audio from the game is a bonus, not the message.
- **Cadence:** two a week works; the twelve below are six weeks. Alternate a
  "watch" episode (play footage) with a "build" episode (a tutorial step live).
- **End card:** the game's name, "play it free at natyalipi.com", the book
  title and author.

## 1. Juice it or lose it

- **Game:** Pong (`pong`), and the Rally tutorial
- **Book:** Steve Swink, *Game Feel*
- **Idea:** How a game feels comes from feedback: sound, sparks, speed-up and screen response, not from the rules.
- **Hook:** Two copies of the same paddle game, stacked. "Same rules. Which one would you keep playing?"
- **Beats:**
  1. Top: Rally tutorial at step 3, no sound, no sparks. Bottom: the step 4 solution with beeps, sparks and speed-up.
  2. Caption each piece of feedback as it is added: beep on bounce, sparks on hit, 5% faster per hit.
  3. Cut to Pong at full polish: lettered paddles, banner scores.
- **Exercise:** Take any game you like and list every bit of feedback a single jump or hit produces. Then imagine it with all of them removed.
- **Ask viewers:** Which one effect would you add first?

## 2. Change one rule

- **Game:** Unspell (`unspell`)
- **Book:** Tracy Fullerton, *Game Design Workshop*
- **Idea:** A game is its formal elements: players, objectives, procedures, rules, resources, boundaries. Changing one rule changes the whole game.
- **Hook:** "This wall is just the word WALL. Watch what happens when I take a letter out."
- **Beats:**
  1. Show a level where WALL IS STOP is spelled on the board, and the @ bumps into the wall.
  2. Pull a letter out of STOP; the sentence breaks and the @ walks straight through.
  3. Spell a new sentence from loose letters and the same board plays as a different game.
- **Exercise:** Pick a playground game (tag, hide and seek). Change exactly one rule, and predict what players will do differently before you try it.
- **Ask viewers:** What one rule would you change in chess?

## 3. The lens of the toy

- **Game:** Rigid sandbox (`rigid-sandbox`)
- **Book:** Jesse Schell, *The Art of Game Design: A Book of Lenses*
- **Idea:** Before it has goals, is it fun to just play with? A good toy makes a good game easier.
- **Hook:** "No goal, no score, no way to win. Why can't I stop playing with this?"
- **Beats:**
  1. Fling crates and balls; switch materials from ice to rubber.
  2. Caption: "a toy is something you play with; a game is a toy with a goal."
  3. Add a goal live in voiceover: "now stack three crates before the ice slides them off."
- **Exercise:** Take a toy you can play with for 30 seconds with no goal. Then add one goal and one rule, and see what changes.
- **Ask viewers:** Name a game that would still be fun with the goal taken away.

## 4. Loops that run away

- **Game:** Runestead (`runestead`)
- **Book:** Ernest Adams and Joris Dormans, *Game Mechanics: Advanced Game Design*
- **Idea:** A game's economy is loops. A positive loop (more workers, more wood, more workers) snowballs; a negative loop or a cap brakes it.
- **Hook:** "My village doubled in two minutes. Here's the loop that did it, and the one that stopped it."
- **Beats:**
  1. Workers cut wood; wood buys huts; huts allow more workers. Draw the loop as an arrow cycle over the footage.
  2. The brake: each hut houses only five more, so growth stalls until wood goes to housing instead of soldiers and towers.
  3. Show both loops drawn side by side.
- **Exercise:** Draw the main resource loop of a game you play. Mark it plus (it grows itself) or minus (it holds itself back). Where is the brake?
- **Ask viewers:** What game has a loop with no brake?

## 5. In the flow channel

- **Game:** Ringward (`ringward`)
- **Book:** Jesse Schell, *The Art of Game Design* (on flow, after Mihaly Csikszentmihalyi)
- **Idea:** Players stay engaged when challenge rises with skill: too easy is boring, too hard is anxious.
- **Hook:** A tension meter in the corner climbs as the foes close in. "This is what good pacing looks like."
- **Beats:**
  1. Early wave: few foes, a relaxed swing of the paddle. Meter low.
  2. Later wave: foes from every side, frost towers working. Meter high.
  3. A breather between waves: the meter drops. Caption: "rest is part of the rhythm."
- **Exercise:** Play three rounds of any game and rate your tension 1 to 5 every 30 seconds. Plot it. Does it rise in waves or flatline?
- **Ask viewers:** What game paces its difficulty perfectly?

## 6. Teach without words

- **Game:** Wickrun (`wickrun`)
- **Book:** Anna Anthropy and Naomi Clark, *A Game Design Vocabulary*
- **Idea:** Level design is a conversation: the first rooms teach the player's verbs without a single line of text.
- **Hook:** "There's no tutorial in this level. So how does everyone know to jump?"
- **Beats:**
  1. The opening of The Quarry Steps: what the player sees first, and what they try first.
  2. Freeze on each hazard (a gap, lava, a mite) where it first appears, and caption what makes that first meeting safe or readable.
  3. A brazier relit as a checkpoint: you learn it by doing it once.
- **Exercise:** Sketch a first room that teaches one verb (jump, push, hide) with no text. What happens if the player gets it wrong?
- **Ask viewers:** Which game taught you its controls best?

## 7. Light leads the way

- **Game:** Torch cellar (`torch-cellar`), and Shadow caster (`shadow-caster`)
- **Book:** Christopher Totten, *An Architectural Approach to Level Design*
- **Idea:** Players walk toward light. Lighting is level design: it guides the eye and the feet.
- **Hook:** A dark cellar, one torch in the far corner. "Where do you want to go?"
- **Beats:**
  1. The lantern walks; pools of colored light show the rooms.
  2. Place a single light by a doorway, and the path reads at once.
  3. Shadow caster: the sentries only see what has a clear line of sight. Light is also danger.
- **Exercise:** Draw a floor plan of three rooms. Using only where you put lights, lead a player to the exit.
- **Ask viewers:** Light as a guide or light as a threat: which game uses it best?

## 8. Meaningful play

- **Game:** Turnstone (`turnstone`)
- **Book:** Katie Salen and Eric Zimmerman, *Rules of Play*
- **Idea:** Play is meaningful when every action has a result you can see and that matters later in the game.
- **Hook:** "These two ledges are nowhere near each other. Watch."
- **Beats:**
  1. Turn the world a quarter; in the flat view the two ledges now line up.
  2. The marble rolls across a gap that is only closed from this angle.
  3. A domino machine moves only while you face its side: the turn has a visible result and a later one.
- **Exercise:** Pick an action in a game you know. Is its result easy to see? Does it change anything later? Redesign one that fails either test.
- **Ask viewers:** What game action feels meaningless?

## 9. Big patterns from small rules

- **Game:** Driftchord (`driftchord`)
- **Book:** Katie Salen and Eric Zimmerman, *Rules of Play* (on emergence)
- **Idea:** Emergence: thousands of motes follow three simple rules, and rivers, eddies and music come out of them.
- **Hook:** "Each dot follows three rules. That's all. Then this happens."
- **Beats:**
  1. Write the three rules over a still frame: drift, follow arrows, fall into wells.
  2. Place arrows and wells; streams form and fill a jar.
  3. Each full jar brings in a layer of the song.
- **Exercise:** Write three rules for a crowd (birds, shoppers, ants). Play them out with coins on a table or friends in a room. What pattern appears that no rule mentions?
- **Ask viewers:** Name an emergent moment from a game you played.

## 10. What they can't see

- **Game:** Typecast (`typecast`)
- **Book:** Brenda Brathwaite and Ian Schreiber, *Challenges for Game Designers*
- **Idea:** Hidden information makes guessing, bluffing and reading the other player possible. Show everything and the game changes.
- **Hook:** "Same card duel, played twice. Once with my hand on the table."
- **Beats:**
  1. A duel against the drone with hidden hands: you deploy and wonder.
  2. Caption the same duel with every card shown: it becomes a puzzle.
  3. End on the printed dot-matrix captain's log of the match.
- **Exercise:** Play a card game you know with all hands face up. Is it still fun? What did the hidden information do?
- **Ask viewers:** Which game would be better with nothing hidden?

## 11. Choices that cost

- **Game:** Liar's Compass (`liars-compass`)
- **Book:** Janet Murray, *Hamlet on the Holodeck*
- **Idea:** Agency is the feeling that your choices shape what happens. A choice with no cost is not a choice.
- **Hook:** "Is this claim a lie, or something worse?"
- **Beats:**
  1. The fact-checker sorts a claim into honest, lie or the third bin.
  2. Show why the call is hard: a liar has to track the truth, a bullshitter does not care about it.
  3. Caption: "a good choice costs you something either way."
- **Exercise:** Write a two-option choice for a story where both options lose the player something they want.
- **Ask viewers:** What game choice stayed with you?

## 12. Ten glyphs of mood

- **Game:** Lamplight tutorial, and the Lit cube (`cube`)
- **Book:** Jesse Schell, *The Art of Game Design* (on aesthetics)
- **Idea:** Constraints give a style. This engine has only characters, yet ten glyphs from light to heavy, ` .:-=+*#%@`, are enough for light, depth and mood.
- **Hook:** "This whole scene is made of these ten characters."
- **Beats:**
  1. Show the ramp ` .:-=+*#%@` as a row of glyphs.
  2. Live-code the Lamplight step where floor glyphs come from light level.
  3. Spin the lit cube: the same ten glyphs as shading.
- **Exercise:** Pick five characters, or five colors, or five sounds. Make a scene that feels scary with only those, then one that feels calm.
- **Ask viewers:** What limit would you give yourself?

## 13. Fun is learning a pattern

- **Game:** Glyph Raid (`glyph-raid`)
- **Book:** Raph Koster, *A Theory of Fun for Game Design*
- **Idea:** Fun is the brain learning a pattern. Once the pattern is mastered, the game turns boring, unless it changes.
- **Hook:** "Wave one: hard. Wave five: easy. Wave six: wait, what?"
- **Beats:**
  1. The first formation marches; you learn the rhythm.
  2. By the fifth you clear it on autopilot.
  3. The bonus courier and eroding bunkers break the pattern again.
- **Exercise:** Play a short game until it gets easy. Write down the pattern you learned. Then design one twist that breaks it.
- **Ask viewers:** What game kept surprising you longest?

## 14. Risk for reward

- **Game:** Bricksmith (`bricksmith`)
- **Book:** Ernest Adams, *Fundamentals of Game Design*
- **Idea:** Good rewards come with risk: to catch the power-up you have to leave the safe spot.
- **Hook:** "Do you chase the capsule or save the ball?"
- **Beats:**
  1. A capsule falls on one side while the ball heads to the other.
  2. Go for it: the paddle grows D's. Or miss the ball.
  3. Caption the trade: reward, risk, and what the player has to read to choose.
- **Exercise:** Find a reward in a game that has no risk attached. Add one risk so that taking it becomes a real decision.
- **Ask viewers:** Chase it or play safe?
