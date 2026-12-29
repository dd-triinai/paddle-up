# Paddle Up

An IPL-style auction game: mega auction (retentions, Right to Match cards) and mini auction (real squads, releases). Play solo or in a room with friends. Rooms have an invite link, a QR code, chat and reactions. After the auction every manager names a playing eleven, a captain and an impact player.

    node server.js    # then open http://localhost:3000
    node test.js      # plays whole auctions and checks the rules

No dependencies. Set PORT to change the port. Rooms live in memory, so a restart closes them.

An unofficial fan game, not connected to the IPL or its teams. Player photos come from Wikimedia Commons under the licences listed under "Photo and data credits" in the game.

IPL career figures (`public/stats.js`) are worked out by `tools/stats.js` from [Cricsheet](https://cricsheet.org) ball-by-ball data, under the Open Data Commons Attribution License. Batting hands and bowling styles (`public/hands.js`) come from Wikipedia; players who could not be confirmed are left out. The ornament artwork is original and drawn by `tools/art.js`.
