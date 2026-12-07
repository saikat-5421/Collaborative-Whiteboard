import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import * as Y from "yjs";
import { setupWSConnection, setPersistence } from "y-websocket/bin/utils";

const PORT = process.env.PORT || 1234;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "..", "data");

fs.mkdirSync(DATA_DIR, { recursive: true });

// Each room is saved as one binary file, e.g. data/demo.bin.
function roomFile(roomName) {
  return path.join(DATA_DIR, `${encodeURIComponent(roomName)}.bin`);
}

// Write to a temp file first, then rename, so a crash mid-write can't corrupt the save.
function saveRoom(roomName, ydoc) {
  const file = roomFile(roomName);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, Buffer.from(Y.encodeStateAsUpdate(ydoc)));
  fs.renameSync(tmp, file);
}

// Debounce saves so a fast drawing session writes once per second, not per pointer move.
const pendingSaves = new Map();
function scheduleSave(roomName, ydoc) {
  clearTimeout(pendingSaves.get(roomName));
  pendingSaves.set(
    roomName,
    setTimeout(() => {
      pendingSaves.delete(roomName);
      saveRoom(roomName, ydoc);
    }, 1000)
  );
}

setPersistence({
  // Called when a room is first opened. Loads the saved state, then saves on every change.
  bindState: (roomName, ydoc) => {
    const file = roomFile(roomName);
    if (fs.existsSync(file)) {
      Y.applyUpdate(ydoc, new Uint8Array(fs.readFileSync(file)));
      console.log(`Loaded room "${roomName}" from disk`);
    }
    ydoc.on("update", () => scheduleSave(roomName, ydoc));
  },
  // Called when the last client leaves a room. Saves immediately.
  writeState: async (roomName, ydoc) => {
    clearTimeout(pendingSaves.get(roomName));
    pendingSaves.delete(roomName);
    saveRoom(roomName, ydoc);
  },
});

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Whiteboard sync server is running");
});

// The URL path is the room name, e.g. ws://localhost:1234/demo
const wss = new WebSocketServer({ server });
wss.on("connection", (conn, req) => {
  setupWSConnection(conn, req);
});

server.listen(PORT, () => {
  console.log(`Sync server listening on ws://localhost:${PORT}`);
  console.log(`Saving rooms to ${DATA_DIR}`);
});
