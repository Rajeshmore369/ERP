'use client';

import React, { useState } from 'react';
import { Button, Badge } from '@campus-erp/ui';

interface Props {
  activeTab: string;
  dashboard: any;
  settings: any;
  vendorsData: { data: any[]; total: number };
  purchaseRequestsData: { data: any[]; total: number };
  purchaseOrdersData: { data: any[]; total: number };
  apiAction: (url: string, method: string, body?: any, okMsg?: string) => Promise<any>;
  downloadCsv: (url: string, filename: string) => Promise<void>;
  printPdf: (payload: Record<string, any>) => Promise<void>;
  refreshAll: () => Promise<void>;
}

export function VendorsAndProcurementTabs({
  activeTab,
  dashboard,
  settings,
  vendorsData,
  purchaseRequestsData,
  purchaseOrdersData,
  apiAction,
  downloadCsv,
  printPdf,
  refreshAll,
}: Props) {
  // Vendor state
  const [vendorSearch, setVendorSearch] = useState('');
  const [vendorTypeFilter, setVendorTypeFilter] = useState('all');
  const [vendorRoleFilter, setVendorRoleFilter] = useState('all');
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [viewingVendor, setViewingVendor] = useState<any>(null);
  const [editingVendorId, setEditingVendorId] = useState<string | null>(null);

  const [vName, setVName] = useState('');
  const [vEmail, setVEmail] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vGstin, setVGstin] = useState('');
  const [vPan, setVPan] = useState('');
  const [vTypeId, setVTypeId] = useState('');
  const [vIsSupplier, setVIsSupplier] = useState(true);
  const [vIsManufacturer, setVIsManufacturer] = useState(false);

  // Purchase Request & Quotation state
  const [prStatusFilter, setPrStatusFilter] = useState('all');
  const [prDeptFilter, setPrDeptFilter] = useState('all');
  const [prDeptId, setPrDeptId] = useState('');
  const [prTemplateId, setPrTemplateId] = useState('');
  const [prNotes, setPrNotes] = useState('');
  const [prItemName, setPrItemName] = useState('');
  const [prQty, setPrQty] = useState('5');
  const [prUnit, setPrUnit] = useState('nos');

  const [selectedPr, setSelectedPr] = useState<any>(null);
  const [comparisonData, setComparisonData] = useState<any>(null);
  const [shareVendorId, setShareVendorId] = useState('');
  const [quoteVendorId, setQuoteVendorId] = useState('');
  const [quoteUnitPrice, setQuoteUnitPrice] = useState('12500.00');
  const [quoteTaxPct, setQuoteTaxPct] = useState('18.00');
  const [poInstallmentTerms, setPoInstallmentTerms] = useState('50% Advance on Order, 50% on Delivery & Inspection');

  // Purchase Order state
  const [poStatusFilter, setPoStatusFilter] = useState('all');
  const [poSearch, setPoSearch] = useState('');
  const [previewPo, setPreviewPo] = useState<any>(null);
  const [approvalRemark, setApprovalRemark] = useState('');

  // =========================================================================
  // TAB 1: DASHBOARD (Module Overview)
  // =========================================================================
  if (activeTab === 'dashboard') {
    const k = dashboard?.kpis || {};
    return (
      <div className="space-y-6" data-testid="accounting-dashboard-panel">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Registered Vendors</div>
            <div className="text-xl font-bold text-[#22272B] mt-1">
              {k.active_vendors || 0} <span className="text-xs font-normal text-[#5D676E]">active / {k.total_vendors || 0}</span>
            </div>
            <div className="text-xs text-[#5D676E] mt-1">Open PRs: {k.open_purchase_requests || 0}</div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Purchase Orders ({k.total_purchase_orders || 0})</div>
            <div className="text-xl font-bold text-[#1E3A5F] mt-1">₹{k.total_po_value || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">
              Pending Approval: {k.pending_approval_pos || 0} • Approved: {k.approved_pos || 0}
            </div>
          </div>

          <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
            <div className="text-xs text-[#5D676E]">Expenses & Posted Bills</div>
            <div className="text-xl font-bold text-[#B42318] mt-1">₹{k.total_expense_bills || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">
              Estimated: ₹{k.total_estimated_expenses || '0.00'} • Journal Entries: {k.journal_entries_count || 0}
            </div>
          </div>

          <div className="bg-[#FBF1DA] border border-[#E3A21A] rounded-lg p-4">
            <div className="text-xs font-medium text-[#22272B]">Net Cashbook Balance</div>
            <div className="text-xl font-bold text-[#1F7A4D] mt-1">₹{k.net_cash_balance || '0.00'}</div>
            <div className="text-xs text-[#5D676E] mt-1">
              Cash In: ₹{k.cash_in_total || '0.00'} • Cash Out: ₹{k.cash_out_total || '0.00'}
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4">
          <h2 className="text-sm font-semibold text-[#22272B] mb-3">Recent Purchase Orders & Approval Queue</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2.5">PO Number</th>
                  <th className="p-2.5">Vendor</th>
                  <th className="p-2.5">Ordered Date</th>
                  <th className="p-2.5">Order Total</th>
                  <th className="p-2.5">Approval Status</th>
                </tr>
              </thead>
              <tbody>
                {(dashboard?.recentPurchaseOrders || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-[#5D676E]">
                      No purchase orders created yet. Generate a PO from Purchase Requests.
                    </td>
                  </tr>
                ) : (
                  (dashboard?.recentPurchaseOrders || []).map((po: any) => (
                    <tr key={po.id} className="border-t border-[#D5DBD7]">
                      <td className="p-2.5 font-semibold text-[#1E3A5F]">{po.po_no}</td>
                      <td className="p-2.5">{po.vendor_name}</td>
                      <td className="p-2.5">{po.ordered_on_ist || '-'}</td>
                      <td className="p-2.5 font-semibold">₹{po.total}</td>
                      <td className="p-2.5">
                        <Badge variant={po.status === 'approved' ? 'success' : po.status === 'cancelled' ? 'danger' : 'attention'}>
                          {po.status}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 2: VENDOR MANAGEMENT
  // =========================================================================
  if (activeTab === 'vendors') {
    const filteredVendors = (vendorsData.data || [])
      .filter((v) => (vendorTypeFilter === 'all' ? true : String(v.vendor_type_id) === vendorTypeFilter))
      .filter((v) => {
        if (vendorRoleFilter === 'supplier') return v.is_supplier;
        if (vendorRoleFilter === 'manufacturer') return v.is_manufacturer;
        return true;
      })
      .filter((v) => {
        if (!vendorSearch.trim()) return true;
        const q = vendorSearch.toLowerCase();
        return (
          (v.name || '').toLowerCase().includes(q) ||
          (v.email || '').toLowerCase().includes(q) ||
          (v.phone || '').toLowerCase().includes(q) ||
          (v.gstin || '').toLowerCase().includes(q) ||
          (v.pan || '').toLowerCase().includes(q) ||
          (v.vendor_type_label || '').toLowerCase().includes(q)
        );
      });

    return (
      <div className="space-y-6" data-testid="accounting-vendors-panel">
        {/* Add / Edit Vendor Form */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">
              {editingVendorId ? 'Edit Vendor Details' : 'Add Vendor (Unique Email per College)'}
            </h2>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                onClick={() => downloadCsv('/api/v1/accounting/vendors/export?raw=1', 'vendors_bulk_export.csv')}
              >
                Export Vendor Details (In Bulk)
              </Button>
              {selectedVendorIds.length > 0 && (
                <Button
                  variant="quiet"
                  onClick={async () => {
                    await apiAction(
                      '/api/v1/accounting/vendors/bulk-delete',
                      'POST',
                      { ids: selectedVendorIds },
                      `Deleted/deactivated ${selectedVendorIds.length} vendor(s)`
                    );
                    setSelectedVendorIds([]);
                    await refreshAll();
                  }}
                >
                  Delete Selected ({selectedVendorIds.length})
                </Button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <input
              type="text"
              placeholder="Vendor / Company Name *"
              value={vName}
              onChange={(e) => setVName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <input
              type="email"
              placeholder="Unique Vendor Email"
              value={vEmail}
              onChange={(e) => setVEmail(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Contact Phone"
              value={vPhone}
              onChange={(e) => setVPhone(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="GSTIN (e.g. 29AABCA1234D1Z5)"
              value={vGstin}
              onChange={(e) => setVGstin(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="PAN (e.g. AABCA1234D)"
              value={vPan}
              onChange={(e) => setVPan(e.target.value)}
              className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <select
              value={vTypeId}
              onChange={(e) => setVTypeId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Vendor Type (Optional)</option>
              {(settings?.vendorTypes || []).map((vt: any) => (
                <option key={vt.id} value={vt.id}>
                  {vt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-4 text-xs">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={vIsSupplier}
                  onChange={(e) => setVIsSupplier(e.target.checked)}
                />
                Supplier
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={vIsManufacturer}
                  onChange={(e) => setVIsManufacturer(e.target.checked)}
                />
                Manufacturer
              </label>
            </div>
            <div className="flex gap-2">
              {editingVendorId && (
                <Button
                  variant="quiet"
                  onClick={() => {
                    setEditingVendorId(null);
                    setVName('');
                    setVEmail('');
                    setVPhone('');
                    setVGstin('');
                    setVPan('');
                  }}
                >
                  Cancel Edit
                </Button>
              )}
              <Button
                variant="primary"
                onClick={async () => {
                  if (!vName.trim()) return;
                  const payload = {
                    name: vName,
                    email: vEmail || undefined,
                    phone: vPhone || undefined,
                    gstin: vGstin || undefined,
                    pan: vPan || undefined,
                    vendor_type_id: vTypeId || null,
                    is_supplier: vIsSupplier,
                    is_manufacturer: vIsManufacturer,
                  };
                  if (editingVendorId) {
                    await apiAction(`/api/v1/accounting/vendors/${editingVendorId}`, 'PUT', payload, 'Vendor updated');
                  } else {
                    await apiAction('/api/v1/accounting/vendors', 'POST', payload, 'Vendor added');
                  }
                  setEditingVendorId(null);
                  setVName('');
                  setVEmail('');
                  setVPhone('');
                  setVGstin('');
                  setVPan('');
                  await refreshAll();
                }}
              >
                {editingVendorId ? 'Save Vendor Changes' : 'Add Vendor'}
              </Button>
            </div>
          </div>
        </div>

        {/* View Vendor Details Card */}
        {viewingVendor && (
          <div className="bg-[#E6ECF3] border border-[#1E3A5F] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="text-sm font-bold text-[#1E3A5F]">{viewingVendor.name}</div>
              <div className="mt-1 text-[#22272B]">
                Email: {viewingVendor.email || '-'} • Phone: {viewingVendor.phone || '-'} • GSTIN:{' '}
                {viewingVendor.gstin || '-'} • PAN: {viewingVendor.pan || '-'} • Type:{' '}
                {viewingVendor.vendor_type_label || 'General'}
              </div>
            </div>
            <Button variant="quiet" onClick={() => setViewingVendor(null)}>
              Close Details
            </Button>
          </div>
        )}

        {/* Enhanced Vendor Search & Filters Table */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Enhanced Search: Name, Email, Mobile, GSTIN, PAN or Type..."
              value={vendorSearch}
              onChange={(e) => setVendorSearch(e.target.value)}
              className="flex-1 min-w-[240px] border border-[#D5DBD7] rounded px-3 py-1.5 text-xs"
            />
            <select
              value={vendorTypeFilter}
              onChange={(e) => setVendorTypeFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Vendor Types</option>
              {(settings?.vendorTypes || []).map((vt: any) => (
                <option key={vt.id} value={vt.id}>
                  {vt.label}
                </option>
              ))}
            </select>
            <select
              value={vendorRoleFilter}
              onChange={(e) => setVendorRoleFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">Suppliers & Manufacturers</option>
              <option value="supplier">Suppliers Only</option>
              <option value="manufacturer">Manufacturers Only</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2.5">
                    <input
                      type="checkbox"
                      onChange={(e) =>
                        setSelectedVendorIds(e.target.checked ? filteredVendors.map((v) => v.id) : [])
                      }
                    />
                  </th>
                  <th className="p-2.5">Vendor Name</th>
                  <th className="p-2.5">Type</th>
                  <th className="p-2.5">Email & Phone</th>
                  <th className="p-2.5">GSTIN / PAN</th>
                  <th className="p-2.5">Role</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredVendors.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-[#5D676E]">
                      No vendors match the current filters. Add a vendor above.
                    </td>
                  </tr>
                ) : (
                  filteredVendors.map((v) => (
                    <tr key={v.id} className="border-t border-[#D5DBD7]">
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={selectedVendorIds.includes(v.id)}
                          onChange={(e) =>
                            setSelectedVendorIds(
                              e.target.checked
                                ? [...selectedVendorIds, v.id]
                                : selectedVendorIds.filter((id) => id !== v.id)
                            )
                          }
                        />
                      </td>
                      <td className="p-2.5 font-semibold text-[#22272B]">{v.name}</td>
                      <td className="p-2.5">{v.vendor_type_label || 'General'}</td>
                      <td className="p-2.5">
                        <div>{v.email || '-'}</div>
                        <div className="text-[11px] text-[#5D676E]">{v.phone || ''}</div>
                      </td>
                      <td className="p-2.5 font-mono">
                        {v.gstin || '-'} / {v.pan || '-'}
                      </td>
                      <td className="p-2.5">
                        {v.is_supplier && <Badge variant="info">Supplier</Badge>}{' '}
                        {v.is_manufacturer && <Badge variant="attention">Manufacturer</Badge>}
                      </td>
                      <td className="p-2.5">
                        <Badge variant={v.is_active ? 'success' : 'neutral'}>
                          {v.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="p-2.5 flex flex-wrap gap-1">
                        <Button variant="quiet" onClick={() => setViewingVendor(v)}>
                          View
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={() => {
                            setEditingVendorId(v.id);
                            setVName(v.name);
                            setVEmail(v.email || '');
                            setVPhone(v.phone || '');
                            setVGstin(v.gstin || '');
                            setVPan(v.pan || '');
                            setVTypeId(v.vendor_type_id || '');
                            setVIsSupplier(Boolean(v.is_supplier));
                            setVIsManufacturer(Boolean(v.is_manufacturer));
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="quiet"
                          onClick={async () => {
                            await apiAction(`/api/v1/accounting/vendors/${v.id}`, 'DELETE', undefined, 'Vendor removed');
                            await refreshAll();
                          }}
                        >
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 3: PURCHASE REQUEST, QUOTATIONS, COMPARE & GENERATE PO
  // =========================================================================
  if (activeTab === 'purchase_requests') {
    const poTemplates = (settings?.documentTemplates || []).filter((t: any) => t.kind === 'purchase_order');
    const filteredPrs = (purchaseRequestsData.data || [])
      .filter((pr) => (prStatusFilter === 'all' ? true : pr.status === prStatusFilter))
      .filter((pr) => (prDeptFilter === 'all' ? true : String(pr.department_id) === prDeptFilter));

    const openPrDetails = async (prId: string) => {
      const [detailRes, compRes] = await Promise.all([
        fetch(`/api/v1/accounting/purchase-requests/${prId}`, { credentials: 'include' }),
        fetch(`/api/v1/accounting/purchase-requests/${prId}/compare-quotations`, { credentials: 'include' }),
      ]);
      if (detailRes.ok) setSelectedPr(await detailRes.json());
      if (compRes.ok) setComparisonData(await compRes.json());
    };

    return (
      <div className="space-y-6" data-testid="accounting-pr-panel">
        {/* Create Purchase Request with PO Template Selection */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#22272B]">
              Create Purchase Request (with PO Template Selection)
            </h2>
            <Button
              variant="secondary"
              onClick={() => downloadCsv('/api/v1/accounting/purchase-requests/export?raw=1', 'purchase_requests.csv')}
            >
              Export Purchase Requests
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <select
              value={prDeptId}
              onChange={(e) => setPrDeptId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Select Department...</option>
              {(settings?.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Select PO Template in Purchase Request"
              value={prTemplateId || poTemplates[0]?.id || ''}
              onChange={(e) => setPrTemplateId(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="">Default PO Template</option>
              {poTemplates.map((t: any) => (
                <option key={t.id} value={t.id}>
                  PO Template: {t.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Required Item Name *"
              value={prItemName}
              onChange={(e) => setPrItemName(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Quantity"
              value={prQty}
              onChange={(e) => setPrQty(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              placeholder="Notes / Specification"
              value={prNotes}
              onChange={(e) => setPrNotes(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs"
            />
            <Button
              variant="primary"
              onClick={async () => {
                if (!prItemName.trim()) return;
                await apiAction(
                  '/api/v1/accounting/purchase-requests',
                  'POST',
                  {
                    department_id: prDeptId || settings?.departments?.[0]?.id || null,
                    template_id: prTemplateId || poTemplates[0]?.id || null,
                    notes: prNotes || undefined,
                    lines: [{ item_name: prItemName, qty: prQty, unit: prUnit }],
                  },
                  'Purchase request created'
                );
                setPrItemName('');
                setPrNotes('');
                await refreshAll();
              }}
            >
              Create Purchase Request
            </Button>
          </div>
        </div>

        {/* Selected PR Details: Share with Vendor, Add Quotation, Compare Quotation & Generate PO */}
        {selectedPr && (
          <div className="bg-white border-2 border-[#1E3A5F] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#1E3A5F]">
                  Purchase Request #{selectedPr.id} — {selectedPr.department_name || 'Central'} ({selectedPr.status})
                </h3>
                <p className="text-xs text-[#5D676E]">
                  Requested By: {selectedPr.requested_by_name} • Selected PO Template:{' '}
                  {selectedPr.po_template_name || 'Standard Official PO Template'}
                </p>
              </div>
              <Button variant="quiet" onClick={() => setSelectedPr(null)}>
                Close PR Workspace
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Share Requirement with Vendor */}
              <div className="bg-[#F4F6F3] p-3 rounded space-y-2 text-xs">
                <div className="font-semibold text-[#22272B]">1. Share Requirement with Vendor (RFQ)</div>
                <div className="flex gap-2">
                  <select
                    value={shareVendorId || vendorsData.data?.[0]?.id || ''}
                    onChange={(e) => setShareVendorId(e.target.value)}
                    className="flex-1 border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
                  >
                    {vendorsData.data.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.email || 'No email'})
                      </option>
                    ))}
                  </select>
                  <Button
                    variant="secondary"
                    onClick={async () => {
                      const vid = shareVendorId || vendorsData.data?.[0]?.id;
                      if (!vid) return;
                      await apiAction(
                        `/api/v1/accounting/purchase-requests/${selectedPr.id}/share-vendors`,
                        'POST',
                        { vendor_ids: [vid], message_note: 'Please submit competitive academic pricing.' },
                        'Requirement shared with vendor'
                      );
                      await openPrDetails(selectedPr.id);
                      await refreshAll();
                    }}
                  >
                    Share Requirement
                  </Button>
                </div>
              </div>

              {/* Add Vendor Quotation */}
              <div className="bg-[#F4F6F3] p-3 rounded space-y-2 text-xs">
                <div className="font-semibold text-[#22272B]">2. Add Vendor Quotation</div>
                <div className="grid grid-cols-4 gap-2">
                  <select
                    value={quoteVendorId || vendorsData.data?.[0]?.id || ''}
                    onChange={(e) => setQuoteVendorId(e.target.value)}
                    className="col-span-2 border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
                  >
                    {vendorsData.data.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    placeholder="Unit Price"
                    value={quoteUnitPrice}
                    onChange={(e) => setQuoteUnitPrice(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
                  />
                  <input
                    type="text"
                    placeholder="GST %"
                    value={quoteTaxPct}
                    onChange={(e) => setQuoteTaxPct(e.target.value)}
                    className="border border-[#D5DBD7] rounded px-2 py-1.5 bg-white"
                  />
                </div>
                <Button
                  variant="secondary"
                  onClick={async () => {
                    const vid = quoteVendorId || vendorsData.data?.[0]?.id;
                    const firstLine = selectedPr.lines?.[0];
                    if (!vid || !firstLine) return;
                    await apiAction(
                      '/api/v1/accounting/quotations',
                      'POST',
                      {
                        request_id: selectedPr.id,
                        vendor_id: vid,
                        lines: [
                          {
                            item_id: firstLine.item_id,
                            qty: firstLine.qty,
                            unit_price: quoteUnitPrice,
                            tax_pct: quoteTaxPct,
                          },
                        ],
                      },
                      'Quotation added for comparison'
                    );
                    await openPrDetails(selectedPr.id);
                    await refreshAll();
                  }}
                >
                  Add Quotation
                </Button>
              </div>
            </div>

            {/* Compare Quotations & Generate PO */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-semibold text-[#22272B] uppercase">
                  3. Compare Quotations (Ranked L1 Lowest Bidder First) & Generate PO
                </h4>
                <input
                  type="text"
                  value={poInstallmentTerms}
                  onChange={(e) => setPoInstallmentTerms(e.target.value)}
                  placeholder="Instalment Payment Terms..."
                  className="border border-[#D5DBD7] rounded px-2.5 py-1 text-xs w-80"
                />
              </div>

              {(comparisonData?.quotations || []).length === 0 ? (
                <p className="text-xs text-[#5D676E]">No quotations recorded yet for this Purchase Request.</p>
              ) : (
                <table className="w-full text-left text-xs border border-[#D5DBD7]">
                  <thead className="bg-[#F4F6F3] text-[#5D676E]">
                    <tr>
                      <th className="p-2">Rank</th>
                      <th className="p-2">Vendor</th>
                      <th className="p-2">Received On</th>
                      <th className="p-2">Quoted Total (incl. GST)</th>
                      <th className="p-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparisonData.quotations.map((q: any) => (
                      <tr
                        key={q.id}
                        className={`border-t border-[#D5DBD7] ${q.is_lowest_l1 ? 'bg-[#E5F3EB]/50' : ''}`}
                      >
                        <td className="p-2">
                          <Badge variant={q.is_lowest_l1 ? 'success' : 'neutral'}>
                            {q.rank} {q.is_lowest_l1 ? '(Lowest)' : ''}
                          </Badge>
                        </td>
                        <td className="p-2 font-semibold">{q.vendor_name}</td>
                        <td className="p-2">{q.received_on_ist}</td>
                        <td className="p-2 font-bold text-[#1E3A5F]">₹{q.total}</td>
                        <td className="p-2">
                          <Button
                            variant="primary"
                            onClick={async () => {
                              await apiAction(
                                '/api/v1/accounting/purchase-orders',
                                'POST',
                                {
                                  vendor_id: q.vendor_id,
                                  request_id: selectedPr.id,
                                  quotation_id: q.id,
                                  template_id: selectedPr.template_id || undefined,
                                  payment_terms: [{ installment_no: 1, label: poInstallmentTerms, percent: 100 }],
                                },
                                `Generated Purchase Order from ${q.rank} quotation (${q.vendor_name})`
                              );
                              await openPrDetails(selectedPr.id);
                              await refreshAll();
                            }}
                          >
                            Generate PO
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Purchase Requests List */}
        <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <select
              value={prStatusFilter}
              onChange={(e) => setPrStatusFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All PR Statuses</option>
              <option value="draft">Draft</option>
              <option value="sent_for_quote">Sent for Quote</option>
              <option value="quoted">Quoted</option>
              <option value="converted">Converted to PO</option>
            </select>
            <select
              value={prDeptFilter}
              onChange={(e) => setPrDeptFilter(e.target.value)}
              className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
            >
              <option value="all">All Departments</option>
              {(settings?.departments || []).map((d: any) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F6F3] text-[#5D676E]">
                <tr>
                  <th className="p-2.5">PR #</th>
                  <th className="p-2.5">Department</th>
                  <th className="p-2.5">Requested By</th>
                  <th className="p-2.5">Items</th>
                  <th className="p-2.5">PO Template</th>
                  <th className="p-2.5">Quotations</th>
                  <th className="p-2.5">Status</th>
                  <th className="p-2.5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPrs.map((pr) => (
                  <tr key={pr.id} className="border-t border-[#D5DBD7]">
                    <td className="p-2.5 font-semibold">PR-{pr.id}</td>
                    <td className="p-2.5">{pr.department_name || 'Central'}</td>
                    <td className="p-2.5">{pr.requested_by_name}</td>
                    <td className="p-2.5">
                      {(pr.lines || []).map((l: any) => `${l.item_name} (${l.qty})`).join(', ')}
                    </td>
                    <td className="p-2.5">{pr.po_template_name || 'Default PO'}</td>
                    <td className="p-2.5">
                      <Badge variant="info">{pr.quotations_count} Quotes</Badge>
                    </td>
                    <td className="p-2.5">
                      <Badge variant={pr.status === 'converted' ? 'success' : 'attention'}>{pr.status}</Badge>
                    </td>
                    <td className="p-2.5">
                      <Button variant="secondary" onClick={() => openPrDetails(pr.id)}>
                        View / Compare Quotes
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // TAB 4: PURCHASE ORDER (Preview, Multi-Level Approve/Reject, Send & Export)
  // =========================================================================
  const filteredPos = (purchaseOrdersData.data || [])
    .filter((po) => (poStatusFilter === 'all' ? true : po.status === poStatusFilter))
    .filter((po) =>
      poSearch.trim()
        ? (po.po_no || '').toLowerCase().includes(poSearch.toLowerCase()) ||
          (po.vendor_name || '').toLowerCase().includes(poSearch.toLowerCase())
        : true
    );

  const loadPoPreview = async (id: string) => {
    const res = await fetch(`/api/v1/accounting/purchase-orders/${id}`, { credentials: 'include' });
    if (res.ok) setPreviewPo(await res.json());
  };

  return (
    <div className="space-y-6" data-testid="accounting-po-panel">
      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            placeholder="Filter by PO No or Vendor..."
            value={poSearch}
            onChange={(e) => setPoSearch(e.target.value)}
            className="border border-[#D5DBD7] rounded px-3 py-1.5 text-xs w-64"
          />
          <select
            value={poStatusFilter}
            onChange={(e) => setPoStatusFilter(e.target.value)}
            className="border border-[#D5DBD7] rounded px-2.5 py-1.5 text-xs bg-white"
          >
            <option value="all">All PO Statuses</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="received">Received</option>
            <option value="cancelled">Rejected / Cancelled</option>
          </select>
        </div>
        <Button
          variant="secondary"
          onClick={() => downloadCsv('/api/v1/accounting/purchase-orders/export?raw=1', 'purchase_orders.csv')}
        >
          Export Purchase Orders
        </Button>
      </div>

      {/* Purchase Order Preview & Multi-Level Approval Card */}
      {previewPo && (
        <div className="bg-white border-2 border-[#1E3A5F] rounded-lg p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#1E3A5F]">
                Purchase Order Preview — {previewPo.po_no}
              </h3>
              <p className="text-[#5D676E]">
                Vendor: {previewPo.vendor_name} (GSTIN: {previewPo.vendor_gstin || '-'}) • Ordered:{' '}
                {previewPo.ordered_on_ist} • Template: {previewPo.template_name || 'Standard PO'}
              </p>
            </div>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => printPdf({ print_kind: 'purchase_order', po_id: previewPo.id })}>
                Print PO PDF
              </Button>
              <Button variant="quiet" onClick={() => setPreviewPo(null)}>
                Close Preview
              </Button>
            </div>
          </div>

          <table className="w-full text-left border border-[#D5DBD7]">
            <thead className="bg-[#F4F6F3] text-[#5D676E]">
              <tr>
                <th className="p-2">Item</th>
                <th className="p-2">Qty</th>
                <th className="p-2">Unit Price</th>
                <th className="p-2">Tax %</th>
                <th className="p-2">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {(previewPo.lines || []).map((l: any) => (
                <tr key={l.id} className="border-t border-[#D5DBD7]">
                  <td className="p-2 font-medium">{l.item_name}</td>
                  <td className="p-2">{l.qty}</td>
                  <td className="p-2">₹{l.unit_price}</td>
                  <td className="p-2">{l.tax_pct}%</td>
                  <td className="p-2 font-semibold">₹{l.line_total}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="bg-[#F4F6F3] p-3 rounded flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold text-[#22272B]">Instalment Payment Terms Parameter:</div>
              <div className="text-[#5D676E]">
                {Array.isArray(previewPo.payment_terms)
                  ? previewPo.payment_terms.map((t: any) => t.label).join(' • ')
                  : JSON.stringify(previewPo.payment_terms || 'Standard Net 30')}
              </div>
            </div>
            <div className="text-sm font-bold text-[#1E3A5F]">Grand Total: ₹{previewPo.total}</div>
          </div>

          {previewPo.status === 'pending_approval' && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D5DBD7]">
              <span className="font-semibold text-[#22272B]">
                Current Approval Level: #{previewPo.workflow_current_step || 1}
              </span>
              <input
                type="text"
                placeholder="Approval / Rejection remark..."
                value={approvalRemark}
                onChange={(e) => setApprovalRemark(e.target.value)}
                className="flex-1 border border-[#D5DBD7] rounded px-2.5 py-1"
              />
              <Button
                variant="primary"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/accounting/purchase-orders/${previewPo.id}/decide`,
                    'POST',
                    { decision: 'approved', remark: approvalRemark },
                    'Approved current PO level'
                  );
                  setApprovalRemark('');
                  await loadPoPreview(previewPo.id);
                  await refreshAll();
                }}
              >
                Approve Level
              </Button>
              <Button
                variant="quiet"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/accounting/purchase-orders/${previewPo.id}/decide`,
                    'POST',
                    { decision: 'rejected', remark: approvalRemark || 'Rejected by approver' },
                    'Purchase Order rejected'
                  );
                  await loadPoPreview(previewPo.id);
                  await refreshAll();
                }}
              >
                Reject PO
              </Button>
            </div>
          )}

          {previewPo.status === 'approved' && !previewPo.sent_at && (
            <div className="flex justify-end pt-2 border-t border-[#D5DBD7]">
              <Button
                variant="primary"
                onClick={async () => {
                  await apiAction(
                    `/api/v1/accounting/purchase-orders/${previewPo.id}/send`,
                    'POST',
                    {},
                    `Purchase Order ${previewPo.po_no} sent to vendor`
                  );
                  await loadPoPreview(previewPo.id);
                  await refreshAll();
                }}
              >
                Send Approved PO to Vendor
              </Button>
            </div>
          )}
        </div>
      )}

      <div className="bg-white border border-[#D5DBD7] rounded-lg p-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F4F6F3] text-[#5D676E]">
            <tr>
              <th className="p-2.5">PO Number</th>
              <th className="p-2.5">Vendor</th>
              <th className="p-2.5">Ordered Date</th>
              <th className="p-2.5">Total Value</th>
              <th className="p-2.5">Approval Level / Status</th>
              <th className="p-2.5">Sent Status</th>
              <th className="p-2.5">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredPos.map((po) => (
              <tr key={po.id} className="border-t border-[#D5DBD7]">
                <td className="p-2.5 font-semibold text-[#1E3A5F]">{po.po_no}</td>
                <td className="p-2.5">{po.vendor_name}</td>
                <td className="p-2.5">{po.ordered_on_ist || '-'}</td>
                <td className="p-2.5 font-semibold">₹{po.total}</td>
                <td className="p-2.5">
                  <Badge variant={po.status === 'approved' ? 'success' : po.status === 'cancelled' ? 'danger' : 'attention'}>
                    {po.status} {po.status === 'pending_approval' ? `(Lvl ${po.workflow_current_step || 1})` : ''}
                  </Badge>
                </td>
                <td className="p-2.5">{po.sent_at_ist ? `Sent ${po.sent_at_ist}` : 'Not Sent'}</td>
                <td className="p-2.5 flex flex-wrap gap-1">
                  <Button variant="secondary" onClick={() => loadPoPreview(po.id)}>
                    Preview / Approve
                  </Button>
                  <Button variant="quiet" onClick={() => printPdf({ print_kind: 'purchase_order', po_id: po.id })}>
                    Print
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
