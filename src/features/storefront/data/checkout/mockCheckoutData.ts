/**
 * Mock data for Storefront Checkout page testing.
 * Simulates data from:
 *   - CRM (saved customer addresses)
 *   - Marketplace & Cart (items and line totals)
 *   - Marketing (promotions / discounts)
 *   - Accounting (VAT rate, order settlement responses)
 *   - Logistics (shipping methods, costs, delivery estimates)
 */

import {
  Address,
  CheckoutCustomer,
  CheckoutCartItem,
  ShippingMethod,
  CheckoutOrderSummary,
  ConfirmedOrder,
  SavedPaymentMethod,
} from "@/features/storefront/types/checkout";

// -----------------------------------------------------------------------------
// 1. Mock Customers & Addresses (CRM & Admin/Identity)
// -----------------------------------------------------------------------------

export const mockDefaultShippingAddress: Address = {
  fullName: "Anna Schmidt",
  street: "Maximilianstraße",
  houseNumber: "14B",
  postcode: "80539",
  city: "Munich",
  country: "Germany",
};

export const mockDefaultBillingAddress: Address = {
  fullName: "Schmidt Consulting GmbH",
  street: "Leopoldstraße",
  houseNumber: "100",
  postcode: "80802",
  city: "Munich",
  country: "Germany",
};

export const mockSavedPaymentMethods: SavedPaymentMethod[] = [
  {
    id: "pm-1",
    brand: "Visa",
    last4: "4242",
    expiry: "12/28",
    cardholderName: "Anna Schmidt",
    isDefault: true,
  },
  {
    id: "pm-2",
    brand: "Mastercard",
    last4: "8888",
    expiry: "09/27",
    cardholderName: "Anna Schmidt",
    isDefault: false,
  },
];

export const mockLoggedInCustomer: CheckoutCustomer = {
  customerId: "C-1",
  email: "anna.schmidt@example.com",
  isAuthenticated: true,
  savedShippingAddress: mockDefaultShippingAddress,
  savedBillingAddress: mockDefaultBillingAddress,
  savedPaymentMethods: mockSavedPaymentMethods,
};

export const mockGuestCustomer: CheckoutCustomer = {
  email: "guest.shopper@example.org",
  isAuthenticated: false,
};

// -----------------------------------------------------------------------------
// 2. Mock Cart Items (Marketplace + Cart API)
// -----------------------------------------------------------------------------

export const mockCheckoutCartItems: CheckoutCartItem[] = [
  {
    itemId: "CI-1",
    productId: "P-1",
    productName: "Cotton T-Shirt",
    sellerName: "Bavaria Textiles",
    thumbnailUrl:
      "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=300&auto=format&fit=crop&q=80",
    variation: "Size: M",
    unitPrice: 19.99,
    quantity: 2,
    lineTotal: 39.98,
  },
  {
    itemId: "CI-2",
    productId: "P-2",
    productName: "Ceramic Coffee Mug",
    sellerName: "Donau Home",
    thumbnailUrl:
      "https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=300&auto=format&fit=crop&q=80",
    variation: null,
    unitPrice: 8.5,
    quantity: 1,
    lineTotal: 8.5,
  },
  {
    itemId: "CI-3",
    productId: "P-3",
    productName: "Canvas Travel Backpack",
    sellerName: "Isar Outdoor",
    thumbnailUrl:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=300&auto=format&fit=crop&q=80",
    variation: "Color: Olive",
    unitPrice: 49.0,
    quantity: 1,
    lineTotal: 49.0,
  },
];

// -----------------------------------------------------------------------------
// 3. Mock Shipping Methods (Logistics Module)
// -----------------------------------------------------------------------------

export const mockShippingMethods: ShippingMethod[] = [
  {
    id: "standard-delivery",
    label: "Standard Parcel Delivery",
    carrier: "DHL",
    code: "STANDARD",
    description: "Delivered in 3–5 business days via DHL GoGreen",
    price: 3.99,
    estimatedDelivery: "3–5 business days",
  },
  {
    id: "express-delivery",
    label: "Express Priority",
    carrier: "UPS",
    code: "EXPRESS",
    description: "Guaranteed next business day delivery with tracking",
    price: 8.99,
    estimatedDelivery: "1–2 business days",
  },
];

