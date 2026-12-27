import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  emailToKey,
  generateId,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  Bill,
  Customer,
  MenuCategory,
  MenuItem,
  Order,
  OrderItemLine,
  OrderStatus,
  OrderType,
  PaymentMode,
  PaymentStatus,
  PlatformSettings,
  Restaurant,
  RestaurantPublic,
  RestaurantTable,
  StaffMember,
  StaffRole,
  SubscriptionPayment,
  SubscriptionPlan,
  WaiterCallType,
} from '../types';

export const DEFAULT_CURRENCY = '₹';

export function formatCurrency(amount: number, currency = DEFAULT_CURRENCY): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `${currency}${num.toLocaleString('en-IN', {
    minimumFractionDigits: num % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function safeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

export function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatTimeShort(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export function daysUntil(iso?: string): number {
  if (!iso) return -999;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export const STARTER_PLANS: Omit<SubscriptionPlan, 'id'>[] = [
  {
    name: 'Monthly Plan',
    code: 'monthly',
    durationDays: 30,
    price: 1499,
    currency: '₹',
    maxTables: 25,
    maxStaff: 15,
    isDefault: true,
    active: true,
    description: 'Default one-month full white-label restaurant suite for single outlets.',
    features: [
      'White-label logo & brand theme',
      'QR menu & table ordering',
      'Voice-based waiter call alerts',
      'Kitchen Display System (KDS)',
      'POS billing & UPI QR receipts',
      'Sales reports & CSV exports',
    ],
  },
  {
    name: 'Quarterly Plan',
    code: 'quarterly',
    durationDays: 90,
    price: 3999,
    currency: '₹',
    maxTables: 50,
    maxStaff: 30,
    isDefault: false,
    active: true,
    description: 'Save 11% with 3-month billing and expanded dining floor capacity.',
    features: [
      'Everything in Monthly Plan',
      'Up to 50 dining tables',
      'Up to 30 staff accounts',
      'Priority WhatsApp & email support',
      'Google Review link automation',
    ],
  },
  {
    name: 'Half-Yearly Plan',
    code: 'half_yearly',
    durationDays: 180,
    price: 7499,
    currency: '₹',
    maxTables: 75,
    maxStaff: 50,
    isDefault: false,
    active: true,
    description: 'Built for growing restaurants needing steady operational continuity.',
    features: [
      'Everything in Quarterly Plan',
      'Up to 75 tables & 50 staff',
      'Custom receipt footer & GST',
      'Detailed audit log exports',
    ],
  },
  {
    name: 'Yearly Plan',
    code: 'yearly',
    durationDays: 365,
    price: 13999,
    currency: '₹',
    maxTables: 150,
    maxStaff: 100,
    isDefault: false,
    active: true,
    description: 'Best annual value for established restaurants and flagship dining rooms.',
    features: [
      'Everything in Half-Yearly Plan',
      'Up to 150 tables & 100 staff',
      'Dedicated onboarding session',
      'Custom domain setup guidance',
    ],
  },
];

export async function initializePlatformDefaults(): Promise<void> {
  try {
    const batch = writeBatch(db);
    const now = new Date().toISOString();

    const defaultPlanId = 'plan_monthly';
    STARTER_PLANS.forEach((p) => {
      const id = `plan_${p.code}`;
      batch.set(
        doc(db, 'subscription_plans', id),
        {
          ...p,
          updatedAt: now,
        },
        { merge: true }
      );
    });

    const settings: PlatformSettings = {
      autoApproveRestaurants: true,
      defaultPlanId,
      reminderDays: [7, 3, 1],
      supportEmail: 'support@zxistore21.in',
      supportPhone: '+91 98000 21210',
      platformName: 'RUNWAY 2',
      updatedAt: now,
    };
    batch.set(doc(db, 'platform_settings', 'global'), settings, { merge: true });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platform_settings/global');
  }
}

export async function syncPublicBranding(restaurant: Restaurant): Promise<void> {
  const pub: RestaurantPublic = {
    restaurantId: restaurant.restaurantId,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl || '',
    brandColor: restaurant.brandColor || '#9E1B22',
    accentColor: restaurant.accentColor || '#B08D57',
    category: restaurant.category || '',
    address: restaurant.address || '',
    businessHours: restaurant.businessHours || '',
    currency: restaurant.currency || '₹',
    taxRate: restaurant.taxRate ?? 5,
    googleReviewUrl: restaurant.googleReviewUrl || '',
    upiId: restaurant.upiId || '',
    upiName: restaurant.upiName || restaurant.name,
    menuVisible: restaurant.menuVisible ?? true,
    accessEnabled: restaurant.accessEnabled,
    subscriptionStatus: restaurant.subscriptionStatus,
    updatedAt: new Date().toISOString(),
  };
  try {
    await setDoc(doc(db, 'restaurant_public', restaurant.restaurantId), pub, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurant_public/${restaurant.restaurantId}`);
  }
}

