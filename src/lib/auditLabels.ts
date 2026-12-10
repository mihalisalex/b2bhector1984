/** Greek names for the action codes `logAudit` stores. */
const AUDIT_ACTION_EL: Record<string, string> = {
  "account.country_updated": "Άλλαξε χώρα πελάτη",
  "account.credit_limit_updated": "Άλλαξε πιστωτικό όριο",
  "account.credit_terms_updated": "Άλλαξαν όροι πληρωμής",
  "account.min_order_pairs_updated": "Άλλαξε ελάχιστη παραγγελία",
  "account.notes_updated": "Άλλαξαν σημειώσεις πελάτη",
  "account.phone_updated": "Άλλαξε τηλέφωνο πελάτη",
  "account.price_multiplier_updated": "Άλλαξε συντελεστής τιμής",
  "account.rep_updated": "Άλλαξε εκπρόσωπος",
  "application.activation_email_resent": "Ξαναστάλθηκε email ενεργοποίησης",
  "application.approved": "Εγκρίθηκε αίτηση",
  "application.declined": "Απορρίφθηκε αίτηση",
  "application.invited": "Πρόσκληση καταστήματος",
  "buyers.campaign_sent": "Στάλθηκε email σε πελάτες",
  "order.details_updated": "Άλλαξαν στοιχεία παραγγελίας",
  "order.line_deleted": "Αφαιρέθηκε προϊόν από παραγγελία",
  "order.line_qty_updated": "Άλλαξε ποσότητα παραγγελίας",
  "order.status_changed": "Άλλαξε κατάσταση παραγγελίας",
  "permissions.role_assigned": "Άλλαξε ρόλος",
  "permissions.updated": "Άλλαξαν δικαιώματα",
  "product.created": "Νέο προϊόν",
  "product.deleted": "Διαγράφηκε προϊόν",
  "product.images_added": "Προστέθηκαν φωτογραφίες",
  "product.price_changed": "Άλλαξε τιμή",
  "product.seo_changed": "Άλλαξε SEO προϊόντος",
  "product.slug_changed": "Άλλαξε διεύθυνση προϊόντος",
  "product.updated": "Άλλαξε προϊόν",
  "quote.ordered": "Προτιμολόγιο έγινε παραγγελία",
  "quote.declined": "Προτιμολόγιο δεν προχώρησε",
  "quote.reopened": "Άνοιξε ξανά προτιμολόγιο",
  "sales_rep.created": "Νέος εκπρόσωπος",
  "sales_rep.deleted": "Διαγράφηκε εκπρόσωπος",
  "sales_rep.updated": "Άλλαξε εκπρόσωπος",
};

export function auditActionName(action: string): string {
  return AUDIT_ACTION_EL[action] ?? (action.startsWith("seo.") ? "Άλλαξε SEO" : action);
}
