import React, { useState } from 'react';
import { MessageSquare, Send, Users, X } from 'lucide-react';
import { useStore } from '../../store/StoreContext';
import { toJalaliDate, toPersianDigits } from '../../utils/persian';

interface ChatAndGroupDrawerProps {
  open: boolean;
  onClose: () => void;
}

const QUICK_EMOJIS = ['👏', '🔥', '👌', '🧥', '✨', '❤️'];

export const ChatAndGroupDrawer: React.FC<ChatAndGroupDrawerProps> = ({ open, onClose }) => {
  const {
    onlineCount,
    multiplayerPlayers,
    chatMessages,
    sendChatMessage,
    activeGroupSession,
    navigate,
  } = useStore();

  const [text, setText] = useState('');

  if (!open) return null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    sendChatMessage(text.trim());
    setText('');
  };

  return (
    <div className="fixed inset-y-0 left-0 z-50 flex w-full max-w-sm flex-col border-r border-[#141416]/15 bg-[#FAF8F5] text-[#141416] shadow-2xl" role="dialog" aria-label="گفتگو و مشتریان آنلاین">
      <div className="flex items-center justify-between border-b border-[#141416]/10 px-4 py-3.5 bg-[#141416] text-[#FAF8F5]">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#C7A97E]" />
          <span className="text-sm font-bold">گفتگوی زنده بوتیک</span>
          <span className="text-xs text-[#C7A97E] tabular-nums">({toPersianDigits(onlineCount)} نفر)</span>
        </div>
        <button type="button" onClick={onClose} className="p-1 text-[#A1A1AA] hover:text-white" aria-label="بستن گفتگو">
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Active Online Shoppers */}
      <div className="border-b border-[#141416]/10 bg-white px-4 py-2.5">
        <div className="flex items-center justify-between text-[11px] text-[#52525B] mb-1.5">
          <span>حاضران در سالن ({toPersianDigits(multiplayerPlayers.length)})</span>
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('group');
            }}
            className="flex items-center gap-1 font-medium text-[#9A7B4F] hover:underline"
          >
            <Users className="w-3 h-3" />
            <span>{activeGroupSession ? activeGroupSession.title : 'مدیریت خرید گروهی'}</span>
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {multiplayerPlayers.slice(0, 6).map((p) => (
            <span
              key={p.socketId}
              className="border border-[#141416]/10 bg-[#FAF8F5] px-2 py-0.5 text-[11px]"
            >
              {p.displayName}
            </span>
          ))}
        </div>
      </div>

      {/* Message List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {chatMessages.map((msg) => (
          <div key={msg.id} className="border border-[#141416]/10 bg-white p-2.5 text-right">
            <div className="flex items-center justify-between text-[11px] text-[#71717A] mb-1">
              <span className="font-semibold text-[#141416]">{msg.senderName}</span>
              <span>{toJalaliDate(msg.createdAt, true)}</span>
            </div>
            <p className="text-xs leading-relaxed text-[#27272B]">{msg.text}</p>
          </div>
        ))}
      </div>

      {/* Quick Emojis + Input */}
      <div className="border-t border-[#141416]/10 bg-white p-3 space-y-2">
        <div className="flex items-center gap-1.5">
          {QUICK_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => sendChatMessage(em)}
              className="border border-[#141416]/10 px-2 py-1 text-sm hover:bg-[#FAF8F5]"
              aria-label={`ارسال ایموجی ${em}`}
            >
              {em}
            </button>
          ))}
        </div>
        <form onSubmit={handleSend} className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="پیام خود را بنویسید..."
            aria-label="متن پیام گفتگو"
            className="flex-1 border border-[#141416]/20 bg-[#FAF8F5] px-3 py-2 text-xs focus:border-[#9A7B4F] focus:outline-none"
          />
          <button
            type="submit"
            className="bg-[#141416] px-3 py-2 text-white hover:bg-[#9A7B4F] transition-colors"
            aria-label="ارسال پیام"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
