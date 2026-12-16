-- =====================================================================
-- 0021_fees.sql
-- Reason:
-- 1. Add optional additive columns with defaults needed by V2 features:
--    - fee_head.custom_tag TEXT for "Custom Tag Feature for Fee Heads"
--    - fee_structure.meta JSONB DEFAULT '{}' for multi-department/group
--      scope, currency code (default INR), admission year, payment
--      category, and default receipt series configuration
--    - fee_invoice.structure_id BIGINT REFERENCES fee_structure(id) to
--      track assigned structure on invoices for "Remove Assigned Fee
--      Structure" and "Payment Category Change Request -> Migrate
--      Assigned Fee Heads"
--    - general_receipt.is_active BOOLEAN DEFAULT true for "General
--      Receipt – Inactive Receipt Management for Deleted Fee Receipts"
-- 2. Register all fees module permissions in the permission catalog
--    across all module-owned tables, imports, approvals, and settings.
-- All 24 module-owned tables and 9 shared tables already exist in
-- schema_v2.sql with tenant_isolation RLS enabled, and module_catalog
-- already has ('fees', 'Fees and online payment', 'administration',
-- '{}', NULL, false).
-- =====================================================================

ALTER TABLE fee_head ADD COLUMN IF NOT EXISTS custom_tag TEXT;
ALTER TABLE fee_structure ADD COLUMN IF NOT EXISTS meta JSONB NOT NULL DEFAULT '{}';
ALTER TABLE fee_invoice ADD COLUMN IF NOT EXISTS structure_id BIGINT REFERENCES fee_structure(id);
ALTER TABLE general_receipt ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

