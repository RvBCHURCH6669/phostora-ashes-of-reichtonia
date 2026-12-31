# Phostora: Ashes of Reichtonia, design notes

A short version of Nick's build plan, kept here so nothing gets lost between work sessions.

## The game
2D top-down pixel-art action RPG for the browser. Phone first (Samsung Fold, landscape and unfolded), PC second,
controller last. TypeScript, Vite, PixiJS. Free on GitHub Pages. No network calls while playing.
Grim dark with gallows humour. The heart is **hope when hope is dying** (Aeriador's motto).

The hero wakes in a Tripolis cell as hell invades, flees the burning city by ship, sees the kings meet in Athanor,
chooses a side (only the Brandari path is playable for now), fights a retreat, and holds Midstad for 60 nights.
Beta: title, settings, saves, creator, Chapters 1–9, then a "Coming soon" screen.

## Names (spell exactly like this)
Phostora, Reichtonia/Reichtonians, Brandaria/Brandari, Aeriador/Aeriadorians, Sondaria/Sundarians, Silvacin,
Tripolis, Midstad, Athanor, Lanterns, Might of Sundar. Aeriador's alliance is a **union**.
Kings: Nolan (Whitethorn, Sorcerer King of Aeriador, deep storm blue), Joseph (Reinhkar, Emperor of Reichtonia,
paladin), Lucian (King of Brandaria). Colours: Reichtonia under Brandaria, until Athanor: a golden sun over laurel in a golden
ring, on crimson. From then on it is its own Empire: a golden phoenix in a laurel wreath on purple, golden fringe. Aeriador royal blue,
crescent and dagger. Brandaria green with a golden eagle in front of sun rays (it was a Celtic knot before). Sondaria yellow. Silvacin silver. Dwarves deep copper.
Peoples of Aeriador: Lowells (low elves), harpies, aarakocra, dragonborn, cyclopes, minotaurs, goblins, gnomes,
centaurs, tritons, dryads, satyrs. Never use real-world colour names taken from places or people.

## Rules of work
Milestones in order: finish, test in a real browser, push, report, next. All numbers and words in `/data`.
Fixed 60 updates a second, separate from drawing. Debug menu: skip chapters, level, items, god mode, hitboxes,
FPS, spawn. Lore: use Nick's facts exactly; invented things go in `choices.md`.

## Controls
Phone: left stick appears under the thumb; right stick aims and attacks; Ability 1, Ability 2, Dodge, Potion,
Command, Interact (only when near), Menu. Buttons can be moved and resized.
PC: WASD, mouse, 1/2 or Q/E, Space, R/H potion, F interact, C command, V use it, Tab/I inventory, Esc.
Controller: sticks, triggers, D-pad for Metamagic and commands.

## Numbers
Modifier = floor((score − 10) / 2). Health = class base + (level − 1) × per level + CON × 8. Stamina = 100 + CON × 5.
Mana = 60 + casting × 10. Weapon damage = base + stat × 2. Armour cap 70%. Crit 5%, ×2. Sneak +25%, Rogue +50% more.
Scores start at 8, 27 points (1 each to 13, 2 each for 14 and 15), race bonus on top in another colour, cap 20.
Statuses: burning, poisoned, chilled, stunned, feared, rooted, bleeding, slowed.
Level cap 6: 1 start, 2 Tripolis, 3 Athanor, 4 end of retreat, 5 about Night 20, 6 about Night 50. No skill trees.

## Enemies
Imp, Hell Thrall, Burning Legion soldier (armoured, burns those next to it), Hellhound (red lane charge),
Winged Fiend (dives on archers and casters), Infernal Hexer (hellfire circle, Dread), Pit Brute (giant, breaks gates),
Demon Lord (Night 50), stray lesser demons. Dread fears for about 2 s, Wisdom resists.

## Races
Human (homeland), Lowell, Half-Elf, Dwarf, Dragonborn, Aarakocra, Minotaur, Goblin.
- Reichtonian, Legion Drill: cheap shield block, less damage beside a friend; only they can be Paladins. +1 STR +2 CON.
- Brandari, Clan Fury: each hit speeds you up, hit harder while bleeding. +2 STR +1 DEX +1 CON.
- Sundarian, Sun-Forged: slowest, biggest health and hits; 10% of killing blows heal 25% instead, once per 30 s. +3 STR +2 CON −1 DEX. Never pale.
- Silvacin, Mysterium Touch: shorter spell cooldowns, stealth. −1 STR −1 CON +2 DEX +2 CHA +1 INT.
- Lowell, Hope's Glow: fastest mana, stronger healing. +2 WIS +1 INT.
- Half-Elf, Lantern-Lit: self and nearby allies resist fear and charm. +1 CHA +1 WIS +1 DEX. Cast out as a child in a boat with one lantern.
- Dwarf, Deepborn: resists poison, extra damage in enclosed places, slow, bad at sneaking. +3 CON +1 STR −1 DEX.
- Dragonborn, Ember Blood: red fire, white cold, green poison, black acid, blue magic (and stronger lightning and magic). +2 STR +1 CHA.
- Aarakocra, Windborn: glide, high jump, no fall damage, ranged bonus from high ground, quick, low health. +2 DEX −1 CON.
- Minotaur, Labyrinth Born: map always shows the way back, hard charges, bigger body. +2 STR +1 CON −2 DEX.
- Goblin, Warren Wits: small, quick, sneak and trap bonus, extra bag space, smaller hitbox. +2 DEX +1 INT.

## Classes (two abilities each; the second comes during the Tripolis run)
- Fighter 120 heavy: Second Wind (3 min), Action Surge (60 s: 6 s of very fast swings, edges flash).
- Barbarian 130 medium: Rage (60 s: 20 s, red edges), Reckless Attack (20 s, flaming edges).
- Paladin 120 heavy: Lay on Hands (pool, refills on rest), Holy Smite (charges from fighting). "Honor, even for the foe." Others see "Reichtonians only.", never greyed out.
- Rogue 95 light: Cutthroat (30 s, sure crit even through a shield), Vanish (60 s).
- Ranger 100 light: Animal Companion (wolf or hawk), Wildsight (60 s: 20 s, hidden enemies glow through walls).
- Wizard 80 robe: Spellbook (magic bolt, fire burst, frost ray, ward; scrolls), Arcane Recovery (once per rest).
- Sorcerer 85 robe: Metamagic (bigger, faster, twinned), Innate Sorcery (90 s: 20 s). Bloodlines: Draconic red, Wild Magic white/yellow/pink, Storm deep blue, Divine gold, Shadow dark purple.
- Cleric 105 medium: Channel Divinity (45 s), Healing Word.
- Bard 95 light: Inspiring Song (cooldowns halved nearby), Vicious Mockery (15 s, a few dozen insults).

## Companions
Two at a time plus the ranger's animal. Always fight. Commands: attack that target, hold here, follow me.
Revive by holding interact 2 s. Never block doorways.
Decimus Varro (gruff old Reichtonian, cellmate, every path). Ewan Mac Brannoch (Brandari claymore bodyguard, warm laugh, a sad side).
Teasers only: Aveline Hartwell, Lucan Adler, Brunna Ironvale, Ayo Tecuani, Mirela Valdis (keep PG-13).

## Creator
One screen. Large live preview on top. Tabs: Race, Body, Face, Hair, Features, Marks, Class, Stats. Done in the corner
(asks for a name). Dice randomises all. Body shows only ♂ and ♀. Six faces per body per race, eight hair styles per body.
Three look presets. The same data drives sprites, portraits and reactions.

## Chapters
1. **The Cell.** "Tripolis. The night before it burned." Decimus. The sky tears. A guard dies saying "Don't let Reichtonia fall." First imp.
2. **The run.** Burning street, civilians calling "Danke! Danke!" and "Gott schütze euch!", second ability ("Something stirs in you."), Level 2.
   Reichtonians are protective, not rude, about women in battle ("You shouldn't be out here."). Only they react so.
3. **The docks.** Hold the gate about a minute. The last stand, quiet music, no words.
4. **The ship.** Night. Joseph catatonic (cloak or stand beside), Lucian snarky. Nolan: "Reichtonia has fallen." Hidden kindness, respect, honesty, humour.
5. **Athanor.** Nolan to Joseph: "I can't give you Tripolis back. But I can at least give your men a place to sleep. But you're the reason I know what a good man looks like, Joseph. I'm not asking you to become an emperor to stand alone. I'm asking you to become an emperor because humanity needs one now more than ever."
   Joseph: "Tripolis burns. But Reichtonia is not a city. It's us. We kept our oaths to every master who broke theirs, and today that ends. Loyalty, to whom you choose. We choose ourselves. We will never live under another banner again."
   Joseph looks at his people, a beat of silence, Nolan clicks his fingers, crimson banners burn in blue flame, purple and gold phoenix flags fall. Lucian pauses, begrudgingly agrees.
   Then choose a side. Others show "This path is under development.", never greyed. Brandaria: Ewan, Highland mail and war-cloak, **Same Land** (allies within about 4 m take 15% less). "Highland or Lowland, we all stand on the same land." Level 3.
   Other rewards: Aeriador's Hope (Aveline), Oathbound (Lucan), Unshaken (Brunna), Laugh It Off (Ayo), Spirit of Mysterium (Mirela).
6. **The march.** Fishing cove at night, beach fight, open march with a Demon Pursuit gauge, 4–6 villages, "Survivors: 12". Level 4.
7. **The pass.** Fighting retreat. Fergus Mac Doran: "Save me a drink in Midstad." throws you on the cart and tosses his flask for Lucian.
8. **Midstad.** Round city: 6 outer quadrants, 4 sections, 3 sections, palace. Three walls. Siege loop with a Defenders gauge and "RETREAT TO THE NEXT RING". Shops, respec at a very high price, day phases ("Day 11 of 60").
9. **The nights.** 1 The Climb. 10 The Dead Return. 20 Hunger. 35 The Hunt (torchlight, voices, "I preferred the cell. It had a door."). 50 The Palace (names in charcoal, Demon Lord, hold until the horn). 60 Dawn (charge out, Lucian pours the flask for Fergus: "He'd have asked for more.").
   Credits: "Designed by Nick", "Built with Claude".
   Decimus, Night 1: "Sixty days? I've done longer sentences." Charcoal: "Decimus Varro. Not dead yet. Ask me tomorrow." and "Tell them I was bonny."

## Saving
Autosave at checkpoints. Manual save anywhere except in a fight. Three slots plus autosave, export and import. No permanent death.

## Milestones
1 Foundation. 2 Art base. 3 Combat. 4 Creator. 5 Classes and abilities. 6 Chapters 1–3. 7 Chapters 4–5. 8 Companions.
9 Chapters 6–7. 10 Midstad. 11 Six nights and ending. 12 Sound. 13 Controller. 14 Polish.
