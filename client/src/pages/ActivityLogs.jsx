import { useEffect, useState } from "react";
import { getLogs } from "../api.js";

export default function ActivityLogs() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      getLogs(query)
        .then((data) => { if (active) { setLogs(data); setError(""); } })
        .catch((e) => { if (active) setError(e.message); })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [query]);

  return (
    <div>
      <h1>Nhật ký hoạt động</h1>
      {error && <div className="error">{error}</div>}
      <input
        className="search"
        placeholder="Tìm theo người thực hiện, hành động hoặc nội dung chi tiết..."
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="card">
        <table>
          <thead>
            <tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Chi tiết</th></tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l._id}>
                <td>{new Date(l.createdAt).toLocaleString("vi-VN")}</td>
                <td>{l.userName || "—"}</td>
                <td><span className="badge">{l.action}</span></td>
                <td className="muted">{l.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {loading && <p className="muted small">Đang tìm kiếm...</p>}
        {!loading && logs.length === 0 && <p className="empty">{query ? "Không tìm thấy nhật ký phù hợp." : "Chưa có hoạt động nào."}</p>}
      </div>
    </div>
  );
}
