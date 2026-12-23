'use client';

import { getApiUrl, safeJsonResponse } from "../utils/api";
import Image from "next/image";
import Link from "next/link";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "../contexts/UserContext";
import { getImageUrl, getBackendUrl, prefetchImageUrls } from "../utils/backend";
import ChatModal from "../components/ChatModal";
import { io, Socket } from 'socket.io-client';
import logo from "../images/logo-website.jpeg";
import { useT } from "../utils/i18n";
import { isPublicCarSponsorActive } from "../utils/sponsorPayment";
import { handleIncomingMessageNotification } from "../utils/chatNotifications";

interface Car {
  _id: string;
  id?: string;
  brand: string;
  model: string;
  year: number;
  km: number;
  price: number;
  images: string[];
  status: string;
  vin?: string;
  vinRemark?: string;
  owner: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    certifie?: boolean;
  };
  sponsor?: {
    id: string;
    start_date: string;
    end_date: string;
    duration: number;
    price: number;
  };
}

type HeroSlide = { id: string; image: string; alt: string; certified: boolean };


// Scroll reveal hook
function useScrollReveal(initialVisible: boolean = false) {
  const [isVisible, setIsVisible] = useState(initialVisible);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // If initialVisible is true, set visible immediately
    if (initialVisible) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.1 }
    );

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => observer.disconnect();
  }, [initialVisible]);

  return { ref, isVisible };
}

