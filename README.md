<img width="1576" height="800" alt="image" src="https://github.com/user-attachments/assets/eae49e9d-4a9c-4304-bd17-1ba1bdd7bd33" />

Collaborative Whiteboard
A real-time whiteboard where several people draw on the same canvas at once. Strokes and shapes sync instantly, each user's cursor is visible to the others, and boards are saved on the server so they survive restarts.
Built with React, Yjs (a CRDT library), and a WebSocket server.
Features
Freehand pen plus rectangle, ellipse, line, and arrow tools
Real-time sync between any number of browser tabs
Live cursors with names and colors
Conflict-free merging, so simultaneous edits never overwrite each other
Per-user undo that doesn't revert other people's changes
Named rooms, shareable by link
Board state saved to disk and restored on reconnect or restart
Offline drawing that syncs when the connection returns



https://github.com/user-attachments/assets/d59bef37-9bb9-4036-a175-f6b90ee83fd0




Architecture
```mermaid
flowchart LR
    subgraph Browser A
        A_UI[React UI + Canvas] --> A_Y[Yjs Doc]
        A_Y --> A_AW[Awareness: cursors]
    end

    subgraph Browser B
        B_UI[React UI + Canvas] --> B_Y[Yjs Doc]
        B_Y --> B_AW[Awareness: cursors]
    end

    A_Y <-- WebSocket /room --> S[Sync server]
    B_Y <-- WebSocket /room --> S
    A_AW <-- WebSocket --> S
    B_AW <-- WebSocket --> S

    S --> D[(data/room.bin)]
```
Document state lives in a Yjs `Y.Doc`. Each element is a `Y.Map`, and pen points are a `Y.Array`, so concurrent edits to different fields merge automatically.
Presence (cursor positions and names) uses Yjs awareness. It's never saved to the document, and it disappears when a user disconnects.
Server relays Yjs updates between clients in the same room and saves each room to a binary file, debounced to one write per second.
Running locally
Requirements: Node.js 18 or newer.
```bash
npm install
npm run server   # sync server on ws://localhost:1234
npm run dev      # app on http://localhost:5173
```
Open two tabs at `http://localhost:5173/?room=test` to see sync in action.
Deployment
The frontend and the sync server deploy separately.
1. Deploy the sync server (Render)
Push the repository to GitHub.
In Render, create a Web Service from the repository.
Set the build command to `npm install` and the start command to `npm run server`.
Render sets the `PORT` variable automatically.
Note the URL it gives you, such as `https://whiteboard-sync.onrender.com`.
Visiting that URL in a browser should show "Whiteboard sync server is running."
2. Deploy the frontend (Vercel or Netlify)
Import the repository in Vercel or Netlify.
Set the build command to `npm run build` and the output directory to `dist`.
Add an environment variable before the first build:
`VITE_WS_URL` = `wss://whiteboard-sync.onrender.com`
Deploy. Vite reads this variable at build time, so you must redeploy after changing it.
Note the `wss://` (secure WebSocket) scheme. Browsers block insecure connections from HTTPS pages.
Persistence on hosted servers
Render's free tier deletes the file system when a service restarts or sleeps, so saved rooms will be lost. To keep boards between deploys, either attach a persistent disk (Render paid plans) and set `DATA_DIR` to its mount path, or use a platform with volumes such as Fly.io.
Free Render services also sleep after inactivity. The first connection after a sleep can take 30 to 60 seconds.
Design decisions
Yjs over custom conflict handling. Two users can erase or move the same element at once. Yjs resolves these conflicts with CRDTs, so the code doesn't need its own merge logic.
Commands and undo. `Y.UndoManager` tracks only local changes, so undo never reverts another user's work.
Normalized cursor positions. Cursors are sent as fractions of the board size, so users with different window sizes see each other in the right place.
Frame-batched updates. Yjs changes are converted to React state at most once per animation frame, which keeps drawing smooth when many updates arrive quickly.
Debounced persistence. Saves happen one second after the last change, and immediately when the last user leaves a room. Writes go to a temp file first and are then renamed, so a crash mid-save doesn't corrupt the board.
Known limitations
Saves are debounced, so a change made in the last second before the server stops may be lost.
Every element is redrawn on each change. Very large boards would benefit from an offscreen cache for finished elements.
There's no authentication. Anyone with a room name can join it.
Cursor updates are throttled, so a cursor can briefly lag behind the pointer.
Possible next steps
Authentication and real user names
Board list and room management
Pan and zoom
Text and sticky-note tools
Offscreen canvas caching for large boards
Tech stack
React 18, Vite, Yjs, y-websocket, the `ws` library, and Node.js.
