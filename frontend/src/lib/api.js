// lib/api.js
const API_ROOT = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function parseResponse(res, action) {
  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = body.detail || JSON.stringify(body);
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(`${action} failed: ${res.status}${detail ? ` ${detail}` : ""}`);
  }
  return res.json();
}

export async function postDetection(sessionId, faceState) {
  const res = await fetch(`${API_ROOT}/api/detections`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionId,
      face_state: faceState,
    }),
  });
  return parseResponse(res, "Saving cube state");
}

export async function getState(sessionId) {
  const res = await fetch(`${API_ROOT}/api/state/${sessionId}`);
  return parseResponse(res, "Loading cube state");
}

export async function postSolve(sessionId) {
  const res = await fetch(`${API_ROOT}/api/solve/${sessionId}`, {
    method: "POST",
  });
  return parseResponse(res, "Solving cube");
}

export async function clearSession(sessionId) {
  const res = await fetch(`${API_ROOT}/api/state/${sessionId}`, {
    method: "DELETE",
  });
  return parseResponse(res, "Clearing session");
}
