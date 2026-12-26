export type Customer = {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  addressLine: string;
  city: string;
  notes: string;
  createdAt: string;
};

export type CustomerCounts = {
  wishlist: number;
  prescriptions: number;
  orders: number;
  appointments: number;
};

export type WishlistItem = {
  productId: string;
  slug: string;
  name: string;
  brand: string;
  category: string;
  frameShape: string;
  color: string;
  price?: number;
  inStock: boolean;
  stockQuantity?: number | null;
  image: string;
  savedAt: string;
};

export type Prescription = {
  id: string;
  label: string;
  odSph: string;
  odCyl: string;
  odAxis: string;
  odAdd: string;
  osSph: string;
  osCyl: string;
  osAxis: string;
  osAdd: string;
  pd: string;
  notes: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CartItem = {
  key: string; // productId + "::" + lensPackage
  productId: string;
  productSlug: string;
  productName: string;
  productBrand: string;
  productImage: string;
  lensPackage: string;
  framePricePkr: number;
  lensPricePkr: number;
  quantity: number;
};

export type OrderItem = {
  id: string;
  productId?: string;
  productSlug: string;
  productName: string;
  productBrand: string;
  productImage: string;
  lensPackage: string;
  framePricePkr: number;
  lensPricePkr: number;
  unitPricePkr: number;
  quantity: number;
};

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "in_lab"
  | "ready"
  | "delivered"
  | "cancelled";

export type PaymentMethod =
  | "cod"
  | "bank_transfer"
  | "pay_at_shop"
  | "whatsapp_confirm";

export type PaymentStatus =
  | "cod"
  | "pending"
  | "receipt_uploaded"
  | "verified";

export type Order = {
  id: string;
  orderNumber: string;
  customerId?: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  shippingAddress: string;
  shippingCity: string;
  prescriptionId?: string;
  prescriptionSnapshot?: Partial<Prescription>;
  rxImageUrl?: string;
  paymentReceiptUrl?: string;
  hasRxImage?: boolean;
  hasPaymentReceipt?: boolean;
  notes: string;
  adminNotes: string;
  subtotalPkr: number;
  totalPkr: number;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
};

export type TrackedOrder = {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  customerName: string;
  shippingCity: string;
  hasRxImage: boolean;
  hasPaymentReceipt: boolean;
  hasPrescription: boolean;
  adminNotes: string;
  subtotalPkr: number;
  totalPkr: number;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
};

export type AppointmentServiceType =
  | "eye_test"
  | "frame_fitting"
  | "lens_consultation"
  | "frame_adjustment";

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

export type Appointment = {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  serviceType: AppointmentServiceType;
  preferredDate: string;
  preferredSlot: string;
  notes: string;
  status: AppointmentStatus;
  adminNotes: string;
  createdAt: string;
  updatedAt: string;
};

export type AdminCustomerSummary = {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  city: string;
  createdAt: string;
  orderCount: number;
  appointmentCount: number;
  wishlistCount: number;
};

export const CUSTOMER_TOKEN_STORAGE_KEY = "mehar_customer_token";

export function customerFetch(
  input: string,
  init?: RequestInit,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (typeof window !== "undefined") {
    const token = window.localStorage.getItem(CUSTOMER_TOKEN_STORAGE_KEY);
    if (token && !headers.has("x-customer-session")) {
      headers.set("x-customer-session", token);
    }
  }
  return fetch(input, {
    ...init,
    credentials: "include",
    headers,
    cache: "no-store",
  });
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; stepIndex: number; badgeClass: string }
> = {
  pending: {
    label: "Pending Review",
    stepIndex: 0,
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-700",
  },
  confirmed: {
    label: "Confirmed",
    stepIndex: 1,
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-700",
  },
  in_lab: {
    label: "In Optical Lab",
    stepIndex: 2,
    badgeClass: "border-indigo-500/40 bg-indigo-500/15 text-indigo-700",
  },
  ready: {
    label: "Ready for Dispatch / Pickup",
    stepIndex: 3,
    badgeClass: "border-teal-500/40 bg-teal-500/15 text-teal-700",
  },
  delivered: {
    label: "Delivered",
    stepIndex: 4,
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700",
  },
  cancelled: {
    label: "Cancelled",
    stepIndex: -1,
    badgeClass: "border-red-500/40 bg-red-500/15 text-red-700",
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: "Cash on Delivery (COD)",
  bank_transfer: "Bank Transfer / Easypaisa / JazzCash",
  pay_at_shop: "Pay at Shop (Pickup)",
  whatsapp_confirm: "Confirm on WhatsApp",
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; badgeClass: string }
> = {
  cod: {
    label: "COD",
    badgeClass: "border-foreground/20 bg-background text-foreground/75",
  },
  pending: {
    label: "Payment Pending",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-700",
  },
  receipt_uploaded: {
    label: "Receipt Uploaded",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-700",
  },
  verified: {
    label: "Payment Verified",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700",
  },
};

export const APPOINTMENT_SERVICES: {
  id: AppointmentServiceType;
  label: string;
  desc: string;
}[] = [
  {
    id: "eye_test",
    label: "Computerized Eye Test & Refraction",
    desc: "Full visual acuity & prescription check at our Karachi optical desk.",
  },
  {
    id: "frame_fitting",
    label: "Personal Frame Styling & Fitting",
    desc: "Try frames with our optician for bridge comfort & temple balance.",
  },
  {
    id: "lens_consultation",
    label: "Progressive / High-Index Lens Consult",
    desc: "Guidance on blue-cut, photochromic, or thin-index prescription lenses.",
  },
  {
    id: "frame_adjustment",
    label: "Frame Alignment & Repair",
    desc: "Nose-pad replacement, ultrasonic clean, or hinge tuning.",
  },
];

export const APPOINTMENT_SLOTS = [
  "11:30 AM – 01:00 PM",
  "01:00 PM – 03:00 PM",
  "03:00 PM – 05:30 PM",
  "05:30 PM – 08:00 PM",
  "08:00 PM – 09:30 PM",
] as const;

export const APPOINTMENT_STATUS_META: Record<
  AppointmentStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: "Requested",
    badgeClass: "border-amber-500/40 bg-amber-500/15 text-amber-700",
  },
  confirmed: {
    label: "Confirmed",
    badgeClass: "border-sky-500/40 bg-sky-500/15 text-sky-700",
  },
  completed: {
    label: "Completed",
    badgeClass: "border-emerald-500/40 bg-emerald-500/15 text-emerald-700",
  },
  cancelled: {
    label: "Cancelled",
    badgeClass: "border-red-500/40 bg-red-500/15 text-red-700",
  },
};
