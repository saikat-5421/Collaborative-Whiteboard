import { useEffect, useState } from "react";

const PALETTE = ["#e11d48", "#2563eb", "#16a34a", "#9333ea", "#ea580c", "#0891b2"];

// Awareness is Yjs's built-in presence channel. It is not saved to the document
// and disappears when a user disconnects, which suits cursors well.
export function useCursors(awareness) {
  // Each tab gets a random name and color once, and keeps them for its lifetime.
  const [identity] = useState(() => {
    const n = Math.floor(100 + Math.random() * 900);
    return { name: `Guest ${n}`, color: PALETTE[n % PALETTE.length] };
  });
  const [peers, setPeers] = useState([]);

  useEffect(() => {
    if (!awareness) return;

    awareness.setLocalStateField("user", identity);

    // Rebuild the list of other users whenever anyone's presence changes.
    const update = () => {
      const list = [];
      awareness.getStates().forEach((state, clientId) => {
        if (clientId === awareness.clientID) return;
        if (state.user && state.cursor) {
          list.push({ clientId, ...state.user, cursor: state.cursor });
        }
      });
      setPeers(list);
    };

    awareness.on("change", update);
    update();

    return () => {
      awareness.off("change", update);
      awareness.setLocalStateField("cursor", null);
    };
  }, [awareness, identity]);

  // Cursor positions are sent as fractions of the board size (0 to 1), so
  // users with different window sizes still see each other in the right place.
  const setCursor = (cursor) => {
    awareness?.setLocalStateField("cursor", cursor);
  };

  return { peers, setCursor };
}
