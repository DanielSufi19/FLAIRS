# FLAIRS

FLAIRS is a local flight-booking prototype with three roles. Passengers can search sample flights, receive recommendations, and make demo bookings. Staff manage schedules and seats. Managers review booking reports and preference trends.

## 1. Check the requirements

| Requirement | What you need |
| --- | --- |
| Node.js | **Node.js 24.x**. On Windows, select the 24.x Windows installer from the [official Node.js downloads](https://nodejs.org/en/download). |
| npm | Included with the standard Node.js installer. npm installs the frontend dependencies and runs the build. |
| Browser | A modern browser such as Chrome, Edge, or Firefox. |
| Network | Internet access for the initial dependency installation. The built app runs locally. |
| Project location | A folder you can write to. FLAIRS needs to create build files and update its local database. |
| Editor | VS Code is optional. You can also use Windows PowerShell or another terminal. |

FLAIRS uses the SQLite module built into Node.js. It creates its database automatically. You can keep the project in an XAMPP folder, but the app runs on Node.js and does not need Apache, MySQL, MariaDB, phpMyAdmin, or a separate SQLite installation.

## 2. Open the project folder

Extract the full FLAIRS project if you received it as a ZIP. In VS Code, choose **File → Open Folder** and open the folder containing **`package.json`**, `package-lock.json`, `src`, and `flairs-auth`. Open **Terminal → New Terminal**.

If your copy is in XAMPP, the PowerShell command is:

```powershell
cd "C:\xampp\htdocs\FLAIRS"
```

Use your actual location if it differs. Run project commands from this folder. If the terminal prompt ends in `FLAIRS\flairs-auth`, run `cd ..` first.

Check that Node.js and npm are available:

```powershell
node --version
npm --version
```

The Node.js version should begin with `v24.`. If PowerShell blocks the `npm.ps1` script, use `npm.cmd` in place of `npm` in the commands below.

## 3. Install, build, and start

Run the commands one at a time:

```powershell
npm install
npm run build
npm start
```

1. **Install** downloads dependencies into `node_modules`.
2. **Build** compiles the React frontend into `dist`.
3. **Start** runs the Node.js server. Keep this terminal open while using the app. Press **Ctrl+C** to stop it.

Once the terminal says FLAIRS is running, open [http://127.0.0.1:3000](http://127.0.0.1:3000). Start FLAIRS this way even when the files are under XAMPP. VS Code's **Go Live** serves static files, while FLAIRS needs its Node.js server for login, database writes, and bookings.

### Run on a phone over Wi-Fi

1. Connect the computer and phone to the same trusted Wi-Fi network.
2. From the FLAIRS folder, stop any existing FLAIRS server with **Ctrl+C** and run:

   ```powershell
   npm run start:lan
   ```

3. Open the terminal's **Wi-Fi** address on your phone in Chrome or Safari.
   You can still open [http://127.0.0.1:3000](http://127.0.0.1:3000) on the
   computer at the same time. Use the same address throughout a session, or
   sign in again when switching between localhost and the Wi-Fi address.

If Windows Firewall asks whether to allow Node.js, allow access for **Private
networks** on your trusted network. If the phone cannot connect, check that
the devices are on the same Wi-Fi and that the network allows devices to
communicate with one another. Guest networks may block those connections.
The Wi-Fi address can change when you reconnect. For computer-only use,
stop the LAN server and run `npm start`.

The phone and computer share the same database. You can use the same passenger
account on both devices. Keep the computer and server running during the test.

## 4. Try each role

### Passenger

At the [passenger login page](http://127.0.0.1:3000), choose **Register new account**, create a test account, and log in. Complete the **Travel preferences** survey on your first login. From Home, search for a flight, choose an offer, and follow the demo checkout. Confirmed bookings appear in **My Trip**.

#### Browse destinations

- **Home → Recommendations** shows three suggestions ranked for the signed-in passenger.
- **Explore → Browse all destinations** lists all 14 destinations, including Bali, Phuket,
  Singapore, Seoul, Taipei, Kathmandu, Istanbul, and Sydney.
- Select a destination to fill in a one-way search from Kuala Lumpur, then tap **Search**
  to see the sample flights available for your selected date. Fares are in MYR.

### Staff and manager

Operator accounts are created separately. In a second terminal, open the same project folder, then create the local test accounts you need:

```powershell
node flairs-auth/create-operator.mjs staff staff-demo
node flairs-auth/create-operator.mjs manager manager-demo
```

Each command prints the admin ID and a generated password once. Save the password privately. If the ID already exists and you need a new test account, rerun the command with a different ID, such as `staff-demo-2`.

Open [Admin Login](http://127.0.0.1:3000/operator-login.html). Enter your admin ID and password and select **Login**. FLAIRS opens the homepage for the role assigned to your account.

- **Staff** can add or edit schedules, update seat availability, and look up confirmed bookings.
- **Managers** can view booking and revenue reports, export CSV, and inspect preference trends. To populate the reports, complete a demo booking as a passenger first.

## 5. Run again or rebuild after changes

- Run `npm start` for computer-only use, or `npm run start:lan` to use both your computer and phone over Wi-Fi.
- After editing React or CSS under `src`, run `npm run build`, then refresh the browser.
- After editing the server under `flairs-auth`, stop the running server with **Ctrl+C**, then restart with the same command you used before.
- After dependency changes, run `npm install` and `npm run build` again.
- After editing the destination or sample flight data, run `npm run build` and restart
  the server. If you already have the updated build, restart the server to load the
  new routes. Use `npm run start:lan` if you want to keep using FLAIRS on your phone.

## 6. Database and demo data

The app creates `flairs-auth/accounts.sqlite` on first start. This database stores passenger accounts, preferences, demo bookings, operator accounts, and changes to schedules and inventory. Stop FLAIRS before making a backup of the database. Keep backups and operator passwords out of Git. Rebuilding the frontend does not reset the database.

Flight fares and schedules begin with sample data. Payments and email/SMS verification are simulated. Use test details when trying the project.

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `node` or `npm` is not recognized | Install Node.js 24.x, close and reopen VS Code, then run the version checks again. |
| PowerShell says script execution is disabled | Run `npm.cmd install`, `npm.cmd run build`, and `npm.cmd start`. |
| npm cannot find `package.json` or a build script | Switch to the top-level FLAIRS folder before running npm. |
| Login loads but Home shows a build error | From the project folder, run `npm run build`. Open the app through the Node.js address above and refresh. |
| `EADDRINUSE` on port 3000 | Stop the old FLAIRS server in its terminal with **Ctrl+C**, then start again. To use a free port temporarily, follow the example below. |
| Registration says FLAIRS encountered an error | Check the server terminal for details. If it says the database is read-only, make sure both the SQLite file and its containing `flairs-auth` folder are writable. If needed, run a copy of the project from a folder you own. Keep your existing database if you need its data. |
| npm reports vulnerabilities after installing | Run `npm audit` to inspect the findings. Review dependency upgrades before applying them, especially changes that require `--force`. |
| Admin ID or password is rejected | Check that you used the printed admin ID and password. Passenger accounts use the passenger login page. |

To run on a different port in PowerShell:

```powershell
$env:PORT = "3001"
npm start
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001). For phone access on
that port, use `npm run start:lan` in place of `npm start` and open the Wi-Fi
address printed in the terminal. To return to port 3000, stop the server,
run `Remove-Item Env:PORT` in the same terminal, then start FLAIRS again.

## Optional OpenAI recommendations

FLAIRS ranks destinations using saved survey answers, recent searches, and
confirmed bookings. This works locally without API access. To let OpenAI
rank the same available destinations, create a project API key through the
[OpenAI API quickstart](https://developers.openai.com/api/docs/quickstart).

If FLAIRS is running, stop it with Ctrl+C. In PowerShell in the FLAIRS folder,
run these commands and paste your key at the masked prompt.

```powershell
$key = Read-Host "Paste your OpenAI API key" -AsSecureString
$env:OPENAI_API_KEY = [System.Net.NetworkCredential]::new("", $key).Password
Remove-Variable key
npm start
```

To use OpenAI on your phone and computer, replace the last command with
`npm run start:lan` in the same terminal. Open the Wi-Fi address on your phone.
On the passenger Home screen, **AI-ranked for you** appears when OpenAI
successfully ranks the recommendations.

Keep the key private. Do not store it in Git, the README, or a Vite frontend
variable. The key applies to this terminal and its server process. To turn
OpenAI off, stop the server, run `Remove-Item Env:OPENAI_API_KEY`, and start
FLAIRS again.

The backend sends survey choices, recent route and fare preferences, confirmed
booking summaries, and candidate destinations. It uses the default model
`gpt-4.1-mini` unless the server's `OPENAI_RECOMMENDATION_MODEL` environment
variable specifies another compatible model. API use may incur charges.
The app checks the returned destination codes and reasons, uses its own
fares and inventory, and falls back to local ranking during API errors.

## Flight planning features

- Search for flights and use **Find your best fit** to change the ranking priority. **My preferences** uses the survey budget per paying traveler when one was provided.
- Set an event time in the destination's local time and choose a landing buffer. Flights that meet the deadline appear first.
- Select at least two flights to open **Compare Price**. Change the number of additional checked bags to see each booking total. Optional insurance is selected at checkout.
- Create a group shortlist from the comparison and share its link. Travellers with passenger accounts can vote and enter a booking budget and latest landing time. Use **Account > Group shortlists** to reopen shortlists you created. For a LAN demo, share the reachable LAN address.
- Open **Account > Saved flights** after a fare or schedule update to see saved and current values. You can accept the current details or review an available alternative.

## Deploy the demo with Render and Netlify

Your local commands remain `npm run build` followed by `npm start` for this computer or `npm run start:lan` for your phone on the same network. Leave hosting environment variables unset for local use.

1. Push the project source, including `render.yaml`, `netlify.toml`, and `deploy/netlify/build.mjs`, to your GitHub branch. Check that no SQLite database or credentials are already tracked before pushing. Deployment files assume the main FLAIRS project is the repository root. If it is nested, choose that folder as the Netlify base directory and set the Render Blueprint service's `rootDir` to that folder.
2. In Render, create a Blueprint from your repository. For a nested project, point the Blueprint at the path to `render.yaml`. The Blueprint runs the Node.js server on the free plan. Open the resulting HTTPS URL and check `/healthz` and passenger sign-in. Render's own HTTPS origin is accepted automatically via `RENDER_EXTERNAL_URL`.
3. Import the same GitHub repository in Netlify. Set the build environment variable `FLAIRS_BACKEND_URL` to your Render HTTPS origin, for example `https://flairs-demo.onrender.com`. Netlify reads `netlify.toml` and generates a proxy rule for all routes. Use the production Netlify URL for the demo.
4. In Render, set `APP_ORIGIN` to your exact Netlify HTTPS origin, such as `https://my-flairs.netlify.app`. Use no trailing slash or page path. Render can accept additional sites as a comma-separated list of exact HTTPS origins. After Render redeploys, test registration, login, search, and demo checkout through Netlify.

The free Render Blueprint stores a separate demo database in `/tmp/flairs-demo.sqlite`. Accounts, bookings, and other changes can disappear when the service sleeps, restarts, or redeploys. The first proxied request can also time out while Render wakes up. Open the Render URL directly to wake it, then reload Netlify. Staff and manager accounts from your computer are not copied to Render. Leave `OPENAI_API_KEY` unset to use local recommendations. Set it only in Render if you choose to enable hosted OpenAI rankings.

### Demo operator accounts on Render

In the Render service's **Environment** tab, set `DEMO_STAFF_PASSWORD` for
`staff123@gmail.com` and `DEMO_MANAGER_PASSWORD` for `manager123@gmail.com`.
Save and deploy, then sign in at `/operator-login.html` to open the dashboard
for the account's role. Keep the password values in Render and use distinct,
strong passwords if the demo URL is public.

At startup, FLAIRS creates each configured demo operator if the account is
missing. After a free Render database reset, the accounts are recreated using
the same environment settings. Existing accounts retain their passwords.
Laptop startup uses your existing local accounts when these variables are unset.
