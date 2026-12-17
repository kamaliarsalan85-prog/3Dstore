import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { io, type Socket } from 'socket.io-client';
import {
  AVATAR_PROFILES,
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_SCENE_V1,
  SEED_SHIPPING_METHODS,
} from '../data/seedCatalog';
import {
  auth,
  db,
  ensureFirestoreNetwork,
  googleAuthProvider,
  handleFirestoreError,
  OperationType,
  runWithFirestoreTimeout,
  testFirestoreConnection,
} from '../lib/firebase';
import { isPermissionDeniedError } from '../utils/firebaseConnection';
import type {
  AdminRole,
  AppNotification,
  CameraMode,
  CartItem,
  Category,
  ChatMessage,
  DiscountCode,
  GraphicsQuality,
  GroupShoppingSession,
  MultiplayerPlayer,
  Order,
  Product,
  ShippingMethod,
  StoreSceneVersion,
  UserProfile,
} from '../types/domain';
import { calculateServerTotals } from '../utils/commerce';
import {
  buildOutfitFromIds,
  clearOutfitSlot,
  equipProductInOutfit,
  serializeEquippedIds,
  type OutfitSelection,
  type OutfitSlot,
} from '../utils/outfit';

const AVATAR_OUTFIT_STORAGE_KEY = 'arman_avatar_outfit_v1';
const STORE_3D_PREFS_KEY = 'arman_3d_prefs_v1';

interface Stored3DPrefs {
  hasEntered3D?: boolean;
  avatarId?: string;
  cameraMode?: CameraMode;
  graphicsQuality?: GraphicsQuality;
}

