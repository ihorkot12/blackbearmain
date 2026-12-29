export type ShopProduct = {
  id: number;
  title: string;
  description: string;
  price_uah: number;
  sizes: string[];
  has_image: boolean;
  updated_at?: string;
  is_active?: boolean;
  sort_order?: number;
  category?: string;
};

export type ShopOrder = {
  id: number;
  reference: string;
  product_title: string;
  size: string | null;
  qty: number;
  total_uah: number;
  fee_uah: number;
  customer_name: string;
  phone: string;
  delivery: 'pickup' | 'nova_poshta';
  np_city: string | null;
  np_branch: string | null;
  comment: string | null;
  options?: string | null;
  coach_name?: string | null;
  status: 'new' | 'awaiting_payment' | 'paid' | 'ready' | 'done' | 'cancelled';
  page_url: string | null;
  created_at: string;
  paid_at: string | null;
};

export const ORDER_STATUS_LABEL: Record<ShopOrder['status'], string> = {
  new: 'Нове, оплата при отриманні',
  awaiting_payment: 'Очікує оплату',
  paid: 'Оплачено',
  ready: 'Готове до видачі',
  done: 'Видано',
  cancelled: 'Скасовано',
};

export const productImageUrl = (p: Pick<ShopProduct, 'id' | 'updated_at'>) =>
  `/api/shop/products/${p.id}/image?v=${encodeURIComponent(p.updated_at || '')}`;

export const formatUah = (value: number) => `${new Intl.NumberFormat('uk-UA').format(value)} грн`;
