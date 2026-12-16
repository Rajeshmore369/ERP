-- =====================================================================
-- 0022_accounting.sql
-- Reason:
-- 1. Add optional additive columns needed by Prompt 16 features & business rules:
--    - purchase_request.template_id BIGINT REFERENCES document_template(id)
--      and purchase_request.notes TEXT for "PO Template Parameters and
--      Template Selection in Purchase Request"
--    - purchase_order.workflow_instance_id BIGINT REFERENCES workflow_instance(id)
--      and purchase_order.sent_at TIMESTAMPTZ to track multi-level PO
--      approvals via the shared workflow engine and enforce Business Rule 2
--      ("A PO needs every approval level before it can be sent")
--    - expense.journal_entry_id BIGINT REFERENCES journal_entry(id) to link
--      approved expense provisions to posted ledger entries alongside
--      expense_bill.journal_entry_id for Business Rule 3 ("Expenses and bills
--      post journal entries to the ledger")
-- 2. Register all accounting.* permissions in the permission catalog across
--    all 15 module-owned tables, imports, exports, approvals, and settings.
-- =====================================================================

ALTER TABLE purchase_request
  ADD COLUMN IF NOT EXISTS template_id BIGINT REFERENCES document_template(id),
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE purchase_order
  ADD COLUMN IF NOT EXISTS workflow_instance_id BIGINT REFERENCES workflow_instance(id),
  ADD COLUMN IF NOT EXISTS sent_at TIMESTAMPTZ;

ALTER TABLE expense
  ADD COLUMN IF NOT EXISTS journal_entry_id BIGINT REFERENCES journal_entry(id);

INSERT INTO permission (module, action, code) VALUES
  ('accounting.vendor', 'view', 'accounting.vendor.view'),
  ('accounting.vendor', 'create', 'accounting.vendor.create'),
  ('accounting.vendor', 'update', 'accounting.vendor.update'),
  ('accounting.vendor', 'delete', 'accounting.vendor.delete'),
  ('accounting.vendor', 'export', 'accounting.vendor.export'),
  ('accounting.vendor', 'import', 'accounting.vendor.import'),

  ('accounting.purchase_request', 'view', 'accounting.purchase_request.view'),
  ('accounting.purchase_request', 'create', 'accounting.purchase_request.create'),
  ('accounting.purchase_request', 'update', 'accounting.purchase_request.update'),
  ('accounting.purchase_request', 'delete', 'accounting.purchase_request.delete'),
  ('accounting.purchase_request', 'export', 'accounting.purchase_request.export'),

  ('accounting.purchase_request_line', 'view', 'accounting.purchase_request_line.view'),
  ('accounting.purchase_request_line', 'create', 'accounting.purchase_request_line.create'),
  ('accounting.purchase_request_line', 'update', 'accounting.purchase_request_line.update'),
  ('accounting.purchase_request_line', 'delete', 'accounting.purchase_request_line.delete'),
  ('accounting.purchase_request_line', 'export', 'accounting.purchase_request_line.export'),

  ('accounting.quotation', 'view', 'accounting.quotation.view'),
  ('accounting.quotation', 'create', 'accounting.quotation.create'),
  ('accounting.quotation', 'update', 'accounting.quotation.update'),
  ('accounting.quotation', 'delete', 'accounting.quotation.delete'),
  ('accounting.quotation', 'export', 'accounting.quotation.export'),

  ('accounting.purchase_order', 'view', 'accounting.purchase_order.view'),
  ('accounting.purchase_order', 'create', 'accounting.purchase_order.create'),
  ('accounting.purchase_order', 'update', 'accounting.purchase_order.update'),
  ('accounting.purchase_order', 'delete', 'accounting.purchase_order.delete'),
  ('accounting.purchase_order', 'export', 'accounting.purchase_order.export'),
  ('accounting.purchase_order', 'approve', 'accounting.purchase_order.approve'),

  ('accounting.purchase_order_line', 'view', 'accounting.purchase_order_line.view'),
  ('accounting.purchase_order_line', 'create', 'accounting.purchase_order_line.create'),
  ('accounting.purchase_order_line', 'update', 'accounting.purchase_order_line.update'),
  ('accounting.purchase_order_line', 'delete', 'accounting.purchase_order_line.delete'),
  ('accounting.purchase_order_line', 'export', 'accounting.purchase_order_line.export'),

  ('accounting.expense', 'view', 'accounting.expense.view'),
  ('accounting.expense', 'create', 'accounting.expense.create'),
  ('accounting.expense', 'update', 'accounting.expense.update'),
  ('accounting.expense', 'delete', 'accounting.expense.delete'),
  ('accounting.expense', 'export', 'accounting.expense.export'),
  ('accounting.expense', 'approve', 'accounting.expense.approve'),

  ('accounting.expense_bill', 'view', 'accounting.expense_bill.view'),
  ('accounting.expense_bill', 'create', 'accounting.expense_bill.create'),
  ('accounting.expense_bill', 'update', 'accounting.expense_bill.update'),
  ('accounting.expense_bill', 'delete', 'accounting.expense_bill.delete'),
  ('accounting.expense_bill', 'export', 'accounting.expense_bill.export'),
  ('accounting.expense_bill', 'import', 'accounting.expense_bill.import'),

  ('accounting.cashbook_entry', 'view', 'accounting.cashbook_entry.view'),
  ('accounting.cashbook_entry', 'create', 'accounting.cashbook_entry.create'),
  ('accounting.cashbook_entry', 'update', 'accounting.cashbook_entry.update'),
  ('accounting.cashbook_entry', 'delete', 'accounting.cashbook_entry.delete'),
  ('accounting.cashbook_entry', 'export', 'accounting.cashbook_entry.export'),

  ('accounting.ledger_account', 'view', 'accounting.ledger_account.view'),
  ('accounting.ledger_account', 'create', 'accounting.ledger_account.create'),
  ('accounting.ledger_account', 'update', 'accounting.ledger_account.update'),
  ('accounting.ledger_account', 'delete', 'accounting.ledger_account.delete'),
  ('accounting.ledger_account', 'export', 'accounting.ledger_account.export'),

  ('accounting.journal_entry', 'view', 'accounting.journal_entry.view'),
  ('accounting.journal_entry', 'create', 'accounting.journal_entry.create'),
  ('accounting.journal_entry', 'update', 'accounting.journal_entry.update'),
  ('accounting.journal_entry', 'delete', 'accounting.journal_entry.delete'),
  ('accounting.journal_entry', 'export', 'accounting.journal_entry.export'),

  ('accounting.journal_line', 'view', 'accounting.journal_line.view'),
  ('accounting.journal_line', 'create', 'accounting.journal_line.create'),
  ('accounting.journal_line', 'update', 'accounting.journal_line.update'),
  ('accounting.journal_line', 'delete', 'accounting.journal_line.delete'),
  ('accounting.journal_line', 'export', 'accounting.journal_line.export'),

  ('accounting.vendor_bill', 'view', 'accounting.vendor_bill.view'),
  ('accounting.vendor_bill', 'create', 'accounting.vendor_bill.create'),
  ('accounting.vendor_bill', 'update', 'accounting.vendor_bill.update'),
  ('accounting.vendor_bill', 'delete', 'accounting.vendor_bill.delete'),
  ('accounting.vendor_bill', 'export', 'accounting.vendor_bill.export'),

  ('accounting.vendor_payment', 'view', 'accounting.vendor_payment.view'),
  ('accounting.vendor_payment', 'create', 'accounting.vendor_payment.create'),
  ('accounting.vendor_payment', 'update', 'accounting.vendor_payment.update'),
  ('accounting.vendor_payment', 'delete', 'accounting.vendor_payment.delete'),
  ('accounting.vendor_payment', 'export', 'accounting.vendor_payment.export'),

  ('accounting.bank_account', 'view', 'accounting.bank_account.view'),
  ('accounting.bank_account', 'create', 'accounting.bank_account.create'),
  ('accounting.bank_account', 'update', 'accounting.bank_account.update'),
  ('accounting.bank_account', 'delete', 'accounting.bank_account.delete'),
  ('accounting.bank_account', 'export', 'accounting.bank_account.export'),

  ('accounting.settings', 'configure', 'accounting.settings.configure'),
  ('accounting.settings', 'approve', 'accounting.settings.approve')
ON CONFLICT (module, action) DO NOTHING;
