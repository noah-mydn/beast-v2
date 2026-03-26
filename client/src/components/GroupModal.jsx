import { useState } from 'react';

function getColor(name = '') {
  const colors = ['#f5a623','#6366f1','#22c55e','#ec4899','#14b8a6','#f97316','#a855f7','#0ea5e9'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

export default function GroupModal({ users, onClose, onCreate }) {
  const [name,     setName]     = useState('');
  const [desc,     setDesc]     = useState('');
  const [selected, setSelected] = useState([]);
  const [search,   setSearch]   = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const toggle = (id) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const filtered = users.filter((u) =>
    u.username.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreate = async () => {
    if (!name.trim())          { setError('Group name is required'); return; }
    if (selected.length === 0) { setError('Add at least one member'); return; }
    setLoading(true);
    setError('');
    try {
      await onCreate({ name: name.trim(), description: desc.trim(), memberIds: selected });
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create group');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <div className="modal-title">New Group</div>
          <button className="modal-close" onClick={onClose}>✕</button>
        </div>

        {error && <div className="error-msg">{error}</div>}

        <div className="form-group">
          <label className="form-label">Group Name</label>
          <input
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Design Team"
            maxLength={60}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Description (optional)</label>
          <input
            className="form-input"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="What's this group about?"
            maxLength={200}
          />
        </div>

        <div className="form-group">
          <label className="form-label">Add Members ({selected.length} selected)</label>
          <div className="search-wrapper-inner" style={{ marginBottom: 8 }}>
            <span className="search-icon">🔍</span>
            <input
              className="search-input"
              style={{ paddingLeft: 36 }}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users…"
            />
          </div>
          <div className="member-check-list">
            {filtered.map((u) => (
              <label key={u._id} className="member-check-item">
                <input
                  type="checkbox"
                  checked={selected.includes(u._id)}
                  onChange={() => toggle(u._id)}
                />
                <div
                  className="avatar-sm"
                  style={{ background: getColor(u.username), color: '#fff', fontFamily: 'var(--font-display)', fontWeight: 700 }}
                >
                  {u.username.slice(0, 2).toUpperCase()}
                </div>
                <span style={{ fontSize: 14 }}>{u.username}</span>
                {u.publicKey && (
                  <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--online)' }}>🔒</span>
                )}
              </label>
            ))}
            {filtered.length === 0 && (
              <div style={{ padding: '12px', color: 'var(--text-muted)', fontSize: 13 }}>No users found</div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
          <button className="btn btn-ghost" onClick={onClose} style={{ flex: 1 }}>Cancel</button>
          <button className="btn btn-primary" onClick={handleCreate} disabled={loading} style={{ flex: 2 }}>
            {loading ? 'Creating…' : 'Create Group →'}
          </button>
        </div>
      </div>
    </div>
  );
}
