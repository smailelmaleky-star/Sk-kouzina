export interface CloudSession {
  role: 'admin' | 'subscriber';
  subscriberId: string;
  name: string;
  signatureColor: string;
  logoUrl?: string;
}

export interface CloudQuoteRow {
  id: string;
  subscriberId: string;
  quoteRef: string;
  clientName: string;
  payload: unknown;
  totalClient: string | number;
  updatedAt: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuidString(value: string | undefined | null): boolean {
  return Boolean(value && UUID_PATTERN.test(value.trim()));
}

/**
 * Vérifie un code d'accès abonné auprès du serveur Cloud SQL (PostgreSQL)
 * sans jamais exposer les autres codes ni les comptes suspendus/expirés.
 */
export async function verifyCloudSubscriberCode(codeInput: string): Promise<{
  ok: boolean;
  error?: string;
  subscriber?: {
    id: string;
    name: string;
    signatureColor: string;
    logoUrl?: string;
  };
}> {
  const code = codeInput.trim();
  if (!code) {
    return { ok: false, error: 'المرجو إدخال رمز الدخول.' };
  }
  try {
    const resp = await fetch('/api/db/subscribers/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      cache: 'no-store',
    });
    const data = (await resp.json().catch(() => ({}))) as {
      error?: string;
      subscriber?: {
        id: string;
        name: string;
        signature_color?: string;
        logo_url?: string | null;
      };
    };
    if (!resp.ok || !data.subscriber) {
      return {
        ok: false,
        error: data.error || 'الرمز غير صحيح أو انتهت صلاحية الاشتراك.',
      };
    }
    return {
      ok: true,
      subscriber: {
        id: data.subscriber.id,
        name: data.subscriber.name,
        signatureColor: data.subscriber.signature_color || '#D4AF37',
        logoUrl: data.subscriber.logo_url || undefined,
      },
    };
  } catch {
    return { ok: false, error: 'خطأ في الاتصال بالخادم.' };
  }
}

/**
 * جلب عروض الأسعار الخاصة بالمشترك الحالي فقط (عزل تام عبر الخادم).
 */
export async function loadMyQuotes(
  token: string,
  subscriberId?: string
): Promise<CloudQuoteRow[]> {
  if (!token) return [];
  const query =
    subscriberId && isUuidString(subscriberId)
      ? `?subscriberId=${encodeURIComponent(subscriberId)}`
      : '';
  const resp = await fetch(`/api/db/quotes${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  if (!resp.ok) {
    throw new Error('Impossible de charger les devis cloud.');
  }
  const data = (await resp.json().catch(() => ({}))) as {
    quotes?: CloudQuoteRow[];
  };
  return Array.isArray(data.quotes) ? data.quotes : [];
}

/**
 * حفظ عرض سعر في مساحة المشترك فقط (Cloud SQL PostgreSQL).
 */
export async function saveMyQuote(
  token: string,
  params: {
    id?: string;
    subscriberId?: string;
    quoteRef: string;
    clientName: string;
    payload: unknown;
    totalClient: number;
  }
): Promise<CloudQuoteRow | null> {
  if (!token) return null;
  const resp = await fetch('/api/db/quotes', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      ...(params.id && isUuidString(params.id) ? { id: params.id } : {}),
      ...(params.subscriberId && isUuidString(params.subscriberId)
        ? { subscriberId: params.subscriberId }
        : {}),
      quoteRef: params.quoteRef,
      clientName: params.clientName,
      payload: params.payload,
      totalClient: params.totalClient,
    }),
  });
  if (!resp.ok) {
    throw new Error('Impossible d’enregistrer le devis cloud.');
  }
  const data = (await resp.json().catch(() => ({}))) as {
    quote?: CloudQuoteRow | null;
  };
  return data.quote ?? null;
}

/**
 * حذف عرض سعر من مساحة المشترك فقط.
 */
export async function deleteMyQuote(
  token: string,
  quoteId: string,
  subscriberId?: string
): Promise<boolean> {
  if (!token || !isUuidString(quoteId)) return false;
  const query =
    subscriberId && isUuidString(subscriberId)
      ? `?subscriberId=${encodeURIComponent(subscriberId)}`
      : '';
  const resp = await fetch(`/api/db/quotes/${encodeURIComponent(quoteId)}${query}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return resp.ok;
}