export interface RegisterRestaurantInput {
  name: string;
  ownerName: string;
  ownerEmail: string;
  ownerUid: string;
  mobile: string;
  address: string;
  category: string;
  gstin?: string;
  logoUrl?: string;
  brandColor?: string;
  planId: string;
  planName: string;
  durationDays: number;
  autoApprove: boolean;
  isAdminCreated?: boolean;
}

export async function createRestaurantTenant(input: RegisterRestaurantInput): Promise<Restaurant> {
  const restaurantId = generateId('rest');
  const now = new Date();
  const expiry = new Date(now.getTime() + Math.max(1, input.durationDays) * 86400000);
  const accessEnabled = input.isAdminCreated ? true : input.autoApprove;
  const subscriptionStatus = accessEnabled ? 'active' : 'pending';

  const restaurant: Restaurant = {
    restaurantId,
    name: input.name.trim().slice(0, 120),
    ownerUid: input.ownerUid,
    ownerName: input.ownerName.trim().slice(0, 120),
    ownerEmail: input.ownerEmail.trim().toLowerCase().slice(0, 160),
    mobile: input.mobile.trim().slice(0, 32),
    address: input.address.trim().slice(0, 300),
    category: input.category.trim().slice(0, 80),
    gstin: (input.gstin || '').trim().slice(0, 32),
    logoUrl: (input.logoUrl || '').trim().slice(0, 600),
    brandColor: input.brandColor || '#9E1B22',
    accentColor: '#B08D57',
    businessHours: '11:00 AM – 11:00 PM',
    currency: '₹',
    taxRate: 5,
    receiptFooter: 'Thank you for dining with us!',
    googleReviewUrl: '',
    upiId: '',
    upiName: input.name.trim().slice(0, 120),
    accessEnabled,
    approvalStatus: accessEnabled ? 'approved' : 'pending',
    subscriptionPlanId: input.planId,
    subscriptionPlanName: input.planName,
    subscriptionStatus,
    subscriptionStart: now.toISOString(),
    subscriptionExpiry: expiry.toISOString(),
    suspendedReason: '',
    menuVisible: true,
    voiceEnabled: true,
    voiceVolume: 1,
    voiceGender: 'female',
    voiceRepeatSeconds: 6,
    kitchenSoundEnabled: true,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  const pub: RestaurantPublic = {
    restaurantId,
    name: restaurant.name,
    logoUrl: restaurant.logoUrl || '',
    brandColor: restaurant.brandColor,
    accentColor: restaurant.accentColor,
    category: restaurant.category,
    address: restaurant.address,
    businessHours: restaurant.businessHours,
    currency: restaurant.currency,
    taxRate: restaurant.taxRate,
    googleReviewUrl: '',
    upiId: '',
    upiName: restaurant.upiName,
    menuVisible: true,
    accessEnabled,
    subscriptionStatus,
    updatedAt: now.toISOString(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', restaurantId), restaurant);
    batch.set(doc(db, 'restaurant_public', restaurantId), pub);

    if (!input.isAdminCreated) {
      batch.set(
        doc(db, 'users', input.ownerUid),
        {
          uid: input.ownerUid,
          email: restaurant.ownerEmail,
          displayName: restaurant.ownerName,
          restaurantId,
          role: 'owner',
          updatedAt: now.toISOString(),
        },
        { merge: true }
      );
    }

    await batch.commit();
    return restaurant;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}`);
  }
}

export async function toggleRestaurantGlobalAccess(
  restaurant: Restaurant,
  enabled: boolean,
  reason = ''
): Promise<void> {
  const now = new Date().toISOString();
  const isExpired = restaurant.subscriptionExpiry && daysUntil(restaurant.subscriptionExpiry) < 0;
  const nextStatus = enabled ? (isExpired ? 'expired' : 'active') : 'suspended';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', restaurant.restaurantId), {
      accessEnabled: enabled,
      subscriptionStatus: nextStatus,
      suspendedReason: enabled ? '' : reason.slice(0, 300),
      updatedAt: now,
    });
    batch.set(
      doc(db, 'restaurant_public', restaurant.restaurantId),
      {
        restaurantId: restaurant.restaurantId,
        name: restaurant.name,
        accessEnabled: enabled,
        subscriptionStatus: nextStatus,
        updatedAt: now,
      },
      { merge: true }
    );
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.restaurantId}`);
  }
}

