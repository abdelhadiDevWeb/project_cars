import { getApiUrl, safeJsonResponse } from "./api";
export function getUserRoomId(user: { _id?: string; id?: string } | null | undefined): string | null {
  if (!user) return null;
  const id = user._id || user.id;
  return id ? String(id) : null;
}

export function parseSocketNotification(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object") return null;
  const payload = data as Record<string, unknown>;
  const notification = (payload.notification as Record<string, unknown> | undefined) || payload;
  if (!notification || typeof notification !== "object") return null;
  const id = notification.id || notification._id;
  if (!id) return null;
  return notification;
}

export function isMessageNotification(notification: Record<string, unknown>): boolean {
  return notification.type === "message";
}

export function getMessageSenderId(message: {
  id_sender?: { id?: string; _id?: string } | string;
}): string {
  const sender = message.id_sender;
  if (!sender) return "";
  if (typeof sender === "string") return sender;
  return String(sender.id || sender._id || "");
}

export function getMessageChatId(message: { id_Chat?: string }): string {
  return message.id_Chat ? String(message.id_Chat) : "";
}

type ActiveChat = {
  otherUserId: string;
  chatId: string | null;
};

let activeChat: ActiveChat | null = null;

export function setActiveChat(otherUserId: string, chatId?: string | null): void {
  activeChat = {
    otherUserId: String(otherUserId),
    chatId: chatId ? String(chatId) : null,
  };
}

export function clearActiveChat(): void {
  activeChat = null;
}

export function getActiveChat(): ActiveChat | null {
  return activeChat;
}

export function isActiveChatWith(otherUserId: string): boolean {
  return activeChat?.otherUserId === String(otherUserId);
}

export function getNotificationSenderId(notification: Record<string, unknown>): string {
  const sender = notification.id_sender;
  if (!sender) return "";
  if (typeof sender === "string") return sender;
  if (typeof sender === "object") {
    const s = sender as Record<string, unknown>;
    return String(s.id || s._id || "");
  }
  return "";
}

export function shouldSuppressMessageNotification(
  notification: Record<string, unknown>,
): boolean {
  if (!isMessageNotification(notification)) return false;
  const senderId = getNotificationSenderId(notification);
  return senderId !== "" && isActiveChatWith(senderId);
}

export async function markActiveChatAsRead(
  token: string,
  otherUserId: string,
  chatId?: string | null,
): Promise<void> {
  const tasks: Promise<Response>[] = [
    fetch(getApiUrl(`/api/notification/read-chat-messages/${otherUserId}`), {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    }),
  ];

  if (chatId) {
    tasks.push(
      fetch(getApiUrl(`/api/chat/${chatId}/mark-read`), {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
  }

  await Promise.allSettled(tasks);
}

export function notifyNotificationsUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("notificationUpdated"));
  }
}

export function getPopulatedPerson(person: unknown): {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  profileImage?: string;
} {
  if (!person || typeof person !== "object") {
    return { id: "", firstName: "", lastName: "", email: "" };
  }
  const p = person as Record<string, unknown>;
  return {
    id: String(p.id || p._id || ""),
    firstName: String(p.firstName || ""),
    lastName: String(p.lastName || ""),
    email: String(p.email || ""),
    profileImage: p.profileImage ? String(p.profileImage) : undefined,
  };
}

export function getMessageReceiverId(message: {
  id_reciver?: { id?: string; _id?: string } | string;
}): string {
  const receiver = message.id_reciver;
  if (!receiver) return "";
  if (typeof receiver === "string") return receiver;
  return String(receiver.id || receiver._id || "");
}

export async function handleIncomingMessageNotification(
  data: unknown,
  token: string | null,
): Promise<{ notification: Record<string, unknown> | null; suppressed: boolean }> {
  const notification = parseSocketNotification(data);
  if (!notification || !isMessageNotification(notification)) {
    return { notification, suppressed: false };
  }

  if (!shouldSuppressMessageNotification(notification)) {
    return { notification, suppressed: false };
  }

  const senderId = getNotificationSenderId(notification);
  const current = getActiveChat();
  if (token && senderId) {
    await markActiveChatAsRead(token, senderId, current?.chatId);
  }

  return { notification, suppressed: true };
}
