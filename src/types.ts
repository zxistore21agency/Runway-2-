export type StaffRole = 'manager' | 'waiter' | 'cashier' | 'kitchen';
export type UserRole = 'owner' | StaffRole;
export type SubscriptionStatus = 'active' | 'expired' | 'suspended' | 'pending';
export type OrderStatus = 'new' | 'accepted' | 'preparing' | 'ready' | 'served' | 'completed' | 'cancelled';
export type OrderType = 'qr_dine_in' | 'waiter_dine_in' | 'counter' | 'takeaway' | 'delivery';
export type PaymentMode = 'cash' | 'upi' | 'card' | 'other';
export type PaymentStatus = 'unpaid' | 'partially_paid' | 'paid' | 'refunded';
export type WaiterCallType = 'waiter' | 'bill' | 'water' | 'assistance';
export type WaiterCallStatus = 'pending' | 'accepted' | 'arrived' | 'completed';

export interface PlatformSettings {
  autoApproveRestaurants: boolean;
  defaultPlanId: string;
  reminderDays: number[];
  supportEmail: string;
  supportPhone?: string;
  platformName: string;
  updatedAt?: string;
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  code: string;
  durationDays: number;
  price: number;
  currency: string;
  maxTables?: number;
  maxStaff?: number;
  features?: string[];
  isDefault?: boolean;
  active: boolean;
  description?: string;
  updatedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  restaurantId?: string;
  role?: UserRole;
  updatedAt?: string;
}

export interface Restaurant {
  restaurantId: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  ownerEmail: string;
  mobile?: string;
  address?: string;
  category?: string;
  gstin?: string;
  logoUrl?: string;
  brandColor?: string;
  accentColor?: string;
  businessHours?: string;
  currency?: string;
  taxRate?: number;
  receiptFooter?: string;
  googleReviewUrl?: string;
  upiId?: string;
  upiName?: string;
  accessEnabled: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  subscriptionPlanId: string;
  subscriptionPlanName?: string;
  subscriptionStatus: SubscriptionStatus;
  subscriptionStart?: string;
  subscriptionExpiry?: string;
  suspendedReason?: string;
  menuVisible?: boolean;
  voiceEnabled?: boolean;
  voiceVolume?: number;
  voiceGender?: 'female' | 'male';
  voiceRepeatSeconds?: number;
  kitchenSoundEnabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface RestaurantPublic {
  restaurantId: string;
  name: string;
  logoUrl?: string;
  brandColor?: string;
  accentColor?: string;
  category?: string;
  address?: string;
  businessHours?: string;
  currency?: string;
  taxRate?: number;
  googleReviewUrl?: string;
  upiId?: string;
  upiName?: string;
  menuVisible?: boolean;
  accessEnabled: boolean;
  subscriptionStatus: SubscriptionStatus;
  updatedAt?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: StaffRole;
  active: boolean;
  assignedTableIds?: string[];
  linkedUid?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  description?: string;
  sortOrder: number;
  active: boolean;
  updatedAt?: string;
}

export interface ItemVariant {
  name: string;
  priceDelta: number;
}

export interface ItemAddon {
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  vegType: 'veg' | 'non-veg' | 'egg' | 'vegan';
  available: boolean;
  soldOut: boolean;
  popular: boolean;
  prepTimeMin?: number;
  variants?: ItemVariant[];
  addons?: ItemAddon[];
  updatedAt?: string;
}

export interface RestaurantTable {
  id: string;
  tableNumber: string;
  label: string;
  capacity: number;
  status: 'available' | 'occupied' | 'reserved' | 'billing';
  qrToken: string;
  assignedWaiterId?: string;
  assignedWaiterName?: string;
  activeOrderId?: string;
  updatedAt?: string;
}

export interface QrTokenDoc {
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  label?: string;
  active: boolean;
  createdAt?: string;
}

export interface OrderItemLine {
  itemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  variantName?: string;
  addons?: { name: string; price: number }[];
  notes?: string;
  lineTotal: number;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  timestamp: string;
  actor: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  tableId?: string;
  tableNumber?: string;
  qrToken?: string;
  trackingId?: string;
  orderType: OrderType;
  status: OrderStatus;
  items: OrderItemLine[];
  subtotal: number;
  taxAmount: number;
  discountAmount?: number;
  grandTotal: number;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  cancelledReason?: string;
  createdByRole?: string;
  statusHistory?: OrderStatusEvent[];
  createdAt?: string;
  updatedAt?: string;
}

export interface OrderStatusMirror {
  orderId: string;
  orderNumber: string;
  tableNumber?: string;
  status: OrderStatus;
  grandTotal: number;
  itemCount?: number;
  updatedAt?: string;
}

export interface WaiterCall {
  id: string;
  tableId: string;
  tableNumber: string;
  qrToken?: string;
  callType: WaiterCallType;
  status: WaiterCallStatus;
  acceptedByUid?: string;
  acceptedByName?: string;
  note?: string;
  createdAt?: string;
  acceptedAt?: string;
  completedAt?: string;
}

export interface Bill {
  id: string;
  billNumber: string;
  orderId?: string;
  tableId?: string;
  tableNumber?: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItemLine[];
  subtotal: number;
  discountAmount?: number;
  taxRate?: number;
  taxAmount: number;
  grandTotal: number;
  splitCount?: number;
  paymentMode: PaymentMode;
  paymentStatus: PaymentStatus;
  paidAmount: number;
  upiRef?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  totalOrders: number;
  totalSpent: number;
  feedback?: string;
  lastVisitAt?: string;
}

export interface AppNotification {
  id: string;
  type: 'order' | 'kitchen' | 'waiter_call' | 'payment' | 'subscription' | 'system';
  title: string;
  message: string;
  targetRole?: string;
  read: boolean;
  createdAt?: string;
}

export interface AuditLog {
  id: string;
  actorUid: string;
  actorEmail?: string;
  action: string;
  details?: string;
  createdAt?: string;
}

export interface SubscriptionPayment {
  id: string;
  restaurantId: string;
  restaurantName: string;
  planId: string;
  planName: string;
  amount: number;
  currency?: string;
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  paymentMode?: string;
  reference?: string;
  periodStart?: string;
  periodEnd?: string;
  notes?: string;
  createdAt?: string;
}

export interface SupportInquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  restaurantName?: string;
  message: string;
  status: 'open' | 'resolved';
  createdAt?: string;
}