export async function seedStarterRestaurantMenuAndTables(restaurantId: string): Promise<void> {
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);

    const categories: Array<{ id: string; name: string; description: string; sortOrder: number }> = [
      { id: 'cat_starters', name: 'Starters', description: 'Crisp small plates & wood-fired appetizers', sortOrder: 1 },
      { id: 'cat_mains', name: 'Main Course', description: 'Signature chef curries, biryanis & sourdough pizzas', sortOrder: 2 },
      { id: 'cat_beverages', name: 'Beverages', description: 'House-crafted coolers, coffees & sodas', sortOrder: 3 },
      { id: 'cat_desserts', name: 'Desserts', description: 'Warm artisan sweets to finish your meal', sortOrder: 4 },
    ];

    categories.forEach((cat) => {
      batch.set(doc(db, 'restaurants', restaurantId, 'categories', cat.id), {
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
        active: true,
        updatedAt: now,
      });
    });

    const items: Array<Omit<MenuItem, 'id' | 'updatedAt'>> = [
      {
        categoryId: 'cat_mains',
        name: 'Classic Butter Chicken Masala',
        description: 'Char-grilled chicken simmered in silky tomato-butter gravy served with garlic naan.',
        price: 420,
        imageUrl: '/src/assets/images/dish_butter_chicken_1798354106150.jpg',
        vegType: 'non-veg',
        available: true,
        soldOut: false,
        popular: true,
        prepTimeMin: 18,
        variants: [
          { name: 'Regular', priceDelta: 0 },
          { name: 'Large Shareable', priceDelta: 180 },
        ],
        addons: [
          { name: 'Extra Garlic Naan', price: 65 },
          { name: 'Mint Chutney', price: 25 },
        ],
      },
      {
        categoryId: 'cat_mains',
        name: 'Wood-Fired Margherita Sourdough',
        description: '48-hour fermented dough with San Marzano tomatoes, fior di latte mozzarella, and basil.',
        price: 480,
        imageUrl: '/src/assets/images/dish_woodfire_pizza_1798354106647.jpg',
        vegType: 'veg',
        available: true,
        soldOut: false,
        popular: true,
        prepTimeMin: 14,
        variants: [
          { name: '10 inch', priceDelta: 0 },
          { name: '12 inch', priceDelta: 150 },
        ],
        addons: [
          { name: 'Extra Buffalo Mozzarella', price: 90 },
          { name: 'Chilli Honey Drizzle', price: 40 },
        ],
      },
      {
        categoryId: 'cat_mains',
        name: 'Saffron Hyderabadi Dum Biryani',
        description: 'Aged basmati layered with caramelized shallots, mint, whole spices, and cooling raita.',
        price: 390,
        imageUrl: '/src/assets/images/dish_signature_biryani_1798354106727.jpg',
        vegType: 'non-veg',
        available: true,
        soldOut: false,
        popular: true,
        prepTimeMin: 20,
        variants: [
          { name: 'Single Bowl', priceDelta: 0 },
          { name: 'Handi for Two', priceDelta: 290 },
        ],
        addons: [
          { name: 'Extra Boondi Raita', price: 45 },
          { name: 'Mirchi ka Salan', price: 55 },
        ],
      },
      {
        categoryId: 'cat_starters',
        name: 'Truffle Garlic Breadsticks',
        description: 'Stone-baked rosemary flatbread brushed with roasted garlic herb butter.',
        price: 220,
        vegType: 'veg',
        available: true,
        soldOut: false,
        popular: false,
        prepTimeMin: 10,
      },
      {
        categoryId: 'cat_beverages',
        name: 'Smoked Citrus Cooler',
        description: 'Fresh pressed lime, blood orange reduction, mint sprig, and sparkling tonic.',
        price: 160,
        vegType: 'vegan',
        available: true,
        soldOut: false,
        popular: true,
        prepTimeMin: 5,
      },
      {
        categoryId: 'cat_desserts',
        name: 'Dark Chocolate Espresso Tart',
        description: 'Bittersweet ganache tart topped with flaky sea salt and vanilla mascarpone.',
        price: 240,
        vegType: 'egg',
        available: true,
        soldOut: false,
        popular: false,
        prepTimeMin: 6,
      },
    ];

    items.forEach((item, idx) => {
      batch.set(doc(db, 'restaurants', restaurantId, 'menu_items', `item_seed_${idx + 1}`), {
        ...item,
        updatedAt: now,
      });
    });

    for (let i = 1; i <= 4; i++) {
      const tableNum = String(i).padStart(2, '0');
      const tableId = `tbl_${tableNum}`;
      const qrToken = generateId('qr');
      batch.set(doc(db, 'restaurants', restaurantId, 'tables', tableId), {
        tableNumber: tableNum,
        label: `Table ${tableNum}`,
        capacity: i <= 2 ? 2 : 4,
        status: 'available',
        qrToken,
        updatedAt: now,
      });
      batch.set(doc(db, 'restaurants', restaurantId, 'qr_tokens', qrToken), {
        restaurantId,
        tableId,
        tableNumber: tableNum,
        label: `Table ${tableNum}`,
        active: true,
        createdAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurants/${restaurantId}/menu_items`);
  }
}

export async function createTableWithToken(
  restaurantId: string,
  tableNumber: string,
  label: string,
  capacity: number
): Promise<RestaurantTable> {
  const tableId = generateId('tbl');
  const qrToken = generateId('qr');
  const now = new Date().toISOString();
  const cleanNum = tableNumber.trim().slice(0, 16);
  const cleanLabel = label.trim().slice(0, 60) || `Table ${cleanNum}`;

  const tableDoc: Omit<RestaurantTable, 'id'> = {
    tableNumber: cleanNum,
    label: cleanLabel,
    capacity: Math.max(1, Math.min(100, Number(capacity) || 4)),
    status: 'available',
    qrToken,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', restaurantId, 'tables', tableId), tableDoc);
    batch.set(doc(db, 'restaurants', restaurantId, 'qr_tokens', qrToken), {
      restaurantId,
      tableId,
      tableNumber: cleanNum,
      label: cleanLabel,
      active: true,
      createdAt: now,
    });
    await batch.commit();
    return { id: tableId, ...tableDoc };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}/tables/${tableId}`);
  }
}

