import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

const REACTION_EMOJIS = ['👍','❤️','😂','😮','😢','🔥','💯','👀'];

function formatTime(dateStr) {
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getColor(name = '') {
  const colors = ['#f5a623','#6366f1','#22c55e','#ec4899','#14b8a6','#f97316','#a855f7','#0ea5e9'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function Attachment({ att, isMine }) {
  if (!att?.url) return null;
  const isImage = att.type === 'image' || /\.(jpg|jpeg|png|gif|webp)$/i.test(att.url);
  if (isImage) {
    return (
      <a href={att.url} target="_blank" rel="noopener noreferrer">
        <img className="msg-attachment-img" src={att.url} alt={att.name || 'image'} />
      </a>
    );
  }
  return (
    <a className="msg-attachment-file" href={att.url} target="_blank" rel="noopener noreferrer" download>
      <span>📄</span>
      <span>{att.name || 'File'}</span>
    </a>
  );
}

export default function MessageBubble({ message, onReact, isGroup }) {
  const { user }                    = useAuth();
  const [pickerOpen, setPicker]     = useState(false);
  const pickerRef                   = useRef(null);

  const isMine     = message.sender?._id === user?._id || message.sender === user?._id;
  const senderName = message.sender?.username || 'Unknown';

  useEffect(() => {
    if (!pickerOpen) return;
    const handler = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) setPicker(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [pickerOpen]);

  const handleReact = (emoji) => {
    onReact(message._id, emoji);
    setPicker(false);
  };

  const myReactions = (message.reactions || []).flatMap((r) =>
    r.users?.some((u) => (u._id || u) === user?._id) ? [r.emoji] : []
  );

  const hasAttachments = message.attachments?.length > 0;
  const bodyText = message.decrypted ?? message.content;
  const showText = bodyText && bodyText.trim() && bodyText.trim() !== ' ';

  return (
    <div className={`msg-row ${isMine ? 'mine' : ''}`}>
      {!isMine && (
        <div className="avatar-sm" style={{ background: getColor(senderName), color: '#fff', fontSize: 12, fontWeight: 700 }}>
          {senderName.slice(0, 2).toUpperCase()}
        </div>
      )}

      <div className="msg-bubble-wrap">
        {isGroup && !isMine && <div className="msg-sender-name">{senderName}</div>}

        <div className="msg-bubble-container">
          <button className="react-trigger" onClick={() => setPicker((p) => !p)} title="React">😊</button>

          <div className={`msg-bubble ${isMine ? 'mine' : 'theirs'} ${message.isEncrypted ? 'encrypted' : ''}`}>
            {message.isEncrypted && <span className="lock-icon">🔒</span>}
            {hasAttachments && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {message.attachments.map((att, i) => (
                  <Attachment key={i} att={att} isMine={isMine} />
                ))}
              </div>
            )}
            {showText && <span>{bodyText}</span>}
          </div>

          {pickerOpen && (
            <div className={`reaction-picker ${isMine ? 'right' : ''}`} ref={pickerRef}>
              {REACTION_EMOJIS.map((emoji) => (
                <button key={emoji} className="reaction-btn" onClick={() => handleReact(emoji)} title={emoji}>
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {message.reactions?.length > 0 && (
          <div className="msg-reactions">
            {message.reactions.map((r) =>
              r.users?.length > 0 && (
                <button
                  key={r.emoji}
                  className={`reaction-chip ${myReactions.includes(r.emoji) ? 'mine' : ''}`}
                  onClick={() => handleReact(r.emoji)}
                  title={`${r.users.length} reaction${r.users.length > 1 ? 's' : ''}`}
                >
                  {r.emoji} <span className="count">{r.users.length}</span>
                </button>
              )
            )}
          </div>
        )}

        <div className="msg-time">{formatTime(message.createdAt)}</div>
      </div>
    </div>
  );
}
