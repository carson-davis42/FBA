# FBAJC daily watch list

**Why:** a college day has 108 games. The commissioner wants to watch only the important ones and sim the rest.

## Approaches
- **Fixed size, best scores first** (picked, 30 a day): predictable amount of watching.
- Every game that meets a rule: "has a top-50 team" alone is 37 to 46 games a day, and the count swings.

## Design
- Each game of a day is scored from what was known as the day began (the poll and conference records), so the list doesn't change as games are played:
  - a top-50 team: 51 minus its rank; both teams in the top 50: 50 more;
  - from day 20, a conference game between teams within two games of the conference lead: 60, or 90 when both are first or second;
  - a preseason tournament title game (day 3): 40.
- Ties go to the better-ranked pair. The list is the best 30.
- The Scores page shows the list with why each game is on it, and can sim every other game of the open day. "Watch next game" and the link after a saved game follow the list.
- The postseason is unchanged. Nothing new is saved.
