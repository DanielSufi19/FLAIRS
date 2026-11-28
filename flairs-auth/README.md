# FLAIRS passenger authentication

Run these commands from this folder with Node.js 24 installed.

    node server.mjs

Open http://127.0.0.1:3000, select Register new account, then log in with the email and password you created. Press Ctrl+C to stop the server.

The server needs no npm packages. It creates a local SQLite database on first start, hashes passwords with scrypt, and issues an HTTP-only login cookie. The database is local to this prototype. Sessions expire after an hour or when the server restarts. Use test credentials for this local demonstration.

The signup screen follows the three fields in Figma. The third field confirms the password. The Staff/Manager Login control in the passenger design shows a scope message.
