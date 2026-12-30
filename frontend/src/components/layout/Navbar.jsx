import { useState, useRef, useEffect } from 'react';
import { Bell, Search, User, LogOut, ChevronDown, Settings as SettingsIcon, Menu, AlertTriangle } from 'lucide-react';
import useAuthStore from '../../store/authStore';
import { useNavigate, Link } from 'react-router-dom';
import ConfirmDialog from '../ui/ConfirmDialog';
import Spinner from '../ui/Spinner';
import useDebounce from '../../hooks/useDebounce';
import api from '../../lib/api';
import { resolveNotificationRoute } from '../../lib/resolveNotificationRoute';
import { subscribeToPush, getPermissionState, checkExistingSubscription } from '../../lib/pushNotification';
import { toast } from 'sonner';

const getRelativeTime = (dateString) => {
  const date = new Date(dateString);
  const diffInSeconds = Math.floor((new Date() - date) / 1000);
  if (diffInSeconds < 60) return 'Just now';

  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) return rtf.format(-diffInMinutes, 'minute');

  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) return rtf.format(-diffInHours, 'hour');

  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 7) return rtf.format(-diffInDays, 'day');

  return date.toLocaleDateString();
};

const routeMapper = (type, id, role, item = null) => {
  switch (type) {
    case 'school': return `/super-admin/schools/${id}`;
    case 'admin':
      if (role === 'SUPER_ADMIN') {
        return item?.schoolId ? `/super-admin/schools/${item.schoolId}` : '/super-admin/schools';
      }
      return role === 'ADMIN' ? `/admin/users/${id}` : null;
    case 'student':
    case 'teacher':
    case 'accounts':
      return role === 'ADMIN' ? `/admin/users/${id}` : null;
    case 'notice': return '/'; // The dashboard holds the notice board
    case 'assignment': return '/assignments';
    case 'invoice': return `/invoices/${id}`;
    case 'payment': return `/payments/${id}`;
    default: return '/';
  }
};

