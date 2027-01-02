# Choices I made

Small things I invented or decided so the game could move forward. Tell me if any of them is wrong.

## Invented for the story
- **The Proving Ground**: a practice hall with a rune circle, lava channels and beast statues. It is only for
  testing fights and will not be part of the main story unless you want it to be.
- **Gravemaw, Mother of the Pack**: a huge hell hound with a bone mask, a collar of burning quills and a flame
  on her tail. She is the practice boss. She fits your Hellhounds and could return as one of the later bosses.
- Short shouts for imps and thralls (`data/barks.json`), and the hints shown after a defeat.
- Weapon names: Legion Sword, Hunting Bow, Ash Staff.
- **The Old Road**: a stretch of countryside with a camp, to try the outdoors.
- **The lantern-lighter**: a goblin pedlar at that camp. For now they only talk. Selling comes with the shops.
- The names and short lines of the 18 pieces of gear (`data/gear.csv`), and what Gravemaw says.

## Fighting
- The third swing of a sword hits harder and wider.
- You cannot be hurt from 0.03 to 0.33 seconds into a dodge (a dodge lasts 0.4).
- Block takes away 75% of a hit from the front and costs 14 stamina each time.
- Only a few small demons may strike at once: 2 on Story, 3 on Normal, 5 on Grim.
- On a phone the aim leans up to 14 degrees toward the nearest demon.
- Gravemaw charges up to 19 metres. If she runs into a wall she is dazed for 3 seconds. That is the best time to hit her.
- Gravemaw has 2200 health. She had 3000 while a mistake stopped every charge after one step.
- After a defeat you get up at the last checkpoint with at least 75% health.
- Small demons make decisions 30 times a second instead of 60, so big crowds stay smooth.

- Every third cast of a staff is a great ball of fire: more damage and a wider burst. Fire also burns everyone close
  to the one it hits, for half as much.
- Gravemaw has three stages. At 66% health she calls three hounds and cannot be hurt until they are dead, then she is
  stunned and takes half as much damage again. At 33% she goes furious, the light turns red and she is faster.
- When a boss dies, everything that followed it dies too, and the treasure falls after a few seconds of bursts.

## Levels and loot
- **Levels**: your story gives levels at certain moments. Until those chapters exist, experience from demons gives
  them (60, 240, 600, 1200 and 2200 in total). The story moments will take over later.
- A new level closes every wound.
- Coins and small red vials (6% health) fly to you. Gear stays on the floor until you walk over it.
- An empty place on your body is filled at once. If you already wear something there, you choose in the bag.
- A piece you already own becomes 25 coins.
- Coins cannot be spent yet.

## The menu picture
- The city is my picture of Tripolis: marble temples, domes, an arena, a victory arch and an aqueduct from the Roman
  side; steep timber houses, needle spires, round towers and fir woods from the Germanic side.
- The Empire's flag is a golden phoenix in a laurel wreath on purple, with a golden fringe. It already hangs on the menu
  and in the Proving Ground. In the story it first flies after Joseph's speech in Athanor; before that, crimson hangs there.
- Two giant statues of legionaries guard the wall while the legion marches past.
- The camera shake when a great fireball lands follows the Screen shake setting.

## Look
- A full day lasts 6 real minutes outdoors, and the time of day is saved.
- One metre is 16 art pixels wide and 12 tall, so circles look like flattened ovals.
- Text uses the free fonts Pixelify Sans and Jersey 15 (numbers). Both are stored inside the game.
- Walking uses 6 frames instead of 4, because it looked smoother.

## The character creator
- On a folded phone held sideways the figure stands on the left and the choices on the right, because one above the
  other does not fit. Unfolded, the figure is on top. The eight tabs are always along the bottom.
- The first hero shown is a Reichtonian fighter. Until you change something yourself, picking another people shows it
  in its own best look. After that your choices are kept wherever they fit.
- The figure turns slowly. Tapping it, or the arrows, shows the next side for six seconds. You can also drag it.
- Scores go from 8 to 15 with 27 points: one point a step up to 13, two after that. What your people gives comes on
  top, for free, and is shown in green or red.
- "Recommended" spends all 27 points for your class. Changing class changes them too, until you spend your own.
- With points left over, Done warns you once. The second tap starts the game anyway.
- A sorcerer must pick a bloodline. Fighters start with sword and shield, rangers with a wolf.
- Someone who stops being Reichtonian also stops being a paladin and becomes a fighter.
- Dragonborn crests have the colour of their scales, so they have no hair colour.
- Each people has at least 20 names for men, 20 for women and 20 last names. I made up all of them.
- Favourites keep three whole heroes in this browser. They are not part of a save.
- New Game leads into the story. The Proving Ground stays on the title screen for practice.
- Heroes swing any melee weapon as fast and as far as `items.csv` says; found steel takes the shape your class uses.