export async function deleteTableAndToken(restaurantId: string, table: RestaurantTable): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'restaurants', restaurantId, 'tables', table.id));
    if (table.qrToken) {
      batch.delete(doc(db, 'restaurants', restaurantId, 'qr_tokens', table.qrToken));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `restaurants/${restaurantId}/tables/${table.id}`);
  }
}

export async function addStaffMember(
  restaurantId: string,
  input: { name: string; email: string; phone?: string; role: StaffRole; assignedTableIds?: string[] }
): Promise<StaffMember> {
  const staffId = generateId('stf');
  const now = new Date().toISOString();
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 160);
  const key = emailToKey(cleanEmail);

  const staffDoc = {
    name: input.name.trim().slice(0, 120),
    email: cleanEmail,
    phone: (input.phone || '').trim().slice(0, 32),
    role: input.role,
    active: true,
    assignedTableIds: (input.assignedTableIds || []).slice(0, 50),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', restaurantId, 'staff', staffId), staffDoc);
    batch.set(doc(db, 'staff_directory', key), {
      email: cleanEmail,
      restaurantId,
      staffDocId: staffId,
      role: input.role,
      active: true,
      updatedAt: now,
    });
    await batch.commit();
    return { id: staffId, ...staffDoc };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}/staff/${staffId}`);
  }
}

export async function updateStaffStatus(
  restaurantId: string,
  staff: StaffMember,
  active: boolean
): Promise<void> {
  const now = new Date().toISOString();
  const key = emailToKey(staff.email);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'restaurants', restaurantId, 'staff', staff.id), { active, updatedAt: now });
    batch.set(
      doc(db, 'staff_directory', key),
      { email: staff.email, restaurantId, staffDocId: staff.id, role: staff.role, active, updatedAt: now },
      { merge: true }
    );
    if (staff.linkedUid) {
      batch.update(doc(db, 'restaurants', restaurantId, 'staff', staff.linkedUid), { active, updatedAt: now });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurantId}/staff/${staff.id}`);
  }
}

