# Middle, online

## Try it on your computer
1. Install Node.js 18 or newer.
2. In this folder run `node server.js`.
3. Open http://localhost:3000 in two different browser windows, pick two names, and press **Find a match** in both.

## Put it on the internet
1. Upload this folder to a GitHub repository.
2. On a host that runs Node web services (Render and Railway are two), create a service from that repository.
3. Set the start command to `node server.js`. There is nothing to build or install.
4. Share the address the host gives you.

## Good to know
- Run one copy of the server. Players and matches are kept in memory, so a restart ends current matches.
- The server checks every move and runs the clocks, so a browser cannot cheat on either.
- Name rules are in `names.js`. No filter catches everything, so add words as you find them.
- A player who disconnects has 30 seconds to come back. A match with no opening move ends after 60 seconds.
- Gem move ratings run in each player's browser and rate only that player's own moves. The server does not see them.
