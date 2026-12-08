export const config = {
  runtime: 'edge',
};

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, Accept',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

export default async function handler(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (request.method !== 'POST') {
    return new Response(
      JSON.stringify({ success: false, message: 'Method not allowed' }),
      {
        status: 405,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }

  try {
    const body = await request.json();
    const webhookUrl = body?.webhookUrl;
    const payload = body?.payload;

    if (!webhookUrl || typeof webhookUrl !== 'string' || !webhookUrl.startsWith('https://')) {
      return new Response(
        JSON.stringify({
          success: false,
          message: 'URL webhook Google Apps Script tidak valid (wajib HTTPS)',
        }),
        {
          status: 400,
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
        }
      );
    }

    const upstream = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const text = await upstream.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    const message =
      typeof data === 'object' && data !== null && 'message' in data && typeof (data as { message?: unknown }).message === 'string'
        ? (data as { message: string }).message
        : 'Data berhasil disinkronkan ke Google Spreadsheet via webhook!';

    return new Response(
      JSON.stringify({
        success: upstream.ok,
        message,
        data,
      }),
      {
        status: upstream.ok ? 200 : 502,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : 'Koneksi bermasalah';
    return new Response(
      JSON.stringify({
        success: false,
        message: `Gagal mengirim ke Google Apps Script: ${errMsg}`,
      }),
      {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' },
      }
    );
  }
}