export async function removeStaffMember(restaurantId: string, staff: StaffMember): Promise<void> {
  const key = emailToKey(staff.email);
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'restaurants', restaurantId, 'staff', staff.id));
    batch.delete(doc(db, 'staff_directory', key));
    if (staff.linkedUid) {
      batch.delete(doc(db, 'restaurants', restaurantId, 'staff', staff.linkedUid));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `restaurants/${restaurantId}/staff/${staff.id}`);
  }
}

export async function placeOrder(input: {
  restaurantId: string;
  tableId?: string;
  tableNumber?: string;
  qrToken?: string;
  orderType: OrderType;
  items: OrderItemLine[];
  taxRate: number;
  discountAmount?: number;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  createdByRole: string;
}): Promise<{ order: Order; trackingId: string }> {
  const orderId = generateId('ord');
  const trackingId = generateId('trk');
  const orderNumber = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();

  const subtotal = input.items.reduce((sum, line) => sum + line.lineTotal, 0);
  const discount = Math.max(0, Math.min(subtotal, input.discountAmount || 0));
  const taxable = Math.max(0, subtotal - discount);
  const taxAmount = Number(((taxable * input.taxRate) / 100).toFixed(2));
  const grandTotal = Number((taxable + taxAmount).toFixed(2));

  const orderData: Omit<Order, 'id'> = {
    orderNumber,
    tableId: input.tableId || '',
    tableNumber: input.tableNumber || '',
    qrToken: input.qrToken || '',
    trackingId,
    orderType: input.orderType,
    status: 'new',
    items: input.items.slice(0, 50),
    subtotal: Number(subtotal.toFixed(2)),
    taxAmount,
    discountAmount: Number(discount.toFixed(2)),
    grandTotal,
    customerName: (input.customerName || '').trim().slice(0, 120),
    customerPhone: (input.customerPhone || '').trim().slice(0, 32),
    notes: (input.notes || '').trim().slice(0, 400),
    createdByRole: input.createdByRole.slice(0, 32),
    statusHistory: [{ status: 'new', timestamp: now, actor: input.createdByRole }],
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', input.restaurantId, 'orders', orderId), orderData);
    batch.set(doc(db, 'restaurants', input.restaurantId, 'order_status', trackingId), {
      orderId,
      orderNumber,
      tableNumber: input.tableNumber || '',
      status: 'new',
      grandTotal,
      itemCount: input.items.reduce((acc, i) => acc + i.quantity, 0),
      updatedAt: now,
    });
    batch.set(doc(db, 'restaurants', input.restaurantId, 'notifications', generateId('ntf')), {
      type: 'order',
      title: `New Order ${orderNumber}`,
      message: input.tableNumber
        ? `Table ${input.tableNumber} placed an order of ${input.items.length} item(s).`
        : `${input.orderType.replace('_', ' ')} order placed (${input.items.length} item(s)).`,
      targetRole: 'kitchen',
      read: false,
      createdAt: now,
    });

    if (input.tableId && input.createdByRole !== 'customer') {
      batch.update(doc(db, 'restaurants', input.restaurantId, 'tables', input.tableId), {
        status: 'occupied',
        activeOrderId: orderId,
        updatedAt: now,
      });
    }

    await batch.commit();
    return { order: { id: orderId, ...orderData }, trackingId };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${input.restaurantId}/orders/${orderId}`);
  }
}

export async function updateOrderStatus(
  restaurantId: string,
  order: Order,
  nextStatus: OrderStatus,
  actorLabel: string,
  cancelledReason?: string
): Promise<void> {
  const now = new Date().toISOString();
  const nextHistory = [
    ...(order.statusHistory || []).slice(-28),
    { status: nextStatus, timestamp: now, actor: actorLabel },
  ];

  try {
    const batch = writeBatch(db);
    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      statusHistory: nextHistory,
      updatedAt: now,
    };
    if (cancelledReason) {
      updatePayload.cancelledReason = cancelledReason.slice(0, 240);
    }
    batch.update(doc(db, 'restaurants', restaurantId, 'orders', order.id), updatePayload);

    if (order.trackingId) {
      batch.set(
        doc(db, 'restaurants', restaurantId, 'order_status', order.trackingId),
        {
          orderId: order.id,
          orderNumber: order.orderNumber,
          tableNumber: order.tableNumber || '',
          status: nextStatus,
          grandTotal: order.grandTotal,
          itemCount: order.items.reduce((acc, i) => acc + i.quantity, 0),
          updatedAt: now,
        },
        { merge: true }
      );
    }

    if (nextStatus === 'ready') {
      batch.set(doc(db, 'restaurants', restaurantId, 'notifications', generateId('ntf')), {
        type: 'kitchen',
        title: `Order Ready: ${order.orderNumber}`,
        message: order.tableNumber ? `Table ${order.tableNumber} order is ready to serve.` : `Order ${order.orderNumber} is ready.`,
        targetRole: 'waiter',
        read: false,
        createdAt: now,
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurantId}/orders/${order.id}`);
  }
}

