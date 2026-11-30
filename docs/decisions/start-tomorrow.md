---
type: Decision Record
title: The start screen offers Tomorrow
description: Tomorrow is a start day between Today and Next Monday; it is left out when it is next Monday or the 1st.
tags: [decision, start, ui]
generated: { by: claude-code/2.1.330, at: 2026-11-30 }
---

# The start screen offers Tomorrow

Issue #183 asked whether **When to start** on the start screen
([behaviour](../behaviour.md), screen 3) should offer Tomorrow and where
it sits. Decided by best practice on 2026-11-30; the owner delegated
open decisions that day.

## Decision

- **Tomorrow, {date}** is offered, second in the list: Today, Tomorrow,
  Next Monday, The 1st of next month, Pick a date. The list runs from
  the nearest day to the furthest, with the free choice last.
- It is left out when tomorrow is next Monday (on a Sunday) or the 1st
  (on the last day of a month): no day stands in the list twice, and the
  fresh-start names win.
- Today stays the default.

## Why

Tomorrow is the most common "not today" wish, and without it the user
has to go through the date picker. A self-chosen start day supports
autonomy ([design rules](../psychology.md)); the option promises no
number of days and announces nothing.

## Consequences

- One more line in the list on most days; five options at most.
- To reverse: remove `'tomorrow'` from `startChoices` in
  `packages/ui/src/ui/journey/format.ts`, the text `ui.start.tomorrow`
  and the sentence in behaviour.md.
- Pensum's start page follows in its own repository.
