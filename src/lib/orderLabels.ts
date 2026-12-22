import type { ApplicationStatus, CreditTerms, OrderStatus } from "@/lib/types";

/** The admin's Greek names for an order's steps, in order. */
export const ORDER_STATUS_EL: Record<OrderStatus, string> = {
  submitted: "Νέα",
  confirmed: "Επιβεβαιώθηκε",
  in_production: "Στην παραγωγή",
  shipped: "Στη μεταφορική",
  delivered: "Παραδόθηκε",
  cancelled: "Ακυρώθηκε",
};

export const TERMS_EL: Record<CreditTerms, string> = {
  prepay: "Προπληρωμή (−10%)",
  net30: "30 ημέρες (−5%)",
  net60: "60 ημέρες",
};

export const APPLICATION_STATUS_EL: Record<ApplicationStatus, string> = {
  pending: "Σε αναμονή",
  approved: "Εγκρίθηκε",
  active: "Ενεργή",
  declined: "Απορρίφθηκε",
};