function loadStored3DPrefs(): Stored3DPrefs {
  try {
    const raw = localStorage.getItem(STORE_3D_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Stored3DPrefs;
    const validAvatar = AVATAR_PROFILES.some((a) => a.id === parsed.avatarId) ? parsed.avatarId : undefined;
    const validCamera =
      parsed.cameraMode === 'first_person' || parsed.cameraMode === 'third_person'
        ? parsed.cameraMode
        : undefined;
    const validQuality =
      parsed.graphicsQuality === 'low' ||
      parsed.graphicsQuality === 'medium' ||
      parsed.graphicsQuality === 'high'
        ? parsed.graphicsQuality
        : undefined;
    return {
      hasEntered3D: parsed.hasEntered3D === true,
      avatarId: validAvatar,
      cameraMode: validCamera,
      graphicsQuality: validQuality,
    };
  } catch {
    return {};
  }
}

export interface AdminSession {
  uid: string;
  email: string;
  fullName: string;
  role: AdminRole;
}

export type AppRoute =
  | 'store3d'
  | 'shop'
  | 'product'
  | 'mannequin'
  | 'checkout'
  | 'track'
  | 'account'
  | 'group'
  | 'admin'
  | 'about'
  | 'contact'
  | 'terms'
  | 'privacy';

interface StoreContextValue {
  route: AppRoute;
  selectedProductSlug: string | null;
  navigate: (route: AppRoute, options?: { productSlug?: string }) => void;

  // Auth & User
  firebaseUser: User | null;
  authReady: boolean;
  userProfile: UserProfile | null;
  mobileSessionPhone: string | null;
  isAdminUser: boolean;
  adminSession: AdminSession | null;
  setAdminSession: (session: AdminSession | null) => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  setMobileVerifiedPhone: (phone: string) => void;
  updatePreferences: (patch: Partial<UserProfile>) => Promise<void>;

  // 3D Entry & Preferences
  hasEntered3D: boolean;
  selectedAvatarId: string;
  cameraMode: CameraMode;
  graphicsQuality: GraphicsQuality;
  selectAvatarAndEnter: (avatarId: string) => void;
  setCameraMode: (mode: CameraMode) => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;

  // Catalog & Scene
  products: Product[];
  categories: Category[];
  shippingMethods: ShippingMethod[];
  activeScene: StoreSceneVersion;
  refreshCatalog: () => Promise<void>;
  refreshScene: () => Promise<void>;

  // Shared Cart & Wishlist
  cart: CartItem[];
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  addToCart: (product: Product, size?: string, colorId?: string, qty?: number) => void;
  updateCartQuantity: (itemId: string, qty: number) => void;
  updateCartVariant: (itemId: string, size: string, colorId: string) => void;
  removeFromCart: (itemId: string) => void;
  clearCart: () => void;
  appliedDiscountCode: string;
  setAppliedDiscountCode: (code: string) => void;
  appliedDiscount: DiscountCode | null;
  setAppliedDiscount: (discount: DiscountCode | null) => void;
  selectedShippingMethodId: string;
  setSelectedShippingMethodId: (id: string) => void;
  cartSummary: ReturnType<typeof calculateServerTotals>;

  favorites: string[];
  toggleFavorite: (productId: string) => void;
  recentlyViewed: string[];
  markProductViewed: (productId: string) => void;

  // Orders & Mannequin
  orders: Order[];
  lastCreatedOrder: Order | null;
  setLastCreatedOrder: (order: Order | null) => void;
  refreshOrders: () => Promise<void>;
  mannequinOutfit: OutfitSelection;
  equipOnMannequin: (product: Product) => void;
  avatarOutfit: OutfitSelection;
  equipOnAvatar: (
    product: Product,
    overrideColorHex?: string,
    options?: { navigateToStore3D?: boolean },
  ) => void;
  equipOutfitOnAvatar: (outfit: OutfitSelection, options?: { navigateToStore3D?: boolean }) => void;
  clearAvatarSlot: (slot: OutfitSlot) => void;
  clearAllAvatarOutfit: () => void;

  // Multiplayer, Chat & Group Shopping
  multiplayerPlayers: MultiplayerPlayer[];
  mySocketId: string | null;
  onlineCount: number;
  chatMessages: ChatMessage[];
  sendChatMessage: (text: string, roomId?: string) => void;
  emitPlayerMove: (x: number, z: number, rotationY: number, animState: 'idle' | 'walk' | 'run' | 'inspect', highlightedProductId?: string, y?: number) => void;
  recommendProductInRoom: (product: Product) => void;
  highlightedProductNotice: { by: string; productId: string } | null;
  activeGroupSession: GroupShoppingSession | null;
  setActiveGroupSession: (session: GroupShoppingSession | null) => void;

  // Notifications & Toasts
  notifications: AppNotification[];
  pushToast: (title: string, message?: string, type?: AppNotification['type']) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function parseRouteFromLocation(): { route: AppRoute; slug: string | null } {
  const pathname = window.location.pathname;
  if (pathname.startsWith('/shop')) return { route: 'shop', slug: null };
  if (pathname.startsWith('/product/')) {
    return { route: 'product', slug: decodeURIComponent(pathname.replace('/product/', '')) };
  }
  if (pathname.startsWith('/mannequin')) return { route: 'mannequin', slug: null };
  if (pathname.startsWith('/checkout')) return { route: 'checkout', slug: null };
  if (pathname.startsWith('/orders/track')) return { route: 'track', slug: null };
  if (pathname.startsWith('/account')) return { route: 'account', slug: null };
  if (pathname.startsWith('/group-shopping')) return { route: 'group', slug: null };
  if (pathname.startsWith('/admin')) return { route: 'admin', slug: null };
  if (pathname.startsWith('/about')) return { route: 'about', slug: null };
  if (pathname.startsWith('/contact')) return { route: 'contact', slug: null };
  if (pathname.startsWith('/terms')) return { route: 'terms', slug: null };
  if (pathname.startsWith('/privacy')) return { route: 'privacy', slug: null };
  return { route: 'store3d', slug: null };
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initial = parseRouteFromLocation();
  const autostartParam = new URLSearchParams(window.location.search).get('autostart') === '1';
  const saved3DPrefs = useMemo(() => loadStored3DPrefs(), []);

  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [selectedProductSlug, setSelectedProductSlug] = useState<string | null>(initial.slug);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [mobileSessionPhone, setMobileSessionPhone] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [hasEntered3D, setHasEntered3D] = useState<boolean>(
    autostartParam || Boolean(saved3DPrefs.hasEntered3D),
  );
  const [selectedAvatarId, setSelectedAvatarId] = useState<string>(
    saved3DPrefs.avatarId || AVATAR_PROFILES[0].id,
  );
  const [cameraMode, setCameraModeState] = useState<CameraMode>(
    saved3DPrefs.cameraMode || 'first_person',
  );
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(
    saved3DPrefs.graphicsQuality || 'medium',
  );

  const [products, setProducts] = useState<Product[]>(SEED_PRODUCTS);
  const [categories, setCategories] = useState<Category[]>(SEED_CATEGORIES);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>(SEED_SHIPPING_METHODS);
  const [activeScene, setActiveScene] = useState<StoreSceneVersion>(SEED_SCENE_V1);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [appliedDiscountCode, setAppliedDiscountCode] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<DiscountCode | null>(null);
  const [selectedShippingMethodId, setSelectedShippingMethodId] = useState<string>(
    SEED_SHIPPING_METHODS[0].id,
  );
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<string[]>([]);

  const [orders, setOrders] = useState<Order[]>([]);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);

  const [mannequinOutfit, setMannequinOutfit] = useState<OutfitSelection>(() => ({
    outerwear: SEED_PRODUCTS[0],
    top: SEED_PRODUCTS[3],
    bottom: SEED_PRODUCTS[6],
    footwear: SEED_PRODUCTS[4],
  }));

  const [avatarOutfit, setAvatarOutfit] = useState<OutfitSelection>(() => {
    try {
      const raw = localStorage.getItem(AVATAR_OUTFIT_STORAGE_KEY);
      if (raw) {
        const ids = JSON.parse(raw) as string[];
        const map = Object.fromEntries(SEED_PRODUCTS.map((p) => [p.id, p]));
        return buildOutfitFromIds(ids, map);
      }
    } catch {
      // Ignore storage errors
    }
    return {};
  });

  const [multiplayerPlayers, setMultiplayerPlayers] = useState<MultiplayerPlayer[]>([]);
  const [mySocketId, setMySocketId] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState<number>(1);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [highlightedProductNotice, setHighlightedProductNotice] = useState<{ by: string; productId: string } | null>(null);
  const [activeGroupSession, setActiveGroupSession] = useState<GroupShoppingSession | null>(null);

  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const lastMoveEmitRef = useRef<number>(0);

  const pushToast = useCallback(
    (title: string, message = '', type: AppNotification['type'] = 'info') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const entry: AppNotification = {
        id,
        title,
        message,
        type,
        read: false,
        createdAt: new Date().toISOString(),
      };
      setNotifications((prev) => [entry, ...prev].slice(0, 12));
    },
    [],
  );

  const navigate = useCallback((nextRoute: AppRoute, options?: { productSlug?: string }) => {
    setCartDrawerOpen(false);
    setRoute(nextRoute);
    if (options?.productSlug) {
      setSelectedProductSlug(options.productSlug);
    }
    const urlMap: Record<AppRoute, string> = {
      store3d: '/',
      shop: '/shop',
      product: `/product/${encodeURIComponent(options?.productSlug || '')}`,
      mannequin: '/mannequin',
      checkout: '/checkout',
      track: '/orders/track',
      account: '/account',
      group: '/group-shopping',
      admin: '/admin',
      about: '/about',
      contact: '/contact',
      terms: '/terms',
      privacy: '/privacy',
    };
    window.history.pushState({}, '', urlMap[nextRoute]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromLocation();
      setRoute(parsed.route);
      setSelectedProductSlug(parsed.slug);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const [prodRes, catRes, shipRes] = await Promise.all([
        fetch('/api/v1/products'),
        fetch('/api/v1/categories'),
        fetch('/api/v1/shipping/methods'),
      ]);
      if (prodRes.ok) setProducts(await prodRes.json());
      if (catRes.ok) setCategories(await catRes.json());
      if (shipRes.ok) setShippingMethods(await shipRes.json());
    } catch {
      // Keep seed fallback if offline
    }
  }, []);

  const refreshScene = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/store/scene');
      if (res.ok) setActiveScene(await res.json());
    } catch {
      // Keep current scene
    }
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    void refreshCatalog();
    void refreshScene();
  }, [refreshCatalog, refreshScene]);

  // Firebase Auth listener & profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);

      if (user) {
        try {
          const networkReady = await ensureFirestoreNetwork();
          if (!networkReady) return;

          const ref = doc(db, 'users', user.uid);
          const snapRes = await runWithFirestoreTimeout(() => getDoc(ref), 8000);
          if (!snapRes.ok) return;
          const snap = snapRes.value;
          if (snap.exists()) {
            const prof = snap.data() as UserProfile;
            setUserProfile(prof);
            if (prof.avatarId) setSelectedAvatarId(prof.avatarId);
            if (prof.cameraMode) setCameraModeState(prof.cameraMode);
            if (Array.isArray(prof.equippedProductIds) && prof.equippedProductIds.length > 0) {
              const map = Object.fromEntries(SEED_PRODUCTS.map((p) => [p.id, p]));
              setAvatarOutfit(buildOutfitFromIds(prof.equippedProductIds, map));
            }
          } else {
            const fresh: UserProfile = {
              uid: user.uid,
              email: user.email || '',
              fullName: user.displayName || 'مشتری آرمان آتلیه',
              phone: '',
              avatarId: selectedAvatarId,
              cameraMode,
              hideOnlineStatus: false,
              addresses: [],
              updatedAt: new Date().toISOString(),
            };
            await setDoc(ref, fresh);
            await setDoc(doc(db, 'publicProfiles', user.uid), {
              uid: user.uid,
              displayName: fresh.fullName,
              avatarId: fresh.avatarId,
              hideOnlineStatus: false,
              updatedAt: fresh.updatedAt,
            });
            setUserProfile(fresh);
          }

          // Load persisted Firestore cart
          const cartRes = await runWithFirestoreTimeout(
            () => getDoc(doc(db, 'carts', user.uid)),
            8000,
          );
          if (cartRes.ok && cartRes.value.exists()) {
            const data = cartRes.value.data();
            if (Array.isArray(data.items) && data.items.length > 0) {
              setCart(data.items);
            }
          }
        } catch (err) {
          if (isPermissionDeniedError(err)) {
            handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
          }
        }
      } else {
        setUserProfile(null);
      }
    });
    return () => unsub();
  }, []);

  // Persist cart to Firestore when signed in
  useEffect(() => {
    if (!firebaseUser) return;
    const syncCart = async () => {
      try {
        await setDoc(doc(db, 'carts', firebaseUser.uid), {
          uid: firebaseUser.uid,
          items: cart,
          discountCode: appliedDiscountCode,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Silent background sync guard
      }
    };
    void syncCart();
  }, [cart, appliedDiscountCode, firebaseUser]);

  const refreshOrders = useCallback(async () => {
    const uid = firebaseUser?.uid || (mobileSessionPhone ? `mobile-${mobileSessionPhone}` : 'guest-session');
    try {
      const res = await fetch(`/api/v1/orders?userId=${encodeURIComponent(uid)}`);
      if (res.ok) {
        setOrders(await res.json());
      }
    } catch {
      // Ignore network hiccup
    }
  }, [firebaseUser, mobileSessionPhone]);

  useEffect(() => {
    void refreshOrders();
  }, [refreshOrders]);

  // Socket.IO Multiplayer Connection
  useEffect(() => {
    const socket = io({ path: '/socket.io', transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.on('connect', () => {
      setMySocketId(socket.id || null);
      socket.emit('player:join', {
        uid: firebaseUser?.uid || `guest-${socket.id?.slice(0, 6)}`,
        displayName: userProfile?.fullName || firebaseUser?.displayName || 'بازدیدکننده مهمان',
        avatarId: selectedAvatarId,
        roomId: activeGroupSession ? `group-${activeGroupSession.id}` : 'boutique-main',
        hideOnlineStatus: userProfile?.hideOnlineStatus ?? false,
        equippedProductIds: serializeEquippedIds(avatarOutfit),
      });
    });

    socket.on('presence:state', (payload: { onlineCount: number; players: MultiplayerPlayer[] }) => {
      setOnlineCount(payload.onlineCount);
      setMultiplayerPlayers(payload.players);
    });

    socket.on('player:moved', (moved: MultiplayerPlayer) => {
      setMultiplayerPlayers((prev) => {
        const idx = prev.findIndex((p) => p.socketId === moved.socketId);
        if (idx === -1) return [...prev, moved];
        const next = [...prev];
        next[idx] = moved;
        return next;
      });
    });

    socket.on('chat:history', (msgs: ChatMessage[]) => {
      setChatMessages(msgs);
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev, msg].slice(-60));
    });

    socket.on('product:highlighted', (notice: { by: string; productId: string }) => {
      setHighlightedProductNotice(notice);
      pushToast(`پیشنهاد از ${notice.by}`, 'یک محصول در بوتیک سه‌بعدی هایلایت شد.', 'info');
    });

    socket.on('group:updated', (session: GroupShoppingSession) => {
      setActiveGroupSession((curr) => (curr && curr.id === session.id ? session : curr));
    });

    socket.on('scene:updated', (scene: StoreSceneVersion) => {
      setActiveScene(scene);
      pushToast('چیدمان بوتیک به‌روزرسانی شد', scene.label, 'info');
    });

    return () => {
      socket.disconnect();
    };
  }, [firebaseUser?.uid, activeGroupSession?.id]);

  // Sync avatar/name/outfit changes to active socket
  const avatarOutfitIds = useMemo(() => serializeEquippedIds(avatarOutfit), [avatarOutfit]);

  useEffect(() => {
    try {
      localStorage.setItem(AVATAR_OUTFIT_STORAGE_KEY, JSON.stringify(avatarOutfitIds));
    } catch {
      // Ignore storage errors
    }
    socketRef.current?.emit('player:updateProfile', {
      displayName: userProfile?.fullName || firebaseUser?.displayName || 'بازدیدکننده مهمان',
      avatarId: selectedAvatarId,
      hideOnlineStatus: userProfile?.hideOnlineStatus ?? false,
      equippedProductIds: avatarOutfitIds,
    });
  }, [
    selectedAvatarId,
    userProfile?.fullName,
    userProfile?.hideOnlineStatus,
    firebaseUser?.displayName,
    avatarOutfitIds,
  ]);

  useEffect(() => {
    try {
      const existing = loadStored3DPrefs();
      const payload: Stored3DPrefs = {
        hasEntered3D: Boolean(existing.hasEntered3D || (hasEntered3D && !autostartParam)),
        avatarId: selectedAvatarId,
        cameraMode,
        graphicsQuality,
      };
      localStorage.setItem(STORE_3D_PREFS_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage errors
    }
  }, [hasEntered3D, autostartParam, selectedAvatarId, cameraMode, graphicsQuality]);

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setAuthModalOpen(false);
      pushToast('خوش آمدید', 'ورود شما با حساب گوگل با موفقیت انجام شد.', 'success');
    } catch (err) {
      pushToast('خطا در ورود', err instanceof Error ? err.message : 'ورود انجام نشد.', 'warning');
    }
  }, [pushToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setMobileSessionPhone(null);
    pushToast('خروج موفق', 'از حساب کاربری خود خارج شدید.', 'info');
  }, [pushToast]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserProfile>) => {
      if (patch.avatarId) setSelectedAvatarId(patch.avatarId);
      if (patch.cameraMode) setCameraModeState(patch.cameraMode);
      if (!firebaseUser) return;
      const merged: UserProfile = {
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName: userProfile?.fullName || firebaseUser.displayName || 'مشتری آرمان',
        phone: userProfile?.phone || '',
        avatarId: patch.avatarId || selectedAvatarId,
        cameraMode: patch.cameraMode || cameraMode,
        hideOnlineStatus: patch.hideOnlineStatus ?? userProfile?.hideOnlineStatus ?? false,
        addresses: patch.addresses ?? userProfile?.addresses ?? [],
        ...patch,
        updatedAt: new Date().toISOString(),
      };
      setUserProfile(merged);
      try {
        await setDoc(doc(db, 'users', firebaseUser.uid), merged, { merge: true });
        await setDoc(
          doc(db, 'publicProfiles', firebaseUser.uid),
          {
            uid: firebaseUser.uid,
            displayName: merged.fullName,
            avatarId: merged.avatarId,
            hideOnlineStatus: merged.hideOnlineStatus,
            updatedAt: merged.updatedAt,
          },
          { merge: true },
        );
      } catch (err) {
        if (isPermissionDeniedError(err)) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${firebaseUser.uid}`);
        }
      }
    },
    [firebaseUser, userProfile, selectedAvatarId, cameraMode],
  );

  const selectAvatarAndEnter = useCallback(
    (avatarId: string) => {
      setSelectedAvatarId(avatarId);
      setHasEntered3D(true);
      void updatePreferences({ avatarId });
    },
    [updatePreferences],
  );

  const setCameraMode = useCallback(
    (mode: CameraMode) => {
      setCameraModeState(mode);
      void updatePreferences({ cameraMode: mode });
    },
    [updatePreferences],
  );

  const addToCart = useCallback(
    (product: Product, size?: string, colorId?: string, qty = 1) => {
      const targetSize = size || product.sizes[0] || 'L';
      const targetColor = colorId || product.colors[0]?.id || 'default';
      setCart((prev) => {
        const existingIdx = prev.findIndex(
          (i) => i.productId === product.id && i.size === targetSize && i.colorId === targetColor,
        );
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: Math.min(20, next[existingIdx].quantity + qty),
          };
          return next;
        }
        return [
          ...prev,
          {
            id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            productId: product.id,
            size: targetSize,
            colorId: targetColor,
            quantity: qty,
          },
        ];
      });
      pushToast('به سبد خرید اضافه شد', `${product.nameFa} · سایز ${targetSize}`, 'success');
    },
    [pushToast],
  );

  const updateCartQuantity = useCallback((itemId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.id !== itemId));
      return;
    }
    setCart((prev) => prev.map((i) => (i.id === itemId ? { ...i, quantity: Math.min(20, qty) } : i)));
  }, []);

  const updateCartVariant = useCallback((itemId: string, size: string, colorId: string) => {
    setCart((prev) => prev.map((i) => (i.id === itemId ? { ...i, size, colorId } : i)));
  }, []);

  const removeFromCart = useCallback((itemId: string) => {
    setCart((prev) => prev.filter((i) => i.id !== itemId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setAppliedDiscountCode('');
    setAppliedDiscount(null);
  }, []);

  const toggleFavorite = useCallback((productId: string) => {
    setFavorites((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  }, []);

  const markProductViewed = useCallback((productId: string) => {
    setRecentlyViewed((prev) => [productId, ...prev.filter((id) => id !== productId)].slice(0, 8));
  }, []);

  const equipOnMannequin = useCallback(
    (product: Product) => {
      setMannequinOutfit((prev) => equipProductInOutfit(prev, product));
      navigate('mannequin');
    },
    [navigate],
  );

  const equipOnAvatar = useCallback(
    (
      product: Product,
      overrideColorHex?: string,
      options?: { navigateToStore3D?: boolean },
    ) => {
      setAvatarOutfit((prev) => {
        const next = equipProductInOutfit(prev, product, overrideColorHex);
        void updatePreferences({ equippedProductIds: serializeEquippedIds(next) });
        return next;
      });
      setCameraModeState('third_person');
      setHasEntered3D(true);
      pushToast(
        'بر تن کاراکتر شما قرار گرفت',
        `${product.nameFa} در نمای سوم‌شخص قابل مشاهده است.`,
        'success',
      );
      if (options?.navigateToStore3D) {
        navigate('store3d');
      }
    },
    [navigate, pushToast, updatePreferences],
  );

  const equipOutfitOnAvatar = useCallback(
    (outfit: OutfitSelection, options?: { navigateToStore3D?: boolean }) => {
      setAvatarOutfit(outfit);
      void updatePreferences({ equippedProductIds: serializeEquippedIds(outfit) });
      setCameraModeState('third_person');
      setHasEntered3D(true);
      pushToast('ست کامل روی کاراکتر اعمال شد', 'استایل جدید در بوتیک سه‌بعدی نمایش داده می‌شود.', 'success');
      if (options?.navigateToStore3D) {
        navigate('store3d');
      }
    },
    [navigate, pushToast, updatePreferences],
  );

  const clearAvatarSlot = useCallback(
    (slot: OutfitSlot) => {
      setAvatarOutfit((prev) => {
        const next = clearOutfitSlot(prev, slot);
        void updatePreferences({ equippedProductIds: serializeEquippedIds(next) });
        return next;
      });
    },
    [updatePreferences],
  );

  const clearAllAvatarOutfit = useCallback(() => {
    setAvatarOutfit({});
    void updatePreferences({ equippedProductIds: [] });
    pushToast('استایل کاراکتر بازنشانی شد', 'پوشش پیش‌فرض آواتار فعال شد.', 'info');
  }, [pushToast, updatePreferences]);

  const productsById = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of products) map[p.id] = p;
    return map;
  }, [products]);

  const activeShippingMethod = useMemo(
    () => shippingMethods.find((m) => m.id === selectedShippingMethodId) || shippingMethods[0],
    [shippingMethods, selectedShippingMethodId],
  );

  const cartSummary = useMemo(
    () =>
      calculateServerTotals({
        items: cart,
        productsById,
        discount: appliedDiscount,
        shippingMethod: activeShippingMethod,
        groupDiscountPercent: activeGroupSession ? activeGroupSession.groupDiscountPercent : 0,
      }),
    [cart, productsById, appliedDiscount, activeShippingMethod, activeGroupSession],
  );

  const sendChatMessage = useCallback(
    (text: string, roomId?: string) => {
      if (!text.trim()) return;
      socketRef.current?.emit('chat:send', {
        roomId: roomId || (activeGroupSession ? `group-${activeGroupSession.id}` : 'boutique-main'),
        text,
      });
    },
    [activeGroupSession],
  );

  const emitPlayerMove = useCallback(
    (
      x: number,
      z: number,
      rotationY: number,
      animState: 'idle' | 'walk' | 'run' | 'inspect',
      highlightedProductId?: string,
      y = 0,
    ) => {
      const now = performance.now();
      if (now - lastMoveEmitRef.current < 80) return;
      lastMoveEmitRef.current = now;
      socketRef.current?.emit('player:move', {
        x,
        y,
        z,
        rotationY,
        animState,
        highlightedProductId,
      });
    },
    [],
  );

  const recommendProductInRoom = useCallback((product: Product) => {
    socketRef.current?.emit('product:recommend', {
      productId: product.id,
      productNameFa: product.nameFa,
    });
  }, []);

  const effectiveAdminSession = useMemo<AdminSession | null>(() => {
    if (adminSession) return adminSession;
    if (firebaseUser?.email === 'kamaliarsalan85@gmail.com') {
      return {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        fullName: firebaseUser.displayName || 'مدیر ارشد آتلیه',
        role: 'super_admin',
      };
    }
    return null;
  }, [adminSession, firebaseUser]);

  const isAdminUser = Boolean(effectiveAdminSession);

  return (
    <StoreContext.Provider
      value={{
        route,
        selectedProductSlug,
        navigate,
        firebaseUser,
        authReady,
        userProfile,
        mobileSessionPhone,
        isAdminUser,
        adminSession: effectiveAdminSession,
        setAdminSession,
        loginWithGoogle,
        logout,
        setMobileVerifiedPhone: setMobileSessionPhone,
        updatePreferences,
        hasEntered3D,
        selectedAvatarId,
        cameraMode,
        graphicsQuality,
        selectAvatarAndEnter,
        setCameraMode,
        setGraphicsQuality,
        products,
        categories,
        shippingMethods,
        activeScene,
        refreshCatalog,
        refreshScene,
        cart,
        cartDrawerOpen,
        setCartDrawerOpen,
        addToCart,
        updateCartQuantity,
        updateCartVariant,
        removeFromCart,
        clearCart,
        appliedDiscountCode,
        setAppliedDiscountCode,
        appliedDiscount,
        setAppliedDiscount,
        selectedShippingMethodId,
        setSelectedShippingMethodId,
        cartSummary,
        favorites,
        toggleFavorite,
        recentlyViewed,
        markProductViewed,
        orders,
        lastCreatedOrder,
        setLastCreatedOrder,
        refreshOrders,
        mannequinOutfit,
        equipOnMannequin,
        avatarOutfit,
        equipOnAvatar,
        equipOutfitOnAvatar,
        clearAvatarSlot,
        clearAllAvatarOutfit,
        multiplayerPlayers,
        mySocketId,
        onlineCount,
        chatMessages,
        sendChatMessage,
        emitPlayerMove,
        recommendProductInRoom,
        highlightedProductNotice,
        activeGroupSession,
        setActiveGroupSession,
        notifications,
        pushToast,
        authModalOpen,
        setAuthModalOpen,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used within StoreProvider');
  return ctx;
}
