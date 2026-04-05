import Dexie, { type Table } from 'dexie';

export interface LocalCustomer {
  id?: number;
  name: string;
  city: string;
  phone: string;
  address: string;
  gstin: string;
  synced: number; // 0 for local-only, 1 for synced
}

export interface LocalItem {
  id?: number;
  name: string;
  item_code: string;
  brand: string;
  cost_price: number;
  selling_price: number;
  uom: string;
  category?: string;
  synced: number;
}

export interface LocalTransport {
  id?: number;
  name: string;
  phone: string;
  follow_up_person_1: string;
  follow_up_person_1_phone: string;
  follow_up_person_2: string;
  follow_up_person_2_phone: string;
  contact_person?: string;
  synced: number;
}

export interface LocalPaymentMaster {
  id?: number;
  name: string;
  upi_id: string;
  scanner_url?: string;
  synced: number;
}

export interface LocalAccount {
  id?: number;
  name: string;
  type: string;
  balance: number;
  synced: number;
}

export interface LocalVoucher {
  id?: number;
  date: string;
  type: 'PAYMENT' | 'RECEIPT' | 'CONTRA' | 'JOURNAL';
  debit_account_id: number;
  credit_account_id: number;
  amount: number;
  narration: string;
  synced: number;
}

export interface LocalChallan {
  id?: number;
  challan_no: string;
  date: string;
  customer_id: number;
  customer_name: string;
  customer_city: string;
  customer_phone: string;
  transport_id: number | null;
  transport_name: string | null;
  mode: 'Challan' | 'Quotation';
  dispatch_mode: 'SHOP' | 'BHIWANDI';
  lr_no: string | null;
  lr_status: 'Pending' | 'Received';
  total_amount: number;
  payment_method: string;
  payment_status: 'Pending' | 'Received';
  status: 'Active' | 'Cancelled';
  locked: number;
  lock_time: string | null;
  payment_details: string | null;
  creator_name: string;
  items: any[]; // Store items as part of the challan locally
  utr_no?: string;
  synced: number;
}

export interface SyncQueueItem {
  id?: number;
  type: 'CREATE_CUSTOMER' | 'CREATE_ITEM' | 'UPDATE_ITEM' | 'CREATE_CHALLAN' | 'UPDATE_CHALLAN' | 'CREATE_TRANSPORT' | 'CREATE_PAYMENT_MASTER' | 'UPDATE_PAYMENT_MASTER' | 'DELETE_PAYMENT_MASTER' | 'CREATE_ACCOUNT' | 'UPDATE_ACCOUNT' | 'CREATE_VOUCHER';
  data: any;
  timestamp: string;
}

export class AppDatabase extends Dexie {
  customers!: Table<LocalCustomer>;
  items!: Table<LocalItem>;
  transports!: Table<LocalTransport>;
  paymentMasters!: Table<LocalPaymentMaster>;
  accounts!: Table<LocalAccount>;
  vouchers!: Table<LocalVoucher>;
  challans!: Table<LocalChallan>;
  syncQueue!: Table<SyncQueueItem>;

  constructor() {
    super('AppDatabase');
    this.version(3).stores({
      customers: '++id, name, city, phone, synced',
      items: '++id, name, item_code, brand, synced',
      transports: '++id, name, synced',
      paymentMasters: '++id, name, upi_id, synced',
      accounts: '++id, name, type, synced',
      vouchers: '++id, date, type, synced',
      challans: '++id, challan_no, date, customer_id, synced',
      syncQueue: '++id, type, timestamp'
    });
  }
}

export const db = new AppDatabase();