## Abilities
- In the practice places both abilities work from the start. In the story the second one comes in Tripolis.
- Choosing a spell or a Metamagic stops the world for that moment, so nobody hits you while you read. On PC you can
  hold the key, turn the wheel and let go, or press a number.
- **Barbarian:** potions count as magic, so no drinking while raging. **Paladin:** five hits make one holy charge, three at
  most. **Rogue:** Cutthroat does triple damage, goes through armour and leaves them bleeding.
- **Ranger:** pressing the button sends the wolf leaping (it stuns) or the hawk diving (it claws at the eyes). A fallen
  wolf gets up when the fight is over, or at once when you call it. With a hawk you see every demon on the map;
  without one only those that fight you or come close.
- **Wizard:** starts with Fire Burst, Magic Bolt, Frost Ray and Ward. Three more are on scrolls that demons drop: Chain
  Lightning, Grasping Roots and Plague Cloud. Gravemaw always has one.
- **Sorcerer:** Metamagic bends the next 4, 9 or 5 spells (bigger, faster, twinned). Each bloodline has its own bolt.
- **Cleric:** every third swing of the mace also throws a bolt of holy light. **Bard:** demons in range of the song slow down
  to listen, so it is worth playing alone. There are 35 insults.
- Imps can poison, hounds and Gravemaw can make you bleed. Her furious howl frightens you for about a second. Wise
  heroes and Half-Elves shake it off sooner.
- **Rest** at a campfire: it heals everything, refills what needs rest, and becomes your checkpoint. There is one in the
  Proving Ground and one on the Old Road.
- The world is flat, so some gifts work a little differently: the Aarakocra's roll is a glide that crosses lava and
  water, and right after it their shots do 25% more. Dwarves hit harder in the Proving Ground, not on the Old Road.
- The goblin's bigger bag comes when bags have a limit.

## The story so far: chapters 1 to 3
- **New Game** now leads from the creator into the jail. The three practice places are still on the title screen. The
  chapters can be picked one by one in the debug menu.
- **The prison** follows your two pictures: bars, bunks, straw, a guardroom with cards and weapon racks, and outside the
  grey front with the round tower and pale columns.
- **Names I made up:** the guard is Marcus, the officer at the docks is Centurion Falk, the captain on the temple road is
  Ysolde, and the little girl is Liesl. Decimus is 58, served twenty-two years and got sixty days in jail.
- **Extra things to do:** keys for the other cell (kindness, a potion), a mother and child cornered in an alley, and
  something to find in two side streets. All of them can be skipped.
- **Decimus** joins once the guard has fallen. He fights by himself, shouts demons away from you now and then, and gets
  up again after a fight. He cannot die for good.
- **Side streets:** small demons there are afraid of the crowd. They only come for you when you leave the wide road.
- **The second power** and level 2 come at the temple square, never earlier, however many demons you kill before.
- **Reichtonians and women who fight:** a mother, a legionary and the centurion say "You shouldn't be out here", all of
  them worried, none of them rude. After she has stood in the line they thank her. Aeriadorians do not say it.
- **Checkpoints:** in the open cell, at the start of the street, at the temple square (twice), at the docks, on the ship,
  on the pier of Athanor and in front of the meeting hall. An old save from after the docks goes on aboard the ship.
- In front of the hall the game says that the next chapter is being written and goes back to the title. The walk and talk
  on deck and the meeting itself come next.
- Kindness, respect, honesty and humour are counted quietly. The game never says which answers matter.

## Playtest fixes, round 1
- **The jail:** keys, the
  letter, coins and potions are picked up by walking over them. Things glint so that you see them.
- **Imps** pounce from about three metres and find the gaps in armour: only 40% of your armour counts against them. The four in
  the guardroom have 45% more health, are 15% faster and hit 30% harder. On Normal a fighter loses about a quarter of their health
  there, a caster less.
- **Decimus** keeps quiet between the big moments. Joseph's deed is one I made up: he held the breach alone until the last
  cart was through.
- **The losing battle** lasts about 70 seconds. The gate falls after 46, then the fire moves on step by step and an arrow shows
  the way to the ship. A test player on Normal saves 45 to 75 people. Nobody can save them all, and it changes nothing in the
  story yet. Most demons there leave only a few coins, or you would drown in loot.
- **New demons:** the Burning Legion hurts whoever stands close and blocks from the front. Winged Fiends show a shadow before
  they dive, then stay on the ground for a moment. Hexers throw fire and frighten you, and wise heroes shake it off sooner.
  The Pit Brute shows each blow on the ground first.
- **Friends step aside** for you, so you cannot be walled in behind a line of soldiers.
- **A phone that cannot keep up** gets a smaller battle instead of a slower one. The game notices by itself.
- **The pull-back** is one of the great films now (see the last section). The title lands on the last great swell of your menu music. The boom is made by the
  game itself. Switching off screen shake stops the shaking, not the boom.
