# FLAIRS passenger home and filters

This source is based on the standalone authentication app in the FLAIRS repository. It adds the passenger home screen and the Filter, Carriers, Airports, Class, Stopover city, Exclude countries, and Plane Model screens.

## Run in VS Code

Open this folder in VS Code and use Node.js 24. In the VS Code terminal, run:

    npm install
    npm run build
    npm start

Open http://127.0.0.1:3000. Register a test account and log in. The server opens the passenger home screen after login. Re-run the build after changing the React source in src/flight-search.

## Try the filters

The initial search is Kuala Lumpur to Shanghai. Search shows illustrative flights under the current criteria. For example, open the funnel, select Carriers, choose AirAsia, apply that selection, apply the main filter, and search. Clear on the main Filter screen restores the design defaults. Class and Plane Model apply their respective choices immediately and return to Filter.

The flight data, fares, and recommendations are local examples. The interface has no live airline integration. Login accounts remain in the existing local SQLite database under flairs-auth.
