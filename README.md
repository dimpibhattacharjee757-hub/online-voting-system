# Online Voting System Prototype

A browser-based voting prototype with:
- ID proof image upload
- webcam face matching verification
- voter database with registered ID photo records
- one vote per user every 24 hours enforced by the server

## Files
- `index.html` — app UI
- `styles.css` — layout and styling
- `app.js` — face verification and voting logic
- `server.js` — simple backend API for voters and vote persistence
- `data/voters.json` — preloaded voter database
- `data/votes.json` — vote timestamp storage for 24-hour locking

## Run locally
This app must run from a server so the camera and face models work correctly.

### Setup
1. Open a terminal in this folder
2. Install dependencies:
   - `npm install`
3. Start the app server:
   - `npm start`
4. Visit `http://127.0.0.1:3000`

## Usage
1. Enter your name and ID number
2. Optionally choose a registered voter record from the database
3. Upload an ID photo or load the preloaded ID proof
4. Start the camera
5. Verify your face against the uploaded ID and voter database entry
6. Select a candidate and submit your vote

## Notes
- The database of registered voters lives in `data/voters.json`
- The server stores vote timestamps in `data/votes.json` so the same ID cannot vote again within 24 hours
- This is still a prototype. A production voting system requires secure identity checks, encrypted storage, and proper user authentication.
