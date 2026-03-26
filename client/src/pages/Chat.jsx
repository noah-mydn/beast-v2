import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import Sidebar from '../components/Sidebar';
import MessageBubble from '../components/MessageBubble';
import GroupModal from '../components/GroupModal';
import GroupInfoPanel from '../components/GroupInfoPanel';
import { encryptForRecipient, decryptDM } from '../utils/crypto';
import {
  apiGetUsers, apiGetGroups, apiCreateGroup,
  apiGetDMs, apiSendDM, apiReactDM,
  apiGetGroupMessages, apiSendGroupMessage, apiReactGroup,
  apiAddMembers, apiLeaveGroup, apiDeleteGroup, apiClearGroupMessages,
  apiUploadFile,
} from '../utils/api';

const EMOJI_LIST = [
  '😀','😂','😍','🥰','😎','🤔','😅','😭','😤','🥺',
  '😏','🤩','🥳','😴','🤯','😱','🙄','😇','🤗','😬',
  '👍','👎','❤️','🔥','💯','✨','🎉','👀','💀','🙏',
  '🍕','🎮','🚀','🌙','⚡','🦊','🐉','🌊','🍄','🌸',
];

function getColor(name = '') {
  const colors = ['#f5a623','#6366f1','#22c55e','#ec4899','#14b8a6','#f97316','#a855f7','#0ea5e9'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function DateDivider({ date }) {
  const label = new Date(date).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  return <div className="date-divider"><span>{label}</span></div>;
}

function groupByDate(messages) {
  const result = [];
  let lastDate = '';
  for (const msg of messages) {
    const d = new Date(msg.createdAt).toDateString();
    if (d !== lastDate) {
      result.push({ type: 'divider', date: msg.createdAt, id: `d-${msg.createdAt}` });
      lastDate = d;
    }
    result.push({ type: 'message', data: msg, id: msg._id });
  }
  return result;
}

export default function Chat() {
  const { user, keyPair, logout } = useAuth();
  const { socket, onlineUsers }   = useSocket() || {};
  const { addToast }              = useToast();

  const [users,        setUsers]       = useState([]);
  const [groups,       setGroups]      = useState([]);
  const [activeChat,   setActiveChat]  = useState(null);
  const [messages,     setMessages]    = useState([]);
  const [input,        setInput]       = useState('');
  const [loading,      setLoading]     = useState(false);
  const [sending,      setSending]     = useState(false);
  const [showGroup,    setShowGroup]   = useState(false);
  const [showInfo,     setShowInfo]    = useState(false);
  const [typingFrom,   setTypingFrom]  = useState(null);
  const [encReady,     setEncReady]    = useState(false);
  const [showEmoji,    setShowEmoji]   = useState(false);
  const [sidebarOpen,  setSidebarOpen] = useState(false);
  const [stagedFiles,  setStagedFiles] = useState([]);
  const [uploading,    setUploading]   = useState(false);
  const [theme,        setTheme]       = useState(() => localStorage.getItem('beast_theme') || 'teal');

  const bottomRef    = useRef(null);
  const typingTimer  = useRef(null);
  const inputRef     = useRef(null);
  const fileInputRef = useRef(null);
  const emojiRef     = useRef(null);

  // Apply theme to document
  useEffect(() => {
    if (theme === 'teal') {
      document.documentElement.removeAttribute('data-theme');
    } else {
      document.documentElement.setAttribute('data-theme', theme);
    }
    localStorage.setItem('beast_theme', theme);
  }, [theme]);

  useEffect(() => {
    apiGetUsers().then((r) => setUsers(r.data)).catch(() => {});
    apiGetGroups().then((r) => setGroups(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!activeChat || activeChat.type !== 'dm') { setEncReady(false); return; }
    const peer = users.find((u) => u._id === activeChat.id);
    setEncReady(!!(peer?.publicKey && keyPair?.privateKey));
  }, [activeChat, users, keyPair]);

  useEffect(() => {
    if (!activeChat) return;
    setMessages([]);
    setLoading(true);

    const fetch = activeChat.type === 'dm'
      ? apiGetDMs(activeChat.id)
      : apiGetGroupMessages(activeChat.id);

    fetch
      .then(async (r) => {
        let msgs = r.data;
        if (activeChat.type === 'dm' && keyPair?.privateKey) {
          msgs = await Promise.all(
            msgs.map(async (m) => ({
              ...m,
              decrypted: await decryptDM(m, user._id, keyPair.privateKey),
            }))
          );
        }
        setMessages(msgs);
      })
      .catch(() => addToast('Failed to load messages', 'error'))
      .finally(() => setLoading(false));
  }, [activeChat?.id, activeChat?.type]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typingFrom]);

  useEffect(() => {
    if (!showEmoji) return;
    const handler = (e) => {
      if (emojiRef.current && !emojiRef.current.contains(e.target)) setShowEmoji(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [showEmoji]);

  useEffect(() => {
    if (!socket) return;

    const onMessage = async (msg) => {
      const isCurrentDM    = activeChat?.type === 'dm'    && (msg.sender?._id === activeChat.id || msg.sender === activeChat.id);
      const isCurrentGroup = activeChat?.type === 'group' && (msg.group === activeChat.id || msg.group?._id === activeChat.id);
      if (!isCurrentDM && !isCurrentGroup) return;

      let enriched = { ...msg };
      if (isCurrentDM && keyPair?.privateKey) {
        enriched.decrypted = await decryptDM(msg, user._id, keyPair.privateKey);
      }
      setMessages((prev) => {
        if (prev.some((m) => m._id === msg._id)) return prev;
        return [...prev, enriched];
      });
    };

    const onReactionUpdate = (updatedMsg) => {
      setMessages((prev) =>
        prev.map((m) => m._id === updatedMsg._id ? { ...m, reactions: updatedMsg.reactions } : m)
      );
    };

    const onGroupDeleted = ({ groupId }) => {
      setGroups((prev) => prev.filter((g) => g._id !== groupId));
      if (activeChat?.id === groupId) setActiveChat(null);
      addToast('A group you were in was deleted', 'error');
    };

    const onGroupCleared = ({ groupId }) => {
      if (activeChat?.id === groupId) setMessages([]);
      addToast('Group messages were cleared', 'default');
    };

    const onGroupMemberLeft = ({ groupId, memberId }) => {
      setGroups((prev) => prev.map((g) => {
        if (g._id !== groupId) return g;
        return { ...g, members: g.members.filter((m) => (m._id || m) !== memberId) };
      }));
    };

  
    const onGroupUpdated = (updatedGroup) => {
      setGroups((prev) => {
        const exists = prev.some((g) => g._id === updatedGroup._id);
        if (exists) {
          return prev.map((g) => g._id === updatedGroup._id ? updatedGroup : g);
        }
      
        return [updatedGroup, ...prev];
      });
    };


    const onGroupCreated = (newGroup) => {
      setGroups((prev) => {
        if (prev.some((g) => g._id === newGroup._id)) return prev;
        return [newGroup, ...prev];
      });
    };

    const onTypingStart = ({ from }) => {
      if (from !== user._id) setTypingFrom(from);
    };
    const onTypingStop = () => setTypingFrom(null);

    socket.on('message:receive',          onMessage);
    socket.on('message:reaction:update',  onReactionUpdate);
    socket.on('group:deleted',            onGroupDeleted);
    socket.on('group:cleared',            onGroupCleared);
    socket.on('group:member_left',        onGroupMemberLeft);
    socket.on('group:updated',            onGroupUpdated);
    socket.on('group:created',            onGroupCreated);
    socket.on('typing:start',             onTypingStart);
    socket.on('typing:stop',              onTypingStop);

    return () => {
      socket.off('message:receive',         onMessage);
      socket.off('message:reaction:update', onReactionUpdate);
      socket.off('group:deleted',           onGroupDeleted);
      socket.off('group:cleared',           onGroupCleared);
      socket.off('group:member_left',       onGroupMemberLeft);
      socket.off('group:updated',           onGroupUpdated);
      socket.off('group:created',           onGroupCreated);
      socket.off('typing:start',            onTypingStart);
      socket.off('typing:stop',             onTypingStop);
    };
  }, [socket, activeChat, keyPair, user._id, addToast]);

  useEffect(() => {
    if (!socket || !activeChat) return;
    if (activeChat.type === 'group') {
      socket.emit('group:join', activeChat.id);
      return () => socket.emit('group:leave', activeChat.id);
    }
  }, [socket, activeChat]);

  const handleSend = async () => {
    if ((!input.trim() && stagedFiles.length === 0) || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);

    try {
      let uploadedAttachments = [];

      if (stagedFiles.length > 0) {
        setUploading(true);
        const results = await Promise.all(stagedFiles.map((f) => apiUploadFile(f.file)));
        uploadedAttachments = results.map((r) => r.data);
        setStagedFiles([]);
        setUploading(false);
      }

      if (activeChat.type === 'dm') {
        const peer = users.find((u) => u._id === activeChat.id);
        let content = text || ' ';
        let senderContent = null;
        let isEncrypted = false;

        if (peer?.publicKey && keyPair?.publicKey && text) {
          const encrypted = await encryptForRecipient(text, peer.publicKey, keyPair.publicKey);
          content       = encrypted.content;
          senderContent = encrypted.senderContent;
          isEncrypted   = true;
        }

        const { data: msg } = await apiSendDM({
          recipientId: activeChat.id,
          content,
          senderContent,
          isEncrypted,
          attachments: uploadedAttachments,
        });

        const enriched = { ...msg, decrypted: text || null };
        setMessages((prev) => [...prev, enriched]);
        socket?.emit('message:send:dm', { toUserId: activeChat.id, message: msg });

      } else {
        const { data: msg } = await apiSendGroupMessage({
          groupId: activeChat.id,
          content: text || ' ',
          isEncrypted: false,
          attachments: uploadedAttachments,
        });
        setMessages((prev) => [...prev, msg]);
        socket?.emit('message:send:group', { groupId: activeChat.id, message: msg });
      }
    } catch {
      addToast('Failed to send message', 'error');
      setInput(text);
    } finally {
      setSending(false);
      setUploading(false);
      inputRef.current?.focus();
    }
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    if (!socket || !activeChat) return;
    const payload = activeChat.type === 'dm'
      ? { toUserId: activeChat.id, from: user._id }
      : { toGroupId: activeChat.id, from: user._id };

    socket.emit('typing:start', payload);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('typing:stop', payload), 1800);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  };

  const insertEmoji = (emoji) => {
    const el = inputRef.current;
    if (!el) { setInput((v) => v + emoji); return; }
    const start = el.selectionStart;
    const end   = el.selectionEnd;
    const next  = input.slice(0, start) + emoji + input.slice(end);
    setInput(next);
    requestAnimationFrame(() => {
      el.selectionStart = start + emoji.length;
      el.selectionEnd   = start + emoji.length;
      el.focus();
    });
    setShowEmoji(false);
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const newStaged = files.map((file) => ({
      file,
      preview: file.type.startsWith('image/') ? URL.createObjectURL(file) : null,
      name: file.name,
      isImage: file.type.startsWith('image/'),
    }));
    setStagedFiles((prev) => [...prev, ...newStaged]);
    e.target.value = '';
  };

  const removeStaged = (idx) => {
    setStagedFiles((prev) => {
      const next = [...prev];
      if (next[idx].preview) URL.revokeObjectURL(next[idx].preview);
      next.splice(idx, 1);
      return next;
    });
  };

  const handleReact = useCallback(async (msgId, emoji) => {
    try {
      const fn = activeChat.type === 'dm' ? apiReactDM : apiReactGroup;
      const { data: updated } = await fn(msgId, emoji);
      setMessages((prev) => prev.map((m) => m._id === msgId ? { ...m, reactions: updated.reactions } : m));

      if (activeChat.type === 'dm') {
        socket?.emit('message:reaction', { toUserId: activeChat.id, payload: updated });
      } else {
        socket?.emit('message:reaction', { toGroupId: activeChat.id, payload: updated });
      }
    } catch {
      addToast('Failed to add reaction', 'error');
    }
  }, [activeChat, socket, addToast]);

  const handleCreateGroup = async (data) => {
    const { data: group } = await apiCreateGroup(data);
    // FIX: immediately add group to local state so sidebar updates without refresh
    setGroups((prev) => {
      if (prev.some((g) => g._id === group._id)) return prev;
      return [group, ...prev];
    });
    setActiveChat({ type: 'group', id: group._id });
    // Emit to notify members
    socket?.emit('group:created', {
      group,
      memberIds: group.members?.map((m) => m._id || m) || [],
    });
    addToast(`Group "${group.name}" created!`, 'success');
  };

  const handleAddMembers = async (memberIds) => {
    const { data: updated } = await apiAddMembers(activeChat.id, memberIds);
    setGroups((prev) => prev.map((g) => g._id === updated._id ? updated : g));
    socket?.emit('group:updated', updated);
    addToast('Members added', 'success');
  };

  const handleLeaveGroup = async () => {
    const { data } = await apiLeaveGroup(activeChat.id);
    setGroups((prev) => prev.filter((g) => g._id !== activeChat.id));
    if (data.deleted) {
      socket?.emit('group:deleted', {
        groupId: activeChat.id,
        memberIds: activeGroup?.members?.map((m) => m._id || m) || [],
      });
      addToast('Group deleted', 'default');
    } else {
      socket?.emit('group:member_left', { groupId: activeChat.id, memberId: user._id });
      addToast('Left group', 'default');
    }
    setActiveChat(null);
    setShowInfo(false);
  };

  const handleDeleteGroup = async () => {
    const { data } = await apiDeleteGroup(activeChat.id);
    socket?.emit('group:deleted', { groupId: activeChat.id, memberIds: data.memberIds || [] });
    setGroups((prev) => prev.filter((g) => g._id !== activeChat.id));
    setActiveChat(null);
    setShowInfo(false);
    addToast('Group deleted', 'default');
  };

  const handleClearMessages = async () => {
    await apiClearGroupMessages(activeChat.id);
    setMessages([]);
    socket?.emit('group:cleared', { groupId: activeChat.id });
    addToast('Messages cleared', 'default');
  };

  const selectChat = (chat) => {
    setActiveChat(chat);
    setShowInfo(false);
    setSidebarOpen(false);
  };

  const peerUser    = activeChat?.type === 'dm'    ? users.find((u) => u._id === activeChat.id) : null;
  const activeGroup = activeChat?.type === 'group' ? groups.find((g) => g._id === activeChat.id) : null;
  const isOnline    = peerUser ? onlineUsers?.includes(peerUser._id) : false;

  const chatName = peerUser ? peerUser.username : activeGroup?.name || '';
  const chatSub  = peerUser
    ? (isOnline ? <span style={{color:'var(--online)'}}>● Online</span> : 'Offline')
    : `${activeGroup?.members?.length || 0} members`;

  const items = groupByDate(messages);
  const canSend = (input.trim() || stagedFiles.length > 0) && !sending && !uploading;

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <div className={`sidebar ${sidebarOpen ? 'mobile-open' : ''}`}>
        <Sidebar
          users={users}
          groups={groups}
          activeChat={activeChat}
          onSelectChat={selectChat}
          onNewGroup={() => { setShowGroup(true); setSidebarOpen(false); }}
          onLogout={logout}
          theme={theme}
          onThemeChange={setTheme}
        />
      </div>

      <div className="chat-area">
        {!activeChat ? (
          <div className="chat-area-empty" style={{ position: 'relative' }}>
            {/* Mobile: show burger button in empty state */}
            <button
              className="icon-btn mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              title="Open menu"
            >
              ☰
            </button>
            <div className="big-icon"> 💬</div>
            <h2>BEAST v2</h2>
            <p>Select a conversation or create a group to get started.</p>
            <div className="enc-badge">🔒 End-to-end encrypted</div>
          </div>
        ) : (
          <div className="chat-inner">
            <div className="chat-main">
              <div className="chat-header">
                {/* Mobile back button — replaces broken burger on chat header */}
                <button
                  className="icon-btn back-btn"
                  onClick={() => { setActiveChat(null); setShowInfo(false); }}
                  title="Back"
                  style={{ marginRight: 2 }}
                >
                  ←
                </button>

                {activeChat.type === 'dm' ? (
                  <div
                    className="avatar"
                    style={{ background: getColor(peerUser?.username || ''), width: 40, height: 40, fontSize: 14, fontWeight: 700, fontFamily: 'var(--font-display)' }}
                  >
                    {(peerUser?.username || '?').slice(0, 2).toUpperCase()}
                    {isOnline && <span className="online-dot" />}
                  </div>
                ) : (
                  <div className="avatar group" style={{ background: 'var(--bg-overlay)', fontSize: 22 }}>🔥</div>
                )}

                <div className="chat-header-info">
                  <div className="chat-header-name">{chatName}</div>
                  <div className="chat-header-sub">
                    {chatSub}
                    {/* {activeChat.type === 'dm' && encReady && (
                      <span className="enc-badge" style={{ marginLeft: 10 }}>🔒 E2E</span>
                    )} */}
                  </div>
                </div>

                <div className="chat-header-actions">
                  {activeChat.type === 'group' && (
                    <button className="icon-btn" onClick={() => setShowInfo((v) => !v)} title="Group info">ℹ</button>
                  )}
                </div>
              </div>

              <div className="messages-wrapper">
                {loading && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: '12px 0' }}>
                    {[1, 2, 3].map((i) => (
                      <div key={i} style={{ display: 'flex', gap: 10, alignItems: 'flex-end' }}>
                        <div className="skeleton" style={{ width: 36, height: 36, borderRadius: '50%', flexShrink: 0 }} />
                        <div className="skeleton" style={{ height: 44, width: `${180 + i * 40}px`, borderRadius: 12 }} />
                      </div>
                    ))}
                  </div>
                )}

                {!loading && items.map((item) =>
                  item.type === 'divider' ? (
                    <DateDivider key={item.id} date={item.date} />
                  ) : (
                    <MessageBubble
                      key={item.id}
                      message={item.data}
                      isGroup={activeChat.type === 'group'}
                      onReact={handleReact}
                    />
                  )
                )}

                {typingFrom && (
                  <div className="typing-row">
                    <div className="typing-dots"><span /><span /><span /></div>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>typing…</span>
                  </div>
                )}

                <div ref={bottomRef} />
              </div>

              {stagedFiles.length > 0 && (
                <div className="attach-preview-bar">
                  {stagedFiles.map((f, idx) => (
                    <div key={idx} className="attach-preview-item">
                      {f.isImage ? (
                        <img src={f.preview} alt={f.name} />
                      ) : (
                        <div className="attach-preview-file">
                          <span>📄</span>
                          <span>{f.name}</span>
                        </div>
                      )}
                      <button className="attach-remove-btn" onClick={() => removeStaged(idx)}>✕</button>
                    </div>
                  ))}
                </div>
              )}

              {uploading && <div className="attach-uploading">Uploading…</div>}

              <div className="msg-input-bar">
                {activeChat.type === 'dm' && encReady && (
                  <span title="End-to-end encrypted" style={{ fontSize: 16, flexShrink: 0 }}>🔒</span>
                )}

                <div className="emoji-picker-wrap" ref={emojiRef}>
                  <button className="icon-btn" onClick={() => setShowEmoji((v) => !v)} title="Emoji">😊</button>
                  {showEmoji && (
                    <div className="emoji-picker-pop">
                      {EMOJI_LIST.map((emoji) => (
                        <button key={emoji} className="emoji-pop-btn" onClick={() => insertEmoji(emoji)}>{emoji}</button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  className="icon-btn"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach file"
                  style={{ flexShrink: 0 }}
                >
                  📎
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,application/pdf,.doc,.docx,.zip,.txt"
                  style={{ display: 'none' }}
                  onChange={handleFileSelect}
                />

                <textarea
                  ref={inputRef}
                  className="msg-textarea"
                  rows={1}
                  value={input}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  placeholder={activeChat.type === 'dm' && encReady ? 'Send encrypted message…' : 'Type a message…'}
                />
                <button className="send-btn" onClick={handleSend} disabled={!canSend} title="Send">➤</button>
              </div>
            </div>

            {showInfo && activeChat.type === 'group' && activeGroup && (
              <>
                <div className="info-panel-backdrop" onClick={() => setShowInfo(false)} />
                <GroupInfoPanel
                  group={activeGroup}
                  allUsers={users}
                  onClose={() => setShowInfo(false)}
                  onAddMembers={handleAddMembers}
                  onLeave={handleLeaveGroup}
                  onDelete={handleDeleteGroup}
                  onClear={handleClearMessages}
                />
              </>
            )}
          </div>
        )}
      </div>

      {showGroup && (
        <GroupModal users={users} onClose={() => setShowGroup(false)} onCreate={handleCreateGroup} />
      )}
    </div>
  );
}