# FLAIRS passenger authentication

Run these commands from this folder with Node.js 24 installed.

    node server.mjs

Open http://127.0.0.1:3000, select Register new account, then log in with the email and password you created. Press Ctrl+C to stop the server.

The server needs no npm packages. It creates a local SQLite database on first start, hashes passwords with scrypt, and issues an HTTP-only login cookie. The database is local to this prototype. Sessions expire after an hour or when the server restarts. Use test credentials for this local demonstration.

The signup screen follows the three fields in Figma. The third field confirms the password. The Staff/Manager Login control in the passenger design shows a scope message.

## Staff and manager access

From the FLAIRS folder, create a local test admin ID for each role you need.

    node flairs-auth/create-operator.mjs staff staff-demo
    node flairs-auth/create-operator.mjs manager manager-demo

Each command prints its generated password once. Keep the password outside Git.
Open the passenger login page and select Staff/Manager Login. Enter your admin ID
and password, then select Login to open the homepage for your assigned role.
Operator accounts are separate from passenger sign-up.

Staff can add, edit, and remove schedules, update capacity or available seats
by date, direction, and cabin, and search confirmed bookings. The app prevents
reduction below sold seats and removal of a schedule with future bookings.
A dated schedule is offered one way. A schedule without a date uses the
existing recurring sample-flight behavior.

Managers can review weekly, monthly, and yearly demo revenue and booking figures,
export a CSV, and view aggregate cabin, departure time and survey trends.
The occupancy metric covers cabin capacity on flights with confirmed bookings.

Passenger flight search uses the same schedules and inventory. The app checks
availability again when confirming a simulated payment.
