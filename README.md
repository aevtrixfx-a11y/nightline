# Nightline — Firebase chat starter

A dark, responsive chat site with a shared passcode, one group room, private one-to-one rooms, online presence, emoji shortcuts and stored message history.

## Important security notes
- The shared passcode is verified by a callable Cloud Function. It is not embedded in the website source.
- Change the example passcode before inviting anyone. Anyone who knows the shared code can enter.
- Private messages are restricted by Firestore rules to the two participant UIDs in each chat.
- This starter uses anonymous Firebase accounts. A browser/device gets its own anonymous identity. Clearing browser data or changing devices can create a new identity; this is not a full account-recovery system.
- The site does not currently include message deletion, file uploads, end-to-end encryption, or moderation tools. Do not use it for sensitive information.

## 1. Create a Firebase project
1. Go to https://console.firebase.google.com/ and create a project.
2. Add a **Web app** to the project and copy its Firebase configuration.
3. In `app.js`, replace the placeholder `firebaseConfig` values with your project's values.
4. In Firebase Console → Authentication → Sign-in method, enable **Anonymous**.
5. Create a **Cloud Firestore** database.
6. Create a **Realtime Database**.

## 2. Install Firebase CLI
Install Node.js 20 or newer, then run:
```bash
npm install -g firebase-tools
firebase login
```
Open a terminal in this project folder and run:
```bash
firebase use --add
```
Choose your Firebase project when prompted.

## 3. Set the shared passcode securely
From the project folder run:
```bash
firebase functions:secrets:set CHAT_PASSCODE
```
When prompted, enter your chosen shared passcode (the requested initial code is `1208`).

## 4. Install and deploy backend + rules
```bash
cd functions
npm install
cd ..
firebase deploy --only functions,firestore:rules,database
```
If deployment asks you to enable billing or upgrade your project, review Firebase's current plan and pricing before proceeding. Cloud Functions deployment may require the Blaze plan.

## 5. Run locally
From the project folder:
```bash
firebase emulators:start
```
For a quick static preview, you can also use VS Code's Live Server extension, but deployed Firebase services are still required for real chat.

## 6. Publish the website
Easy option: Firebase Hosting.
```bash
firebase init hosting
```
Choose the existing project, set the public directory to `.`, configure as a single-page app: **No**, and do not overwrite `index.html`. Then:
```bash
firebase deploy --only hosting
```
Firebase prints your website URL. Share that URL and the passcode only with people you want to invite.

## Included files
- `index.html` — page structure
- `styles.css` — dark responsive design
- `app.js` — Firebase client logic
- `functions/index.js` — secure passcode verification
- `firestore.rules` — group and participant-only private chat rules
- `database.rules.json` — online status rules
- `firebase.json` — Firebase deployment config

## Notes
The first person to open the site chooses a username. Other visitors appear in the private-message list after they enter. A private conversation is created when one person selects another member. The group room is shared by all admitted members.