export default function Navbar({ toggleSidebar }) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Notification state
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState(false);
  const [pushPermission, setPushPermission] = useState(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );
  const [isPushSubscribed, setIsPushSubscribed] = useState(true);

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchResults, setSearchResults] = useState(null);
  const [searchError, setSearchError] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0); // bump to re-run the search effect (retry)
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [flatResults, setFlatResults] = useState([]); // Flattened array for keyboard nav

  const debouncedQuery = useDebounce(searchQuery, 300);

  const notifRef = useRef();
  const profileRef = useRef();
  const searchContainerRef = useRef();
  const searchInputRef = useRef();
  const abortControllerRef = useRef(null);

  const fetchNotifications = async () => {
    setNotificationsLoading(true);
    try {
      const res = await api.get('/notifications?limit=5');
      setNotifications(Array.isArray(res.data?.notifications) ? res.data.notifications : []);
      setUnreadCount(res.data?.unreadCount ?? 0);
      setNotificationsError(false);
    } catch (err) {
      console.error('Failed to fetch notifications', err);
      setNotificationsError(true);
    } finally {
      setNotificationsLoading(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (notifRef.current && !notifRef.current.contains(event.target)) {
        setShowNotifications(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setShowProfileMenu(false);
      }
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setShowSearchResults(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);

    const handleGlobalShortcut = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handleGlobalShortcut);

    fetchNotifications();

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleGlobalShortcut);
    };
  }, []);

  const handleNotificationClick = () => {
    const next = !showNotifications;
    setShowNotifications(next);
    if (next && pushPermission === 'granted') {
      checkExistingSubscription().then(setIsPushSubscribed).catch(() => setIsPushSubscribed(false));
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount <= 0) return;
    try {
      await api.put('/notifications/read');
      setUnreadCount(0);
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    } catch (err) {
      console.error('Failed to mark all notifications as read', err);
      toast.error('Failed to mark notifications as read');
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Handle Search API Calls
  useEffect(() => {
    if (debouncedQuery.length < 3) {
      setSearchResults(null);
      setFlatResults([]);
      setSearchError(false);
      setIsSearching(false);
      return;
    }

    const fetchSearch = async () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setIsSearching(true);
      setShowSearchResults(true);
      setSearchError(false);

      try {
        const response = await api.get(`/search?q=${encodeURIComponent(debouncedQuery)}`, {
          signal: controller.signal
        });
        setSearchResults(response.data);

        // Flatten results for keyboard navigation
        const flat = [];
        Object.values(response.data || {}).forEach(arr => {
          if (Array.isArray(arr)) {
            flat.push(...arr);
          }
        });
        setFlatResults(flat);
        setSelectedIndex(-1);
      } catch (error) {
        const isCancelled =
          error?.name === 'CanceledError' ||
          error?.name === 'AbortError' ||
          error?.code === 'ERR_CANCELED';
        if (!isCancelled) {
          console.error('Search error:', error);
          setSearchResults({});
          setFlatResults([]);
          setSearchError(true);
        }
      } finally {
        if (abortControllerRef.current === controller && !controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    };

    fetchSearch();
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [debouncedQuery, searchNonce]);

  const handleKeyDown = (e) => {
    if (!showSearchResults || flatResults.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex(prev => (prev < flatResults.length - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex(prev => (prev > 0 ? prev - 1 : -1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (selectedIndex >= 0 && flatResults[selectedIndex]) {
        handleSelectResult(flatResults[selectedIndex]);
      }
    } else if (e.key === 'Escape') {
      setShowSearchResults(false);
    }
  };

  const handleSelectResult = (item) => {
    const targetRoute = routeMapper(item.type, item.id, user?.role, item);
    if (!targetRoute) {
      toast.info('Detailed profile view is restricted for your role.');
      return;
    }
    setShowSearchResults(false);
    setSearchQuery('');
    setSearchResults(null);
    setFlatResults([]);
    navigate(targetRoute);
  };

  return (
    <header className="h-16 bg-canvas/85 backdrop-blur-md border-b border-hairline flex items-center justify-between px-4 sm:px-6 md:px-8 sticky top-0 z-20 md:z-navbar">
      <div className="flex items-center flex-1 max-w-xl">
        <button
          onClick={toggleSidebar}
          aria-label="Open navigation menu"
          className="mr-3 md:hidden p-2 text-ink-muted hover:text-ink hover:bg-surface-muted rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 transition-colors cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="relative group flex-1" ref={searchContainerRef}>
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <Search className={`h-4 w-4 transition-colors ${isSearching ? 'text-blue-600 animate-pulse' : 'text-ink-muted group-focus-within:text-blue-600'}`} />
          </div>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              if (e.target.value.length >= 3) setShowSearchResults(true);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (searchQuery.length >= 3) setShowSearchResults(true);
            }}
            className="block w-full pl-10 pr-14 py-2 border border-hairline rounded-xl leading-5 bg-surface placeholder-ink-subtle text-ink focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-500 transition-colors duration-150 text-sm"
            placeholder="Search by name, ERP ID, or notice..."
          />
          {!searchQuery && (
            <kbd className="hidden sm:inline-flex items-center gap-0.5 absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md bg-surface-subtle border border-hairline text-2xs font-mono font-medium text-ink-muted pointer-events-none">
              ⌘K
            </kbd>
          )}

          {showSearchResults && searchQuery.length >= 3 && (
            <div className="absolute mt-2 w-full max-w-2xl bg-surface rounded-2xl shadow-popover z-popover overflow-hidden flex flex-col max-h-dropdown">
              {isSearching && !searchResults ? (
                <div className="p-4 text-center text-sm text-ink-muted">Searching...</div>
              ) : searchError ? (
                <div className="p-4 text-center" role="alert">
                  <p className="text-sm text-ink-muted">Search failed — check your connection and try again.</p>
                  <button
                    type="button"
                    onClick={() => setSearchNonce((n) => n + 1)}
                    className="mt-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                  >
                    Try again
                  </button>
                </div>
              ) : flatResults.length === 0 ? (
                <div className="p-4 text-center text-sm text-ink-muted">No results found for "{searchQuery}"</div>
              ) : (
                <div className="overflow-y-auto custom-scrollbar p-2 space-y-3">
                  {Object.entries(searchResults).map(([category, items]) => {
                    if (!Array.isArray(items) || items.length === 0) return null;
                    return (
                      <div key={category}>
                        <h3 className="px-3 mb-1 text-2xs font-bold text-ink-subtle uppercase tracking-wider">
                          {category}
                        </h3>
                        <ul className="space-y-0.5">
                          {items.map((item) => {
                            const globalIndex = flatResults.findIndex(r => r.id === item.id && r.type === item.type);
                            const isSelected = selectedIndex === globalIndex;
                            return (
                              <li key={`${item.type}-${item.id}`}>
                                <button
                                  onClick={() => handleSelectResult(item)}
                                  onMouseEnter={() => setSelectedIndex(globalIndex)}
                                  className={`w-full text-left px-3 py-2 rounded-xl transition-colors flex flex-col cursor-pointer ${
                                    isSelected ? 'bg-blue-50 text-blue-900' : 'hover:bg-surface-subtle'
                                  }`}
                                >
                                  <span className={`text-sm font-semibold ${isSelected ? 'text-blue-800' : 'text-ink'}`}>
                                    {item.title}
                                  </span>
                                  {item.subtitle && (
                                    <span className={`text-xs ${isSelected ? 'text-blue-700/80' : 'text-ink-muted'}`}>
                                      {item.subtitle}
                                    </span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="ml-4 flex items-center space-x-3">
        <div className="relative" ref={notifRef}>
          <button
            onClick={handleNotificationClick}
            aria-label="Notifications"
            className="relative p-2 text-ink-muted hover:text-ink transition-colors rounded-xl hover:bg-surface-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
          >
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 h-4 min-w-badge-count rounded-full bg-red-600 text-white text-2xs font-bold tabular-nums flex items-center justify-center px-1 border-2 border-canvas">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
            <Bell className="h-5 w-5" />
          </button>

          {showNotifications && (
            <div className="fixed inset-x-4 top-navbar-dropdown sm:absolute sm:inset-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-80 bg-surface rounded-2xl shadow-popover py-1 z-popover animate-in fade-in slide-in-from-top-2 duration-150 overflow-hidden">
              <div className="px-4 py-3 border-b border-hairline flex justify-between items-center bg-surface-subtle">
                <h3 className="font-heading text-sm font-bold text-ink">Notifications</h3>
                {unreadCount > 0 && (
                  <div className="flex items-center gap-2.5 tabular-nums">
                    <span className="text-xs text-blue-700 font-semibold">{unreadCount} unread</span>
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-2xs font-semibold text-ink-muted hover:text-blue-700 underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                )}
              </div>

              <div className="max-h-notif-list overflow-y-auto custom-scrollbar overscroll-contain">
                {/* Push Permission Prompt */}
                {(pushPermission === 'default' || (pushPermission === 'granted' && !isPushSubscribed)) && (
                  <div className="px-4 py-3 bg-blue-50/70 border-b border-blue-100 flex flex-col items-start gap-2">
                    <p className="text-xs text-blue-900 leading-snug">
                      Enable browser notifications to receive notices and reminders instantly.
                    </p>
                    <button
                      onClick={async () => {
                        const result = await subscribeToPush();
                        setPushPermission(getPermissionState());
                        if (result.success) {
                          setIsPushSubscribed(true);
                          toast.success('Notifications enabled successfully!');
                        } else if (result.message) {
                          toast.error(result.message);
                        }
                      }}
                      className="text-xs font-semibold text-blue-800 bg-blue-100 px-3 py-1.5 rounded-lg hover:bg-blue-200 transition-colors cursor-pointer"
                    >
                      Enable Notifications
                    </button>
                  </div>
                )}
                {pushPermission === 'denied' && (
                  <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200">
                    <p className="text-xs text-amber-900 leading-snug font-medium flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-600 block"></span>
                      Browser notifications disabled.
                    </p>
                  </div>
                )}

                {notificationsLoading ? (
                  <div className="p-6 text-center flex flex-col items-center gap-2.5" aria-busy="true">
                    <Spinner className="w-5 h-5 text-blue-600" label="Loading notifications" />
                    <p className="text-sm text-ink-muted">Loading notifications...</p>
                  </div>
                ) : notificationsError ? (
                  <div className="p-6 text-center flex flex-col items-center" role="alert">
                    <AlertTriangle className="h-7 w-7 text-red-600 mb-2" />
                    <p className="text-sm font-semibold text-ink">Couldn't load notifications</p>
                    <p className="text-xs text-ink-muted mt-1">This is usually temporary — check your connection.</p>
                    <button
                      type="button"
                      onClick={fetchNotifications}
                      className="mt-3 text-xs font-semibold text-blue-700 hover:bg-blue-50 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                    >
                      Try again
                    </button>
                  </div>
                ) : notifications.length === 0 ? (
                  <div className="p-6 text-center text-sm text-ink-muted flex flex-col items-center">
                    <Bell className="h-7 w-7 text-ink-subtle mb-2" />
                    <p>No notifications yet.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-hairline/70">
                    {notifications.map((n) => {
                      const route = resolveNotificationRoute(n.entityType, n.entityId, user?.role);
                      return (
                        <Link
                          key={n.id}
                          to={route}
                          onClick={async () => {
                            setShowNotifications(false);
                            if (!n.isRead) {
                              try {
                                await api.put('/notifications/read', { ids: [n.id] });
                                setUnreadCount(prev => Math.max(0, prev - 1));
                                setNotifications(prev =>
                                  prev.map(x => x.id === n.id ? { ...x, isRead: true } : x)
                                );
                              } catch (err) {
                                console.error('Failed to mark notification as read', err);
                              }
                            }
                          }}
                          className={`block px-4 py-3 hover:bg-surface-subtle transition-colors ${!n.isRead ? 'bg-blue-50/40' : ''}`}
                        >
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <h4 className={`text-sm font-semibold leading-snug line-clamp-1 ${!n.isRead ? 'text-ink' : 'text-ink-secondary'}`}>{n.title}</h4>
                            {!n.isRead && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1.5"></span>}
                          </div>
                          <p className="text-xs text-ink-muted line-clamp-2 leading-relaxed mb-1.5">{n.body}</p>
                          <span className="text-2xs font-medium text-ink-subtle uppercase tracking-wider">{getRelativeTime(n.createdAt)}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-hairline p-2 bg-surface-subtle">
                <Link
                  to="/notifications"
                  onClick={() => setShowNotifications(false)}
                  className="block w-full text-center py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 rounded-xl transition-colors"
                >
                  View All Notifications →
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center border-l border-hairline pl-3">
          <div className="relative" ref={profileRef}>
            <button
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="flex items-center p-1 pr-2.5 rounded-full hover:bg-surface border border-transparent hover:border-hairline transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 cursor-pointer"
            >
              <div className="h-8 w-8 rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 mr-2 overflow-hidden shrink-0">
                {user?.profilePicUrl ? (
                  <img src={user.profilePicUrl} alt="Profile" className="w-full h-full object-cover" />
                ) : (
                  <User className="h-4 w-4" />
                )}
              </div>
              <div className="flex flex-col text-left mr-1.5 hidden sm:flex">
                <span className="text-xs font-semibold text-ink leading-tight">{user?.name || 'Loading...'}</span>
                <span className="text-2xs text-ink-muted font-medium tracking-wide uppercase">{user?.role || ''}</span>
              </div>
              <ChevronDown className="h-3.5 w-3.5 text-ink-muted" />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-52 bg-surface rounded-2xl shadow-popover py-1.5 z-popover animate-in fade-in slide-in-from-top-2 duration-150 overflow-hidden">
                <Link
                  to={user?.role === 'SUPER_ADMIN' ? "/super-admin/profile" : "/profile"}
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center px-4 py-2 text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors"
                >
                  <User className="h-4 w-4 mr-2.5 text-ink-muted" />
                  My Profile
                </Link>
                {user?.role === 'ADMIN' && (
                  <Link
                    to="/admin/settings"
                    onClick={() => setShowProfileMenu(false)}
                    className="flex items-center px-4 py-2 text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors"
                  >
                    <SettingsIcon className="h-4 w-4 mr-2.5 text-ink-muted" />
                    School Settings
                  </Link>
                )}
                <Link
                  to="/notifications"
                  onClick={() => setShowProfileMenu(false)}
                  className="flex items-center px-4 py-2 text-sm text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors"
                >
                  <Bell className="h-4 w-4 mr-2.5 text-ink-muted" />
                  Notification History
                </Link>
                <div className="border-t border-hairline my-1"></div>
                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    setShowLogoutConfirm(true);
                  }}
                  className="flex w-full items-center px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4 mr-2.5 text-red-500" />
                  Log out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showLogoutConfirm}
        title="Sign Out"
        message="Are you sure you want to sign out of your account?"
        confirmText="Sign Out"
        cancelText="Cancel"
        onConfirm={handleLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
    </header>
  );
}
