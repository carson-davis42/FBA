# FBAJC daily watch list

**Why:** a college day has 108 games. The commissioner wants to watch only the important ones and sim the rest.

## Approaches
- **The ranked teams' games** (picked): one slot for each of the top 25, counted down so the day ends on #1's game.
- A score per game (ranking, conference title races, tournament finals), best 30: finer, but the list changed shape from day to day and needed explaining on every card.

## Design
- The poll used is the one taken before the day began, so the list does not change as the day is played.
- Every game with a top-25 team is on the list. A game between two of them takes the better ranked team's slot, so the list holds at most 25 games.
- They are ordered from #25's game first down to #1's game last. "Watch next game" and the link after a saved game follow that order, and a game page says which one of the list it is.
- The Scores page shows the list above the day's other games, and can sim every other game of the open day in one go.
- The postseason is unchanged. Nothing new is saved.
