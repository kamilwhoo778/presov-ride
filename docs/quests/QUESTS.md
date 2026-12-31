# Quests: one day in Prešov

Five errands that make one day of a wedding on Hlavná. Each can be done alone and in any order;
done ones change what the next givers and the wedding guests say. Text is Slovak, new lines are
subtitles only (no recordings). Data: `dist/city/data/quests.json`. Rules: `dist/city/src/quest.js`.

## The day

| id | Title | Giver | Why they need you | Steps | Choice | Payoff |
|---|---|---|---|---|---|---|
| `kostol` | Sviečka za Jána | Mária, grandmother (`maria`) | Her grandson marries today; her late husband Ján did not live to see it. Her knees will not take the steps to St Nicholas. | 1 enter the Co-Cathedral of St Nicholas; 2 ask someone inside where the candles are (they tell you it was begun after 1347) | one candle for Ján, or two: Ján and the young couple | Mária's thanks, Zuzka and the grandparents at the fountain mention the second candle |
| `balik` | Topánky pre nevestu | Katka, shoe shop (`katka`) | The bride left her shoes in Katka's shop and sits at the hairdresser in Novum; Katka cannot leave the shop. | 1 bring the parcel into Novum; 2 ask for the bride in Novum, her sibling takes the shoes | accept the invitation to the photo at Neptune's fountain at five, or decline | Katka's thanks; Zuzka's pitch and the fountain finale know whether you were invited |
| `trojica` | Kamaráti na Trojici | Milan, retired trolleybus driver (`milan`) | He meets his old colleagues at Trojica every day; today his knee hurts and they would laugh at him. | 1 wait at the Na Hlavnej stop; 2 ride a trolleybus or bus to Trojica; 3 tell his colleagues at Trojica | tell the truth (the knee) or cover for him ("he is driving for a colleague") | Milan's reaction differs; Anna's pitch knows her father is one of those drivers |
| `divadlo` | Divadlo pre tretiakov | Anna, teacher (`anna`) | Her third-graders won a reading contest; she promised them the theatre but must reach the pharmacy before it shuts. | 1 cycle to the square of the Jonáš Záborský Theatre; 2 ask what is on (writer and priest Záborský lived in Župčany nearby) | recommend the fairy tale or the evening drama | Anna's answer differs |
| `fontana` | Fotka zo svadby | Zuzka, wedding photographer (`zuzana`) | The first print is for the couple's grandparents at Neptune's fountain; she must go on to the couple. | 1 bring the photo to Neptune's fountain; 2 hand it over (Holländer gave the fountain to the town) | stay for a photo with the guests, or congratulate and leave | The grandparents' reply sums up the day (candle, shoes); Jozef talks about the wedding afterwards |

Facts used: St Nicholas begun after 1347, tower finished 1515; Neptune's fountain a gift of Marek Holländer (already in
the dialogue); Jonáš Záborský, 19th-century writer and priest, parish priest in Župčany near Prešov; Milan drove trolleybuses.
Stops and places are the existing ones (`city.json` transit stops, the theatre square, the fountain, the two rooms).

## Rules

- Step kinds: `room` (enter church or Novum), `place` (walk there), `ride` (be aboard, then reach the stop),
  `bike` (reach the place on the bicycle), `talk` (a choice in a talk with anybody there but the giver, in a `room` or
  within `r` of `at`). A talk step may have `options`: each is a choice with a `key`; picking one stores it in
  `picks[id]` and finishes the step. With `text` as well, `text` comes first and the options follow it.
- Any text may be `{ "if": "id" | "id.key" | "!id", "then": ..., "else": ... }`; a line whose condition fails is left out.
- After a quest, the same giver (same person and name) offers `after` once: the payoff line, by choice.
  `news` lines are offered once by people of a given key after a quest.
- Journal: menu page "Denník". Done quests in order with their `journal` line by choice, the one going on on top,
  and a closing line when all five are done. Plain list in the menu panel, works with touch and narrow screens.

## Saves

State lives where it did: `presov-people` → `quests`. Version 2 adds `v`, `picks` and `by`.
An old save keeps its done quests (journal uses the default line, `after` the default reply).
An active quest keeps going: its old step index goes through `was` (`trojica` 0 → 1, others unchanged).