export default function Home() {
  const router = useRouter();
  const { isLoading, isAuthenticated, user, userType, userRole, token, refreshUser, logout } = useUser();
  const t = useT();
  const [cars, setCars] = useState<Car[]>([]);
  const [loadingCars, setLoadingCars] = useState(true);
  const [pageLoading, setPageLoading] = useState(true);
  const [stats, setStats] = useState({
    activeCars: 0,
    verifiedUsers: 0,
    verifiedWorkshops: 0,
  });
  const [statsLoading, setStatsLoading] = useState(true);
  const [currentHeroIndex, setCurrentHeroIndex] = useState(0);
  const [searchFilters, setSearchFilters] = useState({
    brand: '',
    model: '',
    maxPrice: '',
    minPrice: '',
    maxKm: '',
    minKm: '',
    minYear: '',
    maxYear: '',
    color: '',
    ports: '',
    boite: '',
    type_gaz: '',
    type_enegine: '',
    accident: '',
    usedby: '',
  });
  const [isSearching, setIsSearching] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [showChatModal, setShowChatModal] = useState(false);
  const [selectedCarOwner, setSelectedCarOwner] = useState<{ id: string; name: string; email: string } | null>(null);
  const [totalUnreadMessages, setTotalUnreadMessages] = useState(0);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [messageNotifications, setMessageNotifications] = useState<any[]>([]);
  const [userImages, setUserImages] = useState<Record<string, string>>({}); // Store user images by user ID
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [currentUserImage, setCurrentUserImage] = useState<string | null>(null);
  const heroRef = useScrollReveal(true); // Hero section should be visible immediately
  const statsRef = useRef<HTMLDivElement>(null);

  const [sponsorNow, setSponsorNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => setSponsorNow(Date.now()), 60_000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (showMobileNav || showAdvancedFilters) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [showMobileNav, showAdvancedFilters]);

  const closeMobileNav = () => setShowMobileNav(false);
  const openMobileNav = () => {
    setShowUserMenu(false);
    setShowMobileNav(true);
  };

  const sponsoredCars = useMemo(
    () =>
      cars.filter(
        (c) =>
          c.status === 'actif' &&
          isPublicCarSponsorActive(c.sponsor, sponsorNow)
      ),
    [cars, sponsorNow]
  );
  const sponsorScrollRef = useRef<HTMLDivElement>(null);

  const heroSlides: HeroSlide[] = useMemo(() => {
    const slides = (cars || [])
      .filter((c) => Array.isArray(c.images) && c.images.length > 0)
      .map((c) => {
        const id = c._id || c.id || "";
        const firstImage = c.images?.[0] || "";
        const image = getImageUrl(firstImage) || firstImage;
        return {
          id,
          image,
          alt: `${c.brand} ${c.model} ${c.year}`,
          certified: c.status === 'actif',
        };
      })
      .filter((s) => !!s.id && !!s.image);

    // Keep the hero stable: sort deterministically so language toggles / refetches don't shuffle images.
    slides.sort((a, b) => a.id.localeCompare(b.id));

    // Keep the hero clean: show only a few DB cars
    return slides.slice(0, 5);
  }, [cars]);

  // Keep index safe + stable when slides list changes
  useEffect(() => {
    if (heroSlides.length === 0) {
      setCurrentHeroIndex(0);
      return;
    }
    // If the current slide id still exists, keep showing it.
    const currentId = heroSlides[currentHeroIndex]?.id;
    if (currentId) {
      const idx = heroSlides.findIndex((s) => s.id === currentId);
      if (idx !== -1 && idx !== currentHeroIndex) {
        setCurrentHeroIndex(idx);
        return;
      }
    }
    if (currentHeroIndex >= heroSlides.length) setCurrentHeroIndex(0);
  }, [heroSlides, currentHeroIndex]);

  // Redirect admin to dashboard-admin
  useEffect(() => {
    if (!isLoading && isAuthenticated && user && userType === 'user' && userRole === 'admin') {
      router.push('/dashboard-admin');
    }
  }, [isLoading, isAuthenticated, user, userType, userRole, router]);

  // Hero carousel auto-rotate
  useEffect(() => {
    if (heroSlides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentHeroIndex((prev) => (prev + 1) % heroSlides.length);
    }, 5000);
    return () => clearInterval(interval);
  }, [heroSlides.length]);

  // Fetch active cars
  const fetchActiveCars = async (filters?: typeof searchFilters) => {
    try {
      setLoadingCars(true);
      setIsSearching(!!filters);
      
      // Build query string
      const params = new URLSearchParams();
      if (filters) {
        if (filters.brand) params.append('brand', filters.brand);
        if (filters.model) params.append('model', filters.model);
        if (filters.minPrice) params.append('minPrice', filters.minPrice);
        if (filters.maxPrice) params.append('maxPrice', filters.maxPrice);
        if (filters.minKm) params.append('minKm', filters.minKm);
        if (filters.maxKm) params.append('maxKm', filters.maxKm);
        if (filters.minYear) params.append('minYear', filters.minYear);
        if (filters.maxYear) params.append('maxYear', filters.maxYear);
        if (filters.color) params.append('color', filters.color);
        if (filters.ports) params.append('ports', filters.ports);
        if (filters.boite) params.append('boite', filters.boite);
        if (filters.type_gaz) params.append('type_gaz', filters.type_gaz);
        if (filters.type_enegine) params.append('type_enegine', filters.type_enegine);
        if (filters.accident) params.append('accident', filters.accident);
        if (filters.usedby) params.append('usedby', filters.usedby);
      }
      
      const queryString = params.toString();
      const url = `/api/car/active${queryString ? `?${queryString}` : ''}`;
      const res = await fetch(getApiUrl(url));
      
      if (res.ok) {
        const data = await safeJsonResponse(res);
        if (data?.ok && Array.isArray(data.cars)) {
          setCars(data.cars);
        }
      }
    } catch (error) {
      console.error('Error fetching active cars:', error);
    } finally {
      setLoadingCars(false);
      setIsSearching(false);
    }
  };

  useEffect(() => {
    fetchActiveCars();
  }, []);

  // Preload car thumbnails as soon as the list arrives (hero + grid paint faster).
  useEffect(() => {
    if (!cars.length) return;
    prefetchImageUrls(cars.flatMap((c) => c.images?.[0]).slice(0, 16));
  }, [cars]);

  // Fetch current user image
  useEffect(() => {
    const fetchCurrentUserImage = async () => {
      if (!user || !user._id) return;
      
      try {
        const res = await fetch(getApiUrl(`/api/user-image/${user._id}`));
        if (res.ok) {
          const data = await safeJsonResponse(res);
          if (data?.ok && data.userImage?.image) {
            setCurrentUserImage(data.userImage.image);
          }
        }
      } catch (error) {
        console.error('Error fetching current user image:', error);
      }
    };

    if (isAuthenticated && user) {
      fetchCurrentUserImage();
    }
  }, [isAuthenticated, user]);

  // Fetch user images for all car owners
  useEffect(() => {
    const fetchUserImages = async () => {
      const imagesMap: Record<string, string> = {};
      
      // Get unique user IDs from cars
      const userIds = [...new Set(cars.map(car => car.owner && typeof car.owner === 'object' ? car.owner._id : null).filter(Boolean))];
      
      // Fetch images for each user
      await Promise.all(
        userIds.map(async (userId) => {
          if (!userId) return;
          try {
            const res = await fetch(getApiUrl(`/api/user-image/${userId}`));
            if (res.ok) {
              const data = await safeJsonResponse(res);
              if (data?.ok && data.userImage?.image) {
                imagesMap[userId] = data.userImage.image;
              }
            }
          } catch (error) {
            console.error(`Error fetching image for user ${userId}:`, error);
          }
        })
      );
      
      setUserImages(imagesMap);
    };

    if (cars.length > 0) {
      fetchUserImages();
    }
  }, [cars]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    fetchActiveCars(searchFilters);
  };

  const handleFilterChange = (field: string, value: string) => {
    setSearchFilters(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  // Count active advanced filters (excluding brand and model which are in main form)
  const countActiveAdvancedFilters = () => {
    let count = 0;
    if (searchFilters.minPrice) count++;
    if (searchFilters.maxPrice) count++;
    if (searchFilters.minKm) count++;
    if (searchFilters.maxKm) count++;
    if (searchFilters.minYear) count++;
    if (searchFilters.maxYear) count++;
    if (searchFilters.color) count++;
    if (searchFilters.ports) count++;
    if (searchFilters.boite) count++;
    if (searchFilters.type_gaz) count++;
    if (searchFilters.type_enegine) count++;
    if (searchFilters.accident) count++;
    if (searchFilters.usedby) count++;
    return count;
  };

  // Fetch statistics
  useEffect(() => {
    const fetchStats = async () => {
      try {
        setStatsLoading(true);
        const res = await fetch(getApiUrl('/api/stats'));
        
        if (res.ok) {
          const data = await safeJsonResponse(res);
          if (data?.ok && data.stats) {
            setStats({
              activeCars: data.stats.activeCars || 0,
              verifiedUsers: data.stats.verifiedUsers || 0,
              verifiedWorkshops: data.stats.verifiedWorkshops || 0,
            });
          }
        }
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setStatsLoading(false);
      }
    };

    fetchStats();
  }, []);

  // Fetch unread messages count function
  const fetchUnreadCount = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(getApiUrl('/api/chat/my-chats'), {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      const data = await safeJsonResponse(res);
      if (data?.ok && Array.isArray(data.chats)) {
        const total = data.chats.reduce((sum: number, chat: any) => sum + chat.unreadCount, 0);
        setTotalUnreadMessages(total);
      }
    } catch (error) {
      console.error('Error fetching unread count:', error);
    }
  }, [token]);

  // Socket.IO setup for real-time message notifications
  useEffect(() => {
    if (!isAuthenticated || !user || !token) return;

    const backendUrl = getBackendUrl();
    const newSocket = io(backendUrl, {
      auth: {
        token: token,
      },
    });

    const userId = String(user._id || user.id || '');
    newSocket.on('connect', () => {
      if (userId) newSocket.emit('join_user', userId);
      fetchUnreadCount();
    });

    newSocket.on('new_message', () => {
      fetchUnreadCount();
    });

    newSocket.on('new_notification', (data: any) => {
      void handleIncomingMessageNotification(data, token).then(({ notification, suppressed }) => {
        if (!notification || notification.type !== 'message' || suppressed) {
          if (suppressed) fetchUnreadCount();
          return;
        }

        fetchUnreadCount();
        setMessageNotifications((prev) => {
          const notificationId = notification.id || notification._id;
          if (!notificationId) return prev;
          const exists = prev.some((n) => n.id === String(notificationId));
          if (exists) return prev;
          return [{ ...notification, id: String(notificationId) }, ...prev].slice(0, 5);
        });
      });
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
    });

    setSocket(newSocket);

    return () => {
      if (newSocket) {
        if (userId) newSocket.emit('leave_user', userId);
        newSocket.disconnect();
      }
    };
  }, [isAuthenticated, user, token, fetchUnreadCount]);

  // Set page loading to false when all initial data is loaded
  useEffect(() => {
    // Wait for user context to finish loading, cars to load, and stats to load
    if (!isLoading && !loadingCars && !statsLoading) {
      // Small delay to ensure everything is ready
      const timer = setTimeout(() => {
        setPageLoading(false);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [isLoading, loadingCars, statsLoading]);

  const handleNotificationClick = (notification: any) => {
    // Navigate to chats page with sender ID
    router.push(`/chats?userId=${notification.id_sender}`);
  };

  // Show loading screen while page is loading
  if (pageLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-cyan-50 to-teal-50 flex items-center justify-center">
        <div className="text-center">
          <div className="relative w-24 h-24 mx-auto mb-8">
            <div className="absolute inset-0 border-4 border-teal-200/50 rounded-full"></div>
            <div className="absolute inset-0 border-4 border-teal-500 rounded-full border-t-transparent animate-spin"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-8 h-8 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full"></div>
            </div>
          </div>
          <h2 className="text-3xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)] mb-3">
            {t('Chargement...')}
          </h2>
          <p className="text-gray-600 text-lg">{t('Veuillez patienter')}</p>
          <div className="mt-6 flex justify-center gap-2">
            <div className="w-2 h-2 bg-teal-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
            <div className="w-2 h-2 bg-teal-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white overflow-x-hidden w-full">
      {/* Message Notifications Toast */}
      {messageNotifications.length > 0 && (
        <div className="fixed top-16 sm:top-20 left-3 right-3 sm:left-auto sm:right-4 z-[9999] space-y-2 sm:max-w-sm">
          {messageNotifications.map((notification) => (
            <div
              key={notification.id}
              onClick={() => handleNotificationClick(notification)}
              className="bg-white rounded-xl shadow-2xl border-2 border-teal-200 p-4 cursor-pointer hover:shadow-3xl transition-all duration-300 hover:scale-105 animate-slide-in-right"
            >
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full flex items-center justify-center text-white font-bold flex-shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{t('Nouveau message')}</p>
                  <p className="text-xs text-gray-600 truncate">{notification.message}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setMessageNotifications(prev => prev.filter(n => n.id !== notification.id));
                  }}
                  className="text-gray-400 hover:text-gray-600 flex-shrink-0"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/98 backdrop-blur-lg border-b border-gray-200/60 shadow-md transition-all duration-300 relative">
        <nav className="container mx-auto px-3 sm:px-4 lg:px-8 py-2.5 sm:py-4">
          <div className="flex items-center justify-between gap-2 min-w-0">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 sm:gap-3 cursor-pointer min-w-0 flex-1 lg:flex-none">
              <div className="relative w-10 h-10 sm:w-14 sm:h-14 lg:w-[4.5rem] lg:h-[4.5rem] shrink-0 rounded-xl overflow-hidden">
                <Image
                  src={logo}
                  alt="CarSure DZ Logo"
                  fill
                  className="object-contain"
                  priority
                />
              </div>
              <span className="hidden min-[360px]:inline text-base sm:text-xl lg:text-2xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)] truncate">
                CarSure DZ
              </span>
            </Link>

            {/* Navigation Links - Desktop */}
            <div className="hidden lg:flex items-center gap-6">
              <Link
                href="/vendeurs-certifies"
                className="text-gray-700 hover:text-teal-600 transition-all duration-200 font-medium text-sm relative group"
              >
                {t('Vendeurs Certifiés')}
                <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-teal-600 transition-all duration-200 group-hover:w-full"></span>
              </Link>
              <Link
                href="/ateliers"
                className="text-gray-700 hover:text-teal-600 transition-all duration-200 font-medium text-sm relative group"
              >
                {t('Ateliers')}
                <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-teal-600 transition-all duration-200 group-hover:w-full"></span>
              </Link>
              <Link
                href="/faq"
                className="text-gray-700 hover:text-teal-600 transition-all duration-200 font-medium text-sm relative group"
              >
                {t('FAQ')}
                <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-teal-600 transition-all duration-200 group-hover:w-full"></span>
              </Link>
              {isAuthenticated && (userType === 'workshop' || (userType === 'user' && userRole !== 'admin')) && (
                <Link
                  href={userType === 'workshop' ? '/dashboard-workshop' : '/dashboard-seller'}
                  className="text-gray-700 hover:text-teal-600 transition-all duration-200 font-medium text-sm relative group"
                >
                  {t('Dashboard')}
                  <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-teal-600 transition-all duration-200 group-hover:w-full"></span>
                </Link>
              )}
            </div>

            {/* User Actions */}
            <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
              {isLoading ? (
                <div className="px-3 sm:px-6 py-2 flex items-center justify-center">
                  <svg className="animate-spin h-5 w-5 text-teal-500" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                </div>
              ) : (
                <>
                  {isAuthenticated && (userType === 'workshop' || (userType === 'user' && userRole !== 'admin')) && (
                    <Link
                      href="/chats"
                      onClick={async (e) => {
                        if (token && totalUnreadMessages > 0) {
                          try {
                            await fetch(getApiUrl('/api/notification/read-all-messages'), {
                              method: 'PUT',
                              headers: {
                                'Authorization': `Bearer ${token}`,
                                'Content-Type': 'application/json',
                              },
                            });
                            setMessageNotifications([]);
                            fetchUnreadCount();
                          } catch (error) {
                            console.error('Error marking message notifications as read:', error);
                          }
                        }
                      }}
                      className="relative p-2 sm:p-3 text-gray-700 hover:text-teal-600 transition-all duration-200 hover:bg-teal-50 rounded-xl"
                      title={t("Mes chats")}
                    >
                      <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                      </svg>
                      {totalUnreadMessages > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 w-4 h-4 sm:w-5 sm:h-5 bg-red-500 text-white rounded-full flex items-center justify-center text-[10px] sm:text-xs font-bold border-2 border-white animate-pulse">
                          {totalUnreadMessages > 9 ? '9+' : totalUnreadMessages}
                        </span>
                      )}
                    </Link>
                  )}

                  {isAuthenticated && user ? (
                    <div className="relative">
                      <button
                        onClick={() => setShowUserMenu(!showUserMenu)}
                        className="flex items-center gap-1.5 sm:gap-3 px-1.5 sm:px-3 py-1.5 sm:py-2 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer"
                        aria-label={t('Menu utilisateur')}
                      >
                        {currentUserImage ? (
                          <div className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 border-teal-500 shadow-lg shrink-0">
                            <Image
                              src={getImageUrl(currentUserImage) || '/images/default-avatar.png'}
                              alt={user.firstName ? `${user.firstName} ${user.lastName}` : user.name || 'User'}
                              fill
                              className="object-cover"
                              unoptimized
                            />
                          </div>
                        ) : (
                          <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-teal-600 to-cyan-500 rounded-full flex items-center justify-center text-white text-xs sm:text-sm font-semibold shadow-lg shrink-0">
                            {user.firstName ? (
                              `${user.firstName.charAt(0)}${user.lastName?.charAt(0) || ''}`
                            ) : user.name ? (
                              user.name.substring(0, 2).toUpperCase()
                            ) : 'U'}
                          </div>
                        )}
                        <svg className={`w-4 h-4 sm:w-5 sm:h-5 text-gray-400 hidden sm:block transition-transform ${showUserMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>
                      
                      {showUserMenu && (
                        <>
                          <div 
                            className="fixed inset-0 z-40" 
                            onClick={() => setShowUserMenu(false)}
                          ></div>
                          
                          <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1.5rem)] bg-white rounded-xl shadow-lg border border-gray-200 z-50">
                            <div className="py-2">
                              <div className="px-4 py-3 border-b border-gray-200">
                                <p className="font-semibold text-gray-900 text-sm truncate">
                                  {user.firstName ? `${user.firstName} ${user.lastName}` : user.name || 'Utilisateur'}
                                </p>
                                <p className="text-xs text-gray-500 truncate">{user.email}</p>
                              </div>
                              
                              {userType === 'workshop' ? (
                                <Link
                                  href="/dashboard-workshop"
                                  onClick={() => setShowUserMenu(false)}
                                  className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                                >
                                  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                                  </svg>
                                  {t("Tableau de bord")}
                                </Link>
                              ) : userType === 'user' && userRole !== 'admin' ? (
                                <Link
                                  href="/dashboard-seller"
                                  onClick={() => setShowUserMenu(false)}
                                  className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                                >
                                  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                                  </svg>
                                  {t("Tableau de bord")}
                                </Link>
                              ) : null}
                              
                              {userType === 'user' && userRole !== 'admin' && (
                                <Link
                                  href={`/users/${user._id}`}
                                  onClick={() => setShowUserMenu(false)}
                                  className="w-full text-left px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                                >
                                  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                                  </svg>
                                  {t("Mon profil")}
                                </Link>
                              )}
                              
                              <div className="border-t border-gray-200 my-2"></div>
                              
                              <button
                                onClick={() => {
                                  setShowUserMenu(false);
                                  logout();
                                }}
                                className="w-full text-left px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                              >
                                <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                </svg>
                                {t("Déconnexion")}
                              </button>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <Link href="/login" className="hidden sm:inline-flex px-4 sm:px-6 py-2 sm:py-2.5 bg-gradient-to-r from-teal-500 to-cyan-500 hover:from-teal-600 hover:to-cyan-600 text-white rounded-xl font-semibold transition-all duration-200 text-sm shadow-lg hover:shadow-xl whitespace-nowrap">
                      {t("Se Connecter")}
                    </Link>
                  )}
                </>
              )}

              {/* Mobile menu toggle */}
              <button
                type="button"
                onClick={() => (showMobileNav ? closeMobileNav() : openMobileNav())}
                className="lg:hidden p-2 text-gray-700 hover:text-teal-600 hover:bg-teal-50 rounded-xl transition-colors"
                aria-label={showMobileNav ? t('Fermer le menu') : t('Ouvrir le menu')}
                aria-expanded={showMobileNav}
              >
                {showMobileNav ? (
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                ) : (
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>
        </nav>
      </header>

      {/* Mobile Navigation Drawer */}
      {showMobileNav && (
        <div className="lg:hidden fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label={t('Menu')}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeMobileNav} />
          <nav className="absolute inset-y-0 right-0 w-[min(320px,88vw)] bg-white shadow-2xl flex flex-col animate-slide-in-right">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-teal-50 to-cyan-50">
              <div className="flex items-center gap-3 min-w-0">
                <div className="relative w-9 h-9 shrink-0 rounded-lg overflow-hidden">
                  <Image src={logo} alt="CarSure DZ" fill className="object-contain" />
                </div>
                <span className="font-bold text-gray-900 font-[var(--font-poppins)] truncate">CarSure DZ</span>
              </div>
              <button
                type="button"
                onClick={closeMobileNav}
                className="p-2 text-gray-600 hover:bg-white rounded-xl transition-colors shrink-0"
                aria-label={t('Fermer le menu')}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-1">
              {[
                { href: '/vendeurs-certifies', label: t('Vendeurs Certifiés'), icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
                { href: '/ateliers', label: t('Ateliers'), icon: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z' },
                { href: '/faq', label: t('FAQ'), icon: 'M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
                { href: '/contact', label: t('Contact'), icon: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z' },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeMobileNav}
                  className="flex items-center gap-3 px-4 py-3.5 text-gray-700 hover:text-teal-700 hover:bg-teal-50 rounded-xl font-medium text-sm transition-colors"
                >
                  <svg className="w-5 h-5 text-teal-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
                  </svg>
                  {item.label}
                </Link>
              ))}

              {isAuthenticated && (userType === 'workshop' || (userType === 'user' && userRole !== 'admin')) && (
                <Link
                  href={userType === 'workshop' ? '/dashboard-workshop' : '/dashboard-seller'}
                  onClick={closeMobileNav}
                  className="flex items-center gap-3 px-4 py-3.5 text-gray-700 hover:text-teal-700 hover:bg-teal-50 rounded-xl font-medium text-sm transition-colors"
                >
                  <svg className="w-5 h-5 text-teal-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                  </svg>
                  {t('Dashboard')}
                </Link>
              )}

              {isAuthenticated && (userType === 'workshop' || (userType === 'user' && userRole !== 'admin')) && (
                <Link
                  href="/chats"
                  onClick={closeMobileNav}
                  className="flex items-center gap-3 px-4 py-3.5 text-gray-700 hover:text-teal-700 hover:bg-teal-50 rounded-xl font-medium text-sm transition-colors"
                >
                  <svg className="w-5 h-5 text-teal-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  {t('Mes chats')}
                  {totalUnreadMessages > 0 && (
                    <span className="ml-auto bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">
                      {totalUnreadMessages > 9 ? '9+' : totalUnreadMessages}
                    </span>
                  )}
                </Link>
              )}
            </div>

            <div className="px-4 py-4 border-t border-gray-100 pb-[max(1rem,env(safe-area-inset-bottom))]">
              {isAuthenticated && user ? (
                <div className="space-y-3">
                  <div className="px-4 py-3 bg-gray-50 rounded-xl">
                    <p className="font-semibold text-gray-900 text-sm truncate">
                      {user.firstName ? `${user.firstName} ${user.lastName}` : user.name || 'Utilisateur'}
                    </p>
                    <p className="text-xs text-gray-500 truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      closeMobileNav();
                      logout();
                    }}
                    className="w-full px-4 py-3 text-red-600 hover:bg-red-50 rounded-xl font-semibold text-sm transition-colors border border-red-100"
                  >
                    {t('Déconnexion')}
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  onClick={closeMobileNav}
                  className="block w-full px-4 py-3.5 bg-gradient-to-r from-teal-500 to-cyan-500 text-white rounded-xl font-semibold text-sm text-center shadow-lg"
                >
                  {t('Se Connecter')}
                </Link>
              )}
            </div>
          </nav>
        </div>
      )}

      {/* Sponsored Cars Section */}
      {sponsoredCars.length > 0 && (
        <section className="relative bg-gradient-to-r from-amber-50 via-yellow-50 to-amber-50 border-b border-amber-200/60 overflow-hidden">
          <div className="absolute inset-0 opacity-10">
            <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, #f59e0b 1px, transparent 1px), radial-gradient(circle at 80% 50%, #f59e0b 1px, transparent 1px)', backgroundSize: '60px 60px' }} />
          </div>
          <div className="container mx-auto px-4 lg:px-8 py-6 relative z-10">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-yellow-500 rounded-xl flex items-center justify-center shadow-lg">
                  <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                  </svg>
                </div>
                <div>
                  <h2 className="text-lg font-bold text-gray-900 font-[var(--font-poppins)]">{t('Véhicules sponsorisés')}</h2>
                  <p className="text-xs text-amber-700">{t('Mis en avant par leurs propriétaires')}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => sponsorScrollRef.current?.scrollBy({ left: -320, behavior: 'smooth' })}
                  className="w-9 h-9 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-md hover:shadow-lg transition-all border border-amber-200"
                >
                  <svg className="w-4 h-4 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
                </button>
                <button
                  onClick={() => sponsorScrollRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
                  className="w-9 h-9 bg-white/90 hover:bg-white rounded-full flex items-center justify-center shadow-md hover:shadow-lg transition-all border border-amber-200"
                >
                  <svg className="w-4 h-4 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
            </div>

            <div
              ref={sponsorScrollRef}
              className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide snap-x snap-mandatory"
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {sponsoredCars.map((car) => {
                const imgUrl = car.images?.[0] ? getImageUrl(car.images[0]) : null;
                const ownerName = car.owner ? `${car.owner.firstName} ${car.owner.lastName}` : '';
                return (
                  <Link
                    key={`sp-${car._id || car.id}`}
                    href={`/cars/${car._id || car.id}`}
                    className="group flex-shrink-0 w-[min(280px,85vw)] sm:w-[300px] snap-start bg-white rounded-2xl shadow-lg hover:shadow-xl border-2 border-amber-200/60 hover:border-amber-400 transition-all duration-300 overflow-hidden hover:-translate-y-1"
                  >
                    <div className="relative h-40 bg-gray-100">
                      {imgUrl ? (
                        <Image src={imgUrl} alt={`${car.brand} ${car.model}`} fill className="object-cover group-hover:scale-105 transition-transform duration-500" unoptimized />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center bg-gray-200">
                          <svg className="w-10 h-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                        </div>
                      )}
                      <div className="absolute top-2 left-2 px-2.5 py-1 bg-gradient-to-r from-amber-500 to-yellow-500 text-white text-[10px] font-bold rounded-full shadow-md flex items-center gap-1">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20"><path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" /></svg>
                        {t('Sponsorisé')}
                      </div>
                      <div className="absolute bottom-2 right-2 bg-black/60 text-white px-2 py-0.5 rounded text-xs font-bold">{car.year}</div>
                    </div>
                    <div className="p-3.5 space-y-2">
                      <h3 className="font-bold text-gray-900 text-sm truncate">{car.brand} {car.model}</h3>
                      <div className="flex items-center gap-3 text-xs text-gray-500">
                        <span className="flex items-center gap-1">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                          {car.km.toLocaleString()} km
                        </span>
                        {car.status === 'actif' && (
                          <span className="flex items-center gap-1 text-green-600 font-semibold">
                            <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
                            {t('Certifié')}
                          </span>
                        )}
                      </div>
                      {ownerName && (
                        <p className="text-[11px] text-gray-400 truncate">{t('Vendeur')}: {ownerName}</p>
                      )}
                      <div className="flex items-center justify-between pt-1.5 border-t border-gray-100">
                        <span className="text-lg font-bold bg-gradient-to-r from-amber-600 to-yellow-600 bg-clip-text text-transparent">{car.price.toLocaleString()} DA</span>
                        <span className="text-[10px] text-amber-600 font-medium group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5">
                          {t('Voir Détails')}
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                        </span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Hero Section - Modern Design */}
      <section className="relative min-h-0 sm:min-h-screen flex items-center overflow-hidden bg-white -mt-1">
        {/* Grid Pattern Overlay */}
        <div className="absolute inset-0 opacity-5">
          <div className="absolute inset-0" style={{
            backgroundImage: 'linear-gradient(to right, #000 1px, transparent 1px), linear-gradient(to bottom, #000 1px, transparent 1px)',
            backgroundSize: '50px 50px'
          }}></div>
        </div>
        {/* Animated Background Elements */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-20 left-10 w-72 h-72 bg-teal-200 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob"></div>
          <div className="absolute top-40 right-10 w-72 h-72 bg-cyan-200 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob animation-delay-2000"></div>
          <div className="absolute -bottom-8 left-1/2 w-72 h-72 bg-blue-200 rounded-full mix-blend-multiply filter blur-xl opacity-30 animate-blob animation-delay-4000"></div>
        </div>

        <div className="relative z-10 container mx-auto px-4 lg:px-8 w-full py-6 lg:py-8">
          <div className="grid lg:grid-cols-2 gap-8 lg:gap-16 items-start">
            {/* Left Side - Text Content */}
            <div 
              ref={heroRef.ref}
              className={`space-y-8 lg:space-y-10 ${heroRef.isVisible ? 'animate-slide-up-fade' : 'opacity-100'}`}
            >
              <div className="space-y-5">
                <div className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-100 via-cyan-100 to-teal-100 text-teal-700 rounded-full text-sm font-semibold shadow-lg border border-teal-200/60 backdrop-blur-sm hover:shadow-xl transition-all duration-300 hover:scale-105">
                  <span className="text-lg animate-pulse">✨</span>
                  <span>{t('Plateforme de confiance')}</span>
                </div>
                
                <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold leading-[1.15] font-[var(--font-poppins)]">
                  <span className="block bg-gradient-to-r from-blue-900 via-teal-700 to-cyan-600 bg-clip-text text-transparent mb-1.5">
                    {t('Achetez et vendez')}
                  </span>
                  <span className="block bg-gradient-to-r from-teal-600 to-cyan-500 bg-clip-text text-transparent mb-1.5">
                    {t('des véhicules certifiés')}
                  </span>
                  <span className="block text-gray-800">
                    {t('en toute confiance')}
                  </span>
              </h1>
              
                <p className="text-base sm:text-lg text-gray-600 leading-relaxed max-w-xl">
                  {t("La plateforme de référence en Algérie pour acheter et vendre des véhicules d'occasion vérifiés et certifiés par des ateliers agréés.")}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-3 px-5 py-3 bg-white/95 backdrop-blur-md rounded-xl shadow-lg border border-white/60 hover:shadow-xl transition-all duration-300 hover:scale-105 hover:-translate-y-1 group">
                  <div className="w-10 h-10 bg-gradient-to-br from-green-400 to-emerald-500 rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <span className="text-sm font-bold text-gray-800">{t('Vérifiés par des experts')}</span>
                </div>
                <div className="flex items-center gap-3 px-5 py-3 bg-white/95 backdrop-blur-md rounded-xl shadow-lg border border-white/60 hover:shadow-xl transition-all duration-300 hover:scale-105 hover:-translate-y-1 group">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-400 to-cyan-500 rounded-xl flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                    <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <span className="text-sm font-bold text-gray-800">{t('100% Sécurisé')}</span>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-4 pt-2">
                <a 
                  href="#search" 
                  className="group relative px-8 py-4 bg-gradient-to-r from-teal-500 via-cyan-500 to-teal-500 hover:from-teal-600 hover:via-cyan-600 hover:to-teal-600 text-white rounded-2xl font-bold transition-all duration-300 flex items-center justify-center gap-3 text-base shadow-2xl hover:shadow-teal-500/50 hover:scale-105 transform overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                  <svg className="w-5 h-5 relative z-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  <span className="relative z-10">{t('Trouver une voiture')}</span>
                  <svg className="w-5 h-5 relative z-10 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </a>
                <Link 
                  href="/register" 
                  className="px-8 py-4 bg-white hover:bg-gradient-to-r hover:from-gray-50 hover:to-white text-gray-800 rounded-2xl font-bold transition-all duration-300 text-base text-center shadow-xl hover:shadow-2xl border-2 border-gray-200 hover:border-teal-400 hover:scale-105 transform hover:-translate-y-1"
                >
                  {t('Déposer mon véhicule')}
                </Link>
              </div>
            </div>

            {/* Right Side - Car Image */}
            <div className="relative h-[260px] sm:h-[380px] lg:h-[450px] xl:h-[520px] w-full lg:w-auto order-first lg:order-last lg:mt-2 xl:mt-4">
              <div className="relative w-full h-full max-w-full">
                {/* Main Image Container with Modern Frame */}
                <div className="relative w-full h-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl bg-gradient-to-br from-white to-gray-50 p-2 sm:p-4 lg:p-6 border-2 sm:border-4 border-white/80">
                  <div className="relative w-full h-full rounded-2xl overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200">
                    {heroSlides.map((slide, index) => (
                      <div
                        key={slide.id}
                        className={`absolute inset-0 transition-all duration-1000 ease-in-out ${
                          index === currentHeroIndex 
                            ? 'opacity-100 scale-100 z-10' 
                            : 'opacity-0 scale-110 z-0'
                        }`}
                      >
                        <Link href={`/cars/${slide.id}`} className="absolute inset-0">
                        <Image
                            src={slide.image}
                            alt={slide.alt}
                          fill
                            className="object-contain object-center p-4 cursor-pointer"
                          priority={index === 0}
                            unoptimized
                        />
                        </Link>
                        {/* Subtle overlay for depth */}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/5 via-transparent to-transparent pointer-events-none" />
                      </div>
                    ))}
                  </div>
                  
                  {/* Carousel Indicators - Modern Design */}
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 z-20 flex gap-2 bg-white/95 backdrop-blur-md px-5 py-2.5 rounded-full shadow-xl border border-white/50">
                {heroSlides.map((_, index) => (
                  <button
                    key={index}
                    onClick={() => setCurrentHeroIndex(index)}
                        className={`rounded-full transition-all duration-300 ${
                      index === currentHeroIndex
                            ? 'w-10 h-2.5 bg-gradient-to-r from-teal-500 to-cyan-500 shadow-md'
                            : 'w-2.5 h-2.5 bg-gray-300 hover:bg-gray-400'
                    }`}
                        aria-label={`Go to slide ${index + 1}`}
                  />
                ))}
                  </div>
                  
                  {/* Navigation Arrows */}
                  <button
                    onClick={() => setCurrentHeroIndex((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)}
                    className="absolute left-1 sm:left-2 top-1/2 transform -translate-y-1/2 z-20 w-9 h-9 sm:w-12 sm:h-12 bg-white/90 backdrop-blur-md rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-all hover:scale-110 border border-white/50"
                    aria-label="Previous car"
                    disabled={heroSlides.length <= 1}
                  >
                    <svg className="w-5 h-5 sm:w-6 sm:h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setCurrentHeroIndex((prev) => (prev + 1) % heroSlides.length)}
                    className="absolute right-1 sm:right-2 top-1/2 transform -translate-y-1/2 z-20 w-9 h-9 sm:w-12 sm:h-12 bg-white/90 backdrop-blur-md rounded-full flex items-center justify-center shadow-lg hover:shadow-xl transition-all hover:scale-110 border border-white/50"
                    aria-label="Next car"
                    disabled={heroSlides.length <= 1}
                  >
                    <svg className="w-5 h-5 sm:w-6 sm:h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                    </svg>
                  </button>

                  {/* Certifié / Non certifié badge - top-left of hero image */}
                  {heroSlides.length > 0 && (
                    <div
                      className={`absolute top-3 left-3 sm:top-4 sm:left-4 z-30 px-3 py-1.5 sm:px-4 sm:py-2 text-white rounded-full text-[11px] sm:text-xs font-bold shadow-xl flex items-center gap-1.5 sm:gap-2 whitespace-nowrap ${
                        heroSlides[currentHeroIndex]?.certified
                          ? 'bg-gradient-to-r from-teal-500 to-cyan-500'
                          : 'bg-gradient-to-r from-amber-500 to-orange-600'
                      }`}
                    >
                      {heroSlides[currentHeroIndex]?.certified ? (
                        <>
                          <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                          </svg>
                          {t('Certifié')}
                        </>
                      ) : (
                        <>
                          <svg className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                          </svg>
                          {t('Non certifié')}
                        </>
                      )}
                    </div>
                  )}
                </div>
                
                {/* Decorative Elements - Enhanced */}
                <div className="absolute -top-6 -right-6 w-40 h-40 bg-gradient-to-br from-teal-400/30 to-cyan-400/30 rounded-full blur-3xl -z-10 animate-pulse pointer-events-none"></div>
                <div className="absolute -bottom-6 -left-6 w-48 h-48 bg-gradient-to-br from-blue-400/30 to-teal-400/30 rounded-full blur-3xl -z-10 animate-pulse animation-delay-2000 pointer-events-none"></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Search/Filter Section */}
      <section id="search" className="container mx-auto px-4 lg:px-8 py-6 sm:py-8 relative z-20">
        <div className="bg-white/98 backdrop-blur-lg rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 lg:p-8 border-2 border-gray-200/60 hover:shadow-3xl transition-all duration-300">
          <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl lg:text-3xl font-bold bg-gradient-to-r from-blue-900 to-teal-700 bg-clip-text text-transparent mb-1 sm:mb-2 font-[var(--font-poppins)]">
                {t('Dernières Offres Certifiées')}
              </h2>
              <p className="text-sm sm:text-base text-gray-600">{t('Recherchez parmi nos véhicules vérifiés')}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowMobileNav(false);
                setShowAdvancedFilters(true);
              }}
              className="self-start sm:self-auto shrink-0 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-medium transition-all duration-200 shadow-sm hover:shadow-md text-sm flex items-center justify-center gap-2 relative whitespace-nowrap"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
              </svg>
              {t('Filtres avancés')}
              {countActiveAdvancedFilters() > 0 && (
                <span className="absolute -top-2 -right-2 bg-purple-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                  {countActiveAdvancedFilters()}
                </span>
              )}
            </button>
          </div>
          
          <form onSubmit={handleSearch} className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-5 gap-4">
            <input
              type="text"
              value={searchFilters.brand}
              onChange={(e) => handleFilterChange('brand', e.target.value)}
              placeholder={t('Marque')}
              list="brands-list"
              className="w-full min-w-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 rounded-xl focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 transition-all font-medium text-gray-700 text-sm shadow-md hover:shadow-lg hover:border-teal-300"
            />
            <datalist id="brands-list">
              <option value="Volkswagen">Volkswagen</option>
              <option value="Hyundai">Hyundai</option>
              <option value="BMW">BMW</option>
              <option value="Mercedes">Mercedes</option>
              <option value="Peugeot">Peugeot</option>
              <option value="Renault">Renault</option>
              <option value="Toyota">Toyota</option>
              <option value="Ford">Ford</option>
              <option value="Audi">Audi</option>
              <option value="Nissan">Nissan</option>
              <option value="Citroën">Citroën</option>
              <option value="Opel">Opel</option>
              <option value="Fiat">Fiat</option>
              <option value="Chevrolet">Chevrolet</option>
              <option value="Dacia">Dacia</option>
            </datalist>
            
            <input
              type="text"
              value={searchFilters.model}
              onChange={(e) => handleFilterChange('model', e.target.value)}
              placeholder={t('Modèle')}
              className="w-full min-w-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 rounded-xl focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 transition-all font-medium text-gray-700 text-sm shadow-md hover:shadow-lg hover:border-teal-300"
            />
            
            <input
              type="number"
              value={searchFilters.maxPrice}
              onChange={(e) => handleFilterChange('maxPrice', e.target.value)}
              placeholder={t('Prix Maximum')}
              min="0"
              className="w-full min-w-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 rounded-xl focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 transition-all font-medium text-gray-700 text-sm shadow-md hover:shadow-lg hover:border-teal-300"
            />
            
            <input
              type="number"
              value={searchFilters.maxKm}
              onChange={(e) => handleFilterChange('maxKm', e.target.value)}
              placeholder={t('Km Maximum')}
              min="0"
              className="w-full min-w-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-gradient-to-br from-gray-50 to-white border-2 border-gray-200 rounded-xl focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-500/30 transition-all font-medium text-gray-700 text-sm shadow-md hover:shadow-lg hover:border-teal-300"
            />
            
            <button 
              type="submit"
              disabled={isSearching}
              className="w-full px-4 sm:px-8 py-3 sm:py-3.5 bg-gradient-to-r from-teal-500 via-cyan-500 to-teal-500 hover:from-teal-600 hover:via-cyan-600 hover:to-teal-600 text-white rounded-xl font-bold transition-all duration-300 flex items-center justify-center gap-2 shadow-xl hover:shadow-2xl hover:shadow-teal-500/50 disabled:opacity-50 disabled:cursor-not-allowed md:col-span-2 lg:col-span-1"
            >
              {isSearching ? (
                <svg className="animate-spin h-5 w-5" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              )}
              {t('Rechercher')}
            </button>
          </form>
        </div>
      </section>

      {/* Advanced Filters Modal */}
      {showAdvancedFilters && (
        <div 
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[9999] flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowAdvancedFilters(false);
            }
          }}
        >
          <div 
            className="bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl w-full sm:max-w-4xl h-[92dvh] sm:h-auto sm:max-h-[90vh] flex flex-col border-2 border-gray-200/60 animate-scale-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-purple-500 via-indigo-500 to-purple-600 px-4 py-4 sm:p-6 rounded-t-3xl sm:rounded-t-3xl flex items-center justify-between gap-3 flex-shrink-0">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-white/20 backdrop-blur-md rounded-xl flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5 sm:w-6 sm:h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg sm:text-2xl font-bold text-white font-[var(--font-poppins)] truncate">{t('Filtres avancés')}</h3>
                  <p className="text-white/80 text-xs sm:text-sm truncate">{t('Affinez votre recherche')}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedFilters(false)}
                className="w-9 h-9 sm:w-10 sm:h-10 bg-white/20 hover:bg-white/30 rounded-full flex items-center justify-center text-white transition-colors shrink-0"
                aria-label={t('Fermer')}
              >
                <svg className="w-5 h-5 sm:w-6 sm:h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Filters Content */}
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                handleSearch(e);
                setShowAdvancedFilters(false);
              }}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto flex-1 modal-scroll">
              {/* Brand and Model */}
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4 sm:p-6 border border-gray-200">
                <h4 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  Recherche de base
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Marque</label>
                    <input
                      type="text"
                      value={searchFilters.brand}
                      onChange={(e) => handleFilterChange('brand', e.target.value)}
                      placeholder="Marque"
                      list="brands-list-modal"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                    <datalist id="brands-list-modal">
                      <option value="Volkswagen">Volkswagen</option>
                      <option value="Hyundai">Hyundai</option>
                      <option value="BMW">BMW</option>
                      <option value="Mercedes">Mercedes</option>
                      <option value="Peugeot">Peugeot</option>
                      <option value="Renault">Renault</option>
                      <option value="Toyota">Toyota</option>
                      <option value="Ford">Ford</option>
                      <option value="Audi">Audi</option>
                      <option value="Nissan">Nissan</option>
                      <option value="Citroën">Citroën</option>
                      <option value="Opel">Opel</option>
                      <option value="Fiat">Fiat</option>
                      <option value="Chevrolet">Chevrolet</option>
                      <option value="Dacia">Dacia</option>
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Modèle</label>
                    <input
                      type="text"
                      value={searchFilters.model}
                      onChange={(e) => handleFilterChange('model', e.target.value)}
                      placeholder="Modèle"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Price Range */}
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4 sm:p-6 border border-gray-200">
                <h4 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Prix (DA)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Prix minimum</label>
                    <input
                      type="number"
                      value={searchFilters.minPrice}
                      onChange={(e) => handleFilterChange('minPrice', e.target.value)}
                      placeholder="Min"
                      min="0"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Prix maximum</label>
                    <input
                      type="number"
                      value={searchFilters.maxPrice}
                      onChange={(e) => handleFilterChange('maxPrice', e.target.value)}
                      placeholder="Max"
                      min="0"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Kilométrage Range */}
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4 sm:p-6 border border-gray-200">
                <h4 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Kilométrage (km)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Km minimum</label>
                    <input
                      type="number"
                      value={searchFilters.minKm}
                      onChange={(e) => handleFilterChange('minKm', e.target.value)}
                      placeholder="Min"
                      min="0"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Km maximum</label>
                    <input
                      type="number"
                      value={searchFilters.maxKm}
                      onChange={(e) => handleFilterChange('maxKm', e.target.value)}
                      placeholder="Max"
                      min="0"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Year Range */}
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4 sm:p-6 border border-gray-200">
                <h4 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  Année
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Année minimum</label>
                    <input
                      type="number"
                      value={searchFilters.minYear}
                      onChange={(e) => handleFilterChange('minYear', e.target.value)}
                      placeholder="Min"
                      min="1990"
                      max={new Date().getFullYear() + 1}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Année maximum</label>
                    <input
                      type="number"
                      value={searchFilters.maxYear}
                      onChange={(e) => handleFilterChange('maxYear', e.target.value)}
                      placeholder="Max"
                      min="1990"
                      max={new Date().getFullYear() + 1}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                </div>
              </div>

              {/* Additional Filters */}
              <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-4 sm:p-6 border border-gray-200">
                <h4 className="text-base sm:text-lg font-semibold text-gray-900 mb-3 sm:mb-4 flex items-center gap-2">
                  <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                  Caractéristiques
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Couleur</label>
                    <input
                      type="text"
                      value={searchFilters.color}
                      onChange={(e) => handleFilterChange('color', e.target.value)}
                      placeholder="Ex: Noir, Blanc, Rouge"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Nombre de portes</label>
                    <div className="relative">
                      <select
                        value={searchFilters.ports}
                        onChange={(e) => handleFilterChange('ports', e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all bg-white appearance-none cursor-pointer hover:border-gray-300"
                      >
                        <option value="">Tous</option>
                        <option value="2">2 portes</option>
                        <option value="3">3 portes</option>
                        <option value="4">4 portes</option>
                        <option value="5">5 portes</option>
                        <option value="6">6 portes</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Boîte de vitesses</label>
                    <div className="relative">
                      <select
                        value={searchFilters.boite}
                        onChange={(e) => handleFilterChange('boite', e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all bg-white appearance-none cursor-pointer hover:border-gray-300"
                      >
                        <option value="">Tous</option>
                        <option value="manuelle">Manuelle</option>
                        <option value="auto">Automatique</option>
                        <option value="semi-auto">Semi-automatique</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Type de carburant</label>
                    <div className="relative">
                      <select
                        value={searchFilters.type_gaz}
                        onChange={(e) => handleFilterChange('type_gaz', e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all bg-white appearance-none cursor-pointer hover:border-gray-300"
                      >
                        <option value="">Tous</option>
                        <option value="diesel">Diesel</option>
                        <option value="gaz">Gaz</option>
                        <option value="essence">Essence</option>
                        <option value="electrique">Électrique</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Type de moteur</label>
                    <input
                      type="text"
                      value={searchFilters.type_enegine}
                      onChange={(e) => handleFilterChange('type_enegine', e.target.value)}
                      placeholder="Ex: 1.6L, 2.0L Turbo"
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Utilisé par</label>
                    <div className="relative">
                      <select
                        value={searchFilters.usedby}
                        onChange={(e) => handleFilterChange('usedby', e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all bg-white appearance-none cursor-pointer hover:border-gray-300"
                      >
                        <option value="">Tous</option>
                        <option value="Particulier">Particulier</option>
                        <option value="Professionnel">Professionnel</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Accident</label>
                    <div className="relative">
                      <select
                        value={searchFilters.accident}
                        onChange={(e) => handleFilterChange('accident', e.target.value)}
                        className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-500/30 transition-all bg-white appearance-none cursor-pointer hover:border-gray-300"
                      >
                        <option value="">Tous</option>
                        <option value="false">Sans accident</option>
                        <option value="true">Avec accident</option>
                      </select>
                      <div className="absolute inset-y-0 right-0 flex items-center pr-3 pointer-events-none">
                        <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              </div>

              {/* Action Buttons - sticky footer on mobile */}
              <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 p-4 sm:p-6 pt-3 sm:pt-4 border-t border-gray-200 flex-shrink-0 bg-white rounded-b-3xl pb-[max(1rem,env(safe-area-inset-bottom))]">
                <button
                  type="submit"
                  className="w-full sm:flex-1 px-4 sm:px-6 py-3 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-600 hover:to-indigo-600 text-white rounded-xl font-semibold transition-all shadow-lg hover:shadow-xl sm:hover:scale-105 flex items-center justify-center gap-2 text-sm sm:text-base"
                >
                  <svg className="w-5 h-5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                  Appliquer les filtres
                </button>
                <div className="grid grid-cols-2 sm:contents gap-2 sm:gap-0">
                <button
                  type="button"
                  onClick={() => {
                    setSearchFilters({
                      brand: '',
                      model: '',
                      maxPrice: '',
                      minPrice: '',
                      maxKm: '',
                      minKm: '',
                      minYear: '',
                      maxYear: '',
                      color: '',
                      ports: '',
                      boite: '',
                      type_gaz: '',
                      type_enegine: '',
                      accident: '',
                      usedby: '',
                    });
                    fetchActiveCars();
                    setShowAdvancedFilters(false);
                  }}
                  className="w-full sm:w-auto px-4 sm:px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-all border border-gray-300 text-sm sm:text-base"
                >
                  Réinitialiser
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters(false)}
                  className="w-full sm:w-auto px-4 sm:px-6 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-semibold transition-all border border-gray-300 text-sm sm:text-base"
                >
                  Annuler
                </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Content - Cars and Statistics */}
      <section className="container mx-auto px-4 lg:px-8 py-8 sm:py-12 pt-8 sm:pt-16">
        <div className="grid lg:grid-cols-3 gap-6 sm:gap-8">
          {/* Car Listings */}
          <div className="lg:col-span-2">
            <div className="mb-6 sm:mb-10">
              <h2 className="text-2xl sm:text-4xl lg:text-5xl font-bold bg-gradient-to-r from-blue-900 via-teal-700 to-cyan-600 bg-clip-text text-transparent mb-2 sm:mb-3 font-[var(--font-poppins)]">
              {t('Dernières Offres Certifiées')}
            </h2>
              <p className="text-gray-600 text-sm sm:text-lg">{t('Home listings intro')}</p>
            </div>
            
            {loadingCars ? (
              <div className="flex items-center justify-center py-24">
                <div className="text-center">
                  <div className="relative w-20 h-20 mx-auto mb-6">
                    <div className="absolute inset-0 border-4 border-teal-200/50 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-teal-500 rounded-full border-t-transparent animate-spin"></div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-6 h-6 bg-gradient-to-br from-teal-500 to-cyan-500 rounded-full"></div>
                    </div>
                  </div>
                  <p className="text-lg text-gray-700 font-semibold">{t('Chargement des véhicules...')}</p>
                  <div className="mt-4 flex justify-center gap-2">
                    <div className="w-2 h-2 bg-teal-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-2 h-2 bg-cyan-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-2 h-2 bg-teal-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                </div>
              </div>
            ) : cars.length === 0 ? (
              <div className="text-center py-20 bg-gradient-to-br from-gray-50 to-white rounded-2xl border-2 border-dashed border-gray-300">
                <svg className="w-20 h-20 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className="text-lg font-semibold text-gray-700 mb-2">{t('Aucune voiture disponible')}</p>
                <p className="text-gray-600">{t('Aucune voiture active disponible pour le moment.')}</p>
              </div>
            ) : (
            <div className="grid md:grid-cols-2 gap-6">
              {cars.map((car, index) => (
                  <div
                    key={car._id || car.id}
                    className="group bg-white rounded-3xl shadow-xl hover:shadow-2xl transition-all duration-500 overflow-hidden border-2 border-gray-100 hover:border-teal-400 hover:-translate-y-3 hover:scale-[1.02]"
                  style={{
                    animationDelay: `${index * 100}ms`,
                  }}
                >
                    <Link href={`/cars/${car._id || car.id}`}>
                      <div className="relative h-56 overflow-hidden bg-gradient-to-br from-gray-100 to-gray-200">
                        {car.images && car.images.length > 0 && getImageUrl(car.images[0]) ? (
                    <Image
                            src={getImageUrl(car.images[0])!}
                            alt={`${car.brand} ${car.model}`}
                      fill
                            className="object-cover group-hover:scale-110 transition-transform duration-500"
                            priority={index < 4}
                            loading={index < 4 ? 'eager' : 'lazy'}
                            unoptimized
                          />
                        ) : (
                          <div className="w-full h-full bg-gradient-to-br from-gray-200 to-gray-300 flex items-center justify-center">
                            <svg className="w-20 h-20 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent"></div>
                        {car.status === 'actif' ? (
                          <div className="absolute top-4 left-4 bg-gradient-to-r from-teal-500 to-cyan-500 text-white px-4 py-2 rounded-full text-xs font-bold shadow-lg backdrop-blur-sm">
                            ✓ {t('Certifié')}
                          </div>
                        ) : (
                          <div className="absolute top-4 left-4 bg-gradient-to-r from-amber-500 to-orange-600 text-white px-4 py-2 rounded-full text-xs font-bold shadow-lg backdrop-blur-sm">
                            {t('Non certifié')}
                          </div>
                        )}
                        <div className="absolute bottom-4 right-4 bg-white/90 backdrop-blur-sm text-gray-800 px-3 py-1.5 rounded-lg text-xs font-semibold shadow-md">
                          {car.year}
                        </div>
                      </div>
                    </Link>
                    
                    <div className="p-4 sm:p-6 space-y-3 sm:space-y-4">
                      <Link href={`/cars/${car._id || car.id}`}>
                        <h3 className="text-lg sm:text-2xl font-bold bg-gradient-to-r from-blue-900 via-teal-700 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)] group-hover:from-teal-600 group-hover:via-cyan-500 group-hover:to-teal-600 transition-all duration-300 break-words">
                          {car.brand} {car.model}
                        </h3>
                      </Link>
                      
                      {car.owner && (
                        <div className="flex items-center gap-2 text-sm min-w-0">
                          {userImages[car.owner._id] ? (
                            <div className="relative w-8 h-8 rounded-full overflow-hidden border-2 border-teal-400">
                              <Image
                                src={getImageUrl(userImages[car.owner._id]) || '/images/default-avatar.png'}
                                alt={`${car.owner.firstName} ${car.owner.lastName}`}
                                fill
                                className="object-cover"
                                unoptimized
                              />
                            </div>
                          ) : (
                            <div className="w-8 h-8 bg-gradient-to-br from-teal-400 to-cyan-400 rounded-full flex items-center justify-center text-white font-bold text-xs">
                              {car.owner.firstName[0]}{car.owner.lastName[0]}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <span className="text-gray-500 text-xs">{t('Vendeur')}</span>
                            <div className="flex flex-wrap items-center gap-2">
                              <Link 
                                href={`/users/${car.owner._id}`}
                                className="text-teal-600 hover:text-teal-700 font-semibold hover:underline truncate max-w-full"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {car.owner.firstName} {car.owner.lastName}
                              </Link>
                              {car.owner.certifie && (
                                <span className="inline-flex items-center px-2 py-0.5 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-md text-xs font-bold shadow-sm">
                                  <svg className="w-3 h-3 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                  </svg>
                                  {t('Certifié')}
                                </span>
                              )}
                            </div>
                          </div>
                      </div>
                    )}
                  
                      <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-gray-600 text-sm bg-gradient-to-br from-gray-50 to-gray-100 rounded-xl p-3 sm:p-4 border border-gray-200/50">
                        <span className="flex items-center gap-2.5">
                          <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-blue-200 rounded-xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                          </div>
                          <span className="font-bold text-gray-800">{car.km.toLocaleString()} km</span>
                      </span>
                        <span className="flex items-center gap-2.5">
                          <div className="w-10 h-10 bg-gradient-to-br from-teal-100 to-cyan-200 rounded-xl flex items-center justify-center shadow-sm group-hover:scale-110 transition-transform">
                            <svg className="w-5 h-5 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                          </div>
                          <span className="font-bold text-gray-800">{car.year}</span>
                      </span>
                    </div>
                    
                    {/* VIN on separate line */}
                    {car.vin && (
                      <div className="flex items-center gap-2 text-teal-600 font-semibold text-sm pt-2 border-t border-gray-200 min-w-0">
                        <svg className="w-4 h-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <span className="font-mono truncate">VIN: {car.vin}</span>
                      </div>
                    )}
                    
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200">
                        <div className="min-w-0">
                          <span className="text-xl sm:text-3xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent font-[var(--font-poppins)]">
                            {car.price.toLocaleString()} DA
                      </span>
                        </div>
                        {car.status === 'actif' ? (
                          <div className="flex items-center gap-1.5 bg-gradient-to-r from-green-400 to-emerald-500 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-full text-[10px] sm:text-xs font-bold shadow-md shrink-0">
                            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                            </svg>
                            ACTIF
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-orange-600 text-white px-4 py-2 rounded-full text-xs font-bold shadow-md">
                            {t('Non certifié')}
                          </div>
                        )}
                    </div>
                    
                      <div className="flex gap-2">
                        <Link href={`/cars/${car._id || car.id}`} className="flex-1">
                          <div className="w-full py-4 bg-gradient-to-r from-teal-500 via-cyan-500 to-teal-500 hover:from-teal-600 hover:via-cyan-600 hover:to-teal-600 text-white rounded-xl font-bold transition-all duration-300 text-sm text-center cursor-pointer shadow-lg hover:shadow-xl hover:shadow-teal-500/50 group-hover:scale-105 transform hover:-translate-y-1 relative overflow-hidden">
                            <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 translate-x-[-100%] group-hover:translate-x-[100%] transition-transform duration-1000"></div>
                            <span className="relative z-10">{t('Voir Détails')}</span>
                          </div>
                        </Link>
                        {isAuthenticated && car.owner && typeof car.owner === 'object' && car.owner._id !== user?._id && (
                          <button
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setSelectedCarOwner({
                                id: car.owner._id,
                                name: `${car.owner.firstName} ${car.owner.lastName}`,
                                email: car.owner.email
                              });
                              setShowChatModal(true);
                            }}
                            className="px-4 py-4 bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white rounded-xl font-bold transition-all duration-300 text-sm shadow-lg hover:shadow-xl hover:shadow-blue-500/50 group-hover:scale-105 transform hover:-translate-y-1 flex items-center justify-center gap-2"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                            </svg>
                            <span className="hidden sm:inline">Chat</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
              ))}
            </div>
            )}
          </div>

          {/* Statistics Sidebar */}
          <div ref={statsRef} id="stats-section" className="lg:col-span-1">
            <div className="bg-white/98 backdrop-blur-lg rounded-2xl sm:rounded-3xl shadow-2xl p-4 sm:p-6 border-2 border-gray-200/60 lg:sticky lg:top-24 hover:shadow-3xl transition-all duration-300">
              <div className="mb-6">
                <h2 className="text-2xl font-bold bg-gradient-to-r from-teal-600 to-cyan-600 bg-clip-text text-transparent mb-2 font-[var(--font-poppins)]">
                  CarSure DZ
              </h2>
                <p className="text-gray-600 text-sm">{t('Votre plateforme de confiance')}</p>
              </div>
              
              <div className="space-y-5">
                <div className="group flex items-center gap-3 sm:gap-5 p-4 sm:p-6 bg-gradient-to-br from-green-50 via-emerald-50 to-green-50 border-2 border-green-200/60 rounded-2xl hover:shadow-xl transition-all duration-300 sm:hover:scale-105 sm:hover:-translate-y-1 hover:border-green-300">
                  <div className="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-green-500 to-emerald-600 rounded-2xl flex items-center justify-center text-white flex-shrink-0 shadow-xl">
                    <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-2xl sm:text-4xl font-bold bg-gradient-to-r from-green-600 via-emerald-600 to-green-600 bg-clip-text text-transparent font-[var(--font-poppins)]">
                      {stats.activeCars.toLocaleString()}
                    </p>
                    <p className="text-gray-700 text-sm font-semibold">{t('Véhicules certifiés')}</p>
                  </div>
                </div>
                
                <div className="group flex items-center gap-3 sm:gap-5 p-4 sm:p-6 bg-gradient-to-br from-blue-50 via-cyan-50 to-blue-50 border-2 border-blue-200/60 rounded-2xl hover:shadow-xl transition-all duration-300 sm:hover:scale-105 sm:hover:-translate-y-1 hover:border-blue-300">
                  <div className="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-blue-500 to-cyan-600 rounded-2xl flex items-center justify-center text-white flex-shrink-0 shadow-xl">
                    <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-2xl sm:text-4xl font-bold bg-gradient-to-r from-blue-600 via-cyan-600 to-blue-600 bg-clip-text text-transparent font-[var(--font-poppins)]">
                      {stats.verifiedUsers.toLocaleString()}
                    </p>
                    <p className="text-gray-700 text-sm font-semibold">{t('Utilisateurs vérifiés')}</p>
                  </div>
                </div>
                
                <div className="group flex items-center gap-3 sm:gap-5 p-4 sm:p-6 bg-gradient-to-br from-orange-50 via-amber-50 to-orange-50 border-2 border-orange-200/60 rounded-2xl hover:shadow-xl transition-all duration-300 sm:hover:scale-105 sm:hover:-translate-y-1 hover:border-orange-300">
                  <div className="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-orange-500 to-amber-600 rounded-2xl flex items-center justify-center text-white flex-shrink-0 shadow-xl">
                    <svg className="w-6 h-6 sm:w-8 sm:h-8" fill="currentColor" viewBox="0 0 20 20">
                      <path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
                    </svg>
                  </div>
                  <div>
                    <p className="text-2xl sm:text-4xl font-bold bg-gradient-to-r from-orange-600 via-amber-600 to-orange-600 bg-clip-text text-transparent font-[var(--font-poppins)]">
                      {stats.verifiedWorkshops.toLocaleString()}
                    </p>
                    <p className="text-gray-700 text-sm font-semibold">{t('Ateliers partenaires')}</p>
                  </div>
                </div>
              </div>
              
              <div className="mt-6 pt-6 border-t border-gray-200">
                <a href="#" className="group text-teal-600 hover:text-teal-700 font-bold flex items-center gap-2 text-sm transition-all hover:gap-3">
                  <span>{t('Comment ça fonctionne?')}</span>
                  <svg className="w-5 h-5 group-hover:translate-x-1 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
                  </svg>
                </a>
              </div>
              
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-white mt-12 sm:mt-20 pb-20 sm:pb-12">
        <div className="container mx-auto px-4 lg:px-8 py-8 sm:py-12">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="relative w-12 h-12 rounded-xl overflow-hidden">
                  <Image
                    src={logo}
                    alt="CarSure DZ Logo"
                    fill
                    className="object-contain"
                  />
                </div>
                <span className="text-xl font-bold font-[var(--font-poppins)]">CarSure DZ</span>
              </div>
              <p className="text-gray-400 text-sm">{t('Votre plateforme de confiance pour acheter et vendre des véhicules certifiés en Algérie.')}</p>
            </div>
            {[
              {
                title: t('Navigation'),
                links: [
                  { label: t('Vendeurs Certifiés'), href: '/vendeurs-certifies' },
                  { label: t('Ateliers'), href: '/ateliers' },
                  { label: t('FAQ'), href: '/faq' },
                  { label: t('Se Connecter'), href: '/login' },
                ],
              },
              {
                title: t('Support'),
                links: [
                  { label: t('Contact'), href: '/contact' },
                  { label: t('Aide'), href: '/aide' },
                ],
              },
            ].map((section, i) => (
              <div key={i}>
                <h3 className="font-bold mb-4 font-[var(--font-poppins)]">{section.title}</h3>
                <ul className="space-y-2">
                  {section.links.map((link) => (
                    <li key={link.href}>
                      <Link
                        href={link.href}
                        className="text-gray-400 hover:text-white transition-colors text-sm"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            <div>
              <h3 className="font-bold mb-4 font-[var(--font-poppins)]">{t('Suivez-nous')}</h3>
              <div className="flex gap-3">
                {['facebook', 'twitter', 'instagram'].map((social, i) => (
                  <a 
                    key={i}
                    href="#" 
                    className="w-10 h-10 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-teal-500 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      {social === 'facebook' && <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>}
                      {social === 'twitter' && <path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/>}
                      {social === 'instagram' && <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.949.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>}
                    </svg>
                  </a>
                ))}
              </div>
            </div>
          </div>
          <div className="border-t border-gray-800 mt-8 pt-8 text-center text-gray-400 text-sm">
            <p>&copy; {new Date().getFullYear()} CarSure DZ. {t('Tous droits réservés.')}</p>
          </div>
        </div>
      </footer>

      {/* Chat Modal */}
      {showChatModal && selectedCarOwner && (
        <ChatModal
          isOpen={showChatModal}
          onClose={() => {
            setShowChatModal(false);
            setSelectedCarOwner(null);
          }}
          otherUserId={selectedCarOwner.id}
          otherUserName={selectedCarOwner.name}
          otherUserEmail={selectedCarOwner.email}
        />
      )}
    </div>
  );
}
