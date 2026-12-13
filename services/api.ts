// The deployment URL is public. Only the server has credentials and sheet access.
const endpoint = import.meta.env.VITE_LOYALINK_API_URL || 'https://script.google.com/macros/s/AKfycbwQVEusGW4UGUDZ4DD9wZw7c7FFIWqXYBDSig1HuhL9KYxtpPM_d5UFobqO_OLyv9-SKA/exec';
const key = 'loyalink.session.v1';
type Session = { token: string; id?: string; role: 'admin' | 'member' };
export function session(): Session | null {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); }
  catch { return null; }
}
export function remember(value: Session) {
  sessionStorage.setItem(key, JSON.stringify(value));
}
export function forget() { sessionStorage.removeItem(key); }

export async function callApi(action: string, params: Record<string, unknown> = {}, payload?: object) {
  const token = session()?.token;
  try {
    const response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...params, ...payload, action, token }),
      signal: AbortSignal.timeout(45000)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const result = await response.json();
    if (result.code === 'AUTH' && token && token === session()?.token) {
      forget();
      window.dispatchEvent(new Event('loyalink:expired'));
    }
    return result;
  } catch {
    return { success: false, error: 'Tidak dapat terhubung ke Loyalink. Coba lagi.' };
  }
}