export async function createWaiterCall(input: {
  restaurantId: string;
  tableId: string;
  tableNumber: string;
  qrToken?: string;
  callType: WaiterCallType;
  note?: string;
}): Promise<string> {
  const callId = generateId('call');
  const now = new Date().toISOString();
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', input.restaurantId, 'waiter_calls', callId), {
      tableId: input.tableId,
      tableNumber: input.tableNumber,
      qrToken: input.qrToken || '',
      callType: input.callType,
      status: 'pending',
      note: (input.note || '').slice(0, 200),
      createdAt: now,
    });
    batch.set(doc(db, 'restaurants', input.restaurantId, 'notifications', generateId('ntf')), {
      type: 'waiter_call',
      title: `Table ${input.tableNumber} — ${input.callType === 'bill' ? 'Bill Request' : 'Waiter Call'}`,
      message: `Table ${input.tableNumber} requested ${input.callType}.`,
      targetRole: 'waiter',
      read: false,
      createdAt: now,
    });
    await batch.commit();
    return callId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${input.restaurantId}/waiter_calls/${callId}`);
  }
}

export async function createBillRecord(
  restaurantId: string,
  input: {
    orderId?: string;
    tableId?: string;
    tableNumber?: string;
    customerName?: string;
    customerPhone?: string;
    items: OrderItemLine[];
    taxRate: number;
    discountAmount: number;
    splitCount: number;
    paymentMode: PaymentMode;
    paymentStatus: PaymentStatus;
    paidAmount: number;
    upiRef?: string;
    notes?: string;
  }
): Promise<Bill> {
  const billId = generateId('bill');
  const billNumber = `INV-${Math.floor(10000 + Math.random() * 90000)}`;
  const now = new Date().toISOString();

  const subtotal = input.items.reduce((sum, l) => sum + l.lineTotal, 0);
  const discountAmount = Math.max(0, Math.min(subtotal, input.discountAmount || 0));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxable * input.taxRate) / 100).toFixed(2));
  const grandTotal = Number((taxable + taxAmount).toFixed(2));

  const billData: Omit<Bill, 'id'> = {
    billNumber,
    orderId: input.orderId || '',
    tableId: input.tableId || '',
    tableNumber: input.tableNumber || '',
    customerName: (input.customerName || 'Walk-in Guest').trim().slice(0, 120),
    customerPhone: (input.customerPhone || '').trim().slice(0, 32),
    items: input.items.slice(0, 60),
    subtotal: Number(subtotal.toFixed(2)),
    discountAmount: Number(discountAmount.toFixed(2)),
    taxRate: input.taxRate,
    taxAmount,
    grandTotal,
    splitCount: Math.max(1, Math.min(20, input.splitCount || 1)),
    paymentMode: input.paymentMode,
    paymentStatus: input.paymentStatus,
    paidAmount: Number(Math.max(0, input.paidAmount).toFixed(2)),
    upiRef: (input.upiRef || '').trim().slice(0, 120),
    notes: (input.notes || '').trim().slice(0, 240),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'restaurants', restaurantId, 'bills', billId), billData);

    if (input.orderId) {
      batch.update(doc(db, 'restaurants', restaurantId, 'orders', input.orderId), {
        status: input.paymentStatus === 'paid' ? 'completed' : 'served',
        updatedAt: now,
      });
    }

    if (input.tableId && input.paymentStatus === 'paid') {
      batch.update(doc(db, 'restaurants', restaurantId, 'tables', input.tableId), {
        status: 'available',
        activeOrderId: '',
        updatedAt: now,
      });
    }

    if (input.customerName && input.customerName.trim() !== '' && input.customerName !== 'Walk-in Guest') {
      const custKey = generateId('cust');
      batch.set(doc(db, 'restaurants', restaurantId, 'customers', custKey), {
        name: input.customerName.trim().slice(0, 120),
        phone: (input.customerPhone || '').trim().slice(0, 32),
        totalOrders: 1,
        totalSpent: grandTotal,
        lastVisitAt: now,
      });
    }

    batch.set(doc(db, 'restaurants', restaurantId, 'notifications', generateId('ntf')), {
      type: 'payment',
      title: `Bill ${billNumber} (${input.paymentStatus.replace('_', ' ')})`,
      message: `${billData.paymentMode.toUpperCase()} — ${grandTotal.toFixed(2)}`,
      targetRole: 'owner',
      read: false,
      createdAt: now,
    });

    await batch.commit();
    return { id: billId, ...billData };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `restaurants/${restaurantId}/bills/${billId}`);
  }
}

export async function addAuditLog(restaurantId: string, action: string, details: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  try {
    await setDoc(doc(db, 'restaurants', restaurantId, 'audit_logs', generateId('aud')), {
      actorUid: user.uid,
      actorEmail: user.email || '',
      action: action.slice(0, 120),
      details: details.slice(0, 400),
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.warn('Audit log write skipped:', error);
  }
}

export async function recordSubscriptionPayment(
  payment: Omit<SubscriptionPayment, 'id' | 'createdAt'>,
  extendRestaurant?: { restaurant: Restaurant; newPlanId: string; newPlanName: string; durationDays: number }
): Promise<void> {
  const now = new Date();
  const paymentId = generateId('spay');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'subscription_payments', paymentId), {
      ...payment,
      createdAt: now.toISOString(),
    });

    if (extendRestaurant && payment.status === 'paid') {
      const currentExpiry = extendRestaurant.restaurant.subscriptionExpiry
        ? new Date(extendRestaurant.restaurant.subscriptionExpiry).getTime()
        : 0;
      const base = Math.max(now.getTime(), currentExpiry);
      const nextExpiry = new Date(base + extendRestaurant.durationDays * 86400000).toISOString();

      batch.update(doc(db, 'restaurants', extendRestaurant.restaurant.restaurantId), {
        subscriptionPlanId: extendRestaurant.newPlanId,
        subscriptionPlanName: extendRestaurant.newPlanName,
        subscriptionStatus: 'active',
        accessEnabled: true,
        subscriptionExpiry: nextExpiry,
        suspendedReason: '',
        updatedAt: now.toISOString(),
      });
      batch.set(
        doc(db, 'restaurant_public', extendRestaurant.restaurant.restaurantId),
        {
          restaurantId: extendRestaurant.restaurant.restaurantId,
          name: extendRestaurant.restaurant.name,
          accessEnabled: true,
          subscriptionStatus: 'active',
          updatedAt: now.toISOString(),
        },
        { merge: true }
      );
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `subscription_payments/${paymentId}`);
  }
}

export function exportRowsToCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function saveCategory(restaurantId: string, cat: Partial<MenuCategory> & { name: string; sortOrder: number; active: boolean }): Promise<void> {
  const id = cat.id || generateId('cat');
  try {
    await setDoc(doc(db, 'restaurants', restaurantId, 'categories', id), {
      name: cat.name.trim().slice(0, 80),
      description: (cat.description || '').trim().slice(0, 200),
      sortOrder: Math.max(0, Number(cat.sortOrder) || 0),
      active: cat.active,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurants/${restaurantId}/categories/${id}`);
  }
}

