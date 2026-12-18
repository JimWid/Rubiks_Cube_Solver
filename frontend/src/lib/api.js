// lib/api.js
const API_ROOT = (process.env.NEXT_PUBLIC_API_URL || "").replace(/\/$/, "");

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

export async function postSolve(faceState) {
  const res = await fetch(`${API_ROOT}/api/solve`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ face_state: faceState }),
  });
  return parseResponse(res, "Solving cube");
}