INSERT INTO permission (module, action, code) VALUES
  ('fees.fee_head', 'view', 'fees.fee_head.view'),
  ('fees.fee_head', 'create', 'fees.fee_head.create'),
  ('fees.fee_head', 'update', 'fees.fee_head.update'),
  ('fees.fee_head', 'delete', 'fees.fee_head.delete'),
  ('fees.fee_head', 'export', 'fees.fee_head.export'),

  ('fees.fee_head_group', 'view', 'fees.fee_head_group.view'),
  ('fees.fee_head_group', 'create', 'fees.fee_head_group.create'),
  ('fees.fee_head_group', 'update', 'fees.fee_head_group.update'),
  ('fees.fee_head_group', 'delete', 'fees.fee_head_group.delete'),
  ('fees.fee_head_group', 'export', 'fees.fee_head_group.export'),

  ('fees.fee_structure', 'view', 'fees.fee_structure.view'),
  ('fees.fee_structure', 'create', 'fees.fee_structure.create'),
  ('fees.fee_structure', 'update', 'fees.fee_structure.update'),
  ('fees.fee_structure', 'delete', 'fees.fee_structure.delete'),
  ('fees.fee_structure', 'export', 'fees.fee_structure.export'),
  ('fees.fee_structure', 'import', 'fees.fee_structure.import'),

  ('fees.fee_structure_item', 'view', 'fees.fee_structure_item.view'),
  ('fees.fee_structure_item', 'create', 'fees.fee_structure_item.create'),
  ('fees.fee_structure_item', 'update', 'fees.fee_structure_item.update'),
  ('fees.fee_structure_item', 'delete', 'fees.fee_structure_item.delete'),
  ('fees.fee_structure_item', 'export', 'fees.fee_structure_item.export'),

  ('fees.fee_invoice', 'view', 'fees.fee_invoice.view'),
  ('fees.fee_invoice', 'create', 'fees.fee_invoice.create'),
  ('fees.fee_invoice', 'update', 'fees.fee_invoice.update'),
  ('fees.fee_invoice', 'delete', 'fees.fee_invoice.delete'),
  ('fees.fee_invoice', 'export', 'fees.fee_invoice.export'),

  ('fees.fee_invoice_line', 'view', 'fees.fee_invoice_line.view'),
  ('fees.fee_invoice_line', 'create', 'fees.fee_invoice_line.create'),
  ('fees.fee_invoice_line', 'update', 'fees.fee_invoice_line.update'),
  ('fees.fee_invoice_line', 'delete', 'fees.fee_invoice_line.delete'),
  ('fees.fee_invoice_line', 'export', 'fees.fee_invoice_line.export'),

  ('fees.payment', 'view', 'fees.payment.view'),
  ('fees.payment', 'create', 'fees.payment.create'),
  ('fees.payment', 'update', 'fees.payment.update'),
  ('fees.payment', 'delete', 'fees.payment.delete'),
  ('fees.payment', 'export', 'fees.payment.export'),
  ('fees.payment', 'import', 'fees.payment.import'),

  ('fees.payment_allocation', 'view', 'fees.payment_allocation.view'),
  ('fees.payment_allocation', 'create', 'fees.payment_allocation.create'),
  ('fees.payment_allocation', 'update', 'fees.payment_allocation.update'),
  ('fees.payment_allocation', 'delete', 'fees.payment_allocation.delete'),
  ('fees.payment_allocation', 'export', 'fees.payment_allocation.export'),

  ('fees.concession', 'view', 'fees.concession.view'),
  ('fees.concession', 'create', 'fees.concession.create'),
  ('fees.concession', 'update', 'fees.concession.update'),
  ('fees.concession', 'delete', 'fees.concession.delete'),
  ('fees.concession', 'export', 'fees.concession.export'),

  ('fees.scholarship_award', 'view', 'fees.scholarship_award.view'),
  ('fees.scholarship_award', 'create', 'fees.scholarship_award.create'),
  ('fees.scholarship_award', 'update', 'fees.scholarship_award.update'),
  ('fees.scholarship_award', 'delete', 'fees.scholarship_award.delete'),
  ('fees.scholarship_award', 'export', 'fees.scholarship_award.export'),

  ('fees.student_installment', 'view', 'fees.student_installment.view'),
  ('fees.student_installment', 'create', 'fees.student_installment.create'),
  ('fees.student_installment', 'update', 'fees.student_installment.update'),
  ('fees.student_installment', 'delete', 'fees.student_installment.delete'),
  ('fees.student_installment', 'export', 'fees.student_installment.export'),

  ('fees.student_wallet_entry', 'view', 'fees.student_wallet_entry.view'),
  ('fees.student_wallet_entry', 'create', 'fees.student_wallet_entry.create'),
  ('fees.student_wallet_entry', 'update', 'fees.student_wallet_entry.update'),
  ('fees.student_wallet_entry', 'delete', 'fees.student_wallet_entry.delete'),
  ('fees.student_wallet_entry', 'export', 'fees.student_wallet_entry.export'),

  ('fees.bank_account', 'view', 'fees.bank_account.view'),
  ('fees.bank_account', 'create', 'fees.bank_account.create'),
  ('fees.bank_account', 'update', 'fees.bank_account.update'),
  ('fees.bank_account', 'delete', 'fees.bank_account.delete'),
  ('fees.bank_account', 'export', 'fees.bank_account.export'),

  ('fees.installment_template', 'view', 'fees.installment_template.view'),
  ('fees.installment_template', 'create', 'fees.installment_template.create'),
  ('fees.installment_template', 'update', 'fees.installment_template.update'),
  ('fees.installment_template', 'delete', 'fees.installment_template.delete'),
  ('fees.installment_template', 'export', 'fees.installment_template.export'),

  ('fees.installment_template_line', 'view', 'fees.installment_template_line.view'),
  ('fees.installment_template_line', 'create', 'fees.installment_template_line.create'),
  ('fees.installment_template_line', 'update', 'fees.installment_template_line.update'),
  ('fees.installment_template_line', 'delete', 'fees.installment_template_line.delete'),
  ('fees.installment_template_line', 'export', 'fees.installment_template_line.export'),

  ('fees.fine_rule', 'view', 'fees.fine_rule.view'),
  ('fees.fine_rule', 'create', 'fees.fine_rule.create'),
  ('fees.fine_rule', 'update', 'fees.fine_rule.update'),
  ('fees.fine_rule', 'delete', 'fees.fine_rule.delete'),
  ('fees.fine_rule', 'export', 'fees.fine_rule.export'),

  ('fees.challan', 'view', 'fees.challan.view'),
  ('fees.challan', 'create', 'fees.challan.create'),
  ('fees.challan', 'update', 'fees.challan.update'),
  ('fees.challan', 'delete', 'fees.challan.delete'),
  ('fees.challan', 'export', 'fees.challan.export'),
  ('fees.challan', 'import', 'fees.challan.import'),

  ('fees.student_fine', 'view', 'fees.student_fine.view'),
  ('fees.student_fine', 'create', 'fees.student_fine.create'),
  ('fees.student_fine', 'update', 'fees.student_fine.update'),
  ('fees.student_fine', 'delete', 'fees.student_fine.delete'),
  ('fees.student_fine', 'export', 'fees.student_fine.export'),

  ('fees.general_receipt', 'view', 'fees.general_receipt.view'),
  ('fees.general_receipt', 'create', 'fees.general_receipt.create'),
  ('fees.general_receipt', 'update', 'fees.general_receipt.update'),
  ('fees.general_receipt', 'delete', 'fees.general_receipt.delete'),
  ('fees.general_receipt', 'export', 'fees.general_receipt.export'),

  ('fees.fee_category_change', 'view', 'fees.fee_category_change.view'),
  ('fees.fee_category_change', 'create', 'fees.fee_category_change.create'),
  ('fees.fee_category_change', 'update', 'fees.fee_category_change.update'),
  ('fees.fee_category_change', 'delete', 'fees.fee_category_change.delete'),
  ('fees.fee_category_change', 'export', 'fees.fee_category_change.export'),
  ('fees.fee_category_change', 'approve', 'fees.fee_category_change.approve'),

  ('fees.optional_fee_offer', 'view', 'fees.optional_fee_offer.view'),
  ('fees.optional_fee_offer', 'create', 'fees.optional_fee_offer.create'),
  ('fees.optional_fee_offer', 'update', 'fees.optional_fee_offer.update'),
  ('fees.optional_fee_offer', 'delete', 'fees.optional_fee_offer.delete'),
  ('fees.optional_fee_offer', 'export', 'fees.optional_fee_offer.export'),

  ('fees.opening_balance', 'view', 'fees.opening_balance.view'),
  ('fees.opening_balance', 'create', 'fees.opening_balance.create'),
  ('fees.opening_balance', 'update', 'fees.opening_balance.update'),
  ('fees.opening_balance', 'delete', 'fees.opening_balance.delete'),
  ('fees.opening_balance', 'export', 'fees.opening_balance.export'),
  ('fees.opening_balance', 'import', 'fees.opening_balance.import'),

  ('fees.payment_request', 'view', 'fees.payment_request.view'),
  ('fees.payment_request', 'create', 'fees.payment_request.create'),
  ('fees.payment_request', 'update', 'fees.payment_request.update'),
  ('fees.payment_request', 'delete', 'fees.payment_request.delete'),
  ('fees.payment_request', 'export', 'fees.payment_request.export'),
  ('fees.payment_request', 'approve', 'fees.payment_request.approve'),

  ('fees.settings', 'configure', 'fees.settings.configure'),
  ('fees.settings', 'approve', 'fees.settings.approve')
ON CONFLICT (module, action) DO UPDATE SET code = EXCLUDED.code;
