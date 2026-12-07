import { useEffect, useState } from "react";
import * as Y from "yjs";
import { WebsocketProvider } from "y-websocket";

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:1234";

// Creates the shared document once per hook instance. Elements live in a
// Y.Array, and each element is a Y.Map so fields can change independently.
function createBoard() {
  const doc = new Y.Doc();
  const yElements = doc.getArray("elements");
  // Undo only reverts this user's changes, not changes that arrive from others.
  const undoManager = new Y.UndoManager(yElements);
  return { doc, yElements, undoManager };
}

export function useBoard(roomId) {
  const [board] = useState(createBoard);
  const [elements, setElements] = useState([]);
  const [status, setStatus] = useState("connecting");
  const [awareness, setAwareness] = useState(null);

  // Convert the Yjs array into plain objects for React. Changes that arrive in
  // the same frame share one conversion, so a fast stroke costs one update per
  // frame instead of one per pointer event.
  useEffect(() => {
    let frame = null;

    const flush = () => {
      frame = null;
      setElements(board.yElements.toJSON());
    };
    const schedule = () => {
      if (frame === null) frame = requestAnimationFrame(flush);
    };

    board.yElements.observeDeep(schedule);
    flush();

    return () => {
      board.yElements.unobserveDeep(schedule);
      if (frame !== null) cancelAnimationFrame(frame);
    };
  }, [board]);

  // Connect to the sync server. Changes made offline sync when it reconnects.
  useEffect(() => {
    const provider = new WebsocketProvider(WS_URL, roomId, board.doc);
    provider.on("status", ({ status }) => setStatus(status));
    setAwareness(provider.awareness);

    return () => {
      setAwareness(null);
      provider.destroy();
    };
  }, [board, roomId]);

  return { board, elements, status, awareness };
}