- **Athanor** was attacked three nights before you arrive. One tower is scorched, some roofs and walls are cracked. The
  captain, the mason and the gardener are mine.
- **The character menu** (C) has 11 places for gear. Your old armour moved to Chest. I made up 27 new pieces. A bow or a
  two-handed weapon does not stop you from wearing something in the off-hand: quivers, books and orbs go there.
- **Commands:** attack that one, hold here, follow me. Z picks the next one, X gives it. M now zooms the map.
- **Controllers:** your list had no button for blocking, so B blocks while you play and goes back in menus. In a talk with up
  to three answers, left, up and right on the D-pad pick one. On a Switch pad the buttons keep their place, not their letter.
- **The menu:** every soldier on the wall has one of six kinds of fear. Fireballs become an imp or a Hell Thrall when they
  land. On Low there are 9 soldiers and at most 4 demons, on High 18 and 13.

## Playtest fixes, round 2
- **The guard** reaches the imp 5 seconds after the crash. It was 10 at first and 1 after round 1. The number is `guardArrives` in
  `data/story.json`. He runs from the far end of the corridor and fumbles with the lock for a moment.
- **His last words** ("Don't let Reichtonia fall") stay, because they are in your original text. Nobody mentions him after that.
- **Joseph** lies on a stretcher that an Azure Guard and a legionary carry together. On the ship he sits against the mast with
  a bandage and says nothing. In Athanor he walks off the ship himself, limping, with a guard beside him.
- **The empty shore:** boats that have not left by then are gone when the ship sails. Those far out on the water stay.
- **The country around Tripolis** is painted once while the ship is loading. The land by the sea in the ship scene burns as well.
- **The ships of Aeriador** are triremes now, everywhere: at the docks of Tripolis, on the sea and in Athanor. The oars row only
  while a ship moves. The small boats at Tripolis stay plain wood.
- **Peaceful places** have `"peaceful": true` in their map file. Aiming turns you, and dodging and potions still work. Attack, block and
  both abilities rest, and their buttons fade. As soon as a demon is there, the weapon comes out. Small weapons hang at the
  belt, long ones across the back. Midstad and the villages are not built yet. The story can switch the peace on and off, for day and night.
- **Athanor's crowd:** 25 different people in `data/cast.json`, with 20, 36 or 56 of them about, depending on the graphics quality.
  No race makes up more than about a quarter. Three are centaurs, and no player can be one. One of them, a carter on the quay,
  can be spoken to.
- **The creator with a controller:** up and down go from row to row, left and right stay in a row, and each row remembers its
  place. On the race page the homelands lie to the right of the last column. On the class page the styles, animals and bloodlines open by going right from
  the class you have chosen. After a choice the cursor goes on to the next thing to choose. It stays where you try things one
  after the other: points, scars, hair colours. The two triggers turn the figure. The rainbow button gives a random colour, because no
  browser opens its colour window for a controller.

## From the council to Midstad (chapters 5 to 7)
- **The council** sits in a round chamber. The words are yours where you wrote them. The rest of what the leaders say is mine.
  The delegates (Round 6, your names): **Brunna Ironvale** for the dwarves, **Ayo Tecuani** for the Sundarians and **Lord Sel-uc** for
  Silvacin. Brunna and Ayo look and talk as they did as companions. The offer of Silvacin shows Lord Sel-uc now. Mirela Valdis still
  stands beside him at the house. One word in `rewards.json` puts her back on the offer. Consul Amalia Brandt is still my name.
  Magister Krunt Mudspar and Selyne Skyquill come from your own texts.
- **The cheer:** "PRO REICHTONIA!" (for Reichtonia) and "VICTORIA REICHTONIAE!" (victory to Reichtonia). The words are in
  `data/story.json` under `hall`, `cheers`. Every Reichtonian in the room joins in except Joseph, Decimus included.
- **The city:** you asked whether to build a bigger city or more rooms in one building. I built the bigger city. Every people
  has a house in its own style, with its leader, its companion and guards at the door. Nobody can go inside.
- **The stag:** the new sign of Brandaria is a gold stag. His antlers end in spirals, and a Celtic knot of three stands between them. He
  hangs everywhere from the moment you leave the chamber, also on your Highland gear. The people of Brandaria still carry the old
  eagle on their shields and in the creator. That Lucian takes the eagle down himself, because it flew over other people's houses, is mine.
- **Lucian talks** (Round 3): he is snarky and always answers. All of his new lines are mine. He is quiet only twice: with the
  flask on the cart, and at the end, when he pours it out for Fergus.
