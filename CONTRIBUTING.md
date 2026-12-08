# Contributing

Thanks for helping build the class game. No coding experience needed for most contributions.

## Ways to contribute

1. **Pitch an idea:** add a section to [`docs/ideas-backlog.md`](docs/ideas-backlog.md) with a short pitch and the course weeks it covers.
2. **Write a supplier:** add a node to `js/scenario.js`. Give it a fictional name, a tier, a true verdict and one clue per tool.
3. **Design an Opacity move:** add an entry to `adversaryMoves` in `js/scenario.js` with when it fires and what it changes.
4. **Add a room vote, room task or wildcard:** edit `js/rounds.js`. Votes and tasks have at most 3 options, and every option lists how it moves the red lines (`fl`, `lc`, `hm`).
5. **Add a tool:** describe it in [`docs/game-design.md`](docs/game-design.md) with its cost, what it reveals and its limitation.

## Rules for content

- **Companies in the game are fictional.** Don't accuse a real company inside gameplay.
- **Real facts need a source.** Put the citation in [`docs/course-map.md`](docs/course-map.md).
- **Every mechanic should map to a course week.** If it doesn't teach something, cut it.
- **Cite AI use** in [`AI_USAGE.md`](AI_USAGE.md), per the syllabus.

## Workflow

1. Create a branch: `git checkout -b your-name/what-you-are-adding`
2. Make your change and test it by opening `index.html`.
3. Open a pull request describing what you added and which week it teaches.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).
