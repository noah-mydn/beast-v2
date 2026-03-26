import { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

const EMOJIS_FOR_AVATAR = ['🔥','⚡','🌙','🦊','🐉','🌊','🍄','🌸'];
const getInitials = (name = '') => name.slice(0, 2).toUpperCase();
const getColor    = (name = '') => {
  const colors = ['#f5a623','#6366f1','#22c55e','#ec4899','#14b8a6','#f97316'];
  return colors[name.charCodeAt(0) % colors.length];
};

const THEME_OPTIONS = [
  { id: 'teal',   color: '#0fd4c0', label: 'Teal' },
  { id: 'blue',   color: '#3b9eff', label: 'Blue' },
  { id: 'green',  color: '#23e07a', label: 'Green' },
  { id: 'red',    color: '#ff4d6d', label: 'Red' },
  { id: 'yellow', color: '#f5c518', label: 'Yellow' },
];

export default function Sidebar({ users, groups, activeChat, onSelectChat, onNewGroup, onLogout, theme, onThemeChange }) {
  const { user }        = useAuth();
  const { onlineUsers } = useSocket() || {};
  const [tab, setTab]   = useState('dms');
  const [search, setSearch] = useState('');

  const filteredUsers = useMemo(() =>
    (users || []).filter((u) => u.username.toLowerCase().includes(search.toLowerCase())),
    [users, search]);

  const filteredGroups = useMemo(() =>
    (groups || []).filter((g) => g.name.toLowerCase().includes(search.toLowerCase())),
    [groups, search]);

  const isOnline = (id) => (onlineUsers || []).includes(id);

  return (
    <div className="sidebar" style={{ width: '100%' }}>
      <div className="sidebar-header">
        <div className="sidebar-logo">BEAST<span>.</span></div>
        <div className="sidebar-actions">
          {/* Theme color picker */}
          <div className="theme-picker" title="Change theme">
            {THEME_OPTIONS.map((t) => (
              <div
                key={t.id}
                className={`theme-dot ${theme === t.id ? 'active' : ''}`}
                style={{ background: t.color }}
                onClick={() => onThemeChange(t.id)}
                title={t.label}
              />
            ))}
          </div>

          {tab === 'groups' && (
            <button className="icon-btn" onClick={onNewGroup} title="New Group">＋</button>
          )}
          <button className="icon-btn" onClick={onLogout} title="Sign out">⏻</button>
        </div>
      </div>

      <div className="sidebar-tabs">
        <button className={`tab-btn ${tab === 'dms' ? 'active' : ''}`} onClick={() => setTab('dms')}>DMs</button>
        <button className={`tab-btn ${tab === 'groups' ? 'active' : ''}`} onClick={() => setTab('groups')}>Groups</button>
      </div>

      <div className="search-wrapper">
        <div className="search-wrapper-inner">
          <span className="search-icon">🔍</span>
          <input
            className="search-input"
            placeholder={tab === 'dms' ? 'Search people…' : 'Search groups…'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="chat-list">
        {tab === 'dms' && filteredUsers.map((u) => (
          <div
            key={u._id}
            className={`chat-item ${activeChat?.type === 'dm' && activeChat.id === u._id ? 'active' : ''}`}
            onClick={() => onSelectChat({ type: 'dm', id: u._id })}
          >
            <div className="avatar" style={{ background: getColor(u.username) }}>
              {getInitials(u.username)}
              {isOnline(u._id) && <span className="online-dot" />}
            </div>
            <div className="chat-item-info">
              <div className="chat-item-name">{u.username}</div>
              <div className="chat-item-preview">
                {isOnline(u._id) ? <span style={{color:'var(--online)'}}>● Online</span> : 'Offline'}
                {u.publicKey && <span style={{ marginLeft: 8, color: 'var(--online)', fontSize: 11 }}>🔒</span>}
              </div>
            </div>
          </div>
        ))}

        {tab === 'groups' && filteredGroups.map((g) => (
          <div
            key={g._id}
            className={`chat-item ${activeChat?.type === 'group' && activeChat.id === g._id ? 'active' : ''}`}
            onClick={() => onSelectChat({ type: 'group', id: g._id })}
          >
            <div className="avatar group" style={{ background: 'var(--bg-overlay)', fontSize: 20 }}>
              {EMOJIS_FOR_AVATAR[g.name.charCodeAt(0) % EMOJIS_FOR_AVATAR.length]}
            </div>
            <div className="chat-item-info">
              <div className="chat-item-name">{g.name}</div>
              <div className="chat-item-preview">{g.members?.length} members</div>
            </div>
          </div>
        ))}

        {tab === 'dms' && filteredUsers.length === 0 && (
          <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>No users found</div>
        )}
        {tab === 'groups' && filteredGroups.length === 0 && (
          <div style={{ padding: '24px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
            No groups yet
            <div style={{ marginTop: 8 }}>
              <button
                className="btn btn-ghost"
                style={{ fontSize: 12, padding: '6px 12px' }}
                onClick={onNewGroup}
              >
                + Create Group
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="sidebar-me">
        <div className="avatar" style={{ background: getColor(user?.username || ''), width: 36, height: 36, fontSize: 13 }}>
          {getInitials(user?.username)}
        </div>
        <div className="me-info">
          <div className="me-name">{user?.username}</div>
          <div className="me-status">● Online</div>
        </div>
      </div>
    </div>
  );
}