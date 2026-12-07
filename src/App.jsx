import { useState } from "react";
import * as Y from "yjs";
import Whiteboard from "./Whiteboard.jsx";
import { useBoard } from "./useBoard.js";

// Room comes from the URL, e.g. http://localhost:5173/?room=design-team
// Only letters, numbers, dashes and underscores are allowed in room names.
function getRoomFromUrl() {
  const raw = new URLSearchParams(window.location.search).get("room") || "demo";
  return raw.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40) || "demo";
}

const ROOM_ID = getRoomFromUrl();

const TOOLS = [
  { id: "pen", label: "Pen" },
  { id: "rect", label: "Rect" },
  { id: "ellipse", label: "Ellipse" },
  { id: "line", label: "Line" },
  { id: "arrow", label: "Arrow" },
];
const COLORS = ["#111827", "#dc2626", "#2563eb", "#16a34a", "#f59e0b"];
const WIDTHS = [2, 4, 8];

// Adds many random strokes in one transaction, so it's one undo step and one sync.
// Used to test how the board performs with a lot of content.
function addStressStrokes(board, strokeCount = 300, pointsPerStroke = 80) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const colors = ["#111827", "#dc2626", "#2563eb", "#16a34a", "#f59e0b"];

  board.doc.transact(() => {
    for (let s = 0; s < strokeCount; s++) {
      const el = new Y.Map();
      el.set("id", crypto.randomUUID());
      el.set("type", "pen");
      el.set("color", colors[s % colors.length]);
      el.set("width", 2);

      const points = new Y.Array();
      let x = Math.random() * w;
      let y = Math.random() * h;
      const batch = [];
      for (let p = 0; p < pointsPerStroke; p++) {
        x += (Math.random() - 0.5) * 20;
        y += (Math.random() - 0.5) * 20;
        batch.push({ x, y });
      }
      points.push(batch);
      el.set("points", points);

      board.yElements.push([el]);
    }
  });
}

export default function App() {
  const { board, elements, status, awareness } = useBoard(ROOM_ID);
  const [tool, setTool] = useState("pen");
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(WIDTHS[1]);
  const [roomInput, setRoomInput] = useState(ROOM_ID);
  const [copied, setCopied] = useState(false);

  const clearBoard = () => {
    board.doc.transact(() => {
      board.yElements.delete(0, board.yElements.length);
    });
  };

  // Switching rooms reloads the page, so each room starts with a fresh document.
  const joinRoom = () => {
    const name = roomInput.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 40);
    if (!name) return;
    window.location.search = `?room=${name}`;
  };

  const copyInviteLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="app">
      <header className="toolbar">
        <span style={{ fontSize: 14, fontWeight: 600 }}>Room:</span>
        <input
          value={roomInput}
          onChange={(e) => setRoomInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && joinRoom()}
          style={{
            padding: "5px 8px",
            border: "1px solid #d1d5db",
            borderRadius: 6,
            width: 140,
          }}
        />
        <button onClick={joinRoom}>Join</button>
        <button onClick={copyInviteLink}>
          {copied ? "Copied!" : "Copy link"}
        </button>

        <span className="divider" />

        {TOOLS.map((t) => (
          <button
            key={t.id}
            className={tool === t.id ? "active" : ""}
            onClick={() => setTool(t.id)}
          >
            {t.label}
          </button>
        ))}

        <span className="divider" />

        {COLORS.map((c) => (
          <button
            key={c}
            className={"swatch" + (c === color ? " active" : "")}
            style={{ background: c }}
            onClick={() => setColor(c)}
            aria-label={`Color ${c}`}
          />
        ))}

        <span className="divider" />

        {WIDTHS.map((w) => (
          <button
            key={w}
            className={w === width ? "active" : ""}
            onClick={() => setWidth(w)}
          >
            {w}px
          </button>
        ))}

        <span className="divider" />

        <button onClick={() => board.undoManager.undo()}>Undo</button>
        <button onClick={clearBoard}>Clear</button>
        <button onClick={() => addStressStrokes(board)}>Stress test</button>

        <span className="divider" />

        <span style={{ fontSize: 13, color: "#6b7280" }}>
          {elements.length} items
        </span>

        <span
          style={{
            fontSize: 13,
            color: status === "connected" ? "#16a34a" : "#6b7280",
          }}
        >
          ● {status}
        </span>
      </header>

      <Whiteboard
        board={board}
        elements={elements}
        awareness={awareness}
        tool={tool}
        color={color}
        width={width}
      />
    </div>
  );
}
