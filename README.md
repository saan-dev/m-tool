# Stems-First Mixer MVP

Next.js App Router + TypeScript + Tailwind + Firebase app for mixing already-exported stems.

## What this MVP includes
- Multi-file stem upload (`.wav`, `.aiff`, `.mp3`) via drag/drop or file picker.
- Firebase Storage upload with per-file/overall progress.
- Firestore persistence for project and full mixer state.
- Ableton-inspired mixer controls/state:
  - Track: mute, solo, arm, pan, stereo width, clip gain, phase invert
  - Track processing: high-pass, low-pass, 3-band EQ, sends, automation points
  - Track presentation: color + icon
  - Stem alignment: offset/nudge in ms + warp lock
  - Group bus: create/rename/delete, mute/solo/volume/fx, drag tracks into/out of groups
  - Return FX rack: Reverb/Delay/Saturation macros and volume
  - Sidechain matrix: per-track send amount to other tracks
  - Master bus: limiter toggle + loudness target preset
  - Snapshot A/B save + recall
  - Export presets: stems/instrumental/acapella/TV mix
  - Metering display (simulated peak/RMS/short-term LUFS)

## Tech stack
- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- Firebase Web SDK
  - Firestore (project + mixer metadata)
  - Storage (uploaded stems)

## Project structure
- `app/` app shell and page
- `components/` uploader and mixer UI
- `lib/` firebase config, firestore helpers, default project builders
- `types/` robust mixer + project TypeScript models
- `.env.example` Firebase environment template

## Firebase setup
1. Create a Firebase project in Firebase Console.
2. Enable Firestore Database.
3. Enable Cloud Storage.
4. Add a Web App in Firebase project settings.
5. Copy Firebase web config values into `.env.local` from `.env.example` keys.

### Required environment variables
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

## Local development
```bash
npm install
npm run dev
```
Open `http://localhost:3000`.

## Notes
- This app does **not** render, freeze, or bounce audio from a DAW.
- It only ingests stems that are already exported.
- Metering is simulated for MVP visualization.
