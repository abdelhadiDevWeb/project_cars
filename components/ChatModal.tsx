'use client';

import { getApiUrl, safeJsonResponse } from "../utils/api";
import { useState, useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { useUser } from '../contexts/UserContext';
import { useLanguage } from '../contexts/LanguageContext';
import { useT } from '../utils/i18n';
import { getBackendUrl } from '../utils/backend';
import {
  getUserRoomId,
  getMessageSenderId,
  getMessageChatId,
  setActiveChat,
  clearActiveChat,
  markActiveChatAsRead,
} from '../utils/chatNotifications';

interface Message {
  id: string;
  id_Chat: string;
  message: string;
  id_sender: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    profileImage?: string;
  };
  id_reciver: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    profileImage?: string;
  };
  read: boolean;
  createdAt: string;
  updatedAt: string;
}

interface ChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  otherUserId: string;
  otherUserName: string;
  otherUserEmail: string;
  initialChatId?: string;
}

export default function ChatModal({
  isOpen,
  onClose,
  otherUserId,
  otherUserName,
  otherUserEmail,
  initialChatId,
}: ChatModalProps) {
  const { user, token } = useUser();
  const { language } = useLanguage();
  const t = useT();
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [chatId, setChatId] = useState<string | null>(null);
  const [socket, setSocket] = useState<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const chatIdRef = useRef<string | null>(null);

  useEffect(() => {
    chatIdRef.current = chatId;
  }, [chatId]);

  useEffect(() => {
    setMessages([]);
    setChatId(null);
    setNewMessage('');
    if (!isOpen) {
      clearActiveChat();
      return;
    }
    setActiveChat(otherUserId, initialChatId || null);
    return () => clearActiveChat();
  }, [isOpen, otherUserId, initialChatId]);

  useEffect(() => {
    if (isOpen && otherUserId) {
      setActiveChat(otherUserId, chatId);
    }
  }, [isOpen, otherUserId, chatId]);

  useEffect(() => {
    if (!isOpen || !user || !token) return;

    const backendUrl = getBackendUrl();
    const userId = getUserRoomId(user);
    const newSocket = io(backendUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    newSocket.on('connect', () => {
      if (userId) newSocket.emit('join_user', userId);
    });

    newSocket.on('new_message', (message: Message) => {
      const activeChatId = chatIdRef.current;
      const incomingChatId = getMessageChatId(message);
      if (activeChatId && incomingChatId && incomingChatId !== activeChatId) return;

      const senderId = getMessageSenderId(message);
      const myId = getUserRoomId(user);
      if (token && senderId && myId && senderId !== myId) {
        void markActiveChatAsRead(token, senderId, activeChatId);
      }

      setMessages((prev) => {
        const exists = prev.some((m) => m.id === message.id);
        if (exists) return prev;
        return [...prev, message];
      });
      scrollToBottom();
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [isOpen, user, token]);

  useEffect(() => {
    if (!isOpen || !user || !token || !otherUserId) return;

    const myId = String(user._id || user.id || '');
    if (myId === String(otherUserId)) {
      onClose();
      return;
    }

    const loadChat = async () => {
      try {
        let openedChatId = initialChatId || null;
        let loadedMessages: Message[] = [];

        if (initialChatId) {
          const response = await fetch(getApiUrl(`/api/chat/${initialChatId}/messages`), {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await safeJsonResponse(response);
          if (!data.ok) {
            throw new Error(data.message || 'Failed to load messages');
          }
          openedChatId = initialChatId;
          loadedMessages = data.messages || [];
        } else {
          const response = await fetch(getApiUrl('/api/chat/get-or-create'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ otherUserId }),
          });
          const data = await safeJsonResponse(response);
          if (!data.ok) {
            throw new Error(data.message || 'Failed to open chat');
          }
          openedChatId = data.chat.id as string;
          loadedMessages = data.messages || [];
        }

        if (openedChatId) {
          setChatId(openedChatId);
          const uniqueMessages = loadedMessages.filter(
            (msg: Message, index: number, self: Message[]) =>
              index === self.findIndex((m: Message) => m.id === msg.id),
          );
          setMessages(uniqueMessages);
          scrollToBottom();

          await fetch(getApiUrl(`/api/chat/${openedChatId}/mark-read`), {
            method: 'PUT',
            headers: { Authorization: `Bearer ${token}` },
          });
        }
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : '';
        if (message.includes('vous-même') || message.includes('yourself')) {
          onClose();
          return;
        }
        console.error('Error loading chat:', error);
      }
    };

    void loadChat();
  }, [isOpen, user, token, otherUserId, initialChatId, onClose]);

  // Scroll to bottom when messages change
  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !chatId || !token || sending) return;

    setSending(true);
    try {
      const response = await fetch(getApiUrl('/api/chat/send-message'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          id_Chat: chatId,
          message: newMessage.trim(),
          id_reciver: otherUserId,
        }),
      });

        const data = await safeJsonResponse(response);
        if (data.ok) {
          setMessages(prev => {
            // Check if message already exists to avoid duplicates
            const exists = prev.some(m => m.id === data.message.id);
            if (exists) return prev;
            return [...prev, data.message];
          });
          setNewMessage('');
          scrollToBottom();
        } else {
          console.error('Error sending message:', data.message);
          alert(data.message || t("Erreur lors de l'envoi du message"));
        }
    } catch (error) {
      console.error('Error sending message:', error);
      alert(t('Erreur de connexion. Veuillez réessayer.'));
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  const isMyMessage = (message: Message) => {
    const myId = String(user?._id || user?.id || '');
    return getMessageSenderId(message) === myId;
  };

  return (
    <div 
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[9999] flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div 
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl h-[80vh] flex flex-col animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-500 to-cyan-500 p-4 rounded-t-2xl flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/25 backdrop-blur-md rounded-full flex items-center justify-center text-white font-bold">
              {otherUserName.split(' ').map(n => n[0]).join('').toUpperCase()}
            </div>
            <div>
              <h3 className="text-white font-bold text-lg">{otherUserName}</h3>
              <p className="text-white/80 text-xs">{otherUserEmail}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 bg-white/25 hover:bg-white/40 rounded-full flex items-center justify-center text-white transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Messages */}
        <div
          ref={chatContainerRef}
          className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50"
        >
          {messages.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-gray-500">{t('Aucun message. Commencez la conversation !')}</p>
            </div>
          ) : (
            messages.map((message, index) => {
              const isMine = isMyMessage(message);
              // Use combination of id and index to ensure unique keys
              const uniqueKey = `${message.id}-${index}-${message.createdAt}`;
              return (
                <div
                  key={uniqueKey}
                  className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[70%] rounded-2xl px-4 py-2 ${
                      isMine
                        ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white'
                        : 'bg-white text-gray-800 border border-gray-200 shadow-sm'
                    }`}
                  >
                    <p className="text-sm whitespace-pre-wrap break-words">{message.message}</p>
                    <p className={`text-xs mt-1 ${isMine ? 'text-white/70' : 'text-gray-500'}`}>
                      {new Date(message.createdAt).toLocaleTimeString(
                        language === 'ar' ? 'ar-DZ' : language === 'en' ? 'en-US' : 'fr-FR',
                        {
                        hour: '2-digit',
                        minute: '2-digit',
                        }
                      )}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <form onSubmit={handleSendMessage} className="p-4 bg-white border-t border-gray-200">
          <div className="flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={t('Tapez votre message...')}
              className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
              disabled={sending || !chatId}
            />
            <button
              type="submit"
              disabled={sending || !newMessage.trim() || !chatId}
              className="px-6 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {sending ? (
                <div className="animate-spin rounded-full h-5 w-5 border-t-2 border-b-2 border-white"></div>
              ) : (
                <>
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                  </svg>
                  {t('Envoyer')}
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
