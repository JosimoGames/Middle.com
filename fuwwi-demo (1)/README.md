# Fuwwi demo

A demo build of Fuwwi for Render's free plan (or any Node host).

- **No accounts and nothing is saved.** Players pick a temporary name. If it is taken, a number is added. Guests are forgotten after 30 minutes away, and a restart or redeploy starts clean. That is why this build works on a free plan with no disk or database.
- **Every online match is unranked.** The three timers are all there (Spark 1 min, Rush 5 min, Deep 10 min). No Elo, no ranks, no leaderboard.
- **Left out of the demo:** accounts, passwords, recovery codes, friends, private invites, achievements, country flags and leaderboards.
- **Still in:** matchmaking, rematch, emotes (including the chained one), surrender with its confirm screen, move ratings, the computer opponents and pass and play.
- **A live visitor count** sits at the top left of the menu (for example "12 online"). It counts open browser tabs on the site, logged in or not. Each tab sends a random code every 15 seconds and nothing else. A tab counts for 45 seconds after its last check-in, and tabs in the background don't count.
- **A note from the developer** shows first, once per browser, with Next and Leave buttons. The text is in `index.html` (search for `discl`).
- **A Support button** sits at the top left of the menu. To add your links, open `index.html`, find `SUPPORT_LINKS` and fill in the list: each entry is `{label:'Donate on Ko-fi', url:'https://...'}`. Only `https://` links are shown. Until you add some, the button says links are coming soon.
- **The demo is labelled everywhere.** A purple banner on every screen says it is a demo, and the menu has a "Demo version" tag.
- **A matches-played counter** ("12 matches played since the last update") sits under the logo on the first menu. It counts finished online matches that had at least one move. It is kept in memory only, so it starts again from zero whenever Render restarts or wakes the server.
- **Nobody online?** After 15 seconds of searching, a pop-up offers to keep waiting, play the computer, or invite a friend with a code.
- **Refreshing in a match** puts a player back in it (the name and match are remembered for a short while).
- **How to play** is a tile below Play local. It is a 9-step walkthrough on a small board: the goal, each piece's moves (you tap and move them yourself), a capture and a win on the Middle. It uses the game's real move rules and saves nothing.
- **Play a friend** (Play online, last tile) makes a private room. The host picks a timer and gets a 4-character code (and an invite link that opens the join box with the code filled in). One friend types the code and both are matched. Matches are unranked. A room closes after 10 minutes, when the host leaves, or once a friend joins. Rooms live in memory only. Wrong guesses are rate-limited.

## Deploy

1. Put these files in a GitHub repository (the zip is already laid out this way).
2. On Render, create a Web Service from the repository. Build command: leave empty. Start command: `node server.js`. Plan: Free.
3. No environment variables and no disk are needed.

The free plan sleeps after 15 minutes without traffic, so the first visit afterwards takes about a minute to wake up.

The full ranked build (accounts, Elo, friends, leaderboards) is separate: keep it for when you have somewhere to store data.

## Files

- `server.js`: the server (matchmaking, clocks, guests).
- `engine.js`: the rules, shared with the page.
- `index.html`: the whole game page.
- `names.js`: the name filter, which still runs on the server.

## Link preview and home screen icon
The icons and the link preview picture are stored inside `server.js`, so there is no image folder to upload. The server hands out only those exact addresses plus `/manifest.webmanifest` and `/sw.js`. The page's `<head>` has the preview title and description (Discord, iMessage, Reddit, X) and the "Add to Home Screen" settings. The preview picture address is `https://fuwwi.com/og.png`; change it in `index.html` if the domain changes.

## Icons page and Google
The `public/` folder holds what search engines can crawl: `/icons` (every piece and move icon as a normal image with a name and description), `/robots.txt`, `/sitemap.xml` (lists the page and all 18 icon images), the icon files and `fuwwi-icons.zip`. The server reads this folder when it starts and serves only those exact files. The icons are free for videos, streams, edits and fan art with credit, but not for selling or for making your own game, app or mod; the terms are in `public/ICON-LICENSE.txt` and on the page.
To get the images into Google Images: deploy, then add `https://fuwwi.com` in Google Search Console, submit `https://fuwwi.com/sitemap.xml`, and use "Request indexing" on `/icons`. Indexing takes days to weeks.
Names used everywhere: pieces Stone, Bulwark, Relic, Cannon, Sparrow, Star; move icons Flawless, Precise, Hidden, Flawed, Shattered and Winner.

## Sparrow swap

A Sparrow still on its starting space (column B or F) can swap places with its own Stone directly in front of it, a bit like castling. The Stone goes back to the Sparrow's space. It is a normal move that uses a turn and counts as a quiet move for the 50 turn rule.

Where it lives: `engine.js` (the rule, one line in `pieceMoves`, and moves onto your own piece are treated as swaps by every apply step), `server.js` (applies the swap), `index.html` (a copy of the engine, the gold dashed square on the board, the double arrow in the move log, a new step in the walkthrough, and the Sparrow text in the piece guide behind the ? button). Replays and copied move lists write a swap like any move (b1-b2); the game works out that it is a swap from the position.

All 61 practice puzzles were solved again with the new move. They all still hold. One defend puzzle gained a second valid answer, a swap.
