export type CountryCode = 'NG' | 'GH' | 'KE' | 'UG' | 'ZA';
export type CurrencyCode = 'NGN' | 'GHS' | 'KES' | 'UGX' | 'ZAR';

export type PlanId = 'free' | 'starter' | 'professional' | 'business' | 'founding';
export type SubscriptionStatus = 'free' | 'active' | 'past_due' | 'cancelled' | 'expired' | 'suspended';

export type TeamRole = 'Owner' | 'Administrator' | 'Manager' | 'Employee';
export type MemberStatus = 'active' | 'invited' | 'inactive';

export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'expired';
export type InvoiceStatus = 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';
export type JobPriority = 'low' | 'medium' | 'high' | 'urgent';
export type JobStatus = 'Pending' | 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
export type PaymentRecordedType = 'manual_recorded' | 'verified_gateway';

export type BookingStatus = 'new' | 'confirmed' | 'converted' | 'cancelled';
export type AffiliateStatus = 'pending' | 'approved' | 'suspended';
export type WithdrawalStatus = 'pending' | 'approved' | 'paid' | 'rejected';

export interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl?: string;
  activeBusinessId?: string;
  referredByCode?: string;
  suspended: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Business {
  id?: string;
  ownerId: string;
  name: string;
  slug: string;
  category: string;
  country: CountryCode;
  currency: CurrencyCode;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  rcNumber?: string;
  workingHours?: string;
  logoUrl?: string;
  bankName?: string;
  accountName?: string;
  accountNumber?: string;
  paymentInstructions?: string;
  planId: PlanId;
  subscriptionStatus: SubscriptionStatus;
  subscriptionExpiresAt?: string;
  graceEndsAt?: string;
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string;
  planDowngradeTo?: PlanId;
  foundingOfferClaimed: boolean;
  bookingEnabled: boolean;
  onboardingCompleted: boolean;
  suspended: boolean;
  quoteSeq: number;
  invoiceSeq: number;
  referredByCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Customer {
  id?: string;
  businessId: string;
  ownerId: string;
  name: string;
  email?: string;
  phone: string;
  address?: string;
  notes?: string;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  createdAt: string;
  updatedAt: string;
}

export interface Quotation {
  id?: string;
  businessId: string;
  ownerId: string;
  quoteNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  expiryDate?: string;
  terms?: string;
  status: QuoteStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Invoice {
  id?: string;
  businessId: string;
  ownerId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  items: LineItem[];
  subtotal: number;
  discount: number;
  taxRate: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  dueDate?: string;
  paymentInstructions?: string;
  status: InvoiceStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Job {
  id?: string;
  businessId: string;
  ownerId: string;
  title: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  assigneeId?: string;
  assigneeName?: string;
  scheduledDate?: string;
  deadline?: string;
  location?: string;
  description?: string;
  priority: JobPriority;
  status: JobStatus;
  notes?: string;
  photoUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerPayment {
  id?: string;
  businessId: string;
  ownerId: string;
  invoiceId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  amount: number;
  currency: CurrencyCode;
  method: string;
  reference?: string;
  recordedType: PaymentRecordedType;
  notes?: string;
  paidAt: string;
  createdAt: string;
}

export interface BusinessMember {
  id?: string;
  businessId: string;
  ownerId: string;
  name: string;
  email: string;
  phone?: string;
  role: TeamRole;
  status: MemberStatus;
  memberUid?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessService {
  id?: string;
  businessId: string;
  ownerId: string;
  name: string;
  description?: string;
  price: number;
  duration?: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PublicServiceItem {
  id: string;
  name: string;
  description: string;
  price: number;
  duration: string;
}

export interface PublicProfile {
  businessId: string;
  ownerId: string;
  slug: string;
  name: string;
  category: string;
  country: CountryCode;
  currency: CurrencyCode;
  city?: string;
  phone?: string;
  workingHours?: string;
  logoUrl?: string;
  bookingEnabled: boolean;
  services: PublicServiceItem[];
  updatedAt: string;
}

export interface BookingRequest {
  id?: string;
  businessId: string;
  ownerId: string;
  businessSlug: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  serviceName: string;
  preferredDate: string;
  description?: string;
  status: BookingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionRecord {
  id?: string;
  businessId: string;
  ownerId: string;
  planId: Exclude<PlanId, 'free'>;
  amountNgn: number;
  amountKobo: number;
  currency: 'NGN';
  reference: string;
  status: 'pending' | 'success' | 'failed' | 'abandoned' | 'refunded';
  verifiedByServer: boolean;
  gateway: 'paystack';
  periodDays: number;
  referredByCode?: string;
  isDirectCustomer?: boolean;
  ownerRevenueNgn?: number;
  affiliateCommissionNgn?: number;
  createdAt: string;
  updatedAt: string;
}

export interface Affiliate {
  id?: string;
  uid: string;
  name: string;
  email: string;
  code: string;
  status: AffiliateStatus;
  commissionRate: number;
  totalReferred: number;
  totalEarnedNgn: number;
  totalPaidNgn: number;
  pendingWithdrawalNgn: number;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Referral {
  id?: string;
  affiliateUid: string;
  affiliateCode: string;
  referredBusinessId: string;
  referredBusinessName: string;
  planId: string;
  grossAmountNgn: number;
  commissionAmountNgn: number;
  status: 'signed_up' | 'converted' | 'paid' | 'ineligible';
  eligibleUntil?: string;
  createdAt: string;
}

export interface WithdrawalRequest {
  id?: string;
  affiliateUid: string;
  affiliateEmail: string;
  amountNgn: number;
  bankName: string;
  accountNumber: string;
  accountName: string;
  status: WithdrawalStatus;
  notes?: string;
  transferReference?: string;
  payoutMethod?: 'paystack_transfer' | 'manual_bank_transfer';
  createdAt: string;
  updatedAt: string;
}

export interface PlatformConfig {
  supportEmail: string;
  supportPhone?: string;
  supportWhatsApp?: string;
  foundingOfferLimit: number;
  foundingOfferClaimed: number;
  updatedAt: string;
}

export interface AuditLog {
  id?: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  targetId: string;
  targetType: string;
  details: string;
  createdAt: string;
}

export type SupportTicketStatus = 'open' | 'in_review' | 'resolved' | 'closed';

export interface SupportTicket {
  id?: string;
  ownerId: string;
  businessId?: string;
  userEmail: string;
  subject: string;
  category: string;
  message: string;
  status: SupportTicketStatus;
  adminReply?: string;
  createdAt: string;
  updatedAt: string;
}

export type RefundRequestStatus = 'pending' | 'approved' | 'rejected' | 'processed';

export interface RefundRequest {
  id?: string;
  ownerId: string;
  businessId: string;
  userEmail: string;
  reference: string;
  amountNgn: number;
  reason: string;
  status: RefundRequestStatus;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export type SystemEventSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface SystemEvent {
  id?: string;
  category: 'auth' | 'database' | 'payment' | 'webhook' | 'subscription' | 'security';
  severity: SystemEventSeverity;
  message: string;
  context?: string;
  actorUid?: string;
  createdAt: string;
}

export interface AffiliateClick {
  id?: string;
  affiliateCode: string;
  landingPath: string;
  createdAt: string;
}

export interface AdminConfig {
  defaultAffiliateCommissionRate: number;
  autoTransfersEnabled: boolean;
  updatedAt: string;
}