// -----------------------------------------------------------------------------
// 4. Mock Order Summary Calculations (Accounting + Marketing)
// -----------------------------------------------------------------------------

const subtotal = 97.48; // 39.98 + 8.50 + 49.00
const discountAmount = 10.0; // Promo WELCOME10
const shippingCost = 3.99; // Standard delivery
const vatRate = 0.19; // 19% standard VAT (Germany)
const taxableBasis = subtotal - discountAmount + shippingCost; // 91.47
const vatAmount = parseFloat(
  (taxableBasis * (vatRate / (1 + vatRate))).toFixed(2),
); // inclusive VAT portion
const totalAmount = parseFloat(taxableBasis.toFixed(2)); // 91.47

export const mockOrderSummary: CheckoutOrderSummary = {
  subtotal,
  discountAmount,
  promoCode: "WELCOME10",
  shippingCost,
  vatRate,
  vatAmount,
  totalAmount,
  currency: "EUR",
};

// -----------------------------------------------------------------------------
// 5. Mock Order Confirmation Response (Accounting / Orders API)
// -----------------------------------------------------------------------------

export const mockConfirmedOrder: ConfirmedOrder = {
  orderId: "O-1042",
  status: "confirmed",
  createdAt: new Date().toISOString(),
  customerId: "C-1",
  guestEmail: null,
  shippingAddress: mockDefaultShippingAddress,
  billingAddress: mockDefaultBillingAddress,
  shippingMethod: "Standard Parcel Delivery",
  cartItems: mockCheckoutCartItems,
  subtotal: mockOrderSummary.subtotal,
  discountAmount: mockOrderSummary.discountAmount,
  totalAmount: mockOrderSummary.totalAmount,
  currency: "EUR",
};

export const mockGuestConfirmedOrder: ConfirmedOrder = {
  orderId: "O-1043",
  status: "confirmed",
  createdAt: new Date().toISOString(),
  customerId: null,
  guestEmail: "guest.shopper@example.org",
  shippingAddress: {
    fullName: "David Weber",
    street: "Kaiserstraße",
    houseNumber: "21",
    postcode: "10115",
    city: "Berlin",
    country: "Germany",
  },
  billingAddress: {
    fullName: "David Weber",
    street: "Kaiserstraße",
    houseNumber: "21",
    postcode: "10115",
    city: "Berlin",
    country: "Germany",
  },
  shippingMethod: "Express Priority",
  cartItems: [mockCheckoutCartItems[0]],
  subtotal: 39.98,
  discountAmount: 0.0,
  totalAmount: 48.97, // 39.98 + 8.99 express shipping
  currency: "EUR",
};

// -----------------------------------------------------------------------------
// 6. Test Helper / Scenarios
// -----------------------------------------------------------------------------

export const checkoutTestScenarios = {
  /**
   * Scenario A: Authenticated user with complete pre-filled profile
   */
  authenticatedUser: {
    customer: mockLoggedInCustomer,
    cartItems: mockCheckoutCartItems,
    defaultShipping: mockShippingMethods[0],
    summary: mockOrderSummary,
  },

  /**
   * Scenario B: Guest user starting fresh
   */
  guestUser: {
    customer: mockGuestCustomer,
    cartItems: [mockCheckoutCartItems[0], mockCheckoutCartItems[1]],
    defaultShipping: mockShippingMethods[1],
    summary: {
      subtotal: 48.48,
      discountAmount: 0,
      shippingCost: 8.99,
      vatRate: 0.19,
      vatAmount: 9.18,
      totalAmount: 57.47,
      currency: "EUR" as const,
    },
  },

  /**
   * Scenario C: Simulates an error/retry response from Accounting
   */
  accountingErrorSimulation: {
    errorStatus: 503,
    errorMessage: "Order service is temporarily unavailable. Please try again.",
  },
};
