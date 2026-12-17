export type Language = 'fa' | 'en';
export type CameraMode = 'first_person' | 'third_person';
export type GraphicsQuality = 'low' | 'medium' | 'high';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type AdminRole =
  | 'super_admin'
  | 'general_admin'
  | 'product_manager'
  | 'inventory_manager'
  | 'order_manager'
  | 'shipping_manager'
  | 'content_manager'
  | 'support'
  | 'moderator';

export type AdminPermission =
  | 'dashboard:read'
  | 'products:write'
  | 'inventory:write'
  | 'orders:write'
  | 'shipping:write'
  | 'discounts:write'
  | 'reviews:moderate'
  | 'users:manage'
  | 'roles:manage'
  | 'scene3d:edit'
  | 'scene3d:publish'
  | 'chat:moderate'
  | 'audit:read';

export interface ProductColor {
  id: string;
  nameFa: string;
  hex: string;
}

export interface ProductVariantStock {
  size: string;
  colorId: string;
  stock: number;
  skuSuffix: string;
}

export interface Garment3DSpec {
  slot: 'outerwear' | 'top' | 'bottom' | 'footwear' | 'accessory';
  style:
    | 'overcoat'
    | 'blazer'
    | 'leather_jacket'
    | 'haori'
    | 'hoodie'
    | 'knit'
    | 'shirt'
    | 'tshirt'
    | 'polo'
    | 'trousers'
    | 'cargo'
    | 'jeans'
    | 'boots';
  baseColorHex: string;
  secondaryColorHex?: string;
  roughness: number;
  metalness: number;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  nameFa: string;
  brandName: string;
  categorySlug: string;
  categoryNameFa: string;
  priceToman: number;
  discountPercent: number;
  published: boolean;
  featured: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  descriptionFa: string;
  fabricFa: string;
  washingFa: string;
  images: string[];
  colors: ProductColor[];
  sizes: string[];
  variants: ProductVariantStock[];
  stock: number;
  ratingAvg: number;
  reviewCount: number;
  garment3d: Garment3DSpec;
  updatedAt: string;
}

export interface Category {
  slug: string;
  nameFa: string;
  zoneId: string;
  enabled: boolean;
}

export interface CartItem {
  id: string;
  productId: string;
  size: string;
  colorId: string;
  quantity: number;
}

export interface DiscountCode {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderToman: number;
  maxUsage: number;
  usedCount: number;
  expiresAt: string;
  groupOnly?: boolean;
  active: boolean;
}

export interface ShippingMethod {
  id: string;
  nameFa: string;
  descriptionFa: string;
  priceToman: number;
  freeThresholdToman: number;
  estimatedDays: string;
  provider: 'manual';
  enabled: boolean;
}

export interface OrderItemSnapshot {
  productId: string;
  sku: string;
  nameFa: string;
  size: string;
  colorNameFa: string;
  colorHex: string;
  quantity: number;
  unitPriceToman: number;
  lineTotalToman: number;
  image: string;
  ownerName?: string;
}

export interface Order {
  id: string;
  userId: string;
  isGuest: boolean;
  trackingCode: string;
  status: OrderStatus;
  subtotalToman: number;
  discountToman: number;
  shippingToman: number;
  totalToman: number;
  discountCode?: string;
  items: OrderItemSnapshot[];
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  shippingAddress: string;
  city: string;
  postalCode: string;
  shippingMethodId: string;
  shippingMethodName: string;
  shipmentTrackingNumber?: string;
  paymentRef?: string;
  paymentProvider: string;
  groupSessionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  authorName: string;
  rating: number;
  comment: string;
  status: 'pending' | 'approved' | 'rejected';
  verifiedPurchase: boolean;
  reported?: boolean;
  createdAt: string;
}

export interface UserAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  addressLine: string;
  postalCode: string;
  isDefault: boolean;
}

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  phone: string;
  avatarId: string;
  cameraMode: CameraMode;
  hideOnlineStatus: boolean;
  addresses: UserAddress[];
  equippedProductIds?: string[];
  restricted?: boolean;
  updatedAt: string;
}