export async function deleteCategory(restaurantId: string, catId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'restaurants', restaurantId, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `restaurants/${restaurantId}/categories/${catId}`);
  }
}

export async function saveMenuItem(restaurantId: string, item: Omit<MenuItem, 'id'> & { id?: string }): Promise<void> {
  const id = item.id || generateId('item');
  try {
    await setDoc(doc(db, 'restaurants', restaurantId, 'menu_items', id), {
      categoryId: item.categoryId,
      name: item.name.trim().slice(0, 120),
      description: (item.description || '').trim().slice(0, 500),
      price: Math.max(0, Number(item.price) || 0),
      imageUrl: (item.imageUrl || '').trim().slice(0, 600),
      vegType: item.vegType,
      available: item.available,
      soldOut: item.soldOut,
      popular: item.popular,
      prepTimeMin: Math.max(0, Number(item.prepTimeMin) || 15),
      variants: (item.variants || []).slice(0, 20),
      addons: (item.addons || []).slice(0, 20),
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurants/${restaurantId}/menu_items/${id}`);
  }
}

export async function deleteMenuItem(restaurantId: string, itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'restaurants', restaurantId, 'menu_items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `restaurants/${restaurantId}/menu_items/${itemId}`);
  }
}

export async function fetchActivePlans(): Promise<SubscriptionPlan[]> {
  try {
    const q = query(collection(db, 'subscription_plans'), where('active', '==', true), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SubscriptionPlan, 'id'>) })).sort((a, b) => a.durationDays - b.durationDays);
  } catch {
    return STARTER_PLANS.map((p) => ({ id: `plan_${p.code}`, ...p }));
  }
}

export async function updateRestaurantSettings(restaurantId: string, patch: Partial<Restaurant>): Promise<void> {
  try {
    await updateDoc(doc(db, 'restaurants', restaurantId), {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurantId}`);
  }
}

export async function updateCustomerFeedback(restaurantId: string, customer: Partial<Customer> & { name: string }): Promise<void> {
  const id = customer.id || generateId('cust');
  try {
    await setDoc(doc(db, 'restaurants', restaurantId, 'customers', id), {
      name: customer.name.slice(0, 120),
      phone: (customer.phone || '').slice(0, 32),
      email: (customer.email || '').slice(0, 160),
      totalOrders: customer.totalOrders || 1,
      totalSpent: customer.totalSpent || 0,
      feedback: (customer.feedback || '').slice(0, 400),
      lastVisitAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `restaurants/${restaurantId}/customers/${id}`);
  }
}
