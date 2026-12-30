# Dialogue API for quests

Branch `feature/dialogue`. Module: `dist/city/src/mind.js`. No engine import, so it runs in Node tests too.

```js
import { dialogue } from "./mind.js"

const remove = dialogue.addChoices("jozef", (ctx) => {
  if (quest.state !== "asked") return []
  return [{
    id: "quest.key.ask",                    // unique and stable; remembered per person when picked
    text: ["Nenašli ste tu kľúč?", "Nenašiel si tu kľúč?"],   // what the player says: string, or [formal "vy", informal "ty"]
    reply: ["[surprise] Kľúč? Počkajte...", "Ležal pri fontáne, dal som ho do infocentra."],   // NPC lines
    then: [{ id: "quest.key.thanks", text: "Ďakujem!", reply: ["[joy] Rado sa stalo."] }],   // follow-ups shown right after the reply
    pick: (ctx) => { quest.state = "found" },   // runs when the player picks it, before the reply is spoken
  }]
})
remove()   // unregisters this function
```

## `dialogue.addChoices(personId, fn)`

- `personId`: a key of `voices.json` `people` (`"jozef"`, `"anna"`, ...), or `"*"` for everybody.
  Several street people share one key and differ by `ctx.name`.
- `fn(ctx)` is called every time the choice list is built (after each answer). Return an array, possibly empty.
- Returns a function that unregisters `fn`.
- Quest choices come first. At most 3 are shown, then the game's own choices fill up to 3, and "Dovidenia" is always last (keys 1-4, touch).

## Choice

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Stable id. After a pick it is stored in the person's memory (`ctx.asked`). |
| `text` | string or `[vy, ty]` | The player's line. The pair picks formal or informal by the person's manner. |
| `reply` | string[] or `(ctx) => string[]` | The NPC's lines, spoken in order. A line may start with a mood: `[joy]`, `[laugh]`, `[sad]`, `[sigh]`, `[angry]`, `[fear]`, `[surprise]`, `[tender]`, `[shy]`, `[calm]`. `{muž|žena}` picks by the speaker's sex. |
| `then` | choice[] or `(ctx) => choice[]` | Optional follow-ups, shown instead of the normal list right after this reply. |
| `pick` | `(ctx) => void` | Optional. Called when the choice is picked. |
| `end` | boolean | Optional. The NPC says goodbye after the reply and the talk ends. |

Lines from quests are shown as subtitles without a recording (`tools/city/voices.py` only speaks lines from `voices.json`).

## `ctx`

| Field | Meaning |
|---|---|
| `person` | person id (`"jozef"`) |
| `name` | this person's first name (`"Jožo"`) |
| `manner` | `"vy"` or `"ty"` |
| `female` | true for a woman's voice |
| `memory` | this person's memory object. It is saved in the existing browser store (`presov-people`). Keep quest flags in your own key on it, e.g. `ctx.memory.quest_key = 1`. No second store. |
| `asked` | `Set` of choice ids and topics this player has picked with this person, across visits |
| `met` | how many times the player has talked to this person, this talk included |
| `hour` | local hour 0-23 |
| `near` | nearest sight within 60 m (`"fountain"`, `"nicholas"`, `"stop"`, ...) or `null` |
| `x`, `z` | player position |

`dialogue.clear()` removes every registered function (for tests).