export interface AvatarProfile {
  id: string;
  nameFa: string;
  gender: 'male' | 'female';
  roleTagFa: string;
  assetSource: 'procedural_fallback_v1';
  skinHex: string;
  hairHex: string;
  jacketHex: string;
  trouserHex: string;
  accentHex: string;
  heightScale: number;
  shoulderWidth: number;
}

export type StoreObjectType =
  | 'rack'
  | 'mannequin'
  | 'table'
  | 'shelf'
  | 'showcase'
  | 'vitrine'
  | 'island'
  | 'bonsai'
  | 'mirror'
  | 'sign'
  | 'counter'
  | 'pillar'
  | 'plant';

export type ArtworkPresetId =
  | 'manga_male_sun'
  | 'manga_female_sakura'
  | 'pagoda_mist'
  | 'crimson_pagoda'
  | 'moon_bonsai';

export type ArtworkPlacementSlot =
  | 'upper_left'
  | 'upper_right'
  | 'center_back'
  | 'side_right'
  | 'side_left'
  | 'checkout_moon';

export interface StoreArtworkPanel {
  id: string;
  labelFa: string;
  slot: ArtworkPlacementSlot;
  preset: ArtworkPresetId;
  accentHex: string;
  titleText?: string;
}

export interface StoreZone {
  id: string;
  nameFa: string;
  categorySlug: string;
  x: number;
  y?: number;
  z: number;
  width: number;
  depth: number;
  accentHex: string;
}

export type AvatarAnimState =
  | 'idle'
  | 'start_walk'
  | 'walk'
  | 'start_run'
  | 'run'
  | 'turn'
  | 'stop'
  | 'inspect'
  | 'wave';

export type MirrorFrameStyle = 'bronze' | 'obsidian' | 'frameless';
export type MirrorReflectionProfile = 'low' | 'medium' | 'high';

export interface StoreMirrorConfig {
  width?: number;
  height?: number;
  frameStyle?: MirrorFrameStyle;
  reflectionProfile?: MirrorReflectionProfile;
  enabled?: boolean;
  roomZoneId?: string;
  isFittingMirror?: boolean;
}

export interface StoreSceneObject {
  id: string;
  type: StoreObjectType;
  labelFa: string;
  zoneId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  collidable: boolean;
  productIds: string[];
  mirrorConfig?: StoreMirrorConfig;
}

export type StoreLightingPreset =
  | 'neo_tokyo_atrium'
  | 'neo_tokyo_crimson'
  | 'warm_gallery'
  | 'evening_cinematic'
  | 'daylight_minimal';

export interface StoreSceneVersion {
  id: string;
  versionNumber: number;
  status: 'draft' | 'published' | 'archived';
  label: string;
  lightingPreset: StoreLightingPreset;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  entryPoint: { x: number; z: number; yaw: number };
  zones: StoreZone[];
  objects: StoreSceneObject[];
  artworkPanels?: StoreArtworkPanel[];
  updatedAt: string;
}

export interface MultiplayerPlayer {
  socketId: string;
  uid: string;
  displayName: string;
  avatarId: string;
  x: number;
  y: number;
  z: number;
  rotationY: number;
  animState: 'idle' | 'walk' | 'run' | 'inspect';
  roomId: string;
  hideOnlineStatus?: boolean;
  highlightedProductId?: string;
  equippedProductIds?: string[];
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
  reported?: boolean;
}

export interface GroupProductSelection {
  id: string;
  productId: string;
  addedByUid: string;
  addedByName: string;
  selectedSize: string;
  selectedColorId: string;
  votes: string[];
  note?: string;
}

export interface GroupShoppingSession {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  inviteCode: string;
  status: 'active' | 'ended';
  memberIds: string[];
  memberNames: Record<string, string>;
  selections: GroupProductSelection[];
  groupDiscountPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string;
  details: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'order' | 'chat' | 'invite';
  read: boolean;
  createdAt: string;
}
