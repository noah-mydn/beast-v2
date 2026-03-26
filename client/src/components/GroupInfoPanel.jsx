import { useState } from 'react';
import { useAuth } from '../context/AuthContext';

function getColor(name = '') {
  const colors = ['#f5a623','#6366f1','#22c55e','#ec4899','#14b8a6','#f97316','#a855f7','#0ea5e9'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

export default function GroupInfoPanel({ group, allUsers, onClose, onAddMembers, onLeave, onDelete, onClear }) {
  const { user }           = useAuth();
  const [addMode, setAdd]  = useState(false);
  const [selected, setSel] = useState([]);
  const [loading, setLoad] = useState(false);
  const [confirm, setConf] = useState(null);

  const isAdmin = group?.admin?._id === user?._id || group?.admin === user?._id;

  const nonMembers = (allUsers || []).filter(
    (u) => !group.members?.some((m) => (m._id || m) === u._id)
  );

  const toggle = (id) =>
    setSel((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);

  const handleAddMembers = async () => {
    if (selected.length === 0) return;
    setLoad(true);
    try {
      await onAddMembers(selected);
      setSel([]);
      setAdd(false);
    } finally {
      setLoad(false);
    }
  };

  const handleConfirm = async () => {
    setLoad(true);
    try {
      if (confirm === 'delete') await onDelete();
      if (confirm === 'clear')  await onClear();
      if (confirm === 'leave')  await onLeave();
    } finally {
      setLoad(false);
      setConf(null);
    }
  };

  if (!group) return null;

  return (
    <div className="info-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 16 }}>Group Info</div>
        <button className="icon-btn" onClick={onClose}>✕</button>
      </div>

      <div>
        <div style={{ width: 56, height: 56, borderRadius: 'var(--radius-md)', background: 'var(--bg-overlay)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, marginBottom: 12 }}>
          🔥
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 18 }}>{group.name}</div>
        {group.description && (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>{group.description}</div>
        )}
      </div>

      <div>
        <div className="info-section-title">Members · {group.members?.length || 0}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {group.members?.map((m) => {
            const id   = m._id || m;
            const name = m.username || id;
            const isGroupAdmin = (group.admin?._id || group.admin) === id;
            return (
              <div key={id} className="member-list-item">
                <div className="avatar-sm" style={{ background: getColor(name), color: '#fff', fontWeight: 700 }}>
                  {name.slice(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1, fontSize: 14 }}>{name}</div>
                {isGroupAdmin && <span className="member-badge">Admin</span>}
              </div>
            );
          })}
        </div>

        {isAdmin && nonMembers.length > 0 && (
          <div style={{ marginTop: 12 }}>
            {!addMode ? (
              <button className="btn btn-ghost" style={{ width: '100%', fontSize: 13 }} onClick={() => setAdd(true)}>
                + Add Members
              </button>
            ) : (
              <div>
                <div style={{ maxHeight: 160, overflowY: 'auto', marginBottom: 8 }}>
                  {nonMembers.map((u) => (
                    <label key={u._id} className="member-check-item" style={{ padding: '8px 0' }}>
                      <input type="checkbox" checked={selected.includes(u._id)} onChange={() => toggle(u._id)} />
                      <div className="avatar-sm" style={{ background: getColor(u.username), color: '#fff', fontWeight: 700 }}>
                        {u.username.slice(0, 2).toUpperCase()}
                      </div>
                      <span style={{ fontSize: 14 }}>{u.username}</span>
                    </label>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button className="btn btn-ghost" style={{ flex: 1, fontSize: 13 }} onClick={() => { setAdd(false); setSel([]); }}>Cancel</button>
                  <button className="btn btn-primary" style={{ flex: 2, fontSize: 13 }} onClick={handleAddMembers} disabled={loading || selected.length === 0}>
                    {loading ? 'Adding…' : `Add (${selected.length})`}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {confirm && (
        <div style={{ background: 'var(--bg-overlay)', border: '1px solid var(--border-bright)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ fontSize: 14, marginBottom: 12 }}>
            {confirm === 'delete' && '⚠️ Delete this group and all messages? This cannot be undone.'}
            {confirm === 'clear'  && '⚠️ Clear all messages in this group? This cannot be undone.'}
            {confirm === 'leave'  && (isAdmin
              ? '⚠️ As admin, leaving will delete the group and all messages.'
              : '⚠️ Leave this group?')}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-ghost" style={{ flex: 1, fontSize: 13 }} onClick={() => setConf(null)}>Cancel</button>
            <button className="btn btn-danger" style={{ flex: 1, fontSize: 13 }} onClick={handleConfirm} disabled={loading}>
              {loading ? 'Processing…' : 'Confirm'}
            </button>
          </div>
        </div>
      )}

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {isAdmin && (
          <>
            <button className="btn btn-ghost" style={{ width: '100%', fontSize: 13 }} onClick={() => setConf('clear')}>🗑 Clear All Messages</button>
            <button className="btn btn-danger" style={{ width: '100%', fontSize: 13 }} onClick={() => setConf('delete')}>🚫 Delete Group</button>
          </>
        )}
        <button className="btn btn-danger" style={{ width: '100%', fontSize: 13 }} onClick={() => setConf('leave')}>
          {isAdmin ? '↩ Leave & Delete Group' : '↩ Leave Group'}
        </button>
      </div>
    </div>
  );
}
