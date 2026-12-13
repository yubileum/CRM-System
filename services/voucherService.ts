import { Voucher } from '../types';
import { callApi } from './api';

export async function getUserVouchers(userId: string, _force = false): Promise<Voucher[]> {
  const res = await callApi('getUserVouchers',{userId});
  return res.success ? res.vouchers : [];
}
export async function redeemVoucher(voucherId: string, userId: string) {
  return callApi('redeemVoucher',{voucherId,userId});
}

export const getActiveVouchers = async (userId: string): Promise<Voucher[]> => {
    const vouchers = await getUserVouchers(userId);
    return vouchers.filter(v => v.status === 'active' && !isVoucherExpired(v));
};

/**
 * Check if voucher is expired
 */
export const isVoucherExpired = (voucher: Voucher): boolean => {
    const now = new Date();
    const expiresAt = new Date(voucher.expiresAt);
    return expiresAt < now;
};

/**
 * Get time remaining until expiry
 */
export const getTimeUntilExpiry = (voucher: Voucher): string => {
    const now = new Date();
    const expiresAt = new Date(voucher.expiresAt);
    const diff = expiresAt.getTime() - now.getTime();

    if (diff <= 0) return 'Expired';

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));

    if (days > 0) {
        return `${days} day${days > 1 ? 's' : ''} left`;
    } else if (hours > 0) {
        return `${hours} hour${hours > 1 ? 's' : ''} left`;
    } else {
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        return `${minutes} minute${minutes > 1 ? 's' : ''} left`;
    }
};
