'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { WidgetLiveRenderer } from '../../../../components/website-widgets/WidgetLiveRenderer';

export default function PublicWebsiteWidgetEmbedPage() {
  const params = useParams();
  const token = String(params?.token || '');

  const [loading, setLoading] = useState(true);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feed, setFeed] = useState<any>(null);

  const loadFeed = useCallback(
    async (filters: Record<string, string> = {}) => {
      if (!token) return;
      try {
        setLoading(true);
        setErrorMsg(null);
        setErrorCode(null);
        const qs = Object.keys(filters).length > 0 ? `?${new URLSearchParams(filters).toString()}` : '';
        const res = await fetch(
          `/api/v1/website-integration/public/widgets/${encodeURIComponent(token)}${qs}`
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setErrorCode(body.code || `HTTP_${res.status}`);
          throw new Error(
            body.message ||
              body.detail ||
              'This website widget is either inactive or not authorized to render on this domain.'
          );
        }
        setFeed(body);
      } catch (err: any) {
        setErrorMsg(err.message || 'Unable to render website widget.');
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  if (loading && !feed) {
    return (
      <main className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4 text-sm text-[#5D676E]">
        Loading official institute widget...
      </main>
    );
  }

  if (errorMsg) {
    return (
      <main className="min-h-screen bg-[#F4F6F3] flex items-center justify-center p-4">
        <div
          role="alert"
          data-testid="public-widget-blocked"
          className="max-w-lg w-full bg-white border border-[#B42318] rounded-lg p-6 space-y-2 shadow-sm"
        >
          <div className="text-xs font-semibold uppercase tracking-wide text-[#B42318]">
            {errorCode === 'WIDGET_DOMAIN_NOT_ALLOWED'
              ? 'Domain Not Whitelisted (WIDGET_DOMAIN_NOT_ALLOWED)'
              : 'Widget Unavailable'}
          </div>
          <h1 className="text-base font-bold text-[#22272B]">Cannot Render Institute Website Widget</h1>
          <p className="text-xs text-[#5D676E]">{errorMsg}</p>
          <p className="text-xs text-[#5D676E]">
            Ask your Campus ERP administrator to whitelist this website domain under{' '}
            <strong>Website integration → Allowed Website Domains &amp; IPs</strong>.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F4F6F3] p-3 sm:p-5">
      <div className="max-w-5xl mx-auto">
        <WidgetLiveRenderer
          feed={feed}
          publicToken={token}
          isPublicEmbed={true}
          onFilterChange={(f) => loadFeed(f)}
        />
      </div>
    </main>
  );
}
