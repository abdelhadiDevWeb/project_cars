'use client';

import { getApiUrl, safeJsonResponse } from "../../../utils/api";
import { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useUser } from '../../../contexts/UserContext';
import { io, Socket } from 'socket.io-client';
import { useT } from '../../../utils/i18n';
import { getBackendUrl } from '../../../utils/backend';
import {
  setActiveChat,
  clearActiveChat,
  markActiveChatAsRead,
  handleIncomingMessageNotification,
  getMessageSenderId,
  getMessageReceiverId,
  getUserRoomId,
  getNotificationSenderId,
  getMessageChatId,
  getPopulatedPerson,
  notifyNotificationsUpdated,
} from '../../../utils/chatNotifications';

interface Chat {
  id: string;
  otherUser: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    profileImage?: string;
  };
  lastMessage: {
    id: string;
    message: string;
    id_sender: {
      id: string;
      firstName: string;
      lastName: string;
    };
    createdAt: string;
  } | null;
  unreadCount: number;
  updatedAt: string;
}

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

function sortChatsByUpdated(chats: Chat[]): Chat[] {
  return [...chats].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export default function MessagesPage() {
  const { user, token, isAuthenticated, isLoading } = useUser();
  const t = useT();
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChat, setSelectedChat] = useState<Chat | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const selectedChatRef = useRef<Chat | null>(null);

  useEffect(() => {
    selectedChatRef.current = selectedChat;
  }, [selectedChat]);

  const scrollToBottom = useCallback(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, []);

  const bumpChatFromMessage = useCallback((message: Message, myId: string) => {
    const chatId = getMessageChatId(message);
    const senderId = getMessageSenderId(message);
    const receiverId = getMessageReceiverId(message);
    const isIncoming = receiverId === myId;
    const selected = selectedChatRef.current;
    const isForSelectedChat = !!(selected && chatId === selected.id);

    setChats((prev) => {
      const other = getPopulatedPerson(isIncoming ? message.id_sender : message.id_reciver);
      const idx = prev.findIndex(
        (chat) => chat.id === chatId || (other.id && chat.otherUser.id === other.id),
      );
      const lastMessage = {
        id: message.id,
        message: message.message,
        id_sender: {
          id: senderId,
          firstName: getPopulatedPerson(message.id_sender).firstName,
          lastName: getPopulatedPerson(message.id_sender).lastName,
        },
        createdAt: message.createdAt,
      };

      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          id: chatId,
          lastMessage,
          unreadCount:
            isForSelectedChat && isIncoming
              ? 0
              : isIncoming
                ? next[idx].unreadCount + 1
                : next[idx].unreadCount,
          updatedAt: message.createdAt,
        };
        return sortChatsByUpdated(next);
      }

      if (!other.id) return prev;

      const newChat: Chat = {
        id: chatId,
        otherUser: other,
        lastMessage,
        unreadCount: isForSelectedChat ? 0 : isIncoming ? 1 : 0,
        updatedAt: message.createdAt,
      };

      return sortChatsByUpdated([newChat, ...prev]);
    });
  }, []);

  const bumpChatFromNotification = useCallback(
    (notification: Record<string, unknown>, incrementUnread: boolean) => {
      const senderId = getNotificationSenderId(notification);
      if (!senderId) return;

      const sender = getPopulatedPerson(notification.id_sender);
      const messageText = String(notification.message || '');
      const createdAt = String(notification.createdAt || new Date().toISOString());
      const notificationId = String(notification.id || notification._id || createdAt);

      setChats((prev) => {
        const idx = prev.findIndex((chat) => chat.otherUser.id === senderId);
        const lastMessage = {
          id: notificationId,
          message: messageText,
          id_sender: {
            id: senderId,
            firstName: sender.firstName,
            lastName: sender.lastName,
          },
          createdAt,
        };

        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            lastMessage,
            unreadCount: incrementUnread ? next[idx].unreadCount + 1 : 0,
            updatedAt: createdAt,
          };
          return sortChatsByUpdated(next);
        }

        const newChat: Chat = {
          id: `chat-${senderId}`,
          otherUser: {
            id: senderId,
            firstName: sender.firstName,
            lastName: sender.lastName,
            email: sender.email,
            profileImage: sender.profileImage,
          },
          lastMessage,
          unreadCount: incrementUnread ? 1 : 0,
          updatedAt: createdAt,
        };

        return sortChatsByUpdated([newChat, ...prev]);
      });
    },
    [],
  );

  useEffect(() => {
    if (!isAuthenticated || !user || !token) return;

    const backendUrl = getBackendUrl();
    const userId = getUserRoomId(user) || '';
    const newSocket = io(backendUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
    });

    newSocket.on('connect', () => {
      if (userId) newSocket.emit('join_user', userId);
    });

    newSocket.on('new_message', (message: Message) => {
      const myId = getUserRoomId(user) || '';
      const receiverId = getMessageReceiverId(message);
      const isIncoming = receiverId === myId;
      const selected = selectedChatRef.current;
      const isForSelectedChat = !!(selected && getMessageChatId(message) === selected.id);

      if (isForSelectedChat) {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === message.id);
          if (exists) return prev;
          return [...prev, message];
        });
        scrollToBottom();
        if (token && isIncoming && selected) {
          void markActiveChatAsRead(token, selected.otherUser.id, selected.id).then(() => {
            notifyNotificationsUpdated();
          });
        }
      }

      bumpChatFromMessage(message, myId);
    });

    newSocket.on('new_notification', (data: unknown) => {
      void handleIncomingMessageNotification(data, token).then(({ notification, suppressed }) => {
        if (!notification || notification.type !== 'message') return;
        bumpChatFromNotification(notification, !suppressed);
      });
    });

    return () => {
      newSocket.disconnect();
    };
  }, [isAuthenticated, user, token, bumpChatFromMessage, bumpChatFromNotification, scrollToBottom]);

  useEffect(() => {
    if (!isAuthenticated || !token) return;

    const fetchChats = async () => {
      setLoading(true);
      try {
        const response = await fetch(getApiUrl('/api/chat/my-chats'), {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await safeJsonResponse(response);
        if (data.ok) {
          const sortedChats = sortChatsByUpdated(data.chats || []);
          setChats(sortedChats);
        } else {
          console.error('Error fetching chats:', data.message);
        }
      } catch (error) {
        console.error('Error fetching chats:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchChats();
  }, [isAuthenticated, token]);

  useEffect(() => {
    if (selectedChat) {
      setActiveChat(selectedChat.otherUser.id, selectedChat.id);
      return () => clearActiveChat();
    }
    clearActiveChat();
  }, [selectedChat]);

  const handleSelectChat = async (chat: Chat) => {
    setChats((prev) =>
      prev.map((c) =>
        c.otherUser.id === chat.otherUser.id ? { ...c, unreadCount: 0 } : c,
      ),
    );

    let chatToOpen = chat;
    if (chat.id.startsWith('chat-') && token) {
      try {
        const response = await fetch(getApiUrl('/api/chat/get-or-create'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ otherUserId: chat.otherUser.id }),
        });
        const data = await safeJsonResponse(response);
        if (data.ok && data.chat?.id) {
          chatToOpen = { ...chat, id: data.chat.id };
          setChats((prev) =>
            prev.map((c) =>
              c.otherUser.id === chat.otherUser.id
                ? { ...c, id: data.chat.id, unreadCount: 0 }
                : c,
            ),
          );
        }
      } catch {
        // keep placeholder id; fetch may still fail
      }
    }

    setSelectedChat(chatToOpen);
  };

  useEffect(() => {
    if (!selectedChat || !token) return;

    const fetchMessages = async () => {
      setLoadingMessages(true);
      try {
        const response = await fetch(getApiUrl(`/api/chat/${selectedChat.id}/messages`), {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await safeJsonResponse(response);
        if (data.ok) {
          setMessages(data.messages || []);
          scrollToBottom();

          await markActiveChatAsRead(token, selectedChat.otherUser.id, selectedChat.id);
          notifyNotificationsUpdated();

          setChats((prev) =>
            prev.map((chat) =>
              chat.id === selectedChat.id ? { ...chat, unreadCount: 0 } : chat,
            ),
          );
        } else {
          console.error('Error fetching messages:', data.message);
        }
      } catch (error) {
        console.error('Error fetching messages:', error);
      } finally {
        setLoadingMessages(false);
      }
    };

    fetchMessages();
  }, [selectedChat, token, scrollToBottom]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedChat || !token || sending) return;

    setSending(true);
    try {
      const response = await fetch(getApiUrl('/api/chat/send-message'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          id_Chat: selectedChat.id,
          message: newMessage.trim(),
          id_reciver: selectedChat.otherUser.id,
        }),
      });

      const data = await safeJsonResponse(response);
      if (data.ok) {
        setMessages((prev) => {
          const exists = prev.some((m) => m.id === data.message.id);
          if (exists) return prev;
          return [...prev, data.message];
        });
        setNewMessage('');
        scrollToBottom();

        setChats((prev) =>
          sortChatsByUpdated(
            prev.map((chat) =>
              chat.id === selectedChat.id
                ? {
                    ...chat,
                    lastMessage: {
                      id: data.message.id,
                      message: data.message.message,
                      id_sender: data.message.id_sender,
                      createdAt: data.message.createdAt,
                    },
                    updatedAt: data.message.createdAt,
                  }
                : chat,
            ),
          ),
        );
      } else {
        console.error('Error sending message:', data.message);
        alert(data.message || "Erreur lors de l'envoi du message");
      }
    } catch (error) {
      console.error('Error sending message:', error);
      alert('Erreur de connexion. Veuillez réessayer.');
    } finally {
      setSending(false);
    }
  };

  const isMyMessage = (message: Message) => {
    const myId = String(user?._id || user?.id || '');
    return getMessageSenderId(message) === myId;
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));

    if (days === 0) {
      return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
    if (days === 1) {
      return 'Hier';
    }
    if (days < 7) {
      return `Il y a ${days} jours`;
    }
    return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  };

  const filteredChats = chats.filter((chat) => {
    const searchLower = searchTerm.toLowerCase();
    const fullName = `${chat.otherUser.firstName} ${chat.otherUser.lastName}`.toLowerCase();
    return fullName.includes(searchLower) || chat.otherUser.email.toLowerCase().includes(searchLower);
  });

  if (isLoading) {
    return (
      <div className="p-3 sm:p-4 md:p-6 max-w-full overflow-x-hidden bg-gradient-to-br from-gray-50 via-teal-50/30 to-gray-100 min-h-screen flex items-center justify-center">
        <p className="text-gray-600">{t('Chargement...')}</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="p-3 sm:p-4 md:p-6 max-w-full overflow-x-hidden bg-gradient-to-br from-gray-50 via-teal-50/30 to-gray-100 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <p className="text-gray-600 mb-4">{t('Vous devez être connecté pour voir vos messages')}</p>
          <Link href="/login" className="text-teal-600 hover:text-teal-700 font-semibold">
            {t('Se connecter')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 md:p-6 max-w-full overflow-x-hidden bg-gradient-to-br from-gray-50 via-teal-50/30 to-gray-100 min-h-0">
      <div className="mb-6">
        <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-gray-900 font-[var(--font-poppins)] mb-2">{t('Messages')}</h1>
        <p className="text-gray-600">{t('Communiquez avec les acheteurs intéressés')}</p>
      </div>

      <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden h-[calc(100vh-10rem)] sm:h-[calc(100vh-12rem)] md:h-[calc(100vh-200px)]">
        <div className="flex h-full">
          <div className={`${selectedChat ? 'hidden md:flex' : 'flex'} w-full md:w-1/3 border-r border-gray-200 overflow-y-auto flex-col`}>
            <div className="p-4 border-b border-gray-200 bg-gradient-to-r from-teal-50 to-cyan-50">
              <input
                type="text"
                placeholder={t('Rechercher une conversation...')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-2 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-white"
              />
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-teal-500"></div>
              </div>
            ) : filteredChats.length === 0 ? (
              <div className="flex-1 flex items-center justify-center p-4">
                <div className="text-center">
                  <svg className="mx-auto w-16 h-16 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <p className="text-gray-500">{t('Aucune conversation')}</p>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y divide-gray-200">
                {filteredChats.map((chat) => (
                  <button
                    key={chat.id}
                    onClick={() => handleSelectChat(chat)}
                    className={`w-full p-4 text-left hover:bg-gray-50 transition-colors ${
                      selectedChat?.id === chat.id ? 'bg-teal-50 border-l-4 border-teal-500' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0 shadow-lg">
                        {chat.otherUser.firstName[0]}
                        {chat.otherUser.lastName[0]}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <h3
                            className={`font-semibold truncate ${
                              chat.unreadCount > 0 ? 'text-gray-900' : 'text-gray-800'
                            }`}
                          >
                            {chat.otherUser.firstName} {chat.otherUser.lastName}
                          </h3>
                          {chat.unreadCount > 0 && (
                            <span className="bg-red-500 text-white text-xs font-bold rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center flex-shrink-0 animate-pulse">
                              {chat.unreadCount > 9 ? '9+' : chat.unreadCount}
                            </span>
                          )}
                        </div>
                        {chat.lastMessage && (
                          <>
                            <p
                              className={`text-sm truncate mb-1 ${
                                chat.unreadCount > 0 ? 'text-gray-900 font-medium' : 'text-gray-600'
                              }`}
                            >
                              {chat.lastMessage.message}
                            </p>
                            <p className="text-xs text-gray-400">{formatTime(chat.lastMessage.createdAt)}</p>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className={`${selectedChat ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0`}>
            {selectedChat ? (
              <>
                <div className="p-4 border-b border-gray-200 bg-gradient-to-r from-teal-50 to-cyan-50">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedChat(null)}
                      className="md:hidden p-2 -ml-2 text-gray-600 hover:text-gray-900 hover:bg-white/60 rounded-lg transition-colors"
                      aria-label={t('Retour aux conversations')}
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                      </svg>
                    </button>
                    <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full flex items-center justify-center text-white font-bold shadow-lg flex-shrink-0">
                      {selectedChat.otherUser.firstName[0]}
                      {selectedChat.otherUser.lastName[0]}
                    </div>
                    <div>
                      <h3 className="font-semibold text-gray-900">
                        {selectedChat.otherUser.firstName} {selectedChat.otherUser.lastName}
                      </h3>
                      <p className="text-sm text-gray-600">{selectedChat.otherUser.email}</p>
                    </div>
                  </div>
                </div>

                <div ref={messagesContainerRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50">
                  {loadingMessages ? (
                    <div className="flex items-center justify-center h-full">
                      <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-teal-500"></div>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex items-center justify-center h-full">
                      <p className="text-gray-500">{t('Aucun message. Commencez la conversation !')}</p>
                    </div>
                  ) : (
                    messages.map((message) => {
                      const isMine = isMyMessage(message);
                      return (
                        <div key={message.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[min(100vw-4rem,20rem)] sm:max-w-xs lg:max-w-md px-4 py-2 rounded-2xl ${
                              isMine
                                ? 'bg-gradient-to-r from-teal-500 to-cyan-500 text-white rounded-br-none'
                                : 'bg-white text-gray-900 rounded-bl-none border border-gray-200 shadow-sm'
                            }`}
                          >
                            <p className="text-sm whitespace-pre-wrap break-words">{message.message}</p>
                            <p className={`text-xs mt-1 ${isMine ? 'text-white/70' : 'text-gray-500'}`}>
                              {new Date(message.createdAt).toLocaleTimeString('fr-FR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                <div className="p-4 border-t border-gray-200 bg-white">
                  <form onSubmit={handleSendMessage} className="flex flex-col sm:flex-row gap-2 sm:gap-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder={t('Tapez votre message...')}
                      className="flex-1 px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none"
                      disabled={sending}
                    />
                    <button
                      type="submit"
                      disabled={sending || !newMessage.trim()}
                      className="w-full sm:w-auto px-6 py-3 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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
                  </form>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                <div className="text-center">
                  <svg className="mx-auto w-16 h-16 text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <p>{t('Sélectionnez une conversation pour commencer')}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
