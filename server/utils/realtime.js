// Server-Sent Events: phát sự kiện đến các phiên quản trị đang mở.
const adminStreams = new Set();

export function attachAdminStream(req, res) {
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();
  res.write("event: ready\ndata: {}\n\n");

  const client = { res };
  adminStreams.add(client);
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(": ping\n\n");
  }, 25000);

  res.on("close", () => {
    clearInterval(heartbeat);
    adminStreams.delete(client);
  });
}

export function publishAdminEvent(type, payload = {}) {
  const frame = `event: update\ndata: ${JSON.stringify({ type, ...payload })}\n\n`;
  for (const client of adminStreams) {
    if (client.res.writableEnded || client.res.destroyed) {
      adminStreams.delete(client);
      continue;
    }
    client.res.write(frame);
  }
}
