import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { useCursors } from "./useCursors.js";

// How often cursor positions are sent, in milliseconds. 50ms is about 20 updates per second.
const CURSOR_INTERVAL_MS = 50;

// Draws a freehand pen stroke as a connected polyline.
function drawPen(ctx, el) {
  const { points } = el;
  if (!points || points.length === 0) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
}

// Draws an arrow from start to end with a two-line head at the end point.
function drawArrow(ctx, start, end, lineWidth) {
  const angle = Math.atan2(end.y - start.y, end.x - start.x);
  const headLength = 10 + lineWidth * 2;
  const spread = Math.PI / 6;

  ctx.beginPath();
  ctx.moveTo(start.x, start.y);
  ctx.lineTo(end.x, end.y);
  ctx.moveTo(
    end.x - headLength * Math.cos(angle - spread),
    end.y - headLength * Math.sin(angle - spread)
  );
  ctx.lineTo(end.x, end.y);
  ctx.lineTo(
    end.x - headLength * Math.cos(angle + spread),
    end.y - headLength * Math.sin(angle + spread)
  );
  ctx.stroke();
}

// Draws any element onto the context. Each type has a different shape of data.
function drawElement(ctx, el) {
  ctx.strokeStyle = el.color;
  ctx.lineWidth = el.width;

  if (el.type === "pen") {
    drawPen(ctx, el);
    return;
  }

  const { start, end } = el;
  if (!start || !end) return;

  switch (el.type) {
    case "rect":
      ctx.strokeRect(start.x, start.y, end.x - start.x, end.y - start.y);
      break;

    case "ellipse": {
      const cx = (start.x + end.x) / 2;
      const cy = (start.y + end.y) / 2;
      const rx = Math.abs(end.x - start.x) / 2;
      const ry = Math.abs(end.y - start.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case "line":
      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.stroke();
      break;

    case "arrow":
      drawArrow(ctx, start, end, el.width);
      break;

    default:
      break;
  }
}

export default function Whiteboard({
  board,
  elements,
  awareness,
  tool,
  color,
  width,
}) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastCursorSentRef = useRef(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const { peers, setCursor } = useCursors(awareness);

  // Track the container size so the canvas fills it.
  useEffect(() => {
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ width, height });
    });
    ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, []);

  // Redraw whenever the synced elements or the size change. Elements already arrive
  // at most once per frame (see useBoard), so this runs at frame rate at most.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.width === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size.width * dpr;
    canvas.height = size.height * dpr;
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const el of elements) {
      drawElement(ctx, el);
    }
  }, [elements, size]);

  const getPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  // Share the pointer position as a fraction of the board, so it lines up for everyone.
  // Limited to CURSOR_INTERVAL_MS so fast mouse movement doesn't flood the network.
  const broadcastCursor = (p) => {
    if (size.width === 0 || size.height === 0) return;
    const now = performance.now();
    if (now - lastCursorSentRef.current < CURSOR_INTERVAL_MS) return;
    lastCursorSentRef.current = now;
    setCursor({ x: p.x / size.width, y: p.y / size.height });
  };

  const handlePointerDown = (e) => {
    canvasRef.current.setPointerCapture(e.pointerId);
    drawingRef.current = true;

    const p = getPoint(e);

    // Build the element as a Y.Map so later updates merge instead of replacing it.
    const el = new Y.Map();
    el.set("id", crypto.randomUUID());
    el.set("type", tool);
    el.set("color", color);
    el.set("width", width);

    if (tool === "pen") {
      const points = new Y.Array();
      points.push([p]);
      el.set("points", points);
    } else {
      el.set("start", p);
      el.set("end", p);
    }

    board.yElements.push([el]);
  };

  const handlePointerMove = (e) => {
    const p = getPoint(e);
    broadcastCursor(p);

    if (!drawingRef.current) return;

    const count = board.yElements.length;
    if (count === 0) return;
    const last = board.yElements.get(count - 1);

    // Pen appends a point to its Y.Array. Shapes only update their end point.
    if (last.get("type") === "pen") {
      last.get("points").push([p]);
    } else {
      last.set("end", p);
    }
  };

  const handlePointerUp = (e) => {
    drawingRef.current = false;
    canvasRef.current.releasePointerCapture(e.pointerId);
  };

  const handlePointerLeave = () => {
    // Hide our cursor from other users when we leave the board.
    setCursor(null);
  };

  return (
    <div className="board-wrap" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        className="board"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
      />

      {peers.map((peer) => (
        <div
          key={peer.clientId}
          style={{
            position: "absolute",
            left: peer.cursor.x * size.width,
            top: peer.cursor.y * size.height,
            pointerEvents: "none",
            display: "flex",
            alignItems: "center",
            transition: "left 0.05s linear, top 0.05s linear",
          }}
        >
          <div
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: peer.color,
              border: "2px solid #ffffff",
            }}
          />
          <span
            style={{
              marginLeft: 6,
              padding: "2px 6px",
              borderRadius: 4,
              fontSize: 12,
              color: "#ffffff",
              background: peer.color,
              whiteSpace: "nowrap",
            }}
          >
            {peer.name}
          </span>
        </div>
      ))}
    </div>
  );
}