- **"Selix Kingdom"** I took to be Silvacin, the country of the tieflings.
- **The numbers of the other five companions** are mine, until you can take them along.
- **The cove** is a landing in rowing boats, with three waves of demons.
- **The march:** the hunt fills in about two minutes if you stand still. When it is full there is a fight, never a defeat. The five
  villages and their names are mine: Erlenbach (a family behind a door), Kornau (a burning barn), Lindenhof (Konrad, an old
  legionary at a shrine), Steinfurt (a cellar) and Hochweiler (farmers who still hold out). Together that is 30 people.
- **The pass:** each person you saved makes the column stronger, up to half. If its green bar is empty, you start again at the
  last checkpoint. With all 30 it usually arrives with two thirds of its strength, with nobody saved it can be very close.
- **The old wall:** the fight on top takes about a minute. The words Fergus says besides yours are mine, and so are the two letters under his
  flask (F and D). The hero reaches level 5 here.
- **Midstad** opens its gate, and you can walk through the whole city up to the castle, where the siege begins.

## Round 3: saves, the road, the wall
- **Slow or stuck changes of place:** after 8 seconds without a picture and without progress a message with Retry appears. Retry
  loads the last save. If that is stuck as well, the page itself starts again. Every change of place writes its times to the console.
- **Saves:** after every answer in a talk, before every change of place, and whenever a building or an area is left. A small disk
  shows it. Choosing Brandaria saves straight into the next chapter, with gear, level 3 and Ewan.
- **Rescues** need one press now instead of holding. The hunt fills about 18 percent faster.
- **The pass:** demons appear at least 17 metres from the carts, with a horn, a red edge and a call that says from where.
- **Wood elves** are "Hunters" and only men so far. Nobody can play one.
- **The village behind the old wall**, the order of the pictures in the scene of Fergus, and the knot banners on the walls are mine.
  The gold stag is still the flag of Brandaria.

## Midstad (Round 3)
- **The parts:** 6 in the outer ring (Gatewatch, Hammerfold, the Stones, Barleymow, Drovers' Green, Wayfarers' Field), 4 in the old
  town (Mercat Cross, Lantern Closes, Kirk Wynd, Chandlers' Row), 3 in the inner ring (the Quays, Minster Green, Fairdoor Square) and
  the palace. All names, streets, gates and landmarks are mine. "Count the parts of Midstad" in the debug menu shows them.
- **The walls:** Outer, Middle and Inner Wall, and the low divider between rings two and three. You can climb all of them by the stairs
  beside the gates and walk along the top.
- **Decimus** says that it is a beautiful city, and hates that he said it. The line is yours, the grudge is mine.
- **The castle:** its door leads into the great hall. The keep beside it stays shut.
- **The damage:** cracks, fires, broken gates and dead soldiers after nights 1, 10, 20, 35, 50 and 60. The debug menu shows the city
  after each of them, and starts every day and every night of the siege.

## The siege
- **The way through it:** an evening in the great hall, then day and night 1, 10 and 20, night 35, day and night 50, and the morning of day 60.
  Between them a few lines tell what happened. The outer ring is lost and won back twice before it is gone for good.
- **Defenders:** the green bar. It falls by itself, faster when many demons are on the wall. Arrows, wounded people and a barred gate
  slow it down for 17 seconds and bring back a few. When it is nearly empty, or the last wave is over, the horn calls the retreat.
- **Days:** a smith, a healer, supplies, Old Morag, people to talk to, and one fire where Decimus and Ewan sit down with you. Walking
  to the arrow begins the night.
- **Prices:** healing is free, a potion costs 14 coins, gear 45 to 230, bread for three more defenders 25, oil for the dark night 18,
  and Old Morag takes 320 for spreading your points again.
- **People I made up:** Captain Aila Muir, Rory Kerr and his mother Isla, Mairead Pike with the keys, Old Morag, Dougal Wynd, Finlay, and
  the names of the dead Highlanders. Their words are mine, except for the lines you wrote.
- **Night 1:** Rory is nineteen. What you tell him comes back when you meet his mother on day 10, and in the dark on night 35.
- **Night 10:** five dead soldiers. You carry them with Ewan or stand guard. The gate falls after about a minute and a half, whatever you do.
- **Night 20:** if the man in the alley is hanged, the line holds better that night. If you look away, there are three more defenders.
  The dark voices remember it.
- **Night 35:** a full torch lasts about 45 seconds, ten more for each jar of oil you bought. Jars and lamps on the way fill it. Halfway down
  the street something blows most of it out. When it is dark, three Hellhounds come. The soldier at the gate wants to hear what
  Fergus asked for. After three wrong answers he opens all the same.
- **Night 50:** 170, 235 or 290 seconds until the horn, by difficulty. The Demon Lord's health stops at 7 percent. If Decimus or Ewan lies on
  the ground for 26 seconds, the line breaks and you try again. When you have no potions left, somebody throws you one, up to 4 times.
- **Day 60:** nobody can lose the charge. The ending film takes about a minute and a half.
- **Level 6** comes at the start of night 50 at the latest.
- **Quest log:** in the pause menu, from your first prompt. Small errands during a fight are left out.
- **Talks** go on line by line, each with one press.

## Athanor (Round 3)
- The city is three times as large: temple, library, theatre, baths, aqueduct, market, park, ship sheds and a light on the mole.
  The story still uses the same street, houses and hall. Greek stone and long Anglo-Saxon halls stand side by side.
- The upper city behind its white wall can be seen, not entered.

## Signs and armour (from your pictures)
- Reichtonia under Brandaria: a golden sun over laurel in a ring, on crimson. It hangs in the
  jail of Tripolis and waits for the moment Nolan burns it.
- Reichtonia: golden phoenix on purple, banded steel, bare forearms where the tattoo colour shows.
- Aeriador: blue tabard over steel with the crescent, dagger and star, and a pointed shield with a ring of stars.
- Brandaria: golden eagle with sun rays on green, instead of the knot. After the council the gold stag takes its place.
- The sword on the main menu is Joseph's: rubies, a flared golden guard and gold laid into the blade.

## Music
- Your chant is really two pieces of six minutes. The first plays on the menu and in the creator, the second in fights.
- Your two calm songs play in turn while no demon is near. After a fight they go on from where they stopped. They are
  recorded from a screen, so I took out noise and made them louder. The real files would sound better.
- Your four recordings are in the public version since 31 December 2026: you said all of them are for public use. I could not
  find a page with their licence. The credits name what I know: "An Ode to the Moon" by Strings of Eternity and "Grove of
  Slumbering Gods". My own chant and calm piece only play where a browser cannot play yours.
- **Fifteen themes** are new and calculated: `docs/music.md` lists which scene plays which, and what to order as a real recording.
  Your own songs keep the menu, ordinary fights, the prison, the old road and the council hall.
- While people talk the music steps back to 42 percent.
- Music starts with the first tap, because browsers do not allow it earlier. It fades over 3 seconds between places,
  sounds muffled behind the pause menu, and stops when you leave the app or turn it down to nothing.

## Your defaults, kept as you wrote them
Level cap 25 (Round 5). Revive takes 2 seconds. Dodge 0.4 s, 0.9 s apart, 20 stamina. Potions heal 40% over 2 s, 8 s apart,
3 to start. Story is ×0.7 damage, Grim is ×1.4 with half the potions.

## Controls, talents and menus (Round 6)
- **One press, one blow.** 1 light (three in a row, the third is strongest), 2 heavy, 3 and 4 the class abilities, 5 the special
  (from level 4). The nine specials are invented: Blade Storm, Earthshaker, Hallowed Ground, Fan of Knives, Rain of Arrows,
  Falling Star, Wellspring, Choir of Lights, Crescendo. Left and right mouse button are attack 1 and 2 as well.
- A press up to 0.3 seconds too early is remembered. A blow leans a little toward the enemy you nearly aim at.
- The shield stays on Shift or its touch button. While you are locked on it goes up by itself between blows, so a controller
  needs no button for it. D-pad up opens the talents, down the bag, left and right give commands. L3 zooms the small map.
- Because holding a button no longer fights for you: dagger, rapier and mace hit harder, rogue, bard and cleric have a little
  more health, and the last stand at the docks is a little easier than it would otherwise have become.
- **Talents**: three branches of six for each class, all names and numbers invented (`data/talents.json`). One point per level
  from 2 on, and one each for: leaving the cell, leaving Tripolis, reaching the far shore, the end of the valley, Midstad,
  10, 20 and 50 nights, and the end of the war. That makes 33, exactly one full tree at level 25.
- Forgetting everything costs 40 coins plus 10 per level. Changing the fighting style, bloodline or animal costs the same.
- **The menu** has seven pages. Esc opens it on Options, C, I, T, J and M on their own pages, 1 to 7 turn to a page. On a
  controller LB and RB turn the pages, LT and RT the smaller tabs and the zoom of the map.
- The whole game now wears the same look: dark parchment, aged iron, gold. The logo and the burning title stay as they were.
- The size of the small map is kept on the device and in the save.

## Midstad: gates, houses, flags, lost rings (Round 6)
- Walls and gate towers never turn to glass any more. If a wall hides the hero, a small turquoise arrow shows where they are.
  Houses and trees still turn glassy, because otherwise the narrow streets could not be walked.
- `docs/buildings.md` is the style guide and also the plan: the game reads its table and builds every street house from it.
- The clock of the tolbooth is gone. A bell hangs there now.
- The two flag poles that stood behind the palace gate are gone. Flags fly from the tips of the towers instead.
- A cross wall ran through two northern gates. One gate moved a little west, one was taken away because two others are close.
- **Lost rings**: the outer ring after night 10; the outer, old and inner rings after night 50. The numbers and rules are in
  `tuning.json` under `fallen`. Only on day 20 can the player walk about while a ring is lost, so that is where it is felt.
- **Barley** (invented): on day 20 a sergeant sends you into the lost ring for four sacks. It can be refused. Every sack gives
  2 supplies, which make the defenders last longer that night. After 100 seconds you are dragged back in.
- The hunt of night 35 and the last charge also go through lost rings. They are missions and work as before.

## The falling wall, the last night and the ending (Round 6)

- **The old wall.** After Fergus falls the story does not stop any more. It is one of the great films now (see the last section). Later,
  on the quiet road, the flask goes to Lucian by itself: the button "Give the flask to Lucian" is gone.
- **Everybody arrives on a cart.** The people who walked beside the carts at Midstad's gate sit on carts now. The more you saved,
  the more carts.
- **The Demon Lord can be killed.** 18000 health, 25 % more damage, shorter pauses, and bold rims around his red zones. The fight
  stays on the square in front of the last gate, because the roofs south of it would hide his warnings. All numbers: `tuning.json`,
  `demonLord`. A computer player with the Highland gear and seven talent points needs 137 to 213 seconds for him, and a wizard does
  not quite manage it before the sun comes up after 240 seconds. A person will be slower, so for most players both ends come at
  about the same time.
- **One end for both ways.** `src/story/endOfSiege.ts` is the only way out of night 50. Experience and coins are the same for both.
  The debug menu has "Boss nearly dead".
- **Nobody knows that help is coming.** The counter says "Day 50" and not "Day 50 of 60". The clock in the last night says "Until
  dawn". The armies come on the morning after night 50. Nolan says they came to bury everybody, and that they brought shovels.
- **The two armies** are one of the great films now (see the last section). The game saves before it.
- **After the charge** the city is loaded once more, with its own banners on the gates again and without the dead.
- **Lucian and the flask.** He has five movements of his own for it. The pipes are calculated, like the horns. The scene itself is one of
  the great films (see the last section).

## The balance of the open world, and the names of the delegates (Round 6)

- **Names.** Brunna Ironvale, Ayo Tecuani and Lord Sel-uc speak for their peoples (see "Athanor"). At their houses in Athanor Brunna and
  Ayo stand alone now, because leader and companion are the same person. Brunna also leads the dwarves who come to Midstad.
- **The table** is in `docs/balance.md`: nine classes, five kinds of gear, four countries and a demon rift.
- **Outlaws and beasts aim ahead** (`lead`) and run while you are far away (`rush`). Before that, nobody with a bow or a staff was ever hit.
  Demons do not do this in the story. The ones that come out of a rift do.
- **Outlaws go for the hunter, not for the dog**: an animal companion seems five metres farther away to them than it is.
- **Everything in the open world got stronger**: health and damage grow faster with the level, wolves strike more often, boars come sooner.
  The demons of a rift have a little less health than before, because they are smarter now.
- **An incursion** is told to everybody in the country, marked in red on both maps, has four waves, and leaves a chest that is two tiers
  better than usual. The world remembers it at once.
- **Shops of the open world** have names of their own.

## The great films (the Cutscenes prompt)

- **A stage of their own.** The game looks down from above and has no sky, so it can never look far. The films have their own stage
  with a real horizon, sun, fog, shadows, water that mirrors, and one camera that can fly anywhere (`src/film/`). The people, flags and
  trees on it are the game's own pixel figures. A device without WebGL 2 leaves the films out and goes on with the story.
- **How many there are** is written in `data/films.json`, for Low, phones, Medium and High. The largest: the last morning with about
  35000 demons on a strong PC, almost 15000 on a phone and 5800 on Low.
- **No skipping.** Since Round 7 no film and no scene can be skipped, on any device. Only whoever opens the page with `?debug` at the end
  of the address has the old hold-to-skip, for testing. A film or scene that runs three times as long as planned is ended by itself.
- **How long they are:** the flight over Tripolis 29 seconds, Athanor 31, the Highlanders' wall 60, the sweep over Midstad 28, the last morning 88,
  the flask 53. The way into the council's map takes 3 seconds and the way out 2.
- **Where the armies come from.** Reichtonia comes from the east with the sunrise behind it, as on the world map. Nolan and the dwarves
  come from the mountain in the west. In the scene after it, in the field, everybody stands on the matching side.
- **People are one and a half times as large as life** in the battles, and Midstad's walls are higher and its hill is steeper than on the
  map, so that both can be read on a phone.
- **The last gate** that opens for the charge is the gate of the palace.
- **The hero is in the films** with their own face and clothes: on the king's cart and on the decks of both ships.
- **New words:** "Nobody had sent for help. There was nobody left to send." in the last morning. Everything else was there before.
- **New clothes:** soldiers of Aeriador in dark iron, and legionaries in purple, both only for the films.
- **The wall:** the quiet scene on the road with the flask stays between the falling wall and the sweep over Midstad. The cut from the
  falling wall to it is hard, into silence. Whoever loads the save after the wall sees the film of the wall again.
- **The flask:** Lucian is alone on an eastern corner of the outer wall. The hero does not stand beside him any more. He lifts it against
  the first sun, holds it there, pours, and lays his fist on his heart. There are scaffolds on the walls and young grass where the war was.
  The pipes play, then the ocarina goes on alone, then there are five seconds with only the wind, and then the credits.
- **Athanor:** the gardens and houses are on terraces up to the temple of the council, and a few roofs are black from the war.
- **The council's map:** the painted map on the round table grows into the parchment without a cut. On phones the hall holds still for
  that moment, so that the move itself is smooth.

## Round 7: a new name, polish, houses, shields, the open world

- **The name.** "Ashes of Reichtonia" everywhere. "Phostora" is only the world's name and stands once in the credits. The address, the
  repository and the saves keep their old names, so that nothing breaks.
- **The lantern.** Five were drawn: a cage, an orb, a cathedral, a traveller's lamp, and one that hangs in a new moon with a dagger below
  it. The last one won, because its outline can still be read when it is small, and because the moon is the sign of Aeriador. The other
  four are in `src/art/lantern-alts`, and all five can be seen at `/lantern-preview`. The old display had no lantern, so the sign that the
  game is saving became one. It is 45 pixels wide instead of 26.
- **The title.** A quiet ruin at dusk instead of the burning city. Joseph's sword lies under the letters, now in dull steel.
- **Small entries stay small.** Training Grounds, Load Game and Full screen stand below the four large words.
- **Continue** loads the last autosave. A save by hand counts as well.
- **Start in the creator** means "done", and a name is always there already, so nobody needs a keyboard.
- **Names in the world's bubbles** keep the pixel letters. Everything else has two fonts: Cinzel and Alegreya Sans.
- **Rain** falls in Midstad and on the crossing.

### Houses
- **Which ones open:** every ordinary house with a door that one can walk up to: streets and docks of Tripolis, the march, the cove,
  Athanor, Midstad in peace, and the whole open world. Shut are castles, temples, barns, towers, burnt-out shells, houses on terraces nobody
  can reach, and the doors that belong to a stop of the story. During the siege Midstad's doors stay shut.
- **All doors are in front.** Every house in the game is seen from the front, so the camera and the doors look the same way inside.
- **Somebody hides** in one house of three, always the same ones. A hand over the door and voices show which. Those who hide need a
  held button of about one second, because they have to trust somebody first. They count when they are outside. In the march they join the
  column and hold the hunt back a little.
- **Time stands still outside** while the hero is in a house, so searching is never punished. That also makes the rescue parts longer:
  ten houses in the street of Tripolis, fifteen along the march.
- **Whoever falls inside** gets up in front of the door with three quarters of their health.
- **Cupboards** hold a few coins, food, sometimes a potion. In peace they fill again after a good day.

### Shields
- **No new shields.** There were three kinds already (targe, scutum, kite shield) in four qualities. A quality adds 0, 1.5, 3 or 5 points to the
  75 percent. Fighters with sword and shield, paladins and clerics can use them.
- **The block button stays.** A shield that is held up on purpose halves the blows it does not stop.
- **Too big for a shield:** everything that fills a piece of the ground, all fire and magic, charges of large beasts, and all great attacks of
  Gravemaw (except her bite) and of the Demon Lord. A red star flashes over whoever is about to do it.
- **A parry** also works when the enemy is the one who runs around: what counts is that the shield came to face the blow in the last quarter
  of a second. Bosses do not stagger.

### The open world
- **Two old forests** in the valley (one holds the ranger's lodge) and two in the old glen. Crowns hang over the way and thin out where the
  hero is. Sun falls through by day, fireflies come at night.
- **Settlements:** Holzschlag (loggers), the ranger's lodge, Eisengrund (miners), Ährenhof (farm) and Strand, which has grown into a fishing village.
- **Gathering:** eleven kinds of things. Common ones are everywhere, silver and moonwort mostly in the pass and the glen. It takes one to three
  seconds, and walking away stops it. Tools are not needed, but they give one more and are faster.
- **Crafting:** 33 recipes at four places. Campfires and anvils that were there before work as well. There was no wear on gear, so "repair" became
  "rework to your level". Nothing legendary can be made.
- **Warm meals** and a whetstone help for four to six minutes. They are not saved: after loading they are gone.
- **One new kind of task:** "bring". Where the things come from does not matter.
- **The names of the people** who give the eight new tasks, and what they say, are invented.

### So that it does not crash
- **Pictures of people and things that were only needed long ago** make room once there are more than 190 (110 on phones). They stay in the
  browser's own store and are back in a moment.
- **A missing picture** no longer stops the game. It is drawn on the spot, and only the console says so.
- **The drawn map** of a large city is painted a few milliseconds at a time. Until it is ready the small map shows plain paper.

## Round 8

### The lantern in the corner (admin menu)
- **The password** stands in one line: `src/admin/password.ts`. Letters and digits only, because the keyboard on the screen has nothing else, and
  capital and small letters count as the same. It is a simple lock for a browser game and **no real security**: the whole game runs in the
  player's browser, so whoever reads the code can find the word. It keeps curious players from skipping the story by accident.
- **Asked for every time.** The menu exists only while it is open. Nothing anywhere remembers that somebody knew the word. Only wrong tries are
  counted, and loading the page again does not clear them: after five of them the box stays shut for 30 seconds.
- **The real save is safe twice.** From the jump until the title comes back all slots lie in a scratch store in memory (`Saves.beginAdmin`), and
  every save made there is marked, so that the real store would refuse it even if it came too late. Loading the page again ends the session.
- **Who plays:** the hero of the newest real save, if there is one, otherwise a plain fighter. The save is only read for that.
- **The state at each point** stands in `data/admin.json` as one line through the story: every point says only what is new there. It was compared
  with what the automatic players had at the same checkpoints. Checkpoints that somebody adds later show up by themselves.
- **Level and gear** for each point are what a normal player has there: level 1 to 7 in the campaign, 8 and masterwork in the open world. Talent
  points are spent, one branch after the other.
- **Cutscenes:** the six great films run by themselves and lead back to the title. Scenes on the map begin at their checkpoint, and the story goes
  on after them. Escape, Start or B ends a film from this menu.
- **Nights of the siege** also have the switch: "Open World" is Midstad with all its rings whole.
- **The old list of test tools** (F1, or holding the title) is only there with `?debug` in the address or inside an admin session. Before, any
  player could have found it.

### The three world bosses
- **Where:** each has an arena of its own, behind a way out of an ordinary area. The Burnt Crown (Demon Lord) lies east of the old glen, the
  Broken Choir (Fallen Angel) above the gate of the pass, Stillmere (Quillamere) north of the ranger's lodge in the valley. Skulls mark them on the
  map of the world and of the area. A sign and a line across the screen say how dangerous it is.
- **They wait.** Nothing begins before somebody steps over the line and says yes. Then nobody leaves the ring. Whoever falls gets up in front of
  the line, and the boss has all its health again.
- **Companions come along**, and the water of Stillmere hurts them only a quarter as much, because they do not understand lilies.
- **Away for 20 minutes of play** after a victory. Sleeping or closing the game does not make them come back sooner.
- **Rewards:** the first time 1000 to 1200 coins, rare goods, three potions and one piece that exists only once. After that about a quarter of
  the coins and goods. The three pieces carry "(Boss)" behind their name and have a colour of their own. Every class can wear them.
- **The Demon Lord** comes back stronger: more health, harder blows, and in the third part the ground breaks open in a star around him, twice.
- **The Fallen Angel** circles in the air, where swords do not reach her and arrows lose most of their force. After every dive and every series of
  blows she stands on the ground for two to three seconds. That is the moment to strike.
- **Quillamere, Lady of Stillmere,** is an original character: an elegant noblewoman of a frog people, about 35 years old, with a
  grown woman's natural build, green skin, golden hair in large waves, a tiara with irises, pearls, a shawl over both shoulders, large gold eyes with level pupils, rosy cheeks, small sparkling stones on the bodice, a pale yellow gown with a train, and a
  pink sash whose ribbon is also her whip. She is polite, cheerful and delighted
  that somebody came, and none of her guests has ever gone home. What one has to learn about her: when she sings her great song the whole
  pool rises, and only the lilies that have opened are safe. In the last part she closes one of them again while she sings, the rain hides half of
  what the ground says, the light goes out, and the smile goes on past where a smile should end.
- **Not as a seductress.** The prompt asked for lust as her theme. I built the charm and the threat out of hospitality instead. From the pictures that
  came along I only took general things and made them my own: the soft light, the yellow gown and the irises, large waves with a fringe, long
  lashes, a blush, stones that sparkle, a hand on the hip. No face, no figure and no drawing was copied, and nothing came from the photos in
  lingerie or without clothes.
- **Her music** is a waltz of her own (`stillmere`). The Demon Lord has `horde`, the Angel the lament for Fergus.
- **How hard they are:** `power` in `data/bosses.json` multiplies every blow of a boss, health stands in `data/enemies.csv`. The numbers are in
  `docs/balance.md`.
