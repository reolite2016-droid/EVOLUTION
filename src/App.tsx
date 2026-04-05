import React, { useState, useEffect, useMemo, useRef } from "react";
import QRCode from "react-qr-code";
import Tesseract from 'tesseract.js';
import { 
  LayoutDashboard, 
  FileText, 
  Users, 
  Package, 
  Truck, 
  History, 
  Plus, 
  Download, 
  Search,
  Calendar,
  AlertCircle,
  CheckCircle2,
  Clock,
  XCircle,
  ChevronRight,
  Printer,
  FileCode,
  FileX,
  Trash2,
  Filter,
  CreditCard,
  ArrowRightLeft,
  Edit3,
  BarChart3,
  TrendingUp,
  Lock,
  Unlock,
  MessageSquare,
  PieChart as PieChartIcon,
  Activity,
  Database,
  Settings as SettingsIcon,
  RefreshCw,
  Save,
  AlertTriangle,
  Upload,
  Check,
  Image as ImageIcon,
  Scan,
  LogOut,
  Shield,
  ShieldCheck,
  Wifi,
  WifiOff,
  ClipboardList,
  DollarSign,
  User,
  UserCog,
  ArrowDownToLine,
  Monitor,
  Edit,
  BookOpen,
  HardDrive,
  ShoppingCart,
  Phone,
  IndianRupee,
  Banknote,
  Smartphone,
  Bell,
  MapPin,
  ArrowRight,
  X,
  Info,
  Eye,
  EyeOff
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { format } from "date-fns";
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import { io, Socket } from "socket.io-client";
import { db } from "./db";
import { useLiveQuery } from "dexie-react-hooks";

const UTR_REGEX = /^[A-Z0-9]{12,22}$/i;

// --- TYPES ---
interface User {
  id: number;
  username: string;
  role: 'Admin' | 'Staff' | 'Viewer';
}

interface Account {
  id: number;
  name: string;
  type: string;
  opening_balance: number;
  balance: number;
  status: 'Active' | 'Inactive';
  notes?: string;
  linked_id?: number;
}

interface Voucher {
  id: number;
  voucher_no: string;
  date: string;
  type: 'Sale' | 'Receipt' | 'Payment' | 'Purchase' | 'Expense' | 'Journal' | 'Transfer';
  reference_no?: string;
  reference_id?: number;
  narration?: string;
  total_amount: number;
  creator_name: string;
  entries?: Transaction[];
  status?: string;
}

interface Transaction {
  id: number;
  voucher_id: number;
  account_id: number;
  account_name?: string;
  debit: number;
  credit: number;
  date: string;
  voucher_no?: string;
  voucher_type?: string;
  narration?: string;
  reference_no?: string;
}

interface Customer {
  id: number;
  customer_no: string;
  phone: string;
  name: string;
  city: string;
  address?: string;
  gstin?: string;
}

interface Item {
  id: number;
  item_code: string;
  name: string;
  brand: string;
  pcs_per_box: number;
  cost_price: number;
  selling_price: number;
  stock: number;
  is_bhiwandi: number;
  category: string;
  uom: string;
}

interface Transport {
  id: number;
  name: string;
  phone: string;
  follow_up_person_1: string;
  follow_up_person_1_phone: string;
  follow_up_person_2: string;
  follow_up_person_2_phone: string;
  contact_person?: string; // Added to fix lint
}

interface PaymentMaster {
  id: number;
  name: string;
  upi_id: string;
  scanner_url?: string;
}

interface ChallanItem {
  item_id: number;
  item_name?: string;
  item_code?: string;
  qty_pcs: number;
  qty_boxes: number;
  rate: number;
  amount: number;
  uom?: string;
}

interface Challan {
  id: number;
  challan_no: string;
  invoice_no?: string;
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
  utr_no?: string; // Added to fix lint
  is_same_as_billing?: boolean;
  shipping_address?: string;
  isEditing?: boolean;
  originalId?: number;
}

interface ActivityLog {
  id: number;
  username: string;
  role: string;
  action: string;
  details: string;
  timestamp: string;
  is_risky?: boolean; // Added to fix lint
}

interface DashboardStats {
  sales: { total: number; count: number };
  cash: { total: number };
  gpay: { total: number };
  outstanding: { total: number; count: number };
  vpp: { total: number; count: number; items: any[] };
  lrPending: { count: number; items: any[] };
  lowStock: { count: number };
  xmlPending: { count: number };
  alerts: { count: number };
  chartData?: { name: string; sales: number }[];
  salesTrend?: { date: string; amount: number }[];
  stockDistribution?: { name: string; value: number }[];
  lowStockItems?: Item[];
  recent_activity?: any[];
}

interface ReportData {
  salesRegister: any[];
  outstandingDetailed: any[];
  salesByCustomer: any[];
  outstandingByCustomer: any[];
  stockMovement: any[];
  profitability: any[];
  topSellingItems: any[];
  transportPerformance: any[];
}

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem("user");
      console.log("App: Initializing user from localStorage:", saved ? "found" : "not found");
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      console.error("App: Error parsing user from localStorage:", e);
      return null;
    }
  });

  const PERMISSIONS = {
    ADMIN_ONLY: ['Admin'],
    STAFF_AND_ADMIN: ['Admin', 'Staff'],
    ALL: ['Admin', 'Staff', 'Viewer']
  };

  const hasPermission = (allowedRoles: string[]) => {
    return user && allowedRoles.includes(user.role);
  };

  // handleLogout is already defined above

  // User Management State
  const [usersList, setUsersList] = useState<any[]>([]);
  const [showUserModal, setShowUserModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any>(null);
  const [userForm, setUserForm] = useState({ username: "", password: "", role: "Staff" });

  const fetchUsers = async () => {
    if (user?.role !== 'Admin') return;
    try {
      const res = await fetch(`/api/users?adminId=${user.id}`);
      if (res.ok) setUsersList(await res.json());
    } catch (e) { console.error(e); }
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingUser ? `/api/users/${editingUser.id}` : "/api/users";
    const method = editingUser ? "PUT" : "POST";
    
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...userForm, adminId: user?.id })
      });
      if (res.ok) {
        setShowUserModal(false);
        setEditingUser(null);
        setUserForm({ username: "", password: "", role: "Staff" });
        fetchUsers();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to save user");
      }
    } catch (e) { console.error(e); }
  };

  const handleDeleteUser = async (id: number) => {
    if (!confirm("Are you sure you want to delete this user?")) return;
    try {
      const res = await fetch(`/api/users/${id}?adminId=${user?.id}`, { method: "DELETE" });
      if (res.ok) fetchUsers();
    } catch (e) { console.error(e); }
  };

  // Update System State
  const [updateStatus, setUpdateStatus] = useState<any>(null);
  const [healthResults, setHealthResults] = useState<any[]>([]);
  const [backupsList, setBackupsList] = useState<any[]>([]);
  const [isUpdating, setIsUpdating] = useState(false);
  const [syncStatus, setSyncStatus] = useState<any>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [tallyLoading, setTallyLoading] = useState(false);
  const [tallyResult, setTallyResult] = useState<any>(null);

  const fetchSyncStatus = async () => {
    try {
      const res = await fetch("/api/sync/status");
      if (res.ok) setSyncStatus(await res.json());
    } catch (e) {}
  };

  const handleExportSync = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch("/api/sync/export", { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id })
      });
      const data = await res.json();
      if (res.ok) {
        alert(`Sync package exported successfully: ${data.filename}\nPath: ${data.filepath}`);
        fetchSyncStatus();
      } else {
        alert("Export failed: " + data.error);
      }
    } catch (e) {
      alert("Export failed: " + e);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleImportSync = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsSyncing(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", String(user?.id));

    try {
      const res = await fetch("/api/sync/import", {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        let msg = `Import complete!\nImported: ${data.results.imported}\nConflicts: ${data.results.conflicts}\nErrors: ${data.results.errors}`;
        if (data.conflictLogFile) {
          msg += `\n\nConflicts/Errors logged to: ${data.conflictLogFile}`;
        }
        alert(msg);
        fetchSyncStatus();
        window.location.reload();
      } else {
        alert("Import failed: " + data.error);
      }
    } catch (e) {
      alert("Import failed: " + e);
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchUpdateStatus = async () => {
    try {
      const res = await fetch("/api/update/status");
      if (res.ok) setUpdateStatus(await res.json());
    } catch (e) {}
  };

  const fetchHealth = async () => {
    try {
      const res = await fetch("/api/update/health");
      if (res.ok) setHealthResults(await res.json());
    } catch (e) {}
  };

  const fetchBackups = async () => {
    try {
      const res = await fetch("/api/update/backups");
      if (res.ok) setBackupsList(await res.json());
    } catch (e) {}
  };

  const handleMigrateStructure = async () => {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/update/migrate-structure", { method: "POST" });
      if (res.ok) {
        alert("Structure migration complete!");
        window.location.reload();
      }
    } catch (e) {
      alert("Structure migration failed: " + e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleManualBackup = async () => {
    if (user?.role !== 'Admin') return alert("Access Denied: Admin only");
    setIsUpdating(true);
    try {
      const res = await fetch("/api/update/backup", { method: "POST" });
      if (res.ok) {
        alert("Backup created successfully!");
        fetchUpdateStatus();
        fetchBackups();
      }
    } catch (e) {
      alert("Backup failed: " + e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRestore = async (backupName: string) => {
    if (user?.role !== 'Admin') return alert("Access Denied: Admin only");
    if (!window.confirm(`Are you sure you want to restore ${backupName}? Current data will be overwritten!`)) return;
    setIsUpdating(true);
    try {
      const res = await fetch("/api/update/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ backupName })
      });
      if (res.ok) {
        alert("Restore successful! The application will now reload.");
        window.location.reload();
      } else {
        const error = await res.json();
        alert("Restore failed: " + error.error);
      }
    } catch (e) {
      alert("Restore failed: " + e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleRunMigration = async () => {
    setIsUpdating(true);
    try {
      const res = await fetch("/api/update/migrate", { method: "POST" });
      if (res.ok) {
        alert("Migration check complete!");
        fetchUpdateStatus();
      }
    } catch (e) {
      alert("Migration failed: " + e);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleTallyConvert = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setTallyLoading(true);
    const formData = new FormData();
    formData.append("pdf", file);

    try {
      const res = await fetch("/api/tally/convert", {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (res.ok) {
        setTallyResult(data);
        alert(`Tally XMLs generated successfully!\nVoucher No: ${data.voucher_no}`);
      } else {
        alert("Conversion failed: " + data.error);
      }
    } catch (e) {
      alert("Conversion failed: " + e);
    } finally {
      setTallyLoading(false);
    }
  };

  const downloadTallyXml = (xmlContent: string, filename: string) => {
    const blob = new Blob([xmlContent], { type: 'text/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleLRUpdate = async (challanId: number, lrNo: string) => {
    try {
      const res = await fetch(`/api/challans/${challanId}/lr`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lr_no: lrNo, userId: user?.id })
      });
      if (res.ok) {
        fetchData();
      }
    } catch (e) {
      console.error("Failed to update LR:", e);
    }
  };

  const [loginData, setLoginData] = useState({ username: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [activeTab, setActiveTab] = useState<"dashboard" | "challan" | "history" | "delivery_challans" | "lr_tracking" | "payments" | "items" | "reports" | "ledger" | "masters" | "settings" | "accounting" | "reconciliation" | "masterPayments" | "purchases" | "users" | "stockHistory" | "bhiwandi" | "paymentHistory" | "logs" | "monitor" | "stock">("dashboard");
  const [tabs, setTabs] = useState<{id: string, label: string, icon: any}[]>([
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard }
  ]);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [commandSearch, setCommandSearch] = useState("");
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' | 'info' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const openTab = (id: string, label: string, icon: any) => {
    if (!tabs.find(t => t.id === id)) {
      setTabs(prev => [...prev, { id, label, icon }]);
    }
    setActiveTab(id as any);
  };

  const closeTab = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (tabs.length === 1) return;
    const newTabs = tabs.filter(t => t.id !== id);
    setTabs(newTabs);
    if (activeTab === id) {
      setActiveTab(newTabs[newTabs.length - 1].id as any);
    }
  };
  const [masterSubTab, setMasterSubTab] = useState<"Customers" | "Transport" | "Payments" | "Products">("Customers");
  const [masterPaymentsSubTab, setMasterPaymentsSubTab] = useState<"Queue" | "Reports" | "Audit">("Queue");
  const [accountingSubTab, setAccountingSubTab] = useState<"Dashboard" | "Ledgers" | "Vouchers" | "Outstanding" | "Accounts">("Dashboard");
  const [loading, setLoading] = useState(true);
  console.log("App: Component rendering, user:", !!user, "loading:", loading);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const socketRef = useRef<Socket | null>(null);

  // Accounting State
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [ledgerEntries, setLedgerEntries] = useState<Transaction[]>([]);

  useEffect(() => {
    if (selectedAccount) {
      fetch(`/api/accounts/${selectedAccount.id}/ledger`)
        .then(res => res.json())
        .then(data => setLedgerEntries(data))
        .catch(e => console.error("Failed to fetch ledger:", e));
    }
  }, [selectedAccount]);
  const [outstandingReport, setOutstandingReport] = useState<any[]>([]);
  const [showVoucherModal, setShowVoucherModal] = useState(false);
  const [newVoucher, setNewVoucher] = useState({
    type: 'Receipt' as Voucher['type'],
    date: new Date().toISOString().split('T')[0],
    reference_no: "",
    narration: "",
    total_amount: 0,
    entries: [] as { account_id: number, debit: number, credit: number }[]
  });
  const [accountForm, setAccountForm] = useState({ name: "", type: "Cash", opening_balance: "", notes: "" });
  const [accountingDashboard, setAccountingDashboard] = useState<{
    cashBalance: number;
    bankBalance: number;
    receivables: number;
    payables: number;
    recentVouchers: any[];
    topOutstanding: any[];
  }>({
    cashBalance: 0,
    bankBalance: 0,
    receivables: 0,
    payables: 0,
    recentVouchers: [],
    topOutstanding: []
  });
  const [lockInfo, setLockInfo] = useState<string | null>(null);
  const [purchaseFile, setPurchaseFile] = useState<File | null>(null);
  const [extractedPurchase, setExtractedPurchase] = useState<any>(null);
  const [isUploadingPurchase, setIsUploadingPurchase] = useState(false);

  // PC Identification
  const [pcInfo] = useState(() => {
    let id = localStorage.getItem("pc_id");
    let name = localStorage.getItem("pc_name");
    if (!id) {
      id = Math.random().toString(36).substring(2, 15);
      localStorage.setItem("pc_id", id);
    }
    if (!name) {
      name = "PC-" + Math.random().toString(36).substring(2, 7).toUpperCase();
      localStorage.setItem("pc_name", name);
    }
    return { id, name };
  });

  // Monitoring State
  const [monitorData, setMonitorData] = useState<any[]>([]);
  const [autosaveStatus, setAutosaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [recoveredDraft, setRecoveredDraft] = useState<any>(null);
  const [showDraftPrompt, setShowDraftPrompt] = useState(false);

  // Data State
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [stockHistory, setStockHistory] = useState<any[]>([]);
  const [stockFilters, setStockFilters] = useState({ item_id: "", start_date: "", end_date: "" });
  const [bhiwandiForm, setBhiwandiForm] = useState({ item_id: "", qty_pcs: "", batch_no: "" });
  const [transports, setTransports] = useState<Transport[]>([]);
  const [paymentMasters, setPaymentMasters] = useState<PaymentMaster[]>([]);
  const [challans, setChallans] = useState<Challan[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [reportType, setReportType] = useState<"SalesRegister" | "OutstandingDetailed" | "SalesByCustomer" | "Outstanding" | "StockMovement" | "Profitability" | "TopSelling" | "TransportPerformance">("SalesRegister");
  const [reportFilters, setReportFilters] = useState({
    startDate: "",
    endDate: "",
    customerId: "all"
  });
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [dateRange, setDateRange] = useState<"Today" | "Yesterday" | "This Week" | "This Month" | "All">("Today");
  const [globalSearch, setGlobalSearch] = useState("");
  const [showSearchFilters, setShowSearchFilters] = useState(false);
  const [searchFilters, setSearchFilters] = useState({
    startDate: "",
    endDate: "",
    minStock: "",
    maxStock: ""
  });
  const [backups, setBackups] = useState<any[]>([]);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [itemOcrLoading, setItemOcrLoading] = useState(false);
  const [ocrResult, setOcrResult] = useState<any>(null);
  const [ocrMatches, setOcrMatches] = useState<any[]>([]);
  const [ocrProofUrl, setOcrProofUrl] = useState<string | null>(null);

  const fetchOcrMatches = async (amount: number) => {
    try {
      const res = await fetch(`/api/payment/find-matches?amount=${amount}`);
      if (res.ok) {
        setOcrMatches(await res.json());
      }
    } catch (e) { console.error(e); }
  };
  const [whatsappLogs, setWhatsappLogs] = useState<any[]>([]);
  const [recurringSchedules, setRecurringSchedules] = useState<any[]>([]);
  const [recurringReminders, setRecurringReminders] = useState<any[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [reconcileFile, setReconcileFile] = useState<File | null>(null);
  const [reconcileResult, setReconcileResult] = useState<any>(null);
  const [reconcileLoading, setReconcileLoading] = useState(false);
  const syncQueueCount = useLiveQuery(() => db.syncQueue.count()) || 0;
  const [selectedItemIds, setSelectedItemIds] = useState<number[]>([]);
  const [bulkStockValue, setBulkStockValue] = useState("");

  // Form State
  const [showModal, setShowModal] = useState<"account" | "customer" | "item" | "editItem" | "transport" | "cancel" | "receiveStock" | "restore" | "stockAdjustment" | "recurringSchedule" | "bulkStockUpdate" | "paymentMaster" | null>(null);
  const [recurringForm, setRecurringForm] = useState({ customer_id: 0, amount: "", frequency: "Monthly" as "Weekly" | "Monthly" | "Quarterly", start_date: new Date().toISOString().split('T')[0], description: "" });
  const [paymentView, setPaymentView] = useState<"Tracking" | "Schedules">("Tracking");
  const [adjustmentForm, setAdjustmentForm] = useState({ item_id: 0, qty: "", type: "Increase" as "Increase" | "Decrease", reason: "", batch_no: "" });
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [selectedChallan, setSelectedChallan] = useState<Challan | null>(null);
  const [selectedBackup, setSelectedBackup] = useState<string | null>(null);
  const [cancelType, setCancelType] = useState<"Full" | "Partial" | "Adjustment">("Full");
  const [newChallan, setNewChallan] = useState({
    customer_id: 0,
    transport_id: 0,
    mode: 'Challan' as 'Challan' | 'Quotation',
    dispatch_mode: 'SHOP' as 'SHOP' | 'BHIWANDI',
    lr_no: "",
    payment_method: "Standard",
    payment_status: "Pending",
    utr_no: "",
    payment_details: {
      cash: 0,
      gpay: 0,
      ramesh: 0,
      outstanding: 0,
      vpp: 0,
      reo: 0,
      evo: 0
    },
    payment_master_id: 0,
    use_gst: false,
    is_same_as_billing: true,
    shipping_address: "",
    items: [] as ChallanItem[],
    isEditing: false,
    originalId: 0 as number | undefined,
    challan_no: "" as string | undefined
  });

  const total = useMemo(() => {
    const subtotal = newChallan.items.reduce((acc, i) => acc + i.amount, 0);
    const gpayExtra = (newChallan.payment_details.gpay || 0) * 0.01;
    const reoExtra = (newChallan.payment_details.reo || 0) * 0.18;
    const evoExtra = (newChallan.payment_details.evo || 0) * 0.18;
    const gstExtra = newChallan.use_gst ? subtotal * 0.18 : 0;
    return subtotal + gpayExtra + reoExtra + evoExtra + gstExtra;
  }, [newChallan.items, newChallan.payment_details, newChallan.use_gst]);

  const [searchPhone, setSearchPhone] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [itemSearchQuery, setItemSearchQuery] = useState("");
  const [itemBrandFilter, setItemBrandFilter] = useState("");
  const [itemCategoryFilter, setItemCategoryFilter] = useState("");
  const [itemMinPrice, setItemMinPrice] = useState("");
  const [itemMaxPrice, setItemMaxPrice] = useState("");
  const [itemMinCostPrice, setItemMinCostPrice] = useState("");
  const [itemMaxCostPrice, setItemMaxCostPrice] = useState("");
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [historyStartDate, setHistoryStartDate] = useState("");
  const [historyEndDate, setHistoryEndDate] = useState("");
  const [historyCustomerId, setHistoryCustomerId] = useState<string>("all");
  const [lrSearchQuery, setLrSearchQuery] = useState("");
  const [lrStatusFilter, setLrStatusFilter] = useState<"All" | "Pending" | "Received">("All");
  const [paymentFilter, setPaymentFilter] = useState<"All" | "Pending" | "Received">("All");

  const [showCustomerModal, setShowCustomerModal] = useState(false);
  const [showTransportModal, setShowTransportModal] = useState(false);
  const [showReceiveStockModal, setShowReceiveStockModal] = useState(false);
  const [selectedItemForStock, setSelectedItemForStock] = useState<Item | null>(null);
  const [newCustomer, setNewCustomer] = useState({ name: "", phone: "", city: "", address: "", gstin: "" });
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [newTransport, setNewTransport] = useState({ 
    name: "", 
    contact_person: "", 
    phone: "",
    follow_up_person_1: "",
    follow_up_person_1_phone: "",
    follow_up_person_2: "",
    follow_up_person_2_phone: ""
  });
  const [newPaymentMaster, setNewPaymentMaster] = useState<{ id: number; name: string; upi_id: string; scanner_url?: string; isEditing: boolean }>({ id: 0, name: "", upi_id: "", scanner_url: "", isEditing: false });

  const filteredChallans = useMemo(() => {
    return challans
      .filter(c => c.mode === 'Challan')
      .filter(c => {
        const query = historySearchQuery.toLowerCase();
        const matchesSearch = c.challan_no.toLowerCase().includes(query) ||
                            c.customer_name.toLowerCase().includes(query) ||
                            (c.customer_city && c.customer_city.toLowerCase().includes(query));
        const matchesPayment = paymentFilter === "All" || c.payment_status === paymentFilter;
        
        const challanDate = new Date(c.date);
        const matchesStartDate = !historyStartDate || challanDate >= new Date(historyStartDate);
        const matchesEndDate = !historyEndDate || challanDate <= new Date(historyEndDate + "T23:59:59");
        const matchesCustomer = historyCustomerId === "all" || c.customer_id.toString() === historyCustomerId;
        
        return matchesSearch && matchesPayment && matchesStartDate && matchesEndDate && matchesCustomer;
      })
      .sort((a, b) => {
        const dateA = new Date(a.date).getTime();
        const dateB = new Date(b.date).getTime();
        if (dateB !== dateA) return dateB - dateA;
        if (a.payment_status === 'Pending' && b.payment_status === 'Received') return -1;
        if (a.payment_status === 'Received' && b.payment_status === 'Pending') return 1;
        return 0;
      });
  }, [challans, historySearchQuery, paymentFilter, historyStartDate, historyEndDate, historyCustomerId]);

  const filteredQuotations = useMemo(() => {
    return challans
      .filter(c => c.mode === 'Quotation')
      .filter(c => {
        const query = historySearchQuery.toLowerCase();
        const matchesSearch = c.challan_no.toLowerCase().includes(query) ||
                            c.customer_name.toLowerCase().includes(query) ||
                            (c.customer_city && c.customer_city.toLowerCase().includes(query));
        
        const challanDate = new Date(c.date);
        const matchesStartDate = !historyStartDate || challanDate >= new Date(historyStartDate);
        const matchesEndDate = !historyEndDate || challanDate <= new Date(historyEndDate + "T23:59:59");
        const matchesCustomer = historyCustomerId === "all" || c.customer_id.toString() === historyCustomerId;
        
        return matchesSearch && matchesStartDate && matchesEndDate && matchesCustomer;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [challans, historySearchQuery, historyStartDate, historyEndDate, historyCustomerId]);

  const filteredLRChallans = useMemo(() => {
    return challans
      .filter(c => c.mode === 'Challan')
      .filter(c => {
        const query = lrSearchQuery.toLowerCase();
        const matchesSearch = c.challan_no.toLowerCase().includes(query) ||
                            c.customer_name.toLowerCase().includes(query) ||
                            (c.lr_no && c.lr_no.toLowerCase().includes(query));
        const matchesStatus = lrStatusFilter === "All" || c.lr_status === lrStatusFilter;
        return matchesSearch && matchesStatus;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [challans, lrSearchQuery, lrStatusFilter]);

  const paymentDistribution = useMemo(() => {
    const distribution: { [key: string]: number } = {};
    challans.forEach(c => {
      const method = c.payment_method || "Unknown";
      distribution[method] = (distribution[method] || 0) + c.total_amount;
    });
    return Object.entries(distribution).map(([name, value]) => ({ name, value }));
  }, [challans]);

  const salesByCategory = useMemo(() => {
    const distribution: { [key: string]: number } = {};
    challans.forEach(c => {
      const details = typeof c.payment_details === 'string' ? JSON.parse(c.payment_details) : c.payment_details;
      // This is a bit complex because we need to know the category of each item in the challan
      // But we can at least show sales by payment method or other available metrics
    });
    
    // Let's do Sales by City instead, as it's more reliable from the challan data
    const citySales: { [key: string]: number } = {};
    challans.forEach(c => {
      const city = c.customer_city || "Unknown";
      citySales[city] = (citySales[city] || 0) + c.total_amount;
    });
    return Object.entries(citySales)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5);
  }, [challans]);

  const paymentHistory = useMemo(() => {
    const history: any[] = [];
    challans.forEach(c => {
      if (c.payment_details) {
        try {
          const details = typeof c.payment_details === 'string' ? JSON.parse(c.payment_details) : c.payment_details;
          Object.entries(details).forEach(([method, amount]) => {
            if (typeof amount === 'number' && amount > 0) {
              let extra = 0;
              if (method === 'gpay') extra = amount * 0.01;
              if (method === 'reo') extra = amount * 0.18;
              if (method === 'evo') extra = amount * 0.18;
              
              history.push({
                id: `${c.id}-${method}`,
                challan_id: c.id,
                challan_no: c.challan_no,
                customer_name: c.customer_name,
                date: c.date,
                method: method.toUpperCase(),
                amount: amount + extra,
                utr_no: c.utr_no || 'N/A'
              });
            }
          });
        } catch (e) { console.error("Error parsing payment details", e); }
      }
    });
    return history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [challans]);

  // --- DRAFT RECOVERY ---
  useEffect(() => {
    if (user && pcInfo) {
      const checkDraft = async () => {
        try {
          const res = await fetch(`/api/drafts/${user.id}/${pcInfo.id}`);
          if (res.ok) {
            const draft = await res.json();
            setRecoveredDraft(draft);
            setShowDraftPrompt(true);
          }
        } catch (e) { console.error("No draft found or error fetching draft"); }
      };
      checkDraft();
    }
  }, [user, pcInfo]);

  useEffect(() => {
    if (user) {
      fetchUpdateStatus();
      if (activeTab === "settings") {
        fetchHealth();
        fetchBackups();
        fetchSyncStatus();
      }
    }
  }, [user, activeTab]);

  const handleResumeDraft = () => {
    if (recoveredDraft) {
      setNewChallan(recoveredDraft.form_data);
      setActiveTab("challan");
      setShowDraftPrompt(false);
    }
  };

  const handleDiscardDraft = async () => {
    if (user && pcInfo) {
      await fetch(`/api/drafts/${user.id}/${pcInfo.id}`, { method: "DELETE" });
      setShowDraftPrompt(false);
      setRecoveredDraft(null);
    }
  };

  // --- AUTO SAVE DRAFT ---
  useEffect(() => {
    if (activeTab === "challan" && user && pcInfo && newChallan.items.length > 0) {
      const timer = setTimeout(async () => {
        setAutosaveStatus("saving");
        try {
          await fetch("/api/drafts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: user.id,
              pcId: pcInfo.id,
              pcName: pcInfo.name,
              formData: newChallan
            })
          });
          setAutosaveStatus("saved");
          setTimeout(() => setAutosaveStatus("idle"), 2000);
        } catch (e) {
          setAutosaveStatus("error");
        }
      }, 3000); // Autosave every 3 seconds of inactivity
      return () => clearTimeout(timer);
    }
  }, [newChallan, activeTab, user, pcInfo]);
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncData();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // --- SOCKET.IO ---
  useEffect(() => {
    if (user) {
      socketRef.current = io();
      
      // Identify this client
      socketRef.current.emit("identify", {
        userId: user.id,
        username: user.username,
        pcId: pcInfo.id,
        pcName: pcInfo.name
      });

      socketRef.current.on("activity_update", fetchLogs);
      socketRef.current.on("monitor_update", (data) => {
        setMonitorData(data);
      });
      socketRef.current.on("data_update", (data) => {
        console.log("Real-time update received:", data);
        fetchData();
      });
      return () => {
        socketRef.current?.disconnect();
      };
    }
  }, [user, pcInfo]);

  // Track activity based on active tab
  useEffect(() => {
    if (socketRef.current && user) {
      socketRef.current.emit("activity_start", `Viewing ${activeTab}`);
    }
  }, [activeTab, user]);

  const fetchStockHistory = async () => {
    const params = new URLSearchParams();
    if (stockFilters.item_id) params.append("item_id", stockFilters.item_id);
    if (stockFilters.start_date) params.append("start_date", stockFilters.start_date);
    if (stockFilters.end_date) params.append("end_date", stockFilters.end_date);
    
    try {
      const res = await fetch(`/api/stock/history?${params.toString()}`);
      if (res.ok) setStockHistory(await res.json());
    } catch (error) {
      console.error("Error fetching stock history:", error);
    }
  };

  useEffect(() => {
    if (activeTab === "stockHistory" || activeTab === "bhiwandi") {
      fetchStockHistory();
    }
  }, [activeTab, stockFilters]);

  useEffect(() => {
    if (activeTab === "reports") {
      fetchData();
    }
  }, [reportFilters]);

  const fetchRecurringData = async () => {
    try {
      const [schedulesRes, remindersRes] = await Promise.all([
        fetch("/api/recurring-schedules"),
        fetch("/api/recurring-reminders")
      ]);
      if (schedulesRes.ok) setRecurringSchedules(await schedulesRes.json());
      if (remindersRes.ok) setRecurringReminders(await remindersRes.json());
    } catch (e) { console.error(e); }
  };

  const processRecurringPayments = async () => {
    try {
      const res = await fetch("/api/recurring-schedules/process", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (data.processedCount > 0) {
          fetchRecurringData();
        }
      }
    } catch (e) { console.error(e); }
  };

  const fetchAccountingData = async () => {
    try {
      const [accsRes, vchsRes, dashRes] = await Promise.all([
        fetch("/api/accounts"),
        fetch("/api/vouchers"),
        fetch("/api/reports/dashboard")
      ]);
      if (accsRes.ok) setAccounts(await accsRes.json());
      if (vchsRes.ok) setVouchers(await vchsRes.json());
      if (dashRes.ok) setAccountingDashboard(await dashRes.json());
    } catch (error) {
      console.error("Failed to fetch accounting data:", error);
    }
  };

  const fetchData = async () => {
    console.log("App: fetchData started");
    const timeout = setTimeout(() => {
      console.warn("App: fetchData is taking too long (> 15s), forcing loading to false");
      setLoading(false);
    }, 15000);

    try {
      const requests = [
        fetch("/api/customers").then(r => { console.log("App: customers fetched", r.status); return r; }).catch(e => { console.error("App: customers fetch failed", e); throw e; }),
        fetch("/api/items").then(r => { console.log("App: items fetched", r.status); return r; }).catch(e => { console.error("App: items fetch failed", e); throw e; }),
        fetch("/api/transports").then(r => { console.log("App: transports fetched", r.status); return r; }).catch(e => { console.error("App: transports fetch failed", e); throw e; }),
        fetch("/api/challans").then(r => { console.log("App: challans fetched", r.status); return r; }).catch(e => { console.error("App: challans fetch failed", e); throw e; }),
        fetch(`/api/dashboard/stats?range=${dateRange}`).then(r => { console.log("App: stats fetched", r.status); return r; }).catch(e => { console.error("App: stats fetch failed", e); throw e; }),
        fetch("/api/whatsapp/logs").then(r => { console.log("App: whatsapp logs fetched", r.status); return r; }).catch(e => { console.error("App: whatsapp logs fetch failed", e); throw e; }),
        fetch("/api/payment-masters").then(r => { console.log("App: payment masters fetched", r.status); return r; }).catch(e => { console.error("App: payment masters fetch failed", e); throw e; }),
        fetch("/api/accounts").then(r => { console.log("App: accounts fetched", r.status); return r; }).catch(e => { console.error("App: accounts fetch failed", e); throw e; }),
        fetch("/api/vouchers").then(r => { console.log("App: vouchers fetched", r.status); return r; }).catch(e => { console.error("App: vouchers fetch failed", e); throw e; })
      ];
      
      if (activeTab === "reports") {
        const params = new URLSearchParams();
        if (reportFilters.startDate) params.append("startDate", reportFilters.startDate);
        if (reportFilters.endDate) params.append("endDate", reportFilters.endDate);
        if (reportFilters.customerId) params.append("customerId", reportFilters.customerId);
        requests.push(fetch(`/api/reports?${params.toString()}`).then(r => { console.log("App: reports fetched", r.status); return r; }).catch(e => { console.error("App: reports fetch failed", e); throw e; }));
      }

      if (activeTab === "accounting") {
        console.log("App: fetching accounting data");
        await fetchAccountingData();
      }

      console.log("App: awaiting Promise.all(requests)");
      const responses = await Promise.all(requests);
      console.log("App: all requests completed");
      const [custRes, itemRes, transRes, challanRes, statsRes, waRes, payRes, accRes, vchRes] = responses;
      const reportRes = activeTab === "reports" ? responses[9] : null;
      
      console.log("App: fetching recurring data and processing payments");
      fetchRecurringData();
      processRecurringPayments();
      
      if (custRes.ok) {
        const data = await custRes.json();
        setCustomers(data);
        console.log("App: syncing customers to local DB");
        await db.customers.where('synced').equals(1).delete();
        await db.customers.bulkAdd(data.map((c: any) => ({ ...c, synced: 1 })));
      }
      if (itemRes.ok) {
        const data = await itemRes.json();
        setItems(data);
        console.log("App: syncing items to local DB");
        await db.items.where('synced').equals(1).delete();
        await db.items.bulkAdd(data.map((i: any) => ({ ...i, synced: 1 })));
      }
      if (transRes.ok) {
        const data = await transRes.json();
        setTransports(data);
        console.log("App: syncing transports to local DB");
        await db.transports.where('synced').equals(1).delete();
        await db.transports.bulkAdd(data.map((t: any) => ({ ...t, synced: 1 })));
      }
      if (challanRes.ok) {
        const data = await challanRes.json();
        setChallans(data);
        console.log("App: syncing challans to local DB");
        await db.challans.where('synced').equals(1).delete();
        await db.challans.bulkAdd(data.map((c: any) => ({ ...c, synced: 1 })));
      }
      if (payRes.ok) {
        const data = await payRes.json();
        setPaymentMasters(data);
        console.log("App: syncing payment masters to local DB");
        await db.paymentMasters.where('synced').equals(1).delete();
        await db.paymentMasters.bulkAdd(data.map((p: any) => ({ ...p, synced: 1 })));
      }
      if (accRes.ok) {
        const data = await accRes.json();
        setAccounts(data);
        console.log("App: syncing accounts to local DB");
        await db.accounts.where('synced').equals(1).delete();
        await db.accounts.bulkAdd(data.map((a: any) => ({ ...a, synced: 1 })));
      }
      if (vchRes.ok) {
        const data = await vchRes.json();
        setVouchers(data);
        console.log("App: syncing vouchers to local DB");
        await db.vouchers.where('synced').equals(1).delete();
        await db.vouchers.bulkAdd(data.map((v: any) => ({ ...v, synced: 1 })));
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (waRes.ok) {
        const data = await waRes.json();
        setWhatsappLogs(data);
      }
      if (reportRes && reportRes.ok) {
        const data = await reportRes.json();
        setReportData(data);
      }
      
      console.log("App: syncData starting");
      if (navigator.onLine) syncData();
    } catch (error) {
      console.error("Error fetching data:", error);
      console.log("App: attempting to load from local DB due to error");
      const [localCustomers, localItems, localChallans, localTransports, localPayments, localAccounts, localVouchers] = await Promise.all([
        db.customers.toArray(),
        db.items.toArray(),
        db.challans.toArray(),
        db.transports.toArray(),
        db.paymentMasters.toArray(),
        db.accounts.toArray(),
        db.vouchers.toArray()
      ]);
      
      if (localCustomers.length > 0) setCustomers(localCustomers as any);
      if (localItems.length > 0) setItems(localItems as any);
      if (localChallans.length > 0) setChallans(localChallans as any);
      if (localTransports.length > 0) setTransports(localTransports as any);
      if (localPayments.length > 0) setPaymentMasters(localPayments as any);
      if (localAccounts.length > 0) setAccounts(localAccounts as any);
      if (localVouchers.length > 0) setVouchers(localVouchers as any);
    } finally {
      console.log("App: fetchData finally, setting loading to false");
      clearTimeout(timeout);
      setLoading(false);
    }
  };

  const syncData = async () => {
    if (!navigator.onLine || isSyncing) return;
    setIsSyncing(true);
    try {
      const queue = await db.syncQueue.orderBy('timestamp').toArray();
      for (const item of queue) {
        try {
          let res;
          const headers = { "Content-Type": "application/json" };
          
          switch (item.type) {
            case 'CREATE_CUSTOMER':
              res = await fetch("/api/customers", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
            case 'CREATE_ITEM':
              res = await fetch("/api/items", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
            case 'UPDATE_ITEM':
              res = await fetch(`/api/items/${item.data.id}`, { method: "PUT", headers, body: JSON.stringify(item.data) });
              break;
            case 'CREATE_CHALLAN':
              res = await fetch("/api/challans", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
            case 'UPDATE_CHALLAN':
              res = await fetch(`/api/challans/${item.data.id}`, { method: "PUT", headers, body: JSON.stringify(item.data) });
              break;
            case 'CREATE_TRANSPORT':
              res = await fetch("/api/transports", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
            case 'CREATE_PAYMENT_MASTER':
              res = await fetch("/api/payment-masters", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
            case 'UPDATE_PAYMENT_MASTER':
              res = await fetch(`/api/payment-masters/${item.data.id}`, { method: "PUT", headers, body: JSON.stringify(item.data) });
              break;
            case 'DELETE_PAYMENT_MASTER':
              res = await fetch(`/api/payment-masters/${item.data.id}`, { method: "DELETE" });
              break;
            case 'CREATE_ACCOUNT':
              res = await fetch("/api/accounts", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
            case 'UPDATE_ACCOUNT':
              res = await fetch(`/api/accounts/${item.data.id}`, { method: "PUT", headers, body: JSON.stringify(item.data) });
              break;
            case 'CREATE_VOUCHER':
              res = await fetch("/api/vouchers", { method: "POST", headers, body: JSON.stringify(item.data) });
              break;
          }

          if (res && (res.ok || res.status === 409)) {
            // 409 Conflict means it's already on the server, so we can remove from queue
            await db.syncQueue.delete(item.id!);
          } else if (res && res.status >= 400 && res.status < 500) {
            // Client error, maybe invalid data. Log it and remove to avoid blocking the queue
            console.error(`Sync failed for ${item.type} with status ${res.status}. Data might be invalid.`, item.data);
            await db.syncQueue.delete(item.id!);
          }
        } catch (e) {
          console.error(`Sync item failed for ${item.type}:`, e);
          break; // Stop processing queue if network fails again
        }
      }
      if (queue.length > 0) fetchData();
    } finally {
      setIsSyncing(false);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch("/api/activity-logs");
      if (res.ok) setActivityLogs(await res.json());
    } catch (e) { console.error(e); }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncData();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (user) {
      fetchData();
      fetchLogs();
      fetchBackups();
    }
  }, [user, dateRange, activeTab]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!user) return; // Only allow shortcuts when logged in

      // Command Palette: Ctrl+K or Cmd+K or ?
      if (((e.ctrlKey || e.metaKey) && e.key === 'k') || (e.key === '?' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName))) {
        e.preventDefault();
        setIsCommandPaletteOpen(prev => !prev);
      }

      // Quick Tab Switching: Alt + 1-9
      if (e.altKey && e.key >= '1' && e.key <= '9') {
        const index = parseInt(e.key) - 1;
        if (tabs[index]) {
          setActiveTab(tabs[index].id as any);
        }
      }

      // Quick Actions
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openTab('challan', 'New Challan', FileText);
      }
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        openTab('dashboard', 'Dashboard', LayoutDashboard);
      }
      if (e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        openTab('history', 'Challan History', History);
      }
      if (e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        openTab('settings', 'Settings', SettingsIcon);
      }
      if (e.altKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        openTab('items', 'Items', Package);
      }
      if (e.altKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        openTab('payments', 'Payments', CreditCard);
      }
      if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        openTab('accounting', 'Accounting', IndianRupee);
      }
      if (e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        openTab('reports', 'Reports', BarChart3);
      }
      if (e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        openTab('masters', 'Masters', Database);
      }
      if (e.altKey && e.key.toLowerCase() === 'q') {
        e.preventDefault();
        handleLogout();
      }
      if (e.altKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        syncData();
        showToast("Syncing data...", 'info');
      }

      // Search: /
      if (e.key === '/' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault();
        const searchInput = document.querySelector('header input') as HTMLInputElement;
        if (searchInput) searchInput.focus();
      }

      // Escape to close
      if (e.key === 'Escape') {
        setIsCommandPaletteOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [tabs]);

  // --- AUTH HANDLERS ---
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginData)
      });
      if (res.ok) {
        const userData = await res.json();
        setUser(userData);
        localStorage.setItem("user", JSON.stringify(userData));
        showToast(`Welcome back, ${userData.username}!`, 'success');
      } else {
        showToast("Invalid username or password", 'error');
      }
    } catch (e) { showToast("Login failed", 'error'); }
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem("user");
    showToast("Logged out successfully", 'info');
  };

  const handlePurchaseUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingPurchase(true);
    const formData = new FormData();
    formData.append("invoice", file);

    try {
      const res = await fetch("/api/purchases/upload", {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      setExtractedPurchase(data);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setIsUploadingPurchase(false);
    }
  };

  const confirmPurchase = async () => {
    if (!extractedPurchase) return;

    try {
      const res = await fetch("/api/purchases/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...extractedPurchase, userId: user?.id })
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      alert("Purchase invoice confirmed and stock updated!");
      setExtractedPurchase(null);
      setPurchaseFile(null);
      setActiveTab("items");
    } catch (err: any) {
      alert(err.message);
    }
  };

  const downloadCSV = (data: any[], filename: string) => {
    if (!data || data.length === 0) return;
    const headers = Object.keys(data[0]).join(",");
    const rows = data.map(row => 
      Object.values(row).map(val => `"${val}"`).join(",")
    ).join("\n");
    const csvContent = "data:text/csv;charset=utf-8," + headers + "\n" + rows;
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${filename}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // --- RBAC HELPER ---
  // --- COMPONENTS ---
  const SearchableSelect = <T extends { id: number; name: string; [key: string]: any }>({ 
    options, 
    onSelect, 
    placeholder, 
    label,
    onCreateNew,
    value,
    displayValue,
    icon: Icon,
    containerRef: externalRef
  }: { 
    options: T[]; 
    onSelect: (item: T) => void; 
    placeholder: string;
    label?: string;
    onCreateNew?: () => void;
    value?: number | null;
    displayValue?: string;
    icon?: any;
    containerRef?: React.RefObject<HTMLDivElement>;
  }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const internalRef = useRef<HTMLDivElement>(null);
    const containerRef = externalRef || internalRef;

    const filtered = options.filter(opt => 
      opt.name.toLowerCase().includes(search.toLowerCase()) ||
      (opt.phone && opt.phone.includes(search)) ||
      (opt.customer_no && opt.customer_no.toLowerCase().includes(search.toLowerCase())) ||
      (opt.item_code && opt.item_code.toLowerCase().includes(search.toLowerCase()))
    );

    useEffect(() => {
      const handleClickOutside = (event: MouseEvent) => {
        if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
          setIsOpen(false);
        }
      };
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    return (
      <div className="relative" ref={containerRef}>
        {label && <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block mb-2">{label}</label>}
        <div className="flex gap-2">
          <div className="relative flex-1">
            <div 
              tabIndex={0}
              role="button"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsOpen(!isOpen);
                }
              }}
              onClick={() => setIsOpen(!isOpen)}
              className="w-full bg-white border border-slate-200 rounded-xl px-4 py-3 cursor-pointer flex items-center justify-between hover:border-brand-primary/50 focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary outline-none transition-all group shadow-sm"
            >
              <div className="flex items-center gap-3 overflow-hidden">
                {Icon && <Icon className="w-4 h-4 text-slate-400 group-hover:text-brand-primary transition-colors" />}
                <span className={`truncate ${displayValue ? "text-slate-900 font-semibold" : "text-slate-400"}`}>
                  {displayValue || placeholder}
                </span>
              </div>
              <Search className="w-4 h-4 text-slate-400" />
            </div>

            <AnimatePresence>
              {isOpen && (
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-[100] overflow-hidden"
                >
                  <div className="p-3 border-b border-slate-100 bg-slate-50/50">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        autoFocus
                        type="text" 
                        placeholder="Type to search..."
                        className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && filtered.length > 0) {
                            e.preventDefault();
                            onSelect(filtered[0]);
                            setIsOpen(false);
                            setSearch("");
                          }
                        }}
                      />
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto custom-scrollbar">
                    {filtered.length > 0 ? (
                      filtered.map(opt => (
                        <button
                          key={opt.id}
                          onClick={() => {
                            onSelect(opt);
                            setIsOpen(false);
                            setSearch("");
                          }}
                          className="w-full px-4 py-3 text-left hover:bg-slate-50 flex flex-col border-b border-slate-100 last:border-0 transition-colors group"
                        >
                          <span className="font-bold text-sm text-slate-900 group-hover:text-brand-primary transition-colors">{opt.name}</span>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            {opt.city && <span className="text-[10px] text-brand-primary font-bold uppercase tracking-widest">{opt.city}</span>}
                            {opt.phone && <span className="text-[10px] text-slate-500 font-bold tracking-widest">{opt.phone}</span>}
                            {opt.item_code && <span className="text-[10px] text-brand-secondary font-bold tracking-widest bg-brand-secondary/10 px-1.5 py-0.5 rounded">{opt.item_code}</span>}
                            {opt.stock !== undefined && (
                              <span className={`text-[10px] font-bold uppercase tracking-widest ${opt.stock > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                Stock: {opt.stock}
                              </span>
                            )}
                            {opt.selling_price !== undefined && (
                              <span className="text-[10px] text-brand-secondary font-bold uppercase tracking-widest">
                                ₹{opt.selling_price}
                              </span>
                            )}
                          </div>
                        </button>
                      ))
                    ) : (
                      <div className="p-8 text-center">
                        <div className="flex flex-col items-center gap-2 text-slate-400">
                          <Search className="w-8 h-8 opacity-20" />
                          <p className="text-sm font-medium">No results found</p>
                        </div>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {onCreateNew && (
            <button 
              onClick={onCreateNew}
              className="px-4 bg-slate-50 text-brand-primary rounded-xl hover:bg-brand-primary hover:text-white transition-all border border-slate-200 flex items-center justify-center shadow-sm active:scale-95"
              title="Create New (Alt+C)"
            >
              <Plus className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const can = (action: string) => {
    if (!user) return false;
    if (user.role === 'Admin') return true;
    if (user.role === 'Staff') {
      const restricted = ['cancel', 'backup', 'restore', 'delete_master', 'edit_master', 'user_management', 'migration', 'delete'];
      return !restricted.includes(action);
    }
    if (user.role === 'Viewer') {
      const allowed = ['view', 'search'];
      return allowed.includes(action);
    }
    return false;
  };

  // --- HANDLERS ---
  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (!navigator.onLine) {
        const accountData = { ...accountForm, synced: 0 };
        await db.accounts.add(accountData as any);
        await db.syncQueue.add({
          type: 'CREATE_ACCOUNT',
          data: { ...accountForm, userId: user?.id },
          timestamp: new Date().toISOString()
        });
        alert("Account created locally (Offline). Will sync when online.");
        setShowModal(null);
        setAccountForm({ name: "", type: "Cash", opening_balance: "", notes: "" });
        fetchAccountingData();
        return;
      }

      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...accountForm, userId: user?.id })
      });
      if (res.ok) {
        setShowModal(null);
        setAccountForm({ name: "", type: "Cash", opening_balance: "", notes: "" });
        fetchAccountingData();
      }
    } catch (e) { console.error(e); }
  };

  const handleCancelVoucher = async (id: number) => {
    const reason = prompt("Reason for cancellation:");
    if (!reason) return;
    try {
      const res = await fetch(`/api/vouchers/${id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, userId: user?.id })
      });
      if (res.ok) {
        fetchAccountingData();
      } else {
        alert("Failed to cancel voucher");
      }
    } catch (e) { console.error(e); }
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    // Validate entries
    const debitTotal = newVoucher.entries.reduce((sum, e) => sum + Number(e.debit), 0);
    const creditTotal = newVoucher.entries.reduce((sum, e) => sum + Number(e.credit), 0);
    
    if (Math.abs(debitTotal - creditTotal) > 0.01) {
      alert("Voucher is not balanced! Debit total must equal Credit total.");
      return;
    }

    try {
      if (!navigator.onLine) {
        const voucherData = { ...newVoucher, total_amount: debitTotal, synced: 0 };
        await db.vouchers.add(voucherData as any);
        await db.syncQueue.add({
          type: 'CREATE_VOUCHER',
          data: { ...newVoucher, total_amount: debitTotal, userId: user?.id },
          timestamp: new Date().toISOString()
        });
        alert("Voucher created locally (Offline). Will sync when online.");
        setShowVoucherModal(false);
        fetchAccountingData();
        return;
      }

      const res = await fetch("/api/vouchers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newVoucher, total_amount: debitTotal, userId: user?.id })
      });
      if (res.ok) {
        setShowVoucherModal(false);
        fetchAccountingData();
      }
    } catch (e) { console.error(e); }
  };

  // --- MASTER PAYMENTS ---
  const MasterPayments = () => {
    const [queue, setQueue] = useState<any[]>([]);
    const [payments, setPayments] = useState<any[]>([]);
    const [auditResult, setAuditResult] = useState<any>(null);
    const [isProcessingAll, setIsProcessingAll] = useState(false);
    const [filters, setFilters] = useState({
      startDate: format(new Date(), "yyyy-MM-01"),
      endDate: format(new Date(), "yyyy-MM-dd"),
      customerId: "",
      status: "",
      reported: ""
    });

    const fetchPayments = async () => {
      const params = new URLSearchParams(filters);
      const res = await fetch(`/api/master-payments?${params}`);
      if (res.ok) {
        const data = await res.json();
        setPayments(data);
      }
    };

    useEffect(() => {
      if (masterPaymentsSubTab === "Reports") {
        fetchPayments();
      }
    }, [masterPaymentsSubTab, filters]);

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files;
      if (!files) return;
      
      const newItems = Array.from(files).map(file => ({
        id: Math.random().toString(36).substr(2, 9),
        file,
        preview: URL.createObjectURL(file),
        status: 'pending',
        ocrData: null
      }));
      
      setQueue(prev => [...prev, ...newItems]);
    };

    const processItem = async (itemId: string) => {
      const item = queue.find(i => i.id === itemId);
      if (!item || item.status === 'processing') return;

      setQueue(prev => prev.map(i => i.id === itemId ? { ...i, status: 'processing' } : i));

      try {
        const formData = new FormData();
        formData.append('image', item.file);
        
        const res = await fetch('/api/payment/ocr', {
          method: 'POST',
          body: formData
        });
        
        if (res.ok) {
          const data = await res.json();
          setQueue(prev => prev.map(i => i.id === itemId ? { 
            ...i, 
            status: 'completed', 
            ocrData: {
              ...data.paymentData,
              proof_url: data.proofUrl,
              matches: data.matches,
              customerId: "", // User must select
              payee: data.paymentData.payee || ""
            } 
          } : i));
        } else {
          setQueue(prev => prev.map(i => i.id === itemId ? { ...i, status: 'error' } : i));
        }
      } catch (err) {
        console.error(err);
        setQueue(prev => prev.map(i => i.id === itemId ? { ...i, status: 'error' } : i));
      }
    };

    const fetchQueueItemMatches = async (itemId: string, amount: number) => {
      try {
        const res = await fetch(`/api/payment/find-matches?amount=${amount}`);
        if (res.ok) {
          const matches = await res.json();
          setQueue(prev => prev.map(i => i.id === itemId ? { 
            ...i, 
            ocrData: { ...i.ocrData, matches } 
          } : i));
        }
      } catch (e) { console.error(e); }
    };

    const handleQueueItemMatch = (itemId: string, match: any) => {
      setQueue(prev => prev.map(i => i.id === itemId ? { 
        ...i, 
        ocrData: { 
          ...i.ocrData, 
          customerId: match.customer_id,
          amount: match.total_amount
        } 
      } : i));
    };

    const processAll = async () => {
      setIsProcessingAll(true);
      const pending = queue.filter(i => i.status === 'pending');
      for (const item of pending) {
        await processItem(item.id);
      }
      setIsProcessingAll(false);
    };

    const savePayment = async (itemId: string) => {
      const item = queue.find(i => i.id === itemId);
      if (!item || !item.ocrData || !item.ocrData.customerId) {
        alert("Please select a customer first");
        return;
      }

      const res = await fetch('/api/master-payments/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payments: [{
            ...item.ocrData,
            created_by: user.id
          }],
          userId: user.id
        })
      });

      if (res.ok) {
        const result = await res.json();
        if (result.errors.length > 0) {
          alert(`Error: ${result.errors[0].error}`);
        } else {
          setQueue(prev => prev.filter(i => i.id !== itemId));
        }
      }
    };

    const markAsReported = async () => {
      const selectedIds = payments.filter(p => !p.reported).map(p => p.id);
      if (selectedIds.length === 0) return;

      const res = await fetch('/api/master-payments/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentIds: selectedIds })
      });

      if (res.ok) {
        fetchPayments();
      }
    };

    const handleAuditUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      const formData = new FormData();
      formData.append('file', file);
      formData.append('startDate', filters.startDate);
      formData.append('endDate', filters.endDate);

      const res = await fetch('/api/master-payments/audit-compare', {
        method: 'POST',
        body: formData
      });

      if (res.ok) {
        const data = await res.json();
        setAuditResult(data);
      }
    };

    return (
      <div className="flex-1 flex flex-col h-full bg-slate-50">
        <div className="bg-white border-b border-slate-200 px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Shield className="w-6 h-6 text-brand-primary" />
            <h2 className="text-xl font-bold text-slate-900">Master Payment System</h2>
          </div>
          <div className="flex bg-slate-100 p-1 rounded-xl">
            {["Queue", "Reports", "Audit"].map((tab: any) => (
              <button
                key={tab}
                onClick={() => setMasterPaymentsSubTab(tab)}
                className={`px-6 py-2 rounded-lg text-sm font-bold transition-all ${
                  masterPaymentsSubTab === tab 
                    ? "bg-white text-brand-primary shadow-sm" 
                    : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-8">
          {masterPaymentsSubTab === "Queue" && (
            <div className="max-w-6xl mx-auto space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-1 space-y-6">
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                    <h3 className="text-sm font-bold text-slate-900 mb-4 uppercase tracking-widest">Input Methods</h3>
                    <div className="space-y-3">
                      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl hover:border-brand-primary hover:bg-brand-primary/5 transition-all cursor-pointer group">
                        <Upload className="w-8 h-8 text-slate-400 group-hover:text-brand-primary mb-2" />
                        <span className="text-xs font-bold text-slate-500 group-hover:text-brand-primary">Upload Images</span>
                        <input type="file" multiple accept="image/*" className="hidden" onChange={handleFileUpload} />
                      </label>
                      <div 
                        className="w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl flex flex-col items-center justify-center text-slate-400 hover:border-brand-primary hover:bg-brand-primary/5 transition-all cursor-pointer group"
                        onPaste={(e) => {
                          const items = e.clipboardData.items;
                          for (const item of items) {
                            if (item.type.indexOf("image") !== -1) {
                              const file = item.getAsFile();
                              if (file) {
                                const newItem = {
                                  id: Math.random().toString(36).substr(2, 9),
                                  file,
                                  preview: URL.createObjectURL(file),
                                  status: 'pending',
                                  ocrData: null
                                };
                                setQueue(prev => [...prev, newItem]);
                              }
                            }
                          }
                        }}
                      >
                        <ClipboardList className="w-8 h-8 mb-2 group-hover:text-brand-primary" />
                        <span className="text-xs font-bold text-slate-500 group-hover:text-brand-primary">Paste Screenshot (Ctrl+V)</span>
                      </div>
                    </div>
                    {queue.length > 0 && (
                      <button 
                        onClick={processAll}
                        disabled={isProcessingAll || queue.every(i => i.status !== 'pending')}
                        className="w-full mt-6 bg-brand-primary text-white font-bold py-3 rounded-xl shadow-lg shadow-brand-primary/20 hover:brightness-110 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                      >
                        {isProcessingAll ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
                        Process All ({queue.filter(i => i.status === 'pending').length})
                      </button>
                    )}
                  </div>
                </div>

                <div className="md:col-span-2 space-y-4">
                  {queue.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
                      <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                        <ImageIcon className="w-8 h-8 text-slate-300" />
                      </div>
                      <h3 className="text-lg font-bold text-slate-900">No images in queue</h3>
                      <p className="text-sm text-slate-500 mt-1">Upload or paste screenshots to start processing</p>
                    </div>
                  ) : (
                    queue.map(item => (
                      <motion.div 
                        layout
                        key={item.id} 
                        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex gap-6"
                      >
                        <div className="w-32 h-32 rounded-xl overflow-hidden border border-slate-100 flex-shrink-0">
                          <img src={item.preview} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                              {item.status === 'pending' && <Clock className="w-4 h-4 text-amber-500" />}
                              {item.status === 'processing' && <RefreshCw className="w-4 h-4 text-brand-primary animate-spin" />}
                              {item.status === 'completed' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                              {item.status === 'error' && <AlertCircle className="w-4 h-4 text-rose-500" />}
                              <span className="text-xs font-bold uppercase tracking-widest text-slate-500">{item.status}</span>
                            </div>
                            <button 
                              onClick={() => setQueue(prev => prev.filter(i => i.id !== item.id))}
                              className="text-slate-400 hover:text-rose-500 transition-colors"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>

                          {item.status === 'completed' && item.ocrData ? (
                            <div className="grid grid-cols-2 gap-4">
                              <div className="space-y-3">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
                                    Customer
                                    <span className="text-[8px] font-black text-slate-300">MANUAL</span>
                                  </label>
                                  <select 
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none focus:ring-2 focus:ring-brand-primary/20"
                                    value={item.ocrData.customerId}
                                    onChange={(e) => setQueue(prev => prev.map(i => i.id === item.id ? { ...i, ocrData: { ...i.ocrData, customerId: e.target.value } } : i))}
                                  >
                                    <option value="">Select Customer</option>
                                    {customers.map(c => (
                                      <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
                                    UTR / Ref ID
                                    {item.ocrData.confidence?.utr !== undefined && (
                                      <span className={`px-1 rounded text-[8px] font-black ${
                                        item.ocrData.confidence.utr >= 90 ? 'text-green-600 bg-green-50' : 
                                        item.ocrData.confidence.utr >= 70 ? 'text-amber-600 bg-amber-50' : 
                                        'text-red-600 bg-red-50'
                                      }`}>
                                        {item.ocrData.confidence.utr}% CONF
                                      </span>
                                    )}
                                  </label>
                                  <input 
                                    type="text"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold"
                                    value={item.ocrData.reference_id}
                                    onChange={(e) => setQueue(prev => prev.map(i => i.id === item.id ? { ...i, ocrData: { ...i.ocrData, reference_id: e.target.value } } : i))}
                                  />
                                </div>
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
                                    Sender Name
                                    {item.ocrData.confidence?.sender_name !== undefined && (
                                      <span className={`px-1 rounded text-[8px] font-black ${
                                        item.ocrData.confidence.sender_name >= 90 ? 'text-green-600 bg-green-50' : 
                                        item.ocrData.confidence.sender_name >= 70 ? 'text-amber-600 bg-amber-50' : 
                                        'text-red-600 bg-red-50'
                                      }`}>
                                        {item.ocrData.confidence.sender_name}% CONF
                                      </span>
                                    )}
                                  </label>
                                  <input 
                                    type="text"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold"
                                    value={item.ocrData.payee}
                                    onChange={(e) => setQueue(prev => prev.map(i => i.id === item.id ? { ...i, ocrData: { ...i.ocrData, payee: e.target.value } } : i))}
                                  />
                                </div>
                              </div>
                              <div className="space-y-3">
                                <div>
                                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
                                    Amount
                                    {item.ocrData.confidence?.amount !== undefined && (
                                      <span className={`px-1 rounded text-[8px] font-black ${
                                        item.ocrData.confidence.amount >= 90 ? 'text-green-600 bg-green-50' : 
                                        item.ocrData.confidence.amount >= 70 ? 'text-amber-600 bg-amber-50' : 
                                        'text-red-600 bg-red-50'
                                      }`}>
                                        {item.ocrData.confidence.amount}% CONF
                                      </span>
                                    )}
                                  </label>
                                  <input 
                                    type="number"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold"
                                    value={item.ocrData.amount}
                                    onChange={(e) => {
                                      const newAmount = Number(e.target.value);
                                      setQueue(prev => prev.map(i => i.id === item.id ? { ...i, ocrData: { ...i.ocrData, amount: newAmount } } : i));
                                      if (newAmount > 0) fetchQueueItemMatches(item.id, newAmount);
                                    }}
                                  />
                                </div>
                                <div className="flex items-end h-full pb-1 gap-2">
                                  <div className="flex-1">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
                                      Date
                                      {item.ocrData.confidence?.date !== undefined && (
                                        <span className={`px-1 rounded text-[8px] font-black ${
                                          item.ocrData.confidence.date >= 90 ? 'text-green-600 bg-green-50' : 
                                          item.ocrData.confidence.date >= 70 ? 'text-amber-600 bg-amber-50' : 
                                          'text-red-600 bg-red-50'
                                        }`}>
                                          {item.ocrData.confidence.date}% CONF
                                        </span>
                                      )}
                                    </label>
                                    <input 
                                      type="text"
                                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold"
                                      value={item.ocrData.date}
                                      onChange={(e) => setQueue(prev => prev.map(i => i.id === item.id ? { ...i, ocrData: { ...i.ocrData, date: e.target.value } } : i))}
                                    />
                                  </div>
                                  <button 
                                    onClick={() => savePayment(item.id)}
                                    className="bg-emerald-500 text-white font-bold px-4 py-2 rounded-lg shadow-lg shadow-emerald-500/20 hover:brightness-110 transition-all flex items-center justify-center gap-2"
                                  >
                                    <Save className="w-4 h-4" />
                                    Save
                                  </button>
                                </div>
                              </div>

                              {item.ocrData.matches && item.ocrData.matches.length > 0 && (
                                <div className="mt-4 pt-4 border-t border-slate-100">
                                  <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2 flex items-center gap-2">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                    Potential Matches ({item.ocrData.matches.length})
                                  </h4>
                                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                                    {item.ocrData.matches.map((match: any) => (
                                      <button
                                        key={match.id}
                                        onClick={() => handleQueueItemMatch(item.id, match)}
                                        className={`flex-shrink-0 p-2 rounded-xl border transition-all text-left w-48 ${
                                          item.ocrData.customerId == match.customer_id && item.ocrData.amount == match.total_amount
                                            ? 'bg-emerald-50 border-emerald-200 ring-2 ring-emerald-500/20'
                                            : 'bg-white border-slate-100 hover:border-brand-primary'
                                        }`}
                                      >
                                        <div className="flex justify-between items-start mb-1">
                                          <p className="text-[10px] font-bold text-slate-900 truncate">{match.challan_no}</p>
                                          <p className="text-[10px] font-black text-brand-primary">₹{match.total_amount.toLocaleString()}</p>
                                        </div>
                                        <p className="text-[8px] font-bold text-slate-500 truncate">{match.customer_name}</p>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : item.status === 'pending' ? (
                            <button 
                              onClick={() => processItem(item.id)}
                              className="bg-brand-primary/10 text-brand-primary font-bold px-4 py-2 rounded-lg hover:bg-brand-primary hover:text-white transition-all text-sm"
                            >
                              Process Image
                            </button>
                          ) : null}
                        </div>
                      </motion.div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {masterPaymentsSubTab === "Reports" && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-slate-400" />
                  <input 
                    type="date" 
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none"
                    value={filters.startDate}
                    onChange={(e) => setFilters(prev => ({ ...prev, startDate: e.target.value }))}
                  />
                  <span className="text-slate-400">to</span>
                  <input 
                    type="date" 
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none"
                    value={filters.endDate}
                    onChange={(e) => setFilters(prev => ({ ...prev, endDate: e.target.value }))}
                  />
                </div>
                <select 
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none"
                  value={filters.customerId}
                  onChange={(e) => setFilters(prev => ({ ...prev, customerId: e.target.value }))}
                >
                  <option value="">All Customers</option>
                  {customers.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select 
                  className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none"
                  value={filters.reported}
                  onChange={(e) => setFilters(prev => ({ ...prev, reported: e.target.value }))}
                >
                  <option value="">Report Status</option>
                  <option value="NO">Not Reported</option>
                  <option value="YES">Reported</option>
                </select>
                <button 
                  onClick={markAsReported}
                  className="ml-auto bg-brand-secondary text-white font-bold px-6 py-2 rounded-xl shadow-lg shadow-brand-secondary/20 hover:brightness-110 transition-all flex items-center gap-2"
                >
                  <FileCode className="w-4 h-4" />
                  Generate & Mark Reported
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Date</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Customer</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Ref ID</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Amount</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Payee</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Reported</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map(p => {
                      const confidence = p.confidence ? (typeof p.confidence === 'string' ? JSON.parse(p.confidence) : p.confidence) : null;
                      return (
                        <tr key={p.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-sm font-bold text-slate-900">{p.date}</span>
                              {confidence?.date !== undefined && (
                                <span className={`px-1 rounded text-[8px] font-black w-fit mt-1 ${
                                  confidence.date >= 90 ? 'text-green-600 bg-green-50' : 
                                  confidence.date >= 70 ? 'text-amber-600 bg-amber-50' : 
                                  'text-red-600 bg-red-50'
                                }`}>
                                  {confidence.date}% CONF
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4 text-sm font-bold text-slate-600">{p.customer_name}</td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-sm font-mono text-slate-500">{p.reference_id}</span>
                              {confidence?.utr !== undefined && (
                                <span className={`px-1 rounded text-[8px] font-black w-fit mt-1 ${
                                  confidence.utr >= 90 ? 'text-green-600 bg-green-50' : 
                                  confidence.utr >= 70 ? 'text-amber-600 bg-amber-50' : 
                                  'text-red-600 bg-red-50'
                                }`}>
                                  {confidence.utr}% CONF
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-sm font-bold text-brand-primary">₹{p.amount.toLocaleString()}</span>
                              {confidence?.amount !== undefined && (
                                <span className={`px-1 rounded text-[8px] font-black w-fit mt-1 ${
                                  confidence.amount >= 90 ? 'text-green-600 bg-green-50' : 
                                  confidence.amount >= 70 ? 'text-amber-600 bg-amber-50' : 
                                  'text-red-600 bg-red-50'
                                }`}>
                                  {confidence.amount}% CONF
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="flex flex-col">
                              <span className="text-sm text-slate-500">{p.payee}</span>
                              {confidence?.sender_name !== undefined && (
                                <span className={`px-1 rounded text-[8px] font-black w-fit mt-1 ${
                                  confidence.sender_name >= 90 ? 'text-green-600 bg-green-50' : 
                                  confidence.sender_name >= 70 ? 'text-amber-600 bg-amber-50' : 
                                  'text-red-600 bg-red-50'
                                }`}>
                                  {confidence.sender_name}% CONF
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span className={`px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${
                              p.status === 'Completed' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                            }`}>
                              {p.status}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            {p.reported === 'YES' ? (
                              <div className="flex flex-col">
                                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest">YES</span>
                                <span className="text-[9px] text-slate-400">{p.reported_date}</span>
                              </div>
                            ) : (
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">NO</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {masterPaymentsSubTab === "Audit" && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-sm">
                <div className="w-16 h-16 bg-brand-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <FileText className="w-8 h-8 text-brand-primary" />
                </div>
                <h3 className="text-lg font-bold text-slate-900">Audit Comparison</h3>
                <p className="text-sm text-slate-500 mt-1 mb-6">Upload agent Excel file to compare with system data</p>
                
                <div className="flex items-center justify-center gap-4 mb-8">
                  <div className="text-left">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Start Date</label>
                    <input 
                      type="date" 
                      className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none"
                      value={filters.startDate}
                      onChange={(e) => setFilters(prev => ({ ...prev, startDate: e.target.value }))}
                    />
                  </div>
                  <div className="text-left">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">End Date</label>
                    <input 
                      type="date" 
                      className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm font-bold outline-none"
                      value={filters.endDate}
                      onChange={(e) => setFilters(prev => ({ ...prev, endDate: e.target.value }))}
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 bg-brand-primary text-white font-bold px-8 py-3 rounded-xl shadow-lg shadow-brand-primary/20 hover:brightness-110 transition-all cursor-pointer">
                  <Upload className="w-5 h-5" />
                  Select Agent Excel File
                  <input type="file" accept=".xlsx,.xls" className="hidden" onChange={handleAuditUpload} />
                </label>
              </div>

              {auditResult && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                      <h4 className="text-sm font-bold text-rose-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" />
                        Mismatches ({auditResult.mismatched.length})
                      </h4>
                      <div className="space-y-3">
                        {auditResult.mismatched.map((m: any, idx: number) => (
                          <div key={idx} className="p-3 bg-rose-50 rounded-lg border border-rose-100">
                            <div className="flex justify-between items-start">
                              <p className="text-xs font-bold text-slate-900">Ref: {m.reference_id}</p>
                              {m.confidence?.amount !== undefined && (
                                <span className={`px-1 rounded text-[8px] font-black w-fit mt-1 ${
                                  m.confidence.amount >= 90 ? 'text-green-600 bg-green-50' : 
                                  m.confidence.amount >= 70 ? 'text-amber-600 bg-amber-50' : 
                                  'text-red-600 bg-red-50'
                                }`}>
                                  {m.confidence.amount}% CONF
                                </span>
                              )}
                            </div>
                            <div className="flex justify-between mt-1">
                              <span className="text-[10px] text-slate-500">System: ₹{m.systemAmount}</span>
                              <span className="text-[10px] text-rose-600 font-bold">Agent: ₹{m.agentAmount}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                      <h4 className="text-sm font-bold text-amber-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4" />
                        Missing in System ({auditResult.missingInSystem.length})
                      </h4>
                      <div className="space-y-3">
                        {auditResult.missingInSystem.map((m: any, idx: number) => (
                          <div key={idx} className="p-3 bg-amber-50 rounded-lg border border-amber-100">
                            <p className="text-xs font-bold text-slate-900">Ref: {m.reference_id}</p>
                            <p className="text-[10px] text-amber-600 font-bold">Amount: ₹{m.amount}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                      <h4 className="text-sm font-bold text-slate-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <FileX className="w-4 h-4" />
                        Missing in Agent ({auditResult.missingInAgent.length})
                      </h4>
                      <div className="space-y-3">
                        {auditResult.missingInAgent.map((m: any, idx: number) => (
                          <div key={idx} className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <div className="flex justify-between items-start">
                              <p className="text-xs font-bold text-slate-900">Ref: {m.reference_id}</p>
                              {m.confidence?.amount !== undefined && (
                                <span className={`px-1 rounded text-[8px] font-black w-fit mt-1 ${
                                  m.confidence.amount >= 90 ? 'text-green-600 bg-green-50' : 
                                  m.confidence.amount >= 70 ? 'text-amber-600 bg-amber-50' : 
                                  'text-red-600 bg-red-50'
                                }`}>
                                  {m.confidence.amount}% CONF
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500">System Amount: ₹{m.systemAmount}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {auditResult.matched.length > 0 && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                      <h4 className="text-sm font-bold text-emerald-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        Matched Records ({auditResult.matched.length})
                      </h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        {auditResult.matched.slice(0, 12).map((m: any, idx: number) => (
                          <div key={idx} className="p-2 bg-emerald-50 rounded-lg border border-emerald-100 text-[10px]">
                            <p className="font-bold text-slate-900 truncate">Ref: {m.reference_id}</p>
                            <p className="text-emerald-600 font-bold">₹{m.systemAmount}</p>
                          </div>
                        ))}
                        {auditResult.matched.length > 12 && (
                          <div className="p-2 bg-slate-50 rounded-lg border border-slate-200 text-[10px] flex items-center justify-center italic text-slate-400">
                            + {auditResult.matched.length - 12} more...
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  const handleEditTransport = (trans: Transport) => {
    // Implementation for editing transport
    console.log("Edit transport:", trans);
  };

  const handleDeleteTransport = async (id: number) => {
    if (!confirm("Are you sure you want to delete this transport?")) return;
    try {
      const res = await fetch(`/api/transports/${id}`, { method: "DELETE" });
      if (res.ok) fetchData();
    } catch (e) { console.error(e); }
  };

  const handleCustomerSearch = async () => {
    if (!searchPhone) return;
    
    if (!navigator.onLine) {
      const data = await db.customers.where('phone').equals(searchPhone).first();
      if (data) {
        setSelectedCustomer(data as any);
        setNewChallan(prev => ({ ...prev, customer_id: data.id! }));
      } else {
        setSelectedCustomer(null);
        if (can('create_master')) setShowCustomerModal(true);
      }
      return;
    }

    const res = await fetch(`/api/customers/phone/${searchPhone}`);
    const data = await res.json();
    if (data) {
      setSelectedCustomer(data);
      setNewChallan(prev => ({ ...prev, customer_id: data.id }));
    } else {
      setSelectedCustomer(null);
      if (can('create_master')) setShowCustomerModal(true);
    }
  };

  const handleBulkDeleteItems = async () => {
    if (selectedItemIds.length === 0) return;
    if (!confirm(`Are you sure you want to delete ${selectedItemIds.length} items?`)) return;
    
    try {
      const res = await fetch("/api/items/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedItemIds, userId: user?.id })
      });
      if (res.ok) {
        alert("Items deleted successfully");
        setSelectedItemIds([]);
        fetchData();
      } else {
        const error = await res.json();
        alert(error.error || "Failed to delete items");
      }
    } catch (e) { console.error(e); }
  };

  const handleBulkStockUpdate = async () => {
    if (selectedItemIds.length === 0 || !bulkStockValue) return;
    
    try {
      const res = await fetch("/api/items/bulk-stock-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: selectedItemIds, qty: parseInt(bulkStockValue), userId: user?.id })
      });
      if (res.ok) {
        alert("Stock updated successfully");
        setSelectedItemIds([]);
        setBulkStockValue("");
        setShowModal(null);
        fetchData();
      } else {
        alert("Failed to update stock");
      }
    } catch (e) { console.error(e); }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const customerData = { ...newCustomer, synced: navigator.onLine ? 1 : 0 };
      
      if (!navigator.onLine) {
        if (editingCustomer) {
          await db.customers.update(editingCustomer.id, customerData as any);
          await db.syncQueue.add({
            type: 'UPDATE_CUSTOMER' as any,
            data: { ...newCustomer, id: editingCustomer.id },
            timestamp: new Date().toISOString()
          });
          showToast("Customer updated locally (Offline)", "info");
        } else {
          await db.customers.add(customerData as any);
          await db.syncQueue.add({
            type: 'CREATE_CUSTOMER',
            data: newCustomer,
            timestamp: new Date().toISOString()
          });
          showToast("Customer added locally (Offline)", "info");
        }
        setShowCustomerModal(false);
        setNewCustomer({ name: "", phone: "", city: "", address: "", gstin: "" });
        setEditingCustomer(null);
        fetchData();
        return;
      }

      const url = editingCustomer ? `/api/customers/${editingCustomer.id}` : "/api/customers";
      const method = editingCustomer ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newCustomer, userId: user?.id })
      });
      if (res.ok) {
        showToast(editingCustomer ? "Customer updated successfully" : "Customer added successfully", "success");
        fetchData();
        setShowCustomerModal(false);
        setNewCustomer({ name: "", phone: "", city: "", address: "", gstin: "" });
        setEditingCustomer(null);
      } else {
        const data = await res.json();
        showToast(data.error || "Failed to save customer", "error");
      }
    } catch (e) { 
      console.error(e);
      showToast("An error occurred", "error");
    }
  };

  const handleDeleteCustomer = async (id: number) => {
    if (!confirm("Are you sure you want to delete this customer? This will also delete their accounting record.")) return;
    
    try {
      const res = await fetch(`/api/customers/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id })
      });
      
      if (res.ok) {
        showToast("Customer deleted successfully", "success");
        fetchData();
      } else {
        const data = await res.json();
        showToast(data.error || "Failed to delete customer", "error");
      }
    } catch (e) {
      console.error(e);
      showToast("An error occurred", "error");
    }
  };

  const handleAddTransport = async () => {
    try {
      if (!navigator.onLine) {
        const transportData = { ...newTransport, synced: 0 };
        await db.transports.add(transportData as any);
        await db.syncQueue.add({
          type: 'CREATE_TRANSPORT',
          data: { ...newTransport, userId: user?.id },
          timestamp: new Date().toISOString()
        });
        alert("Transport added locally (Offline). Will sync when online.");
        setShowTransportModal(false);
        setNewTransport({ 
          name: "", 
          contact_person: "", 
          phone: "",
          follow_up_person_1: "",
          follow_up_person_1_phone: "",
          follow_up_person_2: "",
          follow_up_person_2_phone: ""
        });
        fetchData();
        return;
      }

      const res = await fetch("/api/transports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newTransport, userId: user?.id })
      });
      if (res.ok) {
        setShowTransportModal(false);
        setNewTransport({ 
          name: "", 
          contact_person: "", 
          phone: "",
          follow_up_person_1: "",
          follow_up_person_1_phone: "",
          follow_up_person_2: "",
          follow_up_person_2_phone: ""
        });
        fetchData();
      }
    } catch (e) { console.error(e); }
  };

  const handleAddPaymentMaster = async () => {
    if (!newPaymentMaster.upi_id && !newPaymentMaster.scanner_url) {
      alert("Please provide either a UPI ID or a Scanner URL.");
      return;
    }
    try {
      const paymentData = { ...newPaymentMaster, synced: navigator.onLine ? 1 : 0 };

      if (!navigator.onLine) {
        if (newPaymentMaster.isEditing) {
          await db.paymentMasters.put(paymentData as any);
        } else {
          await db.paymentMasters.add(paymentData as any);
        }
        await db.syncQueue.add({
          type: newPaymentMaster.isEditing ? 'UPDATE_PAYMENT_MASTER' : 'CREATE_PAYMENT_MASTER',
          data: newPaymentMaster,
          timestamp: new Date().toISOString()
        });
        alert(`Payment Master ${newPaymentMaster.isEditing ? 'updated' : 'added'} locally (Offline). Will sync when online.`);
        setShowModal(null);
        setNewPaymentMaster({ id: 0, name: "", upi_id: "", scanner_url: "", isEditing: false });
        fetchData();
        return;
      }

      const url = newPaymentMaster.isEditing ? `/api/payment-masters/${newPaymentMaster.id}` : "/api/payment-masters";
      const method = newPaymentMaster.isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newPaymentMaster)
      });
      if (res.ok) {
        fetchData();
        setShowModal(null);
        setNewPaymentMaster({ id: 0, name: "", upi_id: "", scanner_url: "", isEditing: false });
      }
    } catch (e) { console.error(e); }
  };

  const handleDeletePaymentMaster = async (id: number) => {
    if (!confirm("Are you sure you want to delete this payment master?")) return;
    try {
      if (!navigator.onLine) {
        await db.paymentMasters.delete(id);
        await db.syncQueue.add({
          type: 'DELETE_PAYMENT_MASTER',
          data: { id },
          timestamp: new Date().toISOString()
        });
        fetchData();
        return;
      }
      const res = await fetch(`/api/payment-masters/${id}`, { method: "DELETE" });
      if (res.ok) fetchData();
    } catch (e) { console.error(e); }
  };

  const [showPrintModal, setShowPrintModal] = useState(false);
  const customerSearchRef = useRef<HTMLDivElement>(null);
  const itemSearchRef = useRef<HTMLDivElement>(null);

  const [printMode, setPrintMode] = useState<"internal" | "customer">("customer");
  const [printingChallan, setPrintingChallan] = useState<Challan | null>(null);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger shortcuts if user is typing in an input (unless it's Alt+ shortcut)
      const isInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement;
      
      if (e.altKey) {
        e.preventDefault();
        switch (e.key.toLowerCase()) {
          case 'n': setActiveTab("challan"); break;
          case 'h': setActiveTab("history"); break;
          case 's': if (activeTab === 'challan') handleCreateChallan(); break;
          case 'c': setShowCustomerModal(true); break;
          case 'i': setShowModal("item"); break;
          case 't': setShowTransportModal(true); break;
          case 'a': setShowModal("account"); break;
          case 'v': setShowVoucherModal(true); break;
          case 'p': if (printingChallan) window.print(); break;
        }
      }

      if (e.key === 'Escape') {
        setShowModal(null);
        setShowCustomerModal(false);
        setShowTransportModal(false);
        setShowVoucherModal(false);
        setShowPrintModal(false);
        setShowReceiveStockModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, printingChallan, newChallan]);

  // Focus Management
  useEffect(() => {
    if (activeTab === 'challan') {
      setTimeout(() => {
        const trigger = customerSearchRef.current?.querySelector('div[role="button"]') as HTMLElement;
        trigger?.focus();
      }, 100);
    }
  }, [activeTab]);

  const handlePrint = async (challan: Challan) => {
    try {
      const res = await fetch(`/api/challans/${challan.id}`);
      if (res.ok) {
        const fullChallan = await res.json();
        setPrintingChallan(fullChallan);
        setShowPrintModal(true);
      } else {
        setPrintingChallan(challan);
        setShowPrintModal(true);
      }
    } catch (e) {
      console.error(e);
      setPrintingChallan(challan);
      setShowPrintModal(true);
    }
  };

  const executePrint = (mode: "internal" | "customer") => {
    setPrintMode(mode);
    setShowPrintModal(false);
    setTimeout(() => {
      window.print();
    }, 500);
  };

  const handleExportXML = (challan: Challan) => {
    alert("Exporting XML for " + challan.challan_no);
  };

  const handleUpdatePayment = async (id: number, utr: string) => {
    if (!UTR_REGEX.test(utr.trim())) {
      alert("Invalid UTR format. Expected 12-22 alphanumeric characters.");
      return;
    }
    try {
      const res = await fetch(`/api/challans/${id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ utr_no: utr })
      });
      if (res.ok) fetchData();
    } catch (e) { console.error(e); }
  };

  const handleBackup = async () => {
    setIsBackingUp(true);
    try {
      const res = await fetch("/api/backup", { method: "POST" });
      if (res.ok) fetchBackups();
    } catch (e) { console.error(e); }
    setIsBackingUp(false);
  };

  const handleAddItem = (itemId: number) => {
    const item = items.find(i => i.id === itemId);
    if (!item) return;

    const newItem: ChallanItem = {
      item_id: item.id,
      item_name: item.name,
      qty_pcs: 0,
      qty_boxes: 0,
      rate: item.selling_price,
      amount: 0,
      uom: item.uom
    };

    setNewChallan(prev => ({
      ...prev,
      items: [...prev.items, newItem]
    }));
  };

  const updateChallanItem = (index: number, field: keyof ChallanItem, value: any) => {
    const updatedItems = [...newChallan.items];
    const item = { ...updatedItems[index] };
    const masterItem = items.find(i => i.id === item.item_id);

    if (!masterItem) return;

    if (field === 'qty_boxes') {
      item.qty_boxes = parseFloat(value) || 0;
      item.qty_pcs = Math.round(item.qty_boxes * masterItem.pcs_per_box);
    } else if (field === 'qty_pcs') {
      item.qty_pcs = parseFloat(value) || 0;
      item.qty_boxes = parseFloat((item.qty_pcs / masterItem.pcs_per_box).toFixed(2));
    } else if (field === 'rate') {
      item.rate = parseFloat(value) || 0;
    } else {
      (item as any)[field] = value;
    }

    item.amount = item.qty_pcs * item.rate;
    updatedItems[index] = item;
    setNewChallan(prev => ({ ...prev, items: updatedItems }));
  };

  // --- ITEM OCR ---
  const handleItemOCR = async (file: File) => {
    setItemOcrLoading(true);
    try {
      // Offline OCR using Tesseract.js
      const { data: { text } } = await Tesseract.recognize(file, 'eng');
      
      // Extract item codes (assuming they are alphanumeric and match our item codes)
      const words = text.split(/\s+/).map(w => w.trim().toUpperCase()).filter(w => w.length > 0);
      
      // Match with existing items
      const matches = items.filter(item => 
        words.some(word => word.includes(item.item_code.toUpperCase()) || item.item_code.toUpperCase().includes(word))
      );
      if (matches.length > 0) {
        const newItems = [...newChallan.items];
        matches.forEach(match => {
          if (!newItems.find(i => i.item_id === match.id)) {
            newItems.push({
              item_id: match.id,
              item_name: match.name,
              qty_pcs: match.pcs_per_box,
              qty_boxes: 1,
              rate: match.selling_price || 0,
              amount: (match.selling_price || 0) * match.pcs_per_box,
              uom: match.uom
            });
          }
        });
        setNewChallan(prev => ({ ...prev, items: newItems }));
        showToast(`Successfully scanned and added ${matches.length} items from image.`, 'success');
      } else {
        showToast("No matching item codes found in image.", 'info');
      }
    } catch (error) {
      console.error("Item OCR failed:", error);
      showToast("Failed to process image locally.", 'error');
    } finally {
      setItemOcrLoading(false);
    }
  };

  const handleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentForm.item_id || !adjustmentForm.qty || !adjustmentForm.reason) {
      alert("Please fill all fields");
      return;
    }
    try {
      const res = await fetch("/api/stock/adjust", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...adjustmentForm,
          qty: parseInt(adjustmentForm.qty),
          userId: user?.id
        })
      });
      if (res.ok) {
        setShowModal(null);
        setAdjustmentForm({ item_id: 0, qty: "", type: "Increase", reason: "", batch_no: "" });
        fetchData();
        fetchStockHistory();
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateRecurringSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recurringForm.customer_id || !recurringForm.amount || !recurringForm.start_date) {
      alert("Please fill all required fields");
      return;
    }
    try {
      const res = await fetch("/api/recurring-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...recurringForm, userId: user?.id })
      });
      if (res.ok) {
        setShowModal(null);
        setRecurringForm({ customer_id: 0, amount: "", frequency: "Monthly", start_date: new Date().toISOString().split('T')[0], description: "" });
        fetchRecurringData();
      }
    } catch (e) { console.error(e); }
  };

  const handleDeleteRecurringSchedule = async (id: number) => {
    if (!confirm("Are you sure you want to delete this schedule?")) return;
    try {
      const res = await fetch(`/api/recurring-schedules/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id })
      });
      if (res.ok) fetchRecurringData();
    } catch (e) { console.error(e); }
  };

  const handleUpdateRecurringPayment = async (id: number, utr_no: string) => {
    if (!UTR_REGEX.test(utr_no.trim())) {
      alert("Invalid UTR format. Expected 12-22 alphanumeric characters.");
      return;
    }
    try {
      const res = await fetch("/api/recurring-reminders/update-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, utr_no, userId: user?.id })
      });
      if (res.ok) fetchRecurringData();
    } catch (e) { console.error(e); }
  };

  const handleCreateChallan = async () => {
    if (!newChallan.customer_id || newChallan.items.length === 0) {
      showToast("Please select customer and add items", 'error');
      return;
    }

    if (newChallan.payment_status === 'Received' && !UTR_REGEX.test((newChallan.utr_no || '').trim())) {
      showToast("Invalid UTR format. Expected 12-22 alphanumeric characters when payment is Received.", 'error');
      return;
    }

    let paymentMethod = newChallan.payment_method;
    if (paymentMethod === "Standard") {
      const modes = [];
      if (newChallan.payment_details.cash > 0) modes.push("Cash");
      if (newChallan.payment_details.gpay > 0) modes.push("GPay");
      if (newChallan.payment_details.reo > 0) modes.push("REO");
      if (newChallan.payment_details.evo > 0) modes.push("EVO");
      if (newChallan.payment_details.outstanding > 0) modes.push("Outstanding");
      paymentMethod = modes.length > 0 ? modes.join(" + ") : "Standard";
    }

    try {
      if (!navigator.onLine) {
        const localChallan = {
          ...newChallan,
          payment_method: paymentMethod,
          total_amount: total,
          challan_no: newChallan.isEditing ? newChallan.challan_no : `OFF-${Date.now()}`,
          date: new Date().toISOString(),
          customer_name: selectedCustomer?.name || "Unknown",
          customer_city: selectedCustomer?.city || "",
          customer_phone: selectedCustomer?.phone || "",
          creator_name: user?.username || "Offline User",
          synced: 0
        };
        if (newChallan.isEditing) {
          await db.challans.put(localChallan as any);
        } else {
          await db.challans.add(localChallan as any);
        }
        await db.syncQueue.add({
          type: newChallan.isEditing ? 'UPDATE_CHALLAN' : 'CREATE_CHALLAN',
          data: { ...newChallan, payment_method: paymentMethod, userId: user?.id, pcId: pcInfo.id, id: newChallan.isEditing ? newChallan.originalId : undefined },
          timestamp: new Date().toISOString()
        });
        alert(newChallan.isEditing ? "Challan Updated Locally (Offline). Will sync when online." : "Challan Created Locally (Offline). Will sync when online.");
        setNewChallan({
          customer_id: 0,
          transport_id: 0,
          mode: 'Challan',
          dispatch_mode: 'SHOP',
          lr_no: "",
          payment_method: "Standard",
          payment_status: "Pending",
          utr_no: "",
          payment_details: { cash: 0, gpay: 0, ramesh: 0, outstanding: 0, vpp: 0, reo: 0, evo: 0 },
          payment_master_id: 0,
          use_gst: false,
          is_same_as_billing: true,
          shipping_address: "",
          items: [],
          isEditing: false,
          originalId: 0,
          challan_no: ""
        });
        setSelectedCustomer(null);
        setSearchPhone("");
        setActiveTab("history");
        fetchData();
        return;
      }

      const url = newChallan.isEditing ? `/api/challans/${newChallan.originalId}` : "/api/challans";
      const method = newChallan.isEditing ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newChallan, payment_method: paymentMethod, userId: user?.id, pcId: pcInfo.id })
      });
      if (res.ok) {
        showToast(newChallan.isEditing ? "Challan Updated Successfully" : "Challan Created Successfully", 'success');
        setNewChallan({
          customer_id: 0,
          transport_id: 0,
          mode: 'Challan',
          dispatch_mode: 'SHOP',
          lr_no: "",
          payment_method: "Standard",
          payment_status: "Pending",
          utr_no: "",
          payment_details: { cash: 0, gpay: 0, ramesh: 0, outstanding: 0, vpp: 0, reo: 0, evo: 0 },
          payment_master_id: 0,
          use_gst: false,
          is_same_as_billing: true,
          shipping_address: "",
          items: [],
          isEditing: false,
          originalId: 0,
          challan_no: ""
        });
        setSelectedCustomer(null);
        setSearchPhone("");
        setActiveTab("history");
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to save challan");
      }
    } catch (error) { console.error(error); }
  };

  const handleEditChallan = (challan: any) => {
    if (challan.locked) {
      showToast("This record is locked by another user.", 'error');
      return;
    }
    const diff = Date.now() - new Date(challan.date).getTime();
    if (diff > 3600000 && user?.role !== 'Admin') {
      showToast("Challans can only be edited within 1 hour of creation. Please contact Admin for changes.", 'error');
      return;
    }
    setNewChallan({
      ...challan,
      items: JSON.parse(challan.items || '[]'),
      isEditing: true,
      originalId: challan.id
    });
    setActiveTab("challan");
  };

  const handleCancelChallan = (challan: Challan) => {
    if (!can('cancel')) return alert("Access Denied: Only Admin can cancel challans.");
    setSelectedChallan(challan);
    setShowModal("cancel");
  };

  const submitCancellation = async () => {
    if (!selectedChallan) return;
    try {
      await fetch(`/api/challans/${selectedChallan.id}/cancel`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: cancelType, userId: user?.id })
      });
      setShowModal(null);
      fetchData();
    } catch (error) { console.error(error); }
  };

  const handleDeleteChallan = async (id: number) => {
    if (!can('delete')) return showToast("Access Denied: Only Admin can delete challans.", 'error');
    if (!confirm("Are you sure you want to PERMANENTLY delete this challan and all its items? This action cannot be undone.")) return;
    try {
      const res = await fetch(`/api/challans/${id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user?.id })
      });
      if (res.ok) {
        showToast("Challan deleted successfully", 'success');
        fetchData();
      } else {
        const data = await res.json();
        showToast(data.error || "Failed to delete challan", 'error');
      }
    } catch (e) { console.error(e); }
  };

  const handleLockChallan = async (id: number) => {
    if (!confirm("Locking this challan will prevent further edits (except LR). Continue?")) return;
    try {
      const res = await fetch(`/api/locks/acquire`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record_type: 'challan', record_id: id, userId: user?.id })
      });
      if (res.ok) {
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to lock challan");
      }
    } catch (error) { console.error(error); }
  };

  const handleUnlockChallan = async (id: number) => {
    try {
      const res = await fetch(`/api/locks/release`, { 
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ record_type: 'challan', record_id: id, userId: user?.id })
      });
      if (res.ok) {
        fetchData();
      } else {
        const data = await res.json();
        alert(data.error || "Failed to unlock challan");
      }
    } catch (error) { console.error(error); }
  };

  const handleUpdateLR = async (id: number) => {
    const lr_no = prompt("Enter LR Number:");
    if (lr_no === null) return;
    
    const res = await fetch(`/api/challans/${id}/lr`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lr_no, userId: user?.id })
    });
    if (res.ok) fetchData();
  };

  const handleOcrFile = async (file: File) => {
    setOcrLoading(true);
    const formData = new FormData();
    formData.append("image", file);
    try {
      const res = await fetch("/api/payment/ocr", { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok) {
        setOcrResult(data.paymentData);
        setOcrMatches(data.matches);
        setOcrProofUrl(data.proofUrl);
      } else alert(data.error || "OCR failed");
    } catch (e) { alert("Failed to upload image"); } finally { setOcrLoading(false); }
  };

  const handleOcrUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) handleOcrFile(file);
  };

  const handleReconcile = async () => {
    if (!reconcileFile) return;
    setReconcileLoading(true);
    const formData = new FormData();
    formData.append("file", reconcileFile);
    try {
      const res = await fetch("/api/reconcile", { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok) {
        setReconcileResult(data);
        showToast("Reconciliation successful", 'success');
      } else {
        showToast(data.error || "Reconciliation failed", 'error');
      }
    } catch (e) {
      showToast("Failed to upload reconciliation file", 'error');
    } finally {
      setReconcileLoading(false);
    }
  };

  const handleMatchPayment = async (challanId: number) => {
    if (!ocrResult || !ocrProofUrl) return;
    if (!UTR_REGEX.test(ocrResult.utr.trim())) {
      showToast("Invalid UTR format. Expected 12-22 alphanumeric characters.", 'error');
      return;
    }
    try {
      const res = await fetch("/api/payment/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challan_id: challanId, utr_no: ocrResult.utr, proof_url: ocrProofUrl, userId: user?.id })
      });
      if (res.ok) {
        showToast("Payment matched!", 'success');
        setOcrResult(null);
        setOcrMatches([]);
        setOcrProofUrl(null);
        fetchData();
      } else {
        const err = await res.json();
        showToast(err.error || "Failed to match", 'error');
      }
    } catch (e) { console.error(e); }
  };

  // --- LOGIN SCREEN ---
  if (!user) {
    return (
      <div className="min-h-screen bg-neutral-950 flex items-center justify-center p-6">
        <motion.div 
          initial={{ opacity: 0, scale: 0.9 }} 
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md bg-neutral-900 border border-white/10 p-8 rounded-3xl shadow-2xl"
        >
          <div className="flex flex-col items-center mb-8">
            <div className="w-16 h-16 bg-brand-primary rounded-2xl flex items-center justify-center text-white mb-4 shadow-xl shadow-brand-primary/20">
              <Lock className="w-8 h-8" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">System Login</h1>
            <p className="text-neutral-500 text-sm mt-1">Evolution Dispatch ERP V20</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-2">Username</label>
              <input 
                type="text" 
                required
                placeholder="admin"
                className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:ring-2 focus:ring-brand-primary transition-all placeholder:text-neutral-700"
                value={loginData.username}
                onChange={(e) => setLoginData({ ...loginData, username: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-neutral-500 uppercase tracking-widest mb-2">Password</label>
              <div className="relative">
                <input 
                  type={showPassword ? "text" : "password"} 
                  required
                  placeholder="admin123"
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-white outline-none focus:ring-2 focus:ring-brand-primary transition-all placeholder:text-neutral-700"
                  value={loginData.password}
                  onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                />
                <button 
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-600 hover:text-neutral-400 transition-all"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between px-1">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input type="checkbox" className="w-4 h-4 rounded border-white/10 bg-black/50 text-brand-primary focus:ring-brand-primary focus:ring-offset-0" />
                <span className="text-[10px] font-bold text-neutral-500 uppercase tracking-widest group-hover:text-neutral-400 transition-all">Remember Me</span>
              </label>
              <button type="button" className="text-[10px] font-bold text-brand-primary uppercase tracking-widest hover:text-brand-primary/80 transition-all">Forgot Password?</button>
            </div>
            <div className="flex flex-col gap-3 pt-4">
              <button 
                type="submit"
                className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:brightness-110 active:scale-[0.98] transition-all"
              >
                Access System
              </button>
              <button 
                type="button"
                onClick={() => {
                  setLoginData({ username: 'admin', password: 'admin123' });
                  // Trigger login manually or just wait for user to click submit
                  // Let's just auto-login for convenience
                  const fakeEvent = { preventDefault: () => {} } as React.FormEvent;
                  handleLogin(fakeEvent);
                }}
                className="w-full bg-white/5 text-neutral-400 font-bold py-3 rounded-xl hover:bg-white/10 hover:text-white transition-all text-xs uppercase tracking-widest"
              >
                Quick Demo Access
              </button>
            </div>
          </form>
          <div className="mt-8 pt-6 border-t border-white/5 flex items-center justify-between">
            <p className="text-[10px] text-neutral-600 font-bold uppercase tracking-widest">Authorized Personnel Only</p>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              <span className="text-[10px] text-neutral-600 font-bold uppercase tracking-widest">System Online</span>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-900 flex items-center justify-center">
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
          <Package className="w-12 h-12 text-emerald-500" />
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-main-bg text-text-main font-sans selection:bg-brand-primary/30 flex">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 h-full w-64 bg-sidebar-bg text-white z-40 flex flex-col shadow-2xl">
        <div className="p-8 mb-4">
          <h1 className="text-xl font-black tracking-tight text-white">Meiyad India</h1>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-1">Dispatch System</p>
        </div>

        <nav className="flex-1 overflow-y-auto py-2">
          {[
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, roles: PERMISSIONS.ALL },
            { id: "challan", label: "New Challan", icon: Plus, roles: PERMISSIONS.STAFF_AND_ADMIN },
            { id: "history", label: "Quotation Log", icon: FileText, roles: PERMISSIONS.ALL },
            { id: "delivery_challans", label: "Delivery Challans", icon: ClipboardList, roles: PERMISSIONS.ALL },
            { id: "lr_tracking", label: "LR Tracking", icon: Truck, roles: PERMISSIONS.ALL },
            { id: "payments", label: "Pending Payments", icon: Clock, roles: PERMISSIONS.ALL },
            { id: "items", label: "Stock", icon: Package, roles: PERMISSIONS.ALL },
            { id: "reports", label: "Reports", icon: BarChart3, roles: PERMISSIONS.ALL },
            { id: "ledger", label: "Ledger", icon: BookOpen, roles: PERMISSIONS.ALL },
            { id: "masters", label: "Masters", icon: Users, roles: PERMISSIONS.ALL },
            { id: "settings", label: "Settings", icon: SettingsIcon, roles: PERMISSIONS.ADMIN_ONLY },
          ].filter(item => hasPermission(item.roles)).map((item) => (
            <button 
              key={item.id}
              onClick={() => openTab(item.id, item.label, item.icon)}
              className={`sidebar-nav-item group ${
                activeTab === item.id ? "nav-item-active" : "nav-item-inactive"
              }`}
            >
              <item.icon className={`w-5 h-5 transition-colors ${activeTab === item.id ? "text-emerald-400" : "text-slate-400 group-hover:text-white"}`} />
              <span className="font-bold text-sm tracking-tight">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-6 border-t border-white/5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-emerald-400">
              <Phone className="w-5 h-5" />
            </div>
            <div className="flex-1">
              <p className="text-xs font-black text-white">9323192283</p>
            </div>
          </div>
          <button 
            onClick={() => setIsCommandPaletteOpen(true)}
            className="w-full flex items-center justify-between px-4 py-3 bg-white/5 hover:bg-white/10 rounded-xl transition-all group"
          >
            <div className="flex items-center gap-2">
              <Monitor className="w-4 h-4 text-slate-400 group-hover:text-emerald-400" />
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Shortcuts</span>
            </div>
            <kbd className="px-1.5 py-0.5 bg-white/10 rounded text-[9px] font-bold text-slate-500">⌘K</kbd>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 ml-64 flex flex-col min-h-screen">
        {/* Top Bar */}
        <header className="h-20 bg-slate-50 flex items-center justify-between px-10 sticky top-0 z-30 border-b border-slate-200">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-[60%] h-full">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap group relative h-12 ${
                  activeTab === tab.id 
                    ? "bg-white text-slate-900 shadow-sm border border-slate-200" 
                    : "text-slate-500 hover:text-slate-700 hover:bg-slate-100/50"
                }`}
              >
                <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? "text-brand-primary" : "text-slate-400"}`} />
                {tab.label}
                {tabs.length > 1 && (
                  <X 
                    className={`w-3 h-3 ml-1 opacity-0 group-hover:opacity-100 hover:text-rose-500 transition-all`} 
                    onClick={(e) => closeTab(tab.id, e)}
                  />
                )}
                {activeTab === tab.id && (
                  <motion.div 
                    layoutId="activeTabUnderline"
                    className="absolute -bottom-[15px] left-2 right-2 h-1 bg-brand-primary rounded-t-full"
                  />
                )}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-4 ml-auto">
            <div className="flex-1 max-w-md">
              <div className="relative w-full group">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-slate-900 transition-colors" />
                <input 
                  type="text" 
                  placeholder="Search challan, customer, phone, LR... (/)" 
                  className="w-full bg-white border border-slate-200 rounded-xl pl-12 pr-6 py-3 text-sm outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-slate-300 transition-all shadow-sm"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                />
              </div>
            </div>
            <button 
              onClick={() => setIsCommandPaletteOpen(true)}
              className="w-10 h-10 bg-white border border-slate-200 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-900 hover:border-slate-300 transition-all shadow-sm group"
              title="Keyboard Shortcuts (?)"
            >
              <Monitor className="w-5 h-5 group-hover:scale-110 transition-transform" />
            </button>
          </div>
        </header>

        <main className="p-8 flex-1">
          <AnimatePresence mode="wait">
          {activeTab === "dashboard" && (
            <motion.div key="dashboard" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="max-w-[1600px] mx-auto">
              {(() => { console.log("App: Rendering Dashboard, stats:", !!stats); return null; })()}
              <div className="flex flex-col gap-1 mb-10">
                <h1 className="text-4xl font-black tracking-tight text-slate-900">Dashboard</h1>
                <p className="text-slate-500 font-medium">Welcome back, {user?.username}. Here's what's happening today.</p>
              </div>

              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm">
                  {["Today", "Yesterday", "This Week", "This Month"].map((r) => (
                    <button
                      key={r}
                      onClick={() => setDateRange(r as any)}
                      className={`px-6 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all ${
                        dateRange === r ? "bg-slate-900 text-white shadow-md" : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>

              {/* Stat Cards Grid - Bento Style */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
                {[
                  { label: "TODAY SALES", value: `₹${stats?.sales?.total?.toLocaleString() || 0}`, sub: `${stats?.sales?.count || 0} challans`, color: "bg-slate-900", icon: IndianRupee, large: true },
                  { label: "CASH COLLECTION", value: `₹${stats?.cash?.total?.toLocaleString() || 0}`, sub: "Verified Today", color: "bg-emerald-500", icon: Banknote },
                  { label: "GPAY / UPI", value: `₹${stats?.gpay?.total?.toLocaleString() || 0}`, sub: "Digital Payments", color: "bg-brand-primary", icon: Smartphone },
                  { label: "OUTSTANDING", value: `₹${stats?.outstanding?.total?.toLocaleString() || 0}`, sub: `${stats?.outstanding?.count || 0} pending`, color: "bg-rose-500", icon: Clock },
                ].map((stat, i) => (
                  <div key={i} className="bento-card group relative overflow-hidden">
                    <div className="flex items-center justify-between mb-6">
                      <div className={`w-12 h-12 rounded-2xl ${stat.color} flex items-center justify-center text-white shadow-lg shadow-current/20 group-hover:scale-110 transition-transform duration-500`}>
                        <stat.icon className="w-6 h-6" />
                      </div>
                      <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{stat.label}</span>
                    </div>
                    <p className="text-4xl font-black tracking-tighter text-slate-900 mb-1">{stat.value}</p>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">{stat.sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
                <div className="lg:col-span-2 bento-card">
                  <div className="flex items-center justify-between mb-8">
                    <div>
                      <h3 className="text-xl font-black tracking-tight text-slate-900">Weekly Sales Overview</h3>
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Last 30 Days Trend</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2 h-2 rounded-full bg-brand-primary" />
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Revenue</span>
                      </div>
                    </div>
                  </div>
                  <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={stats?.chartData || []}>
                        <defs>
                          <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 700, fill: '#94a3b8'}} dy={10} />
                        <YAxis axisLine={false} tickLine={false} tick={{fontSize: 10, fontWeight: 700, fill: '#94a3b8'}} />
                        <Tooltip 
                          contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', padding: '12px' }}
                          itemStyle={{ fontSize: '12px', fontWeight: 700 }}
                        />
                        <Area type="monotone" dataKey="sales" stroke="#3b82f6" strokeWidth={4} fillOpacity={1} fill="url(#colorSales)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="flex flex-col gap-6">
                  {[
                    { label: "LOW STOCK", value: stats?.lowStock?.count || 0, sub: "Items need attention", color: "text-rose-500", icon: AlertTriangle, bg: "bg-rose-50" },
                    { label: "LR PENDING", value: stats?.lrPending?.count || 0, sub: "Pending dispatch info", color: "text-amber-500", icon: Truck, bg: "bg-amber-50" },
                    { label: "XML PENDING", value: stats?.xmlPending?.count || 0, sub: "Tally sync required", color: "text-brand-primary", icon: FileCode, bg: "bg-blue-50" },
                  ].map((item, i) => (
                    <div key={i} className="bento-card !p-6 flex items-center gap-6">
                      <div className={`w-14 h-14 rounded-2xl ${item.bg} flex items-center justify-center ${item.color} group-hover:rotate-12 transition-transform`}>
                        <item.icon className="w-7 h-7" />
                      </div>
                      <div>
                        <p className="text-3xl font-black tracking-tighter text-slate-900">{item.value}</p>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{item.label}</p>
                        <p className="text-[10px] font-medium text-slate-400">{item.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Alerts Section */}
              <div className="mb-10">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-12 h-12 bg-slate-900 rounded-2xl flex items-center justify-center text-white shadow-xl">
                    <Bell className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black tracking-tight text-slate-900">System Alerts</h3>
                    <p className="text-slate-500 text-sm font-medium">Critical items requiring immediate action</p>
                  </div>
                  <span className="ml-auto px-4 py-1.5 bg-rose-500 text-white text-[10px] font-black rounded-full uppercase tracking-widest shadow-lg shadow-rose-500/20">
                    {stats?.alerts?.count || 0} Active
                  </span>
                </div>

                <div className="space-y-4">
                  {/* LR Pending List */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/30 flex items-center gap-3">
                      <Truck className="w-5 h-5 text-amber-500" />
                      <h4 className="font-bold text-slate-800">LR Pending</h4>
                      <span className="px-2 py-0.5 bg-amber-500 text-white text-[9px] font-black rounded-md uppercase tracking-widest">
                        {stats?.lrPending?.count || 0} Pending
                      </span>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {stats?.lrPending?.items?.map((item: any) => (
                        <div key={item.id} className="p-6 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                          <div className="flex items-center gap-8">
                            <span className="text-sm font-black text-slate-900">{item.challan_no}</span>
                            <div className="flex items-center gap-2 text-sm text-slate-500">
                              <span className="font-medium">{item.customer_name}</span>
                              <ArrowRight className="w-3 h-3" />
                              <span className="font-medium">{item.city}</span>
                            </div>
                            <span className="text-xs text-slate-400 font-medium">
                              {item.date ? (() => {
                                try {
                                  return format(new Date(item.date), 'yyyy-MM-dd');
                                } catch (e) {
                                  return item.date;
                                }
                              })() : 'No Date'}
                            </span>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
                              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">LR</span>
                              <input 
                                type="text" 
                                placeholder="No" 
                                className="bg-transparent border-none outline-none text-sm font-bold w-20"
                                value={item.lr_no || ""}
                                onChange={(e) => handleLRUpdate(item.id, e.target.value)}
                                onBlur={() => fetchData()}
                              />
                            </div>
                            <button className="p-2 bg-emerald-500 text-white rounded-lg shadow-sm hover:bg-emerald-600 transition-colors">
                              <Check className="w-4 h-4" />
                            </button>
                            <button className="p-2 bg-white border border-slate-200 text-slate-400 rounded-lg shadow-sm hover:text-slate-900 transition-colors">
                              <MessageSquare className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Backup Reminder Toast */}
              <div className="fixed bottom-8 right-8 z-50">
                <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xl flex items-center gap-6 max-w-md animate-in fade-in slide-in-from-bottom-4 duration-500">
                  <div className="w-12 h-12 bg-slate-900 rounded-xl flex items-center justify-center text-white shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <h5 className="font-black text-slate-900 text-sm">Daily backup reminder</h5>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">No backup taken today. Go to Settings → Backup to export.</p>
                  </div>
                  <button className="px-4 py-2 bg-slate-900 text-white text-[10px] font-black rounded-lg uppercase tracking-widest hover:bg-slate-800 transition-colors shrink-0">
                    Backup Now
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "challan" && (
            <motion.div key="challan" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-3xl font-bold tracking-tight text-slate-900">New {newChallan.mode}</h2>
                  <div className="flex items-center gap-2 mt-1">
                    <p className="text-slate-500 text-sm">Create a new dispatch document for your customer</p>
                    <span className="w-1 h-1 rounded-full bg-slate-300" />
                    <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-semibold">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Autosaved
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl shadow-sm">
                    <Calendar className="w-4 h-4 text-slate-400" />
                    <span className="text-sm font-semibold text-slate-700">{format(new Date(), 'dd MMM, yyyy')}</span>
                  </div>
                  <div className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-xl shadow-sm">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <span className="text-sm font-semibold text-slate-700">{format(new Date(), 'HH:mm')}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-8">
                <div className="col-span-8 space-y-8">
                  {/* Customer Selection Card */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/30 flex items-center justify-between">
                      <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Users className="w-4 h-4 text-brand-primary" />
                        Customer Information
                      </h3>
                      {!selectedCustomer && (
                        <button onClick={() => setShowModal("customer")} className="text-brand-primary text-xs font-bold hover:underline">
                          + Add New Customer
                        </button>
                      )}
                    </div>
                    <div className="p-6">
                      {!selectedCustomer ? (
                        <SearchableSelect 
                          containerRef={customerSearchRef}
                          placeholder="Search customer by name, phone or city..."
                          options={customers}
                          displayValue={selectedCustomer?.name}
                          onSelect={(c) => {
                            setSelectedCustomer(c);
                            setNewChallan(prev => ({ ...prev, customer_id: c.id }));
                            setTimeout(() => {
                              const itemTrigger = itemSearchRef.current?.querySelector('div[role="button"]') as HTMLElement;
                              itemTrigger?.focus();
                            }, 100);
                          }}
                          onCreateNew={() => setShowModal("customer")}
                          icon={Users}
                        />
                      ) : (
                        <div className="flex items-center justify-between p-5 bg-slate-50/50 rounded-2xl border border-slate-200">
                          <div className="flex items-center gap-4">
                            <div className="w-14 h-14 bg-white rounded-2xl border border-slate-200 flex items-center justify-center text-brand-primary shadow-sm">
                              <User className="w-7 h-7" />
                            </div>
                            <div>
                              <p className="font-bold text-xl text-slate-900">{selectedCustomer.name}</p>
                              <p className="text-sm text-slate-500 font-medium">{selectedCustomer.city} • {selectedCustomer.phone}</p>
                            </div>
                          </div>
                          <button 
                            onClick={() => { setSelectedCustomer(null); setNewChallan(prev => ({ ...prev, customer_id: 0 })); }}
                            className="p-2.5 hover:bg-white rounded-xl text-slate-400 hover:text-rose-500 transition-all border border-transparent hover:border-slate-200 shadow-sm hover:shadow-md"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Items Table Card */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/30 flex items-center justify-between">
                      <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Package className="w-4 h-4 text-brand-primary" />
                        Order Items
                      </h3>
                      <div className="flex items-center gap-4">
                        <div className="w-72">
                          <SearchableSelect 
                            containerRef={itemSearchRef}
                            placeholder="Add item by name or code..."
                            options={items}
                            onSelect={(item) => {
                              handleAddItem(item.id);
                              setTimeout(() => {
                                const itemTrigger = itemSearchRef.current?.querySelector('div[role="button"]') as HTMLElement;
                                itemTrigger?.focus();
                              }, 100);
                            }}
                            onCreateNew={() => setShowModal("item")}
                            icon={Plus}
                          />
                        </div>
                        <label className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer transition-all shadow-sm active:scale-95">
                          <ImageIcon className="w-4 h-4" />
                          Scan
                          <input type="file" accept="image/*" className="hidden" onChange={(e) => e.target.files?.[0] && handleItemOCR(e.target.files[0])} />
                        </label>
                      </div>
                    </div>
                    
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/30 border-b border-slate-100">
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Item Details</th>
                            <th className="px-4 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest w-24 text-center">Boxes</th>
                            <th className="px-4 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest w-24 text-center">Qty</th>
                            <th className="px-4 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest w-32">Rate</th>
                            <th className="px-4 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right w-32">Amount</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-center w-16"></th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {newChallan.items.map((item, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/20 transition-colors group">
                              <td className="px-6 py-5">
                                <p className="font-bold text-sm text-slate-900 group-hover:text-brand-primary transition-colors">{item.item_name}</p>
                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">{item.item_code || 'No Code'}</p>
                              </td>
                              <td className="px-4 py-5">
                                <select 
                                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold text-center outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all appearance-none"
                                  value={item.qty_boxes}
                                  onChange={(e) => updateChallanItem(idx, 'qty_boxes', e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const itemTrigger = itemSearchRef.current?.querySelector('div[role="button"]') as HTMLElement;
                                      itemTrigger?.focus();
                                    }
                                  }}
                                >
                                  {[1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 100].map(val => (
                                    <option key={val} value={val}>{val} Box{val > 1 ? 'es' : ''}</option>
                                  ))}
                                  {! [1, 2, 3, 4, 5, 10, 15, 20, 25, 30, 40, 50, 100].includes(item.qty_boxes) && (
                                    <option value={item.qty_boxes}>{item.qty_boxes} Boxes</option>
                                  )}
                                </select>
                              </td>
                              <td className="px-4 py-5">
                                <div className="relative">
                                  <input 
                                    type="number" 
                                    className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm font-semibold text-center outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
                                    value={item.qty_pcs}
                                    onChange={(e) => updateChallanItem(idx, 'qty_pcs', e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const itemTrigger = itemSearchRef.current?.querySelector('div[role="button"]') as HTMLElement;
                                        itemTrigger?.focus();
                                      }
                                    }}
                                  />
                                  <span className="absolute -right-1 -top-1 bg-slate-100 text-[8px] font-black text-slate-500 px-1 rounded border border-slate-200">{item.uom || 'PCS'}</span>
                                </div>
                              </td>
                              <td className="px-4 py-5">
                                <div className="relative">
                                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">₹</span>
                                  <input 
                                    type="number" 
                                    className="w-full bg-white border border-slate-200 rounded-xl pl-7 pr-3 py-2 text-sm font-semibold outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all"
                                    value={item.rate}
                                    onChange={(e) => updateChallanItem(idx, 'rate', e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        const itemTrigger = itemSearchRef.current?.querySelector('div[role="button"]') as HTMLElement;
                                        itemTrigger?.focus();
                                      }
                                    }}
                                  />
                                </div>
                              </td>
                              <td className="px-4 py-5 text-right">
                                <p className="font-bold text-sm text-slate-900">₹{item.amount.toLocaleString()}</p>
                              </td>
                              <td className="px-6 py-5 text-center">
                                <button 
                                  onClick={() => setNewChallan(prev => ({ ...prev, items: prev.items.filter((_, i) => i !== idx) }))}
                                  className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          ))}
                          {newChallan.items.length === 0 && (
                            <tr>
                              <td colSpan={6} className="px-6 py-20 text-center">
                                <div className="flex flex-col items-center gap-4 text-slate-300">
                                  <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center border border-slate-100">
                                    <Package className="w-10 h-10 opacity-20" />
                                  </div>
                                  <div>
                                    <p className="text-base font-bold text-slate-400">Your order is empty</p>
                                    <p className="text-sm font-medium">Add items from the search bar above to get started</p>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <div className="col-span-4 space-y-8">
                  {/* Order Summary Card */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/30">
                      <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <BarChart3 className="w-4 h-4 text-brand-primary" />
                        Order Summary
                      </h3>
                    </div>
                    <div className="p-6 space-y-5">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-500 font-medium">Subtotal</span>
                        <span className="font-bold text-slate-900">₹{newChallan.items.reduce((acc, i) => acc + i.amount, 0).toLocaleString()}</span>
                      </div>

                      <div className="flex items-center justify-between py-2 px-4 bg-slate-50 rounded-xl border border-slate-100">
                        <div className="flex items-center gap-2">
                          <FileCode className="w-4 h-4 text-brand-primary" />
                          <span className="text-xs font-bold text-slate-700">Apply GST (18%)</span>
                        </div>
                        <button 
                          onClick={() => setNewChallan(prev => ({ ...prev, use_gst: !prev.use_gst }))}
                          className={`w-10 h-5 rounded-full transition-all relative ${newChallan.use_gst ? 'bg-brand-primary' : 'bg-slate-300'}`}
                        >
                          <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-all ${newChallan.use_gst ? 'right-1' : 'left-1'}`} />
                        </button>
                      </div>
                      
                      <div className="space-y-4 pt-5 border-t border-slate-100">
                        <div className="flex flex-col gap-3 mb-4">
                          <div className="flex items-center justify-between">
                            <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Payment Status</label>
                            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg border border-slate-200">
                              {['Pending', 'Received'].map(status => (
                                <button
                                  key={status}
                                  type="button"
                                  onClick={() => setNewChallan(prev => ({ ...prev, payment_status: status as any }))}
                                  className={`px-3 py-1 rounded-md text-[8px] font-bold uppercase tracking-widest transition-all ${
                                    newChallan.payment_status === status 
                                      ? 'bg-white text-brand-primary shadow-sm' 
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  {status}
                                </button>
                              ))}
                            </div>
                          </div>
                          
                          {newChallan.payment_status === 'Received' && (
                            <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
                              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">UTR Number</label>
                              <input 
                                type="text" 
                                className={`w-full bg-slate-50 border ${newChallan.utr_no && !UTR_REGEX.test(newChallan.utr_no.trim()) ? 'border-rose-500' : 'border-slate-200'} rounded-xl px-4 py-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all`}
                                placeholder="Enter UTR No..."
                                value={newChallan.utr_no}
                                onChange={(e) => setNewChallan(prev => ({ ...prev, utr_no: e.target.value }))}
                              />
                              {newChallan.utr_no && !UTR_REGEX.test(newChallan.utr_no.trim()) && (
                                <p className="text-[10px] font-bold text-rose-500 uppercase tracking-widest">Invalid UTR format. Expected 12-22 alphanumeric characters.</p>
                              )}
                            </div>
                          )}

                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Payment Mode</label>
                          <div className="grid grid-cols-3 gap-2">
                            {['Standard', 'VPP'].map(mode => (
                              <button
                                key={mode}
                                onClick={() => setNewChallan(prev => ({ ...prev, payment_method: mode }))}
                                className={`py-2 rounded-xl text-[10px] font-bold border transition-all ${
                                  newChallan.payment_method === mode 
                                    ? 'bg-brand-primary/5 border-brand-primary text-brand-primary shadow-sm' 
                                    : 'bg-white border-slate-200 text-slate-500 hover:border-slate-300'
                                }`}
                              >
                                {mode}
                              </button>
                            ))}
                          </div>
                        </div>

                        {newChallan.payment_method === 'Standard' && (
                          <div className="space-y-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-emerald-500" />
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Cash</label>
                              </div>
                              <input 
                                type="number" 
                                className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-right outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all"
                                value={newChallan.payment_details.cash || ""}
                                onChange={(e) => setNewChallan(prev => ({ ...prev, payment_details: { ...prev.payment_details, cash: parseFloat(e.target.value) || 0 } }))}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-brand-primary" />
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">GPay (+1%)</label>
                              </div>
                              <input 
                                type="number" 
                                className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-right outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all"
                                value={newChallan.payment_details.gpay || ""}
                                onChange={(e) => setNewChallan(prev => ({ ...prev, payment_details: { ...prev.payment_details, gpay: parseFloat(e.target.value) || 0 } }))}
                              />
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <div className="w-2 h-2 rounded-full bg-rose-500" />
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Outstanding</label>
                              </div>
                              <input 
                                type="number" 
                                className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-right outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all"
                                value={newChallan.payment_details.outstanding || ""}
                                onChange={(e) => setNewChallan(prev => ({ ...prev, payment_details: { ...prev.payment_details, outstanding: parseFloat(e.target.value) || 0 } }))}
                              />
                            </div>
                          </div>
                        )}

                        {newChallan.payment_method === 'VPP' && (
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full bg-amber-500" />
                              <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">VPP Amount</label>
                            </div>
                            <input 
                              type="number" 
                              className="w-32 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm font-bold text-right outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all"
                              value={newChallan.payment_details.vpp || ""}
                              onChange={(e) => setNewChallan(prev => ({ ...prev, payment_details: { ...prev.payment_details, vpp: parseFloat(e.target.value) || 0 } }))}
                            />
                          </div>
                        )}
                      </div>

                      <div className="pt-6 border-t border-slate-100 flex justify-between items-end">
                        <div className="w-full">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Payable</p>
                          <div className="flex items-baseline justify-between">
                            <p className="text-4xl font-black text-brand-primary tracking-tighter">₹{total.toLocaleString()}</p>
                            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-full uppercase tracking-widest">Incl. Taxes</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Logistics Card */}
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/30">
                      <h3 className="font-bold text-slate-800 flex items-center gap-2">
                        <Truck className="w-4 h-4 text-brand-primary" />
                        Logistics & Dispatch
                      </h3>
                    </div>
                    <div className="p-6 space-y-6">
                      <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
                        {['Challan', 'Quotation'].map(m => (
                          <button 
                            key={m}
                            onClick={() => setNewChallan(prev => ({ ...prev, mode: m as any }))}
                            className={`py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${newChallan.mode === m ? 'bg-white text-brand-primary shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>

                      <SearchableSelect 
                        label="Transport Provider"
                        placeholder="Select Transport..."
                        options={transports}
                        displayValue={transports.find(t => t.id === newChallan.transport_id)?.name}
                        onSelect={(t) => setNewChallan(prev => ({ ...prev, transport_id: t.id }))}
                        onCreateNew={() => setShowModal("transport")}
                        icon={Truck}
                      />

                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">LR Number</label>
                        <input 
                          type="text" 
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-sm font-semibold outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all"
                          placeholder="Enter LR No..."
                          value={newChallan.lr_no}
                          onChange={(e) => setNewChallan(prev => ({ ...prev, lr_no: e.target.value }))}
                        />
                      </div>
                    </div>
                  </div>

                  <button 
                    onClick={handleCreateChallan}
                    disabled={!selectedCustomer || newChallan.items.length === 0}
                    className="w-full bg-brand-primary text-white font-bold py-5 rounded-2xl shadow-xl shadow-brand-primary/20 hover:bg-brand-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3 active:scale-[0.98]"
                  >
                    <Save className="w-6 h-6" />
                    <span className="text-lg">Finalize & Print</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "history" && (
            <motion.div key="history_quotation" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-black tracking-tight mb-2 text-slate-900">Quotation Log</h2>
                  <p className="text-slate-500 font-medium">Browse and manage your quotations</p>
                </div>
              </header>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm mb-8">
                <div className="grid grid-cols-1 md:grid-cols-10 gap-6">
                  <div className="md:col-span-4 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Search Quotations</label>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input 
                        type="text" 
                        placeholder="Quotation No, Customer, City..." 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-12 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900"
                        value={historySearchQuery}
                        onChange={(e) => setHistorySearchQuery(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">From Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900"
                        value={historyStartDate}
                        onChange={(e) => setHistoryStartDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">To Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900"
                        value={historyEndDate}
                        onChange={(e) => setHistoryEndDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Customer</label>
                    <div className="relative">
                      <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <select 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900 appearance-none"
                        value={historyCustomerId}
                        onChange={(e) => setHistoryCustomerId(e.target.value)}
                      >
                        <option value="all">All Customers</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  </div>
                </div>

                {(historySearchQuery || historyStartDate || historyEndDate || historyCustomerId !== 'all') && (
                  <div className="mt-6 pt-4 border-t border-slate-100 flex justify-between items-center">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      Showing {filteredQuotations.length} results
                    </p>
                    <button 
                      onClick={() => {
                        setHistorySearchQuery("");
                        setHistoryStartDate("");
                        setHistoryEndDate("");
                        setHistoryCustomerId("all");
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-500 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-rose-100 transition-all border border-rose-100"
                    >
                      <X className="w-3 h-3" />
                      Clear All Filters
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4">
                {filteredQuotations.map((challan) => (
                  <motion.div 
                    layout
                    key={challan.id}
                    className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm border-l-4 border-l-amber-500 transition-all hover:shadow-md hover:translate-x-1"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                      <div className="flex items-start gap-4">
                        <div className="p-3 rounded-xl bg-amber-50 text-amber-600">
                          <FileText className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="text-xl font-bold tracking-tight text-slate-900">{challan.challan_no}</h4>
                            <span className="px-2 py-0.5 bg-amber-100 rounded-md text-[8px] font-bold uppercase tracking-widest text-amber-600">
                              Quotation
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-700">{challan.customer_name}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                            {format(new Date(challan.date), 'dd MMM yyyy')} | {challan.customer_city}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <p className="text-lg font-black tracking-tighter text-slate-900 mr-4">₹{challan.total_amount.toLocaleString()}</p>
                        <button 
                          onClick={() => handlePrint(challan)}
                          className="p-3 bg-slate-100 text-slate-600 rounded-xl hover:bg-slate-900 hover:text-white transition-all shadow-sm"
                        >
                          <Printer className="w-5 h-5" />
                        </button>
                        <button 
                          onClick={async () => {
                            try {
                              const res = await fetch(`/api/challans/${challan.id}/items`);
                              const items = res.ok ? await res.json() : [];
                              const newChallanData = {
                                customer_id: challan.customer_id,
                                transport_id: challan.transport_id || 0,
                                mode: 'Challan' as const,
                                dispatch_mode: challan.dispatch_mode,
                                lr_no: challan.lr_no || "",
                                payment_method: challan.payment_method || "Standard",
                                payment_status: "Pending",
                                utr_no: "",
                                payment_details: {
                                  cash: 0,
                                  gpay: 0,
                                  ramesh: 0,
                                  outstanding: 0,
                                  vpp: 0,
                                  reo: 0,
                                  evo: 0
                                },
                                payment_master_id: 0,
                                use_gst: false,
                                is_same_as_billing: true,
                                shipping_address: challan.shipping_address || "",
                                items: items,
                                isEditing: false,
                                originalId: challan.id,
                                challan_no: `CH-${Date.now()}`
                              };
                              setNewChallan(newChallanData);
                              setActiveTab('challan');
                            } catch (e) {
                              console.error("Failed to fetch items for conversion:", e);
                            }
                          }}
                          className="px-4 py-2 bg-emerald-500 text-white font-bold rounded-xl hover:brightness-110 transition-all shadow-lg shadow-emerald-500/20 text-xs"
                        >
                          Convert to Challan
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === "delivery_challans" && (
            <motion.div key="delivery_challans" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Delivery Challans</h2>
                  <p className="text-slate-500 font-medium">Browse and manage your generated documents</p>
                </div>
                <button 
                  onClick={() => setActiveTab("challan")}
                  className="bg-brand-primary text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-brand-primary/20 hover:brightness-110 transition-all flex items-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  Add New Challan
                </button>
              </header>

              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm mb-8">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
                  {/* Search Filter */}
                  <div className="md:col-span-4 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Search Documents</label>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                      <input 
                        type="text" 
                        placeholder="Challan No, Customer, City..." 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-12 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900"
                        value={historySearchQuery}
                        onChange={(e) => setHistorySearchQuery(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Date Filters */}
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">From Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900"
                        value={historyStartDate}
                        onChange={(e) => setHistoryStartDate(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">To Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <input 
                        type="date" 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900"
                        value={historyEndDate}
                        onChange={(e) => setHistoryEndDate(e.target.value)}
                      />
                    </div>
                  </div>

                  {/* Customer Filter */}
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Customer</label>
                    <div className="relative">
                      <Users className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      <select 
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-3.5 outline-none focus:ring-2 focus:ring-brand-primary/20 focus:border-brand-primary transition-all font-semibold text-slate-900 appearance-none"
                        value={historyCustomerId}
                        onChange={(e) => setHistoryCustomerId(e.target.value)}
                      >
                        <option value="all">All Customers</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  </div>

                  {/* Payment Filter */}
                  <div className="md:col-span-2 space-y-2">
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">Payment Status</label>
                    <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200">
                      {["All", "Pending", "Received"].map((f) => (
                        <button
                          key={f}
                          onClick={() => setPaymentFilter(f as any)}
                          className={`flex-1 py-2 rounded-lg text-[9px] font-bold uppercase tracking-tighter transition-all ${
                            paymentFilter === f ? "bg-brand-primary text-white shadow-md shadow-brand-primary/20" : "text-slate-500 hover:text-slate-900"
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {(historySearchQuery || historyStartDate || historyEndDate || historyCustomerId !== 'all' || paymentFilter !== 'All') && (
                  <div className="mt-6 pt-4 border-t border-slate-100 flex justify-between items-center">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      Showing {filteredChallans.length} results
                    </p>
                    <button 
                      onClick={() => {
                        setHistorySearchQuery("");
                        setHistoryStartDate("");
                        setHistoryEndDate("");
                        setHistoryCustomerId("all");
                        setPaymentFilter("All");
                      }}
                      className="flex items-center gap-2 px-4 py-2 bg-rose-50 text-rose-500 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-rose-100 transition-all border border-rose-100"
                    >
                      <X className="w-3 h-3" />
                      Clear All Filters
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4">
                {filteredChallans.map((challan) => (
                  <motion.div 
                    layout
                    key={challan.id}
                    className={`bg-white p-6 rounded-2xl border border-slate-200 shadow-sm border-l-4 transition-all hover:shadow-md hover:translate-x-1 ${
                      challan.status === 'Cancelled' ? 'border-l-rose-500 opacity-60' : 
                      challan.payment_status === 'Received' ? 'border-l-emerald-500' : 'border-l-brand-primary'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                      <div className="flex items-start gap-4">
                        <div className={`p-3 rounded-xl ${challan.mode === 'Challan' ? 'bg-brand-primary/10 text-brand-primary' : 'bg-brand-secondary/10 text-brand-secondary'}`}>
                          <FileText className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="text-xl font-bold tracking-tight text-slate-900">{challan.invoice_no || challan.challan_no}</h4>
                            <span className={`px-2 py-0.5 rounded-md text-[8px] font-bold uppercase tracking-widest ${
                              challan.status === 'Cancelled' ? 'bg-rose-500/10 text-rose-500' : 'bg-emerald-500/10 text-emerald-500'
                            }`}>
                              {challan.status}
                            </span>
                            <span className="px-2 py-0.5 bg-slate-100 rounded-md text-[8px] font-bold uppercase tracking-widest text-slate-500">
                              {challan.mode}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-700">{challan.customer_name}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                            {format(new Date(challan.date), 'dd MMM yyyy, HH:mm')} | {challan.customer_city}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-8 lg:gap-12">
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Amount</p>
                          <p className="text-lg font-black tracking-tighter text-brand-primary">₹{challan.total_amount.toLocaleString()}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Payment</p>
                          <div className="flex items-center gap-2">
                            {challan.payment_status === 'Received' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <Clock className="w-4 h-4 text-amber-500" />
                            )}
                            <span className={`text-xs font-bold ${challan.payment_status === 'Received' ? 'text-emerald-500' : 'text-amber-500'}`}>
                              {challan.payment_status}
                            </span>
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">LR Status</p>
                          <div className="flex items-center gap-2">
                            {challan.lr_status === 'Received' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                            ) : (
                              <AlertCircle className="w-4 h-4 text-rose-500" />
                            )}
                            <span className={`text-xs font-bold ${challan.lr_status === 'Received' ? 'text-emerald-500' : 'text-rose-500'}`}>
                              {challan.lr_no || 'Pending'}
                            </span>
                          </div>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Created By</p>
                          <p className="text-xs font-bold text-slate-500">{challan.creator_name || 'System'}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button onClick={() => handlePrint(challan)} className="p-3 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-brand-primary transition-all shadow-sm border border-transparent hover:border-slate-200" title="Print PDF">
                          <Printer className="w-5 h-5" />
                        </button>
                        <button onClick={() => handleExportXML(challan)} className="p-3 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-brand-primary transition-all shadow-sm border border-transparent hover:border-slate-200" title="Export XML">
                          <FileCode className="w-5 h-5" />
                        </button>
                        {challan.status !== 'Cancelled' && (
                          <>
                            <button onClick={() => handleUpdateLR(challan.id)} className="p-3 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-brand-primary transition-all shadow-sm border border-transparent hover:border-slate-200" title="Update LR">
                              <Truck className="w-5 h-5" />
                            </button>
                            <button 
                              onClick={() => handleEditChallan(challan)} 
                              className="p-3 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-brand-primary transition-all shadow-sm border border-transparent hover:border-slate-200" 
                              title="Edit Challan"
                            >
                              <Edit3 className="w-5 h-5" />
                            </button>
                              {challan.locked ? (
                                <button onClick={() => handleUnlockChallan(challan.id)} className="p-3 text-amber-500 hover:bg-amber-50 rounded-xl transition-all" title={`Locked. Click to unlock if you are the owner.`}>
                                  <Lock className="w-5 h-5" />
                                </button>
                              ) : (
                                <button onClick={() => handleLockChallan(challan.id)} className="p-3 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-amber-500 transition-all shadow-sm border border-transparent hover:border-slate-200" title="Lock Challan">
                                  <Unlock className="w-5 h-5" />
                                </button>
                              )}
                            {can('cancel') && (
                              <button onClick={() => handleCancelChallan(challan)} className="p-3 hover:bg-slate-50 rounded-xl text-slate-400 hover:text-rose-500 transition-all shadow-sm border border-transparent hover:border-slate-200" title="Cancel Challan">
                                <Trash2 className="w-5 h-5" />
                              </button>
                            )}
                            {user?.role === 'Admin' && (
                              <button 
                                onClick={() => handleDeleteChallan(challan.id)} 
                                className="p-3 hover:bg-rose-50 rounded-xl text-rose-500 transition-all shadow-sm border border-transparent hover:border-rose-200" 
                                title="Permanently Delete"
                              >
                                <XCircle className="w-5 h-5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
                {filteredChallans.length === 0 && (
                  <div className="p-20 text-center bg-white rounded-2xl border border-slate-200 shadow-sm">
                    <History className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                    <p className="text-slate-500 font-medium">No matching challans found in history.</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "ledger" && (
            <motion.div key="ledger" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10">
                <h2 className="text-4xl font-black tracking-tight mb-2 text-slate-900">Account Ledger</h2>
                <p className="text-slate-500 font-medium">View detailed transaction history for any account</p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                <div className="md:col-span-1 space-y-4">
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                    <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Select Account</h3>
                    <div className="space-y-2 max-h-[60vh] overflow-y-auto pr-2 custom-scrollbar">
                      {accounts.map(acc => (
                        <button
                          key={acc.id}
                          onClick={() => setSelectedAccount(acc)}
                          className={`w-full text-left p-4 rounded-2xl transition-all border ${
                            selectedAccount?.id === acc.id 
                              ? "bg-slate-900 border-slate-900 text-white shadow-lg shadow-slate-900/20" 
                              : "bg-white border-slate-100 text-slate-600 hover:border-slate-300"
                          }`}
                        >
                          <p className="font-bold text-sm">{acc.name}</p>
                          <p className={`text-[10px] font-black uppercase mt-1 ${selectedAccount?.id === acc.id ? "text-slate-400" : "text-slate-400"}`}>
                            {acc.type}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="md:col-span-3">
                  {selectedAccount ? (
                    <div className="space-y-6">
                      <div className="grid grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Opening Balance</p>
                          <p className="text-2xl font-black text-slate-900">₹{selectedAccount.opening_balance.toLocaleString()}</p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Current Balance</p>
                          <p className={`text-2xl font-black ${selectedAccount.balance >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                            ₹{Math.abs(selectedAccount.balance).toLocaleString()} {selectedAccount.balance >= 0 ? "Dr" : "Cr"}
                          </p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex items-center justify-center">
                          <button className="flex items-center gap-2 px-6 py-3 bg-slate-900 text-white font-bold rounded-2xl hover:brightness-110 transition-all shadow-lg shadow-slate-900/20">
                            <Printer className="w-4 h-4" />
                            Print Ledger
                          </button>
                        </div>
                      </div>

                      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                              <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Date</th>
                              <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Particulars</th>
                              <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Debit</th>
                              <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Credit</th>
                              <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {(() => {
                              let runningBalance = selectedAccount.opening_balance;
                              return ledgerEntries.map((entry) => {
                                runningBalance += (entry.debit - entry.credit);
                                return (
                                  <tr key={entry.id} className="hover:bg-slate-50 transition-colors">
                                    <td className="px-6 py-4 text-sm font-bold text-slate-600">{format(new Date(entry.date), 'dd MMM yyyy')}</td>
                                    <td className="px-6 py-4">
                                      <p className="text-sm font-bold text-slate-900">{entry.narration || "No narration"}</p>
                                      <p className="text-[10px] font-black text-slate-400 uppercase mt-0.5">{entry.voucher_type} #{entry.voucher_no}</p>
                                    </td>
                                    <td className="px-6 py-4 text-right text-sm font-black text-rose-500">
                                      {entry.debit > 0 ? `₹${entry.debit.toLocaleString()}` : "-"}
                                    </td>
                                    <td className="px-6 py-4 text-right text-sm font-black text-emerald-500">
                                      {entry.credit > 0 ? `₹${entry.credit.toLocaleString()}` : "-"}
                                    </td>
                                    <td className="px-6 py-4 text-right text-sm font-black text-slate-900">
                                      ₹{Math.abs(runningBalance).toLocaleString()} {runningBalance >= 0 ? "Dr" : "Cr"}
                                    </td>
                                  </tr>
                                );
                              });
                            })()}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center bg-white rounded-3xl border border-dashed border-slate-200 p-12 text-center">
                      <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                        <BookOpen className="w-10 h-10 text-slate-300" />
                      </div>
                      <h3 className="text-xl font-black text-slate-900 mb-2">No Account Selected</h3>
                      <p className="text-slate-500 font-medium">Select an account from the list to view its ledger history.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "lr_tracking" && (
            <motion.div key="lr_tracking" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10">
                <h2 className="text-4xl font-black tracking-tight mb-2 text-slate-900">LR Tracking</h2>
                <p className="text-slate-500 font-medium">Monitor and update transport receipt status</p>
              </header>

              <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
                <div className="flex flex-col md:flex-row gap-4 mb-8">
                  <div className="flex-1 relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="Search by Challan, Customer, or LR No..." 
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-12 pr-4 py-4 outline-none focus:ring-4 focus:ring-slate-900/5 focus:border-slate-300 transition-all font-bold text-slate-900"
                      value={lrSearchQuery}
                      onChange={(e) => setLrSearchQuery(e.target.value)}
                    />
                  </div>
                  <div className="flex items-center gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200">
                    {["All", "Pending", "Received"].map(f => (
                      <button 
                        key={f} 
                        onClick={() => setLrStatusFilter(f as any)}
                        className={`px-6 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${lrStatusFilter === f ? "bg-slate-900 text-white shadow-lg shadow-slate-900/20" : "text-slate-500 hover:text-slate-900"}`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100">
                        <th className="px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Date</th>
                        <th className="px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Challan</th>
                        <th className="px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Customer</th>
                        <th className="px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Transport</th>
                        <th className="px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">LR Number</th>
                        <th className="px-4 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-50">
                      {filteredLRChallans.map(c => (
                        <tr key={c.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-6 text-sm font-bold text-slate-600">{format(new Date(c.date), 'dd MMM')}</td>
                          <td className="px-4 py-6 text-sm font-black text-slate-900">{c.challan_no}</td>
                          <td className="px-4 py-6">
                            <p className="text-sm font-bold text-slate-900">{c.customer_name}</p>
                            <p className="text-[10px] text-slate-400 font-bold uppercase">{c.customer_city}</p>
                          </td>
                          <td className="px-4 py-6 text-sm font-bold text-slate-600">{c.transport_name || "Self"}</td>
                          <td className="px-4 py-6">
                            <input 
                              type="text"
                              value={c.lr_no || ""}
                              onChange={(e) => handleLRUpdate(c.id, e.target.value)}
                              placeholder="Enter LR No"
                              className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm font-bold text-slate-900 w-32 focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all outline-none"
                            />
                          </td>
                          <td className="px-4 py-6">
                            <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${c.lr_status === 'Received' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-rose-50 text-rose-600 border border-rose-100'}`}>
                              {c.lr_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {filteredLRChallans.length === 0 && (
                    <div className="p-20 text-center">
                      <Truck className="w-16 h-16 text-slate-200 mx-auto mb-4" />
                      <p className="text-slate-500 font-medium">No challans found matching filters.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "paymentHistory" && (
            <motion.div key="paymentHistory" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Payment History</h2>
                  <p className="text-slate-500 font-medium">Tracking all received payments across challans</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="bg-white p-1.5 rounded-2xl border border-slate-200 flex items-center gap-2 shadow-sm">
                    <div className="px-4 py-2 bg-brand-primary/10 text-brand-primary rounded-xl font-bold text-sm">
                      Total Received: ₹{paymentHistory.reduce((acc, p) => acc + p.amount, 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              </header>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/30">
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Date</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Challan No</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Customer</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Method</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">UTR No</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {paymentHistory.map((payment) => (
                      <tr key={payment.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="px-6 py-4">
                          <p className="text-sm font-bold text-slate-900">{new Date(payment.date).toLocaleDateString()}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{new Date(payment.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                        </td>
                        <td className="px-6 py-4">
                          <button 
                            onClick={() => { setActiveTab("history"); setHistorySearchQuery(payment.challan_no); }}
                            className="text-brand-primary font-bold text-sm hover:underline"
                          >
                            {payment.challan_no}
                          </button>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm font-bold text-slate-900">{payment.customer_name}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest ${
                            payment.method === 'CASH' ? 'bg-emerald-500/10 text-emerald-500' :
                            payment.method === 'GPAY' ? 'bg-brand-primary/10 text-brand-primary' :
                            'bg-slate-100 text-slate-500'
                          }`}>
                            {payment.method}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm font-mono text-slate-500">{payment.utr_no}</td>
                        <td className="px-6 py-4 text-right">
                          <p className="text-sm font-black text-brand-primary">₹{payment.amount.toLocaleString()}</p>
                        </td>
                      </tr>
                    ))}
                    {paymentHistory.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-20 text-center">
                          <CreditCard className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                          <p className="text-slate-500 font-medium">No payment records found.</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}



          {activeTab === "stockHistory" && (
            <motion.div key="stockHistory" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Stock History</h2>
                  <p className="text-slate-500 font-medium">Detailed audit log of all stock movements</p>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setShowModal("stockAdjustment")}
                    className="flex items-center gap-2 bg-brand-primary/10 text-brand-primary px-6 py-3 rounded-xl font-bold border border-brand-primary/20 hover:bg-brand-primary hover:text-white transition-all shadow-sm"
                  >
                    <Plus className="w-5 h-5" />
                    Manual Adjustment
                  </button>
                  <button onClick={fetchStockHistory} className="p-3 bg-white border border-slate-200 rounded-xl text-slate-400 hover:text-slate-600 transition-all shadow-sm">
                    <RefreshCw className="w-5 h-5" />
                  </button>
                </div>
              </header>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 mb-8 grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Item</label>
                  <select 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={stockFilters.item_id}
                    onChange={(e) => setStockFilters(prev => ({ ...prev, item_id: e.target.value }))}
                  >
                    <option value="">All Items</option>
                    {items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Start Date</label>
                  <input 
                    type="date" 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={stockFilters.start_date}
                    onChange={(e) => setStockFilters(prev => ({ ...prev, start_date: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">End Date</label>
                  <input 
                    type="date" 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={stockFilters.end_date}
                    onChange={(e) => setStockFilters(prev => ({ ...prev, end_date: e.target.value }))}
                  />
                </div>
                <div className="flex items-end">
                  <button 
                    onClick={() => setStockFilters({ item_id: "", start_date: "", end_date: "" })}
                    className="w-full bg-slate-100 text-slate-500 font-bold py-3 rounded-xl hover:bg-slate-200 transition-all"
                  >
                    Clear Filters
                  </button>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/30 border-b border-slate-100">
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Date</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Item</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Type</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Qty</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Batch</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">User</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {stockHistory.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-6 py-4 text-xs text-slate-500 font-medium">{format(new Date(log.date), 'dd MMM, HH:mm')}</td>
                        <td className="px-6 py-4 font-bold text-sm text-slate-900">{log.item_name}</td>
                        <td className="px-6 py-4">
                          <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest ${
                            log.type.includes('Received') ? 'bg-emerald-500/10 text-emerald-500' : 
                            log.type === 'Sale' ? 'bg-amber-500/10 text-amber-500' : 
                            log.type.includes('Adjustment') ? 'bg-rose-500/10 text-rose-500' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {log.type}
                          </span>
                        </td>
                        <td className={`px-6 py-4 font-bold ${log.qty > 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                          {log.qty > 0 ? '+' : ''}{log.qty}
                        </td>
                        <td className="px-6 py-4 text-xs font-mono text-slate-400">{log.batch_no || 'N/A'}</td>
                        <td className="px-6 py-4 text-xs text-slate-500 font-medium">{log.username || 'System'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {activeTab === "bhiwandi" && (
            <motion.div key="bhiwandi" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }}>
              <header className="mb-10">
                <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Bhiwandi Inward</h2>
                <p className="text-slate-500 font-medium">Record and audit stock received from Bhiwandi warehouse</p>
              </header>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-1">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
                    <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                      <ArrowDownToLine className="w-5 h-5 text-brand-primary" />
                      Inward Form
                    </h3>
                    <form onSubmit={async (e) => {
                      e.preventDefault();
                      if (!bhiwandiForm.item_id || !bhiwandiForm.qty_pcs) return alert("Please fill all fields");
                      const res = await fetch("/api/stock/receive", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ 
                          item_id: parseInt(bhiwandiForm.item_id), 
                          qty_pcs: parseInt(bhiwandiForm.qty_pcs), 
                          source: "Bhiwandi", 
                          batch_no: bhiwandiForm.batch_no,
                          userId: user?.id 
                        })
                      });
                      if (res.ok) {
                        setBhiwandiForm({ item_id: "", qty_pcs: "", batch_no: "" });
                        alert("Stock received successfully!");
                        fetchData();
                      }
                    }} className="space-y-6">
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Select Item</label>
                        <select 
                          required
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={bhiwandiForm.item_id}
                          onChange={(e) => setBhiwandiForm(prev => ({ ...prev, item_id: e.target.value }))}
                        >
                          <option value="">Choose item...</option>
                          {items.map(i => <option key={i.id} value={i.id}>{i.name} ({i.item_code})</option>)}
                        </select>
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Quantity (PCS)</label>
                        <input 
                          type="number" 
                          required
                          min="1"
                          placeholder="0"
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={bhiwandiForm.qty_pcs}
                          onChange={(e) => setBhiwandiForm(prev => ({ ...prev, qty_pcs: e.target.value }))}
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Batch Number</label>
                        <input 
                          type="text" 
                          placeholder="Enter Batch No..."
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={bhiwandiForm.batch_no}
                          onChange={(e) => setBhiwandiForm(prev => ({ ...prev, batch_no: e.target.value }))}
                        />
                      </div>
                      <button type="submit" className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-95 transition-all">
                        Record Inward
                      </button>
                    </form>
                  </div>
                </div>

                <div className="lg:col-span-2">
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
                    <h3 className="text-xl font-bold mb-6 text-slate-900">Recent Bhiwandi Inwards</h3>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/30 border-b border-slate-100">
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Date</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Item</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Qty</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Batch</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {stockHistory.filter(log => log.type === 'Received from Bhiwandi').slice(0, 10).map((log) => (
                            <tr key={log.id} className="hover:bg-slate-50/50 transition-colors">
                              <td className="px-6 py-4 text-xs text-slate-500 font-medium">{format(new Date(log.date), 'dd MMM, HH:mm')}</td>
                              <td className="px-6 py-4 font-bold text-sm text-slate-900">{log.item_name}</td>
                              <td className="px-6 py-4 font-bold text-emerald-500">+{log.qty}</td>
                              <td className="px-6 py-4 text-xs font-mono text-slate-400">{log.batch_no || 'N/A'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "stock" && (
            <motion.div key="stock" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Inventory Control</h2>
                  <p className="text-slate-500 font-medium">Real-time stock tracking and management</p>
                </div>
                <button onClick={() => setShowReceiveStockModal(true)} className="bg-brand-primary text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-95 transition-all flex items-center gap-2">
                  <Plus className="w-5 h-5" />
                  Receive Stock
                </button>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 border-l-4 border-l-brand-primary">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Items</p>
                  <p className="text-3xl font-black tracking-tighter text-slate-900">{items.length}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 border-l-4 border-l-emerald-500">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">In Stock</p>
                  <p className="text-3xl font-black tracking-tighter text-emerald-500">{items.filter(i => i.stock > 0).length}</p>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 border-l-4 border-l-rose-500">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Out of Stock</p>
                  <p className="text-3xl font-black tracking-tighter text-rose-500">{items.filter(i => i.stock <= 0).length}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 bg-slate-50/30">
                  <div className="relative max-w-md">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="Search items..." 
                      className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={itemSearchQuery}
                      onChange={(e) => setItemSearchQuery(e.target.value)}
                    />
                  </div>
                </div>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/10 border-b border-slate-100">
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Item Name</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Category</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Current Stock</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Selling Price</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Status</th>
                      <th className="px-6 py-4 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {items.filter(i => i.name.toLowerCase().includes(itemSearchQuery.toLowerCase())).map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-all">
                        <td className="px-6 py-4">
                          <p className="font-bold text-sm text-slate-900">{item.name}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">ID: {item.id}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className="px-2 py-1 bg-slate-100 rounded-md text-[10px] font-bold uppercase tracking-widest text-slate-500">
                            {item.category || 'General'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <p className={`text-lg font-black tracking-tighter ${item.stock <= 5 ? 'text-rose-500' : 'text-emerald-500'}`}>
                            {item.stock} <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest ml-1">PCS</span>
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-mono font-bold text-slate-700">₹{item.selling_price.toLocaleString()}</p>
                        </td>
                        <td className="px-6 py-4">
                          {item.stock > 5 ? (
                            <span className="flex items-center gap-1.5 text-emerald-500 text-[10px] font-bold uppercase tracking-widest">
                              <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              Healthy
                            </span>
                          ) : item.stock > 0 ? (
                            <span className="flex items-center gap-1.5 text-amber-500 text-[10px] font-bold uppercase tracking-widest">
                              <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Low Stock
                            </span>
                          ) : (
                            <span className="flex items-center gap-1.5 text-rose-500 text-[10px] font-bold uppercase tracking-widest">
                              <div className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                              Out of Stock
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button 
                            onClick={() => { setSelectedItemForStock(item); setShowReceiveStockModal(true); }}
                            className="p-2 hover:bg-brand-primary/10 text-brand-primary rounded-lg transition-all"
                            title="Receive Stock"
                          >
                            <ArrowDownToLine className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {activeTab === "masters" && (
            <motion.div key="masters" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Master Records</h2>
                  <p className="text-slate-500 font-medium">Manage your core business entities</p>
                </div>
                <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200 overflow-x-auto">
                  {["Customers", "Transport", "Payments", "Products"].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setMasterSubTab(tab as any)}
                      className={`px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                        masterSubTab === tab ? "bg-brand-primary text-white shadow-lg shadow-brand-primary/20" : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </header>

              <div className="grid grid-cols-1 gap-8">
                {masterSubTab === "Customers" && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
                    <div className="flex items-center justify-between mb-8">
                      <h3 className="text-xl font-bold flex items-center gap-2 text-slate-900">
                        <Users className="w-6 h-6 text-brand-primary" />
                        Customers
                      </h3>
                      <button onClick={() => setShowCustomerModal(true)} className="bg-brand-primary/10 text-brand-primary px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-brand-primary hover:text-white transition-all">
                        Add New
                      </button>
                    </div>
                    <div className="relative mb-6">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type="text" 
                        placeholder="Search customers by name, city, or phone..." 
                        className="w-full bg-white border border-slate-200 rounded-xl pl-12 pr-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-sm text-slate-900 font-medium"
                        value={customerSearchQuery}
                        onChange={(e) => setCustomerSearchQuery(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {customers.filter(c => 
                        c.name.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
                        c.city.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
                        c.phone.includes(customerSearchQuery)
                      ).map(c => (
                        <div key={c.id} className="p-4 bg-slate-50/50 rounded-2xl border border-slate-100 flex flex-col gap-2 group hover:border-brand-primary/20 transition-all">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-bold text-slate-900">{c.name}</p>
                              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                                {c.city} | {c.phone}
                                {c.gstin && <span className="ml-2 text-brand-primary">| GST: {c.gstin}</span>}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                              <button 
                                onClick={() => {
                                  setEditingCustomer(c);
                                  setNewCustomer({
                                    name: c.name,
                                    phone: c.phone,
                                    city: c.city,
                                    address: c.address || "",
                                    gstin: c.gstin || ""
                                  });
                                  setShowCustomerModal(true);
                                }}
                                className="p-2 hover:bg-brand-primary/10 rounded-lg text-slate-400 hover:text-brand-primary"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                              {hasPermission(PERMISSIONS.ADMIN_ONLY) && (
                                <button 
                                  onClick={() => handleDeleteCustomer(c.id)}
                                  className="p-2 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-500"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                          {c.address && (
                            <p className="text-[10px] text-slate-500 font-medium line-clamp-1">
                              <MapPin className="w-3 h-3 inline mr-1" />
                              {c.address}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {masterSubTab === "Transport" && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
                    <div className="flex items-center justify-between mb-8">
                      <h3 className="text-xl font-bold flex items-center gap-2 text-slate-900">
                        <Truck className="w-6 h-6 text-brand-primary" />
                        Transport Providers
                      </h3>
                      <button onClick={() => setShowTransportModal(true)} className="bg-brand-primary/10 text-brand-primary px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-brand-primary hover:text-white transition-all">
                        Add New
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {transports.map(t => (
                        <div key={t.id} className="p-4 bg-slate-50/50 rounded-2xl border border-slate-100 flex flex-col gap-4 group hover:border-brand-primary/20 transition-all">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-bold text-slate-900">{t.name}</p>
                              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{t.contact_person} | {t.phone}</p>
                            </div>
                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                              <button className="p-2 hover:bg-brand-primary/10 rounded-lg text-slate-400 hover:text-brand-primary">
                                <Edit className="w-4 h-4" />
                              </button>
                              {can('backup') && (
                                <button className="p-2 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-500">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-col gap-2">
                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Follow Up Persons</p>
                            <div className="flex items-center justify-between p-2 bg-white border border-slate-100 rounded-lg">
                              <span className="text-xs text-slate-700 font-medium">{t.follow_up_person_1 || 'N/A'}</span>
                              {t.follow_up_person_1_phone && (
                                <a 
                                  href={`https://wa.me/${t.follow_up_person_1_phone.replace(/\D/g, '')}?text=Hi, following up on LR status.`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-emerald-500 hover:text-emerald-600 transition-colors"
                                >
                                  <MessageSquare className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                            <div className="flex items-center justify-between p-2 bg-white border border-slate-100 rounded-lg">
                              <span className="text-xs text-slate-700 font-medium">{t.follow_up_person_2 || 'N/A'}</span>
                              {t.follow_up_person_2_phone && (
                                <a 
                                  href={`https://wa.me/${t.follow_up_person_2_phone.replace(/\D/g, '')}?text=Hi, following up on LR status.`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-emerald-500 hover:text-emerald-600 transition-colors"
                                >
                                  <MessageSquare className="w-4 h-4" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {masterSubTab === "Payments" && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
                    <div className="flex items-center justify-between mb-8">
                      <h3 className="text-xl font-bold flex items-center gap-2 text-slate-900">
                        <Scan className="w-6 h-6 text-brand-primary" />
                        Payment Masters (UPI & Scanners)
                      </h3>
                      <button 
                        onClick={() => {
                          setNewPaymentMaster({ id: 0, name: "", upi_id: "", scanner_url: "", isEditing: false });
                          setShowModal("paymentMaster");
                        }} 
                        className="bg-brand-primary/10 text-brand-primary px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-brand-primary hover:text-white transition-all"
                      >
                        Add New
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {paymentMasters.map(pm => (
                        <div key={pm.id} className="p-6 bg-slate-50/50 rounded-2xl border border-slate-100 flex flex-col gap-4 group hover:border-brand-primary/20 transition-all">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-bold text-lg text-slate-900">{pm.name}</p>
                              <p className="text-sm font-mono text-brand-primary font-bold">{pm.upi_id}</p>
                            </div>
                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-all">
                              {can('edit_master') && (
                                <button 
                                  onClick={() => {
                                    setNewPaymentMaster({ ...pm, isEditing: true });
                                    setShowModal("paymentMaster");
                                  }}
                                  className="p-2 hover:bg-brand-primary/10 rounded-lg text-slate-400 hover:text-brand-primary"
                                >
                                  <Edit className="w-4 h-4" />
                                </button>
                              )}
                              {can('delete_master') && (
                                <button 
                                  onClick={() => handleDeletePaymentMaster(pm.id)}
                                  className="p-2 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-500"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                          {pm.scanner_url ? (
                            <div className="aspect-square bg-white p-4 rounded-xl overflow-hidden border border-slate-100 shadow-inner flex items-center justify-center">
                              <img src={pm.scanner_url} alt="Scanner" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                            </div>
                          ) : pm.upi_id ? (
                            <div className="aspect-square bg-white p-4 rounded-xl overflow-hidden border border-slate-100 shadow-inner flex items-center justify-center">
                              <QRCode 
                                value={`upi://pay?pa=${pm.upi_id}&pn=${encodeURIComponent(pm.name)}`} 
                                size={200}
                                style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                                viewBox={`0 0 256 256`}
                              />
                            </div>
                          ) : (
                            <div className="aspect-square bg-slate-100 rounded-xl flex items-center justify-center border border-dashed border-slate-200">
                              <ImageIcon className="w-8 h-8 text-slate-300" />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {masterSubTab === "Products" && (
                  <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
                    <div className="flex items-center justify-between mb-8">
                      <h3 className="text-xl font-bold flex items-center gap-2 text-slate-900">
                        <Package className="w-6 h-6 text-brand-primary" />
                        Product Master
                      </h3>
                      <button onClick={() => setShowModal("item")} className="bg-brand-primary/10 text-brand-primary px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-brand-primary hover:text-white transition-all">
                        Add New
                      </button>
                    </div>
                    <div className="relative mb-6">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type="text" 
                        placeholder="Search products by name or code..." 
                        className="w-full bg-white border border-slate-200 rounded-xl pl-12 pr-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-sm text-slate-900 font-medium"
                        value={itemSearchQuery}
                        onChange={(e) => setItemSearchQuery(e.target.value)}
                      />
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/30 border-b border-slate-100">
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Code</th>
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Name</th>
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Category</th>
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest">Brand</th>
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Price</th>
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Stock</th>
                            <th className="px-4 py-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-50">
                          {items.filter(i => 
                            i.name.toLowerCase().includes(itemSearchQuery.toLowerCase()) ||
                            i.item_code?.toLowerCase().includes(itemSearchQuery.toLowerCase()) ||
                            (i.category && i.category.toLowerCase().includes(itemSearchQuery.toLowerCase()))
                          ).map(i => (
                            <tr key={i.id} className="hover:bg-slate-50/50 transition-colors group">
                              <td className="px-4 py-3 font-mono text-xs text-brand-primary font-bold">{i.item_code}</td>
                              <td className="px-4 py-3 text-sm font-bold text-slate-900">{i.name}</td>
                              <td className="px-4 py-3 text-xs text-slate-500 font-medium">
                                {i.category ? (
                                  <span className="bg-slate-100 px-2 py-1 rounded-md border border-slate-200">{i.category}</span>
                                ) : (
                                  <span className="text-slate-300 italic">Uncategorized</span>
                                )}
                              </td>
                              <td className="px-4 py-3 text-xs text-slate-500 font-medium">{i.brand}</td>
                              <td className="px-4 py-3 text-sm font-bold text-right text-slate-900">₹{i.selling_price.toLocaleString()}</td>
                              <td className="px-4 py-3 text-sm font-bold text-right text-slate-900">{i.stock}</td>
                              <td className="px-4 py-3 text-right">
                                <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all">
                                  {can('edit_master') && (
                                    <button 
                                      onClick={() => {
                                        setSelectedItem(i);
                                        setShowModal("editItem");
                                      }}
                                      className="p-2 hover:bg-brand-primary/10 rounded-lg text-slate-400 hover:text-brand-primary"
                                    >
                                      <Edit className="w-4 h-4" />
                                    </button>
                                  )}
                                  {can('delete_master') && (
                                    <button className="p-2 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-500">
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {activeTab === "payments" && (
            <motion.div key="payments" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Payment Management</h2>
                  <p className="text-slate-500 font-medium">Monitor and verify customer payments & schedules</p>
                </div>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => document.getElementById('ocr-upload')?.click()}
                    className="flex items-center gap-2 bg-brand-primary text-white px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-95 transition-all"
                  >
                    {ocrLoading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
                    {ocrLoading ? "Scanning..." : "Scan Screenshot"}
                  </button>
                  <input 
                    id="ocr-upload"
                    type="file" 
                    accept="image/*" 
                    className="hidden" 
                    onChange={handleOcrUpload} 
                  />
                  <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
                    <button
                      onClick={() => setPaymentView("Tracking")}
                      className={`px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${
                        paymentView === "Tracking" ? "bg-brand-primary text-white shadow-lg shadow-brand-primary/20" : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Tracking
                    </button>
                    <button
                      onClick={() => setPaymentView("Schedules")}
                      className={`px-6 py-2.5 rounded-xl text-xs font-bold uppercase tracking-widest transition-all ${
                        paymentView === "Schedules" ? "bg-brand-primary text-white shadow-lg shadow-brand-primary/20" : "text-slate-500 hover:text-slate-900"
                      }`}
                    >
                      Recurring
                    </button>
                  </div>
                </div>
              </header>

              <div 
                className="relative"
                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleOcrFile(file);
                }}
              >
                {isDragging && (
                  <div className="absolute inset-0 z-50 bg-brand-primary/10 backdrop-blur-sm border-4 border-dashed border-brand-primary rounded-3xl flex flex-col items-center justify-center pointer-events-none">
                    <div className="bg-white p-6 rounded-full shadow-2xl mb-4">
                      <Upload className="w-12 h-12 text-brand-primary animate-bounce" />
                    </div>
                    <p className="text-xl font-bold text-brand-primary">Drop Screenshot to Scan</p>
                  </div>
                )}

                {paymentView === "Tracking" ? (
                <div className="grid grid-cols-1 gap-6">
                  {/* Pending Challans */}
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2">Pending Challans</h3>
                  {challans.filter(c => c.payment_status === 'Pending' && c.status !== 'Cancelled').map(challan => (
                    <div key={challan.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 border-l-4 border-l-amber-500">
                      <div className="flex items-start gap-4">
                        <div className="p-3 bg-amber-50 text-amber-600 rounded-xl">
                          <DollarSign className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold tracking-tight text-slate-900">{challan.challan_no}</h4>
                          <p className="text-sm font-bold text-slate-600">{challan.customer_name}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                            {format(new Date(challan.date), 'dd MMM yyyy')} | ₹{challan.total_amount.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="relative w-full sm:w-48">
                          <input 
                            type="text" 
                            placeholder="UTR Number..." 
                            className={`w-full bg-slate-50 border ${challan.utr_no && !UTR_REGEX.test(challan.utr_no.trim()) ? 'border-red-500 ring-2 ring-red-500/20' : 'border-slate-200'} rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium`}
                            value={challan.utr_no || ''}
                            onChange={(e) => {
                              const updated = challans.map(c => c.id === challan.id ? { ...c, utr_no: e.target.value } : c);
                              setChallans(updated);
                            }}
                          />
                          {challan.utr_no && !UTR_REGEX.test(challan.utr_no.trim()) && (
                            <p className="absolute -bottom-5 left-2 text-[8px] font-bold text-red-500 uppercase tracking-tighter">
                              Invalid UTR format (12-22 alphanumeric)
                            </p>
                          )}
                        </div>
                        <button 
                          onClick={() => handleUpdatePayment(challan.id, challan.utr_no || '')}
                          disabled={!challan.utr_no}
                          className="w-full sm:w-auto bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-emerald-500/20 hover:shadow-xl hover:shadow-emerald-500/30 active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Mark Received
                        </button>
                      </div>
                    </div>
                  ))}

                  {/* Pending Recurring Reminders */}
                  <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest px-2 mt-8">Recurring Payments</h3>
                  {recurringReminders.filter(r => r.status === 'Pending').map(reminder => (
                    <div key={reminder.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 border-l-4 border-l-brand-primary">
                      <div className="flex items-start gap-4">
                        <div className="p-3 bg-brand-primary/5 text-brand-primary rounded-xl">
                          <RefreshCw className="w-6 h-6" />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold tracking-tight text-slate-900">Recurring: {reminder.customer_name}</h4>
                          <p className="text-sm font-bold text-slate-600">{reminder.description || 'No description'}</p>
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-1">
                            Due: {format(new Date(reminder.due_date), 'dd MMM yyyy')} | ₹{reminder.amount.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="relative w-full sm:w-48">
                          <input 
                            type="text" 
                            placeholder="UTR Number..." 
                            className={`w-full bg-slate-50 border ${reminder.utr_no && !UTR_REGEX.test(reminder.utr_no.trim()) ? 'border-red-500 ring-2 ring-red-500/20' : 'border-slate-200'} rounded-xl px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium`}
                            value={reminder.utr_no || ''}
                            onChange={(e) => {
                              const updated = recurringReminders.map(r => r.id === reminder.id ? { ...r, utr_no: e.target.value } : r);
                              setRecurringReminders(updated);
                            }}
                          />
                          {reminder.utr_no && !UTR_REGEX.test(reminder.utr_no.trim()) && (
                            <p className="absolute -bottom-5 left-2 text-[8px] font-bold text-red-500 uppercase tracking-tighter">
                              Invalid UTR format (12-22 alphanumeric)
                            </p>
                          )}
                        </div>
                        <button 
                          onClick={() => handleUpdateRecurringPayment(reminder.id, reminder.utr_no || '')}
                          disabled={!reminder.utr_no}
                          className="w-full sm:w-auto bg-emerald-500 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-emerald-500/20 hover:shadow-xl hover:shadow-emerald-500/30 active:scale-95 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          Mark Received
                        </button>
                      </div>
                    </div>
                  ))}

                  {challans.filter(c => c.payment_status === 'Pending' && c.status !== 'Cancelled').length === 0 && 
                   recurringReminders.filter(r => r.status === 'Pending').length === 0 && (
                    <div className="p-20 text-center bg-white rounded-2xl border border-slate-200 shadow-sm">
                      <CheckCircle2 className="w-16 h-16 text-emerald-500/20 mx-auto mb-4" />
                      <p className="text-slate-500 font-medium">All payments are up to date.</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-8">
                  <div className="flex justify-end">
                    <button 
                      onClick={() => setShowModal("recurringSchedule")}
                      className="bg-brand-primary text-white px-6 py-3 rounded-xl font-bold text-sm shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-95 transition-all flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      New Schedule
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {recurringSchedules.map(schedule => (
                      <div key={schedule.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 relative group hover:border-brand-primary/30 transition-all">
                        {can('delete_master') && (
                          <button 
                            onClick={() => handleDeleteRecurringSchedule(schedule.id)}
                            className="absolute top-4 right-4 p-2 text-slate-400 hover:text-rose-500 opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <div className="flex items-center gap-4 mb-6">
                          <div className="w-12 h-12 bg-brand-primary/5 text-brand-primary rounded-2xl flex items-center justify-center">
                            <Calendar className="w-6 h-6" />
                          </div>
                          <div>
                            <h4 className="font-bold tracking-tight text-slate-900">{schedule.customer_name}</h4>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{schedule.frequency}</p>
                          </div>
                        </div>
                        <div className="space-y-4">
                          <div className="flex justify-between items-end">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Amount</span>
                            <span className="text-2xl font-black tracking-tighter text-brand-primary">₹{schedule.amount.toLocaleString()}</span>
                          </div>
                          <div className="pt-4 border-t border-slate-100 space-y-2">
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-500">Next Due</span>
                              <span className="font-bold text-slate-700">{format(new Date(schedule.next_due_date), 'dd MMM yyyy')}</span>
                            </div>
                            <div className="flex justify-between text-xs">
                              <span className="text-slate-500">Status</span>
                              <span className="px-2 py-0.5 bg-emerald-50 text-emerald-600 rounded text-[10px] font-bold uppercase tracking-widest">{schedule.status}</span>
                            </div>
                          </div>
                          {schedule.description && (
                            <p className="text-xs text-slate-500 italic mt-4">"{schedule.description}"</p>
                          )}
                        </div>
                      </div>
                    ))}
                    {recurringSchedules.length === 0 && (
                      <div className="col-span-full p-20 text-center bg-white rounded-2xl border border-slate-200 shadow-sm">
                        <Calendar className="w-16 h-16 text-brand-primary/20 mx-auto mb-4" />
                        <p className="text-slate-500 font-medium">No recurring schedules defined yet.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        )}
        {activeTab === "reports" && (
            <motion.div key="reports" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">Business Intelligence</h2>
                  <p className="text-slate-500 font-medium">Advanced analytics and operational reports</p>
                </div>
                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto max-w-full no-print">
                  {[
                    { id: "SalesRegister", label: "Register" },
                    { id: "OutstandingDetailed", label: "Outstanding" },
                    { id: "SalesByCustomer", label: "Sales" },
                    { id: "Outstanding", label: "Outstanding" },
                    { id: "StockMovement", label: "Stock" },
                    { id: "Profitability", label: "Profit" },
                    { id: "TopSelling", label: "Top Items" },
                    { id: "TransportPerformance", label: "Transport" }
                  ].map(tab => (
                    <button
                      key={tab.id}
                      onClick={() => setReportType(tab.id as any)}
                      className={`px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                        reportType === tab.id ? "bg-brand-primary text-white shadow-lg shadow-brand-primary/20" : "text-slate-500 hover:bg-slate-50"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </header>

              {["SalesRegister", "OutstandingDetailed"].includes(reportType) && (
                <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm mb-8 grid grid-cols-1 md:grid-cols-4 gap-4 items-end no-print">
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Start Date</label>
                    <input 
                      type="date"
                      value={reportFilters.startDate}
                      onChange={(e) => setReportFilters({ ...reportFilters, startDate: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-brand-primary outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">End Date</label>
                    <input 
                      type="date"
                      value={reportFilters.endDate}
                      onChange={(e) => setReportFilters({ ...reportFilters, endDate: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-brand-primary outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-2">Customer</label>
                    <select 
                      value={reportFilters.customerId}
                      onChange={(e) => setReportFilters({ ...reportFilters, customerId: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-brand-primary outline-none"
                    >
                      <option value="all">All Customers</option>
                      {customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </div>
                  <button 
                    onClick={() => setReportFilters({ startDate: "", endDate: "", customerId: "all" })}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-2 rounded-xl text-xs transition-all"
                  >
                    Reset Filters
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 mb-10">
                <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm lg:col-span-1">
                  <h3 className="text-xl font-bold mb-8 text-center text-slate-900">Payment Distribution</h3>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={paymentDistribution}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={80}
                          paddingAngle={5}
                          dataKey="value"
                        >
                          {paymentDistribution.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={['#F27D26', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'][index % 5]} />
                          ))}
                        </Pie>
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                          formatter={(val: any) => [`₹${val.toLocaleString()}`, 'Total Sales']}
                        />
                        <Legend verticalAlign="bottom" height={36}/>
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm lg:col-span-2">
                  <div className="flex items-center justify-between mb-8">
                    <h3 className="text-xl font-bold text-slate-900">Top Cities by Sales</h3>
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-brand-primary"></div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Revenue</span>
                    </div>
                  </div>
                  <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={salesByCategory} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                        <XAxis type="number" stroke="#94a3b8" fontSize={10} fontWeight="bold" axisLine={false} tickLine={false} tickFormatter={(val) => `₹${val}`} />
                        <YAxis dataKey="name" type="category" stroke="#94a3b8" fontSize={10} fontWeight="bold" axisLine={false} tickLine={false} width={100} />
                        <Tooltip 
                          contentStyle={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '16px', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                          formatter={(val: any) => [`₹${val.toLocaleString()}`, 'Revenue']}
                        />
                        <Bar dataKey="value" fill="#F27D26" radius={[0, 10, 10, 0]} barSize={30} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                  <div>
                    <h3 className="text-xl font-bold text-slate-900">
                      {reportType === "SalesRegister" && "Sales Register"}
                      {reportType === "OutstandingDetailed" && "Customer Outstanding Balances"}
                      {reportType === "SalesByCustomer" && "Customer Sales Report"}
                      {reportType === "Outstanding" && "Customer Outstanding Report"}
                      {reportType === "StockMovement" && "Stock Movement Log"}
                      {reportType === "Profitability" && "Profitability Analysis"}
                      {reportType === "TopSelling" && "Top Selling Items"}
                      {reportType === "TransportPerformance" && "Transport Performance Report"}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">Detailed breakdown of {reportType.toLowerCase()} metrics</p>
                  </div>
                  <div className="flex items-center gap-2 no-print">
                    <button 
                      onClick={() => window.print()}
                      className="flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all shadow-sm"
                    >
                      <Printer className="w-4 h-4" />
                      Print
                    </button>
                    <button 
                      onClick={() => {
                        const data = reportData?.[reportType.charAt(0).toLowerCase() + reportType.slice(1) as keyof ReportData];
                        downloadCSV(data || [], reportType);
                      }}
                      className="flex items-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      Export CSV
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        {reportType === "SalesRegister" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Challan</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Date</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Customer</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Amount</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Payment</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">LR Status</th>
                          </>
                        )}
                        {reportType === "OutstandingDetailed" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Customer</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Total Sales</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Received</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Balance</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">0-7 Days</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">7-30 Days</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">30+ Days</th>
                          </>
                        )}
                        {reportType === "SalesByCustomer" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Customer</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">City</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Orders</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Total Sales</th>
                          </>
                        )}
                        {reportType === "Outstanding" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Customer</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Phone</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Pending</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Amount</th>
                          </>
                        )}
                        {reportType === "StockMovement" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Date</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Item</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Batch</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Type</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Qty</th>
                          </>
                        )}
                        {reportType === "Profitability" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Challan</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Customer</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Revenue</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Profit</th>
                          </>
                        )}
                        {reportType === "TopSelling" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Item</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Brand</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Qty Sold</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Revenue</th>
                          </>
                        )}
                        {reportType === "TransportPerformance" && (
                          <>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Transport Provider</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Total Trips</th>
                            <th className="px-8 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Total Value</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {reportType === "SalesRegister" && reportData?.salesRegister.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 font-mono text-sm text-slate-500">{row.challan_no}</td>
                          <td className="px-8 py-4 text-xs text-slate-400">{format(new Date(row.date), 'dd MMM yyyy')}</td>
                          <td className="px-8 py-4 font-bold text-slate-900">{row.customer_name}</td>
                          <td className="px-8 py-4 text-right font-black text-brand-primary">₹{row.total_amount.toLocaleString()}</td>
                          <td className="px-8 py-4">
                            <span className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                              row.payment_status === 'Received' ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                            }`}>
                              {row.payment_status}
                            </span>
                          </td>
                          <td className="px-8 py-4">
                            <span className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                              row.lr_status === 'Received' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'
                            }`}>
                              {row.lr_status}
                            </span>
                          </td>
                        </tr>
                      ))}
                      {reportType === "OutstandingDetailed" && reportData?.outstandingDetailed.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4">
                            <div className="font-bold text-slate-900">{row.name}</div>
                            <div className="text-xs text-slate-500">{row.phone}</div>
                          </td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-slate-600">₹{row.total_sales.toLocaleString()}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-emerald-600">₹{row.total_received.toLocaleString()}</td>
                          <td className="px-8 py-4 text-right font-black text-rose-500">₹{row.pending_balance.toLocaleString()}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-slate-600">₹{row.aging_0_7.toLocaleString()}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-amber-600">₹{row.aging_7_30.toLocaleString()}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-rose-600">₹{row.aging_30_plus.toLocaleString()}</td>
                        </tr>
                      ))}
                      {reportType === "SalesByCustomer" && reportData?.salesByCustomer.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 font-bold text-slate-900">{row.name}</td>
                          <td className="px-8 py-4 text-sm text-slate-500">{row.city}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-slate-600">{row.challan_count}</td>
                          <td className="px-8 py-4 text-right font-black text-brand-primary">₹{row.total_sales.toLocaleString()}</td>
                        </tr>
                      ))}
                      {reportType === "Outstanding" && reportData?.outstandingByCustomer.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 font-bold text-slate-900">{row.name}</td>
                          <td className="px-8 py-4 text-sm text-slate-500">{row.phone}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-slate-600">{row.pending_count}</td>
                          <td className="px-8 py-4 text-right font-black text-rose-500">₹{row.total_outstanding.toLocaleString()}</td>
                        </tr>
                      ))}
                      {reportType === "StockMovement" && reportData?.stockMovement.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 text-xs text-slate-400">{format(new Date(row.date), 'dd MMM HH:mm')}</td>
                          <td className="px-8 py-4 font-bold text-slate-900">{row.item_name}</td>
                          <td className="px-8 py-4 text-xs font-mono text-slate-400">{row.batch_no || 'N/A'}</td>
                          <td className="px-8 py-4">
                            <span className={`px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                              row.qty > 0 ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
                            }`}>
                              {row.type}
                            </span>
                          </td>
                          <td className={`px-8 py-4 text-right font-bold ${row.qty > 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            {row.qty > 0 ? '+' : ''}{row.qty}
                          </td>
                        </tr>
                      ))}
                      {reportType === "Profitability" && reportData?.profitability.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 font-mono text-sm text-slate-500">{row.challan_no}</td>
                          <td className="px-8 py-4 font-bold text-slate-900">{row.customer_name}</td>
                          <td className="px-8 py-4 text-right font-bold text-slate-900">₹{row.total_revenue.toLocaleString()}</td>
                          <td className="px-8 py-4 text-right font-black text-emerald-600">₹{row.total_profit.toLocaleString()}</td>
                        </tr>
                      ))}
                      {reportType === "TopSelling" && reportData?.topSellingItems.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 font-bold text-slate-900">{row.name}</td>
                          <td className="px-8 py-4 text-sm text-slate-500">{row.brand}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-slate-600">{row.total_qty}</td>
                          <td className="px-8 py-4 text-right font-black text-brand-secondary">₹{row.total_revenue.toLocaleString()}</td>
                        </tr>
                      ))}
                      {reportType === "TransportPerformance" && reportData?.transportPerformance.map((row, i) => (
                        <tr key={i} className="hover:bg-slate-50/50 transition-all">
                          <td className="px-8 py-4 font-bold text-slate-900">{row.name}</td>
                          <td className="px-8 py-4 text-right font-mono text-sm text-slate-600">{row.total_trips}</td>
                          <td className="px-8 py-4 text-right font-black text-brand-secondary">₹{row.total_value.toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "settings" && (
            <motion.div key="settings" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <header className="mb-10">
                <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">System Settings</h2>
                <p className="text-slate-500 font-medium">Configure your application preferences</p>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm">
                  <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                    <User className="w-6 h-6 text-brand-primary" />
                    Profile Information
                  </h3>
                  <div className="space-y-6">
                    <div>
                      <label className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-2">Full Name</label>
                      <p className="text-lg font-bold text-slate-900">{user?.username}</p>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-2">Username</label>
                      <p className="text-lg font-bold text-slate-900">{user?.username}</p>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-2">Role</label>
                      <span className="px-3 py-1 bg-brand-primary/10 text-brand-primary rounded-lg text-xs font-black uppercase tracking-widest">
                        {user?.role}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-sm">
                  <h3 className="text-xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                    <ShieldCheck className="w-6 h-6 text-brand-primary" />
                    Update & Security
                  </h3>
                  <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">App Version</label>
                        <p className="text-lg font-black text-slate-900">{updateStatus?.app_version || '1.0.0'}</p>
                      </div>
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">Schema Version</label>
                        <p className="text-lg font-black text-slate-900">v{updateStatus?.schema_version || '0'}</p>
                      </div>
                    </div>

                    <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100">
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Data Health</label>
                        <button onClick={fetchHealth} className="text-[10px] font-bold text-brand-primary uppercase hover:underline">Refresh</button>
                      </div>
                      <div className="space-y-2">
                        {healthResults.map((res, idx) => (
                          <div key={idx} className="p-2 bg-white rounded-lg border border-slate-100">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="text-slate-600 font-bold">{res.name}</span>
                              <span className={`font-bold ${res.status === 'Healthy' ? 'text-emerald-500' : res.status === 'Warning' ? 'text-amber-500' : 'text-rose-500'}`}>
                                {res.status}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 leading-tight">{res.details}</p>
                          </div>
                        ))}
                        {healthResults.length === 0 && <p className="text-xs text-slate-400 italic">Run check to see results</p>}
                      </div>
                    </div>

                    <div className="space-y-3">
                      {can('backup') && (
                        <button 
                          onClick={handleManualBackup}
                          disabled={isUpdating}
                          className="w-full bg-brand-primary text-white font-bold py-3 rounded-xl shadow-lg shadow-brand-primary/20 hover:bg-brand-primary/90 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <Save className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                          Backup Database
                        </button>
                      )}
                      
                      {can('migration') && (
                        <button 
                          onClick={handleRunMigration}
                          disabled={isUpdating}
                          className="w-full bg-white border border-slate-200 text-slate-600 font-bold py-3 rounded-xl shadow-sm hover:bg-slate-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <RefreshCw className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                          Run Migration Check
                        </button>
                      )}

                      <button 
                        onClick={fetchHealth}
                        disabled={isUpdating}
                        className="w-full bg-white border border-slate-200 text-slate-600 font-bold py-3 rounded-xl shadow-sm hover:bg-slate-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <ShieldCheck className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                        Check Data Health
                      </button>

                      {can('migration') && (
                        <button 
                          onClick={handleMigrateStructure}
                          disabled={isUpdating}
                          className="w-full bg-white border border-slate-200 text-slate-600 font-bold py-3 rounded-xl shadow-sm hover:bg-slate-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <ArrowDownToLine className={`w-4 h-4 ${isUpdating ? 'animate-spin' : ''}`} />
                          Import Old Data Structure
                        </button>
                      )}
                    </div>

                    <div className="pt-6 border-t border-slate-100">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Recent Backups</h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                        {backupsList.map((b, idx) => (
                          <div key={idx} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100 group">
                            <div>
                              <p className="text-xs font-bold text-slate-900 truncate w-32">{b.name}</p>
                              <p className="text-[10px] text-slate-400">{format(new Date(b.date), 'MMM dd, HH:mm')}</p>
                            </div>
                            {can('restore') && (
                              <button 
                                onClick={() => handleRestore(b.name)}
                                disabled={isUpdating}
                                className="px-3 py-1 bg-white border border-slate-200 text-[10px] font-bold text-slate-600 rounded-lg hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-all opacity-0 group-hover:opacity-100 disabled:opacity-0"
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        ))}
                        {backupsList.length === 0 && <p className="text-xs text-slate-400 text-center py-4 italic">No backups found</p>}
                      </div>
                    </div>

                    <div className="pt-6 border-t border-slate-100">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4">Multi-PC Sync</h4>
                      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 mb-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Sync Status</span>
                          <span className="text-[10px] font-bold text-brand-primary uppercase">
                            Last Export: {syncStatus?.last_export_at ? format(new Date(syncStatus.last_export_at), 'MMM dd, HH:mm') : 'Never'}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2 bg-white rounded-lg border border-slate-100">
                            <p className="text-[10px] text-slate-400 uppercase font-bold">Total IDs</p>
                            <p className="text-sm font-black text-slate-900">{syncStatus?.total_ids || 0}</p>
                          </div>
                          <div className="p-2 bg-white rounded-lg border border-slate-100">
                            <p className="text-[10px] text-slate-400 uppercase font-bold">Total UTRs</p>
                            <p className="text-sm font-black text-slate-900">{syncStatus?.total_utrs || 0}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {can('backup') && (
                          <button 
                            onClick={handleExportSync}
                            disabled={isSyncing}
                            className="w-full bg-emerald-500 text-white font-bold py-3 rounded-xl shadow-lg shadow-emerald-500/20 hover:bg-emerald-600 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                          >
                            <Download className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                            Export Sync
                          </button>
                        )}
                        
                        {can('backup') && (
                          <div className="relative">
                            <input 
                              type="file" 
                              accept=".sync" 
                              onChange={handleImportSync}
                              className="absolute inset-0 opacity-0 cursor-pointer z-10"
                              disabled={isSyncing}
                            />
                            <button 
                              disabled={isSyncing}
                              className="w-full bg-white border border-slate-200 text-slate-600 font-bold py-3 rounded-xl shadow-sm hover:bg-slate-50 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                            >
                              <Upload className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                              Import Sync
                            </button>
                          </div>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-3 text-center italic">
                        Sync via Pen Drive: Export from one PC, Import on another.
                      </p>
                    </div>

                    <div className="pt-6 border-t border-slate-100">
                      <h4 className="font-bold mb-2 text-rose-500">Danger Zone</h4>
                      <p className="text-sm text-slate-500 mb-4">Logging out will end your current session.</p>
                      <button 
                        onClick={handleLogout}
                        className="w-full bg-rose-50 border border-rose-200 text-rose-600 font-bold py-3 rounded-xl shadow-sm hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-all flex items-center justify-center gap-2"
                      >
                        <LogOut className="w-4 h-4" />
                        Logout Session
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "users" && (
            <motion.div key="users" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">User Management</h2>
                  <p className="text-slate-500 font-medium">Manage system access and roles</p>
                </div>
                <button 
                  onClick={() => {
                    setEditingUser(null);
                    setUserForm({ username: "", password: "", role: "Staff" });
                    setShowUserModal(true);
                  }}
                  className="bg-brand-primary text-white font-bold px-6 py-3 rounded-xl shadow-lg shadow-brand-primary/20 hover:brightness-110 transition-all flex items-center gap-2"
                >
                  <Plus className="w-5 h-5" />
                  Add New User
                </button>
              </header>

              <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">User</th>
                      <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Role</th>
                      <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Created At</th>
                      <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usersList.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/50 transition-all">
                        <td className="p-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-brand-primary/10 flex items-center justify-center text-brand-primary font-bold">
                              {u.username[0].toUpperCase()}
                            </div>
                            <div>
                              <p className="text-sm font-bold text-slate-900">{u.username}</p>
                              <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">ID: {u.id}</p>
                            </div>
                          </div>
                        </td>
                        <td className="p-4">
                          <span className={`px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest ${
                            u.role === 'Admin' ? 'bg-rose-500/10 text-rose-500' :
                            u.role === 'Staff' ? 'bg-emerald-500/10 text-emerald-500' :
                            'bg-slate-500/10 text-slate-500'
                          }`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="p-4 text-xs text-slate-400">
                          {u.created_at ? format(new Date(u.created_at), 'MMM dd, yyyy HH:mm') : 'N/A'}
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button 
                              onClick={() => {
                                setEditingUser(u);
                                setUserForm({ username: u.username, password: "", role: u.role });
                                setShowUserModal(true);
                              }}
                              className="p-2 hover:bg-brand-primary/10 text-brand-primary rounded-lg transition-all"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button 
                              onClick={() => handleDeleteUser(u.id)}
                              className="p-2 hover:bg-rose-50 text-rose-500 rounded-lg transition-all"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {activeTab === "logs" && (
            <motion.div key="logs" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">Live Activity Feed</h2>
                  <p className="text-slate-500 font-medium">Real-time system monitoring and audit trail</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="relative flex-1 md:w-64">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input 
                      type="text" 
                      placeholder="Filter by user or action..." 
                      className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={globalSearch}
                      onChange={(e) => setGlobalSearch(e.target.value)}
                    />
                  </div>
                  <button onClick={fetchLogs} className="p-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 transition-all text-slate-600 shadow-sm">
                    <RefreshCw className={`w-5 h-5 ${isSyncing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </header>

              <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Timestamp</th>
                        <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">User</th>
                        <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Action</th>
                        <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Details</th>
                        <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activityLogs.filter(log => 
                        (log.username || '').toLowerCase().includes(globalSearch.toLowerCase()) ||
                        log.action.toLowerCase().includes(globalSearch.toLowerCase()) ||
                        log.details.toLowerCase().includes(globalSearch.toLowerCase())
                      ).map((log) => (
                        <tr key={log.id} className={`hover:bg-slate-50/50 transition-all ${log.is_risky ? 'bg-rose-50' : ''}`}>
                          <td className="p-4 text-xs font-mono text-slate-400">{format(new Date(log.timestamp), 'MMM dd, HH:mm:ss')}</td>
                          <td className="p-4">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-brand-primary/20 flex items-center justify-center text-[10px] font-bold text-brand-primary">
                                {(log.username || 'S')[0].toUpperCase()}
                              </div>
                              <span className="text-sm font-bold text-slate-900">{log.username || 'System'}</span>
                            </div>
                          </td>
                          <td className="p-4">
                            <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest ${
                              log.action.includes('CANCEL') ? 'bg-rose-500/20 text-rose-500' :
                              log.action.includes('CREATE') ? 'bg-emerald-500/20 text-emerald-500' :
                              'bg-brand-primary/20 text-brand-primary'
                            }`}>
                              {log.action}
                            </span>
                          </td>
                          <td className="p-4 text-sm text-neutral-300">{log.details}</td>
                          <td className="p-4">
                            {log.is_risky ? (
                              <div className="flex items-center gap-1 text-rose-500 font-bold text-[10px] uppercase tracking-widest">
                                <AlertTriangle className="w-3 h-3" /> High Risk
                              </div>
                            ) : (
                              <div className="text-emerald-500 font-bold text-[10px] uppercase tracking-widest">Normal</div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === "masterPayments" && (
            <motion.div key="masterPayments" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="flex-1 flex flex-col">
              <MasterPayments />
            </motion.div>
          )}

          {activeTab === "monitor" && (
            <motion.div key="monitor" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">Control Room</h2>
                  <p className="text-slate-500 font-medium">Live system usage and terminal monitoring</p>
                </div>
                <div className="flex items-center gap-4 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                  <div className="text-center px-4 border-r border-slate-100">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Active Terminals</p>
                    <p className="text-2xl font-black text-emerald-500">{monitorData.length}</p>
                  </div>
                  <div className="text-center px-4">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">System Status</p>
                    <div className="flex items-center gap-2 text-emerald-500 font-bold text-sm">
                      <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      OPERATIONAL
                    </div>
                  </div>
                </div>
              </header>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {monitorData.map((client) => (
                  <motion.div 
                    layout
                    key={client.socketId} 
                    className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all"
                  >
                    <div className="flex justify-between items-start mb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center border border-slate-100">
                          <Monitor className="w-6 h-6 text-slate-400" />
                        </div>
                        <div>
                          <h4 className="font-bold tracking-tight text-slate-900">{client.pcName}</h4>
                          <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">{client.pcId}</p>
                        </div>
                      </div>
                      <div className={`px-2 py-1 rounded-full text-[8px] font-black uppercase tracking-tighter ${
                        client.status === 'Active' ? 'bg-emerald-50 text-emerald-500' : 'bg-rose-50 text-rose-500'
                      }`}>
                        {client.status}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Logged User</span>
                        <span className="text-sm font-bold text-brand-primary">{client.username}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Current Activity</span>
                        <span className="text-sm font-medium text-slate-900 truncate max-w-[150px]">{client.currentActivity}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Last Seen</span>
                        <span className="text-xs font-mono text-slate-400">{format(new Date(client.lastAction), 'HH:mm:ss')}</span>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {activeTab === "reconciliation" && (
            <motion.div key="reconciliation" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">Payment Reconciliation</h2>
                  <p className="text-slate-500 font-medium">Compare agent claims with internal OCR data</p>
                </div>
                <div className="flex items-center gap-4">
                  <div className="relative group">
                    <input 
                      type="file" 
                      accept=".xlsx"
                      onChange={(e) => setReconcileFile(e.target.files?.[0] || null)}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    <div className="flex items-center gap-3 bg-white border-2 border-dashed border-slate-200 group-hover:border-brand-primary/50 px-6 py-3 rounded-2xl transition-all shadow-sm">
                      <Upload className="w-5 h-5 text-slate-400 group-hover:text-brand-primary transition-colors" />
                      <span className="text-sm font-bold text-slate-600 group-hover:text-brand-primary transition-colors">
                        {reconcileFile ? reconcileFile.name : "Upload Agent Excel (.xlsx)"}
                      </span>
                    </div>
                  </div>
                  <button 
                    onClick={handleReconcile}
                    disabled={!reconcileFile || reconcileLoading}
                    className={`flex items-center gap-2 bg-brand-primary text-white px-8 py-3 rounded-2xl font-bold shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all disabled:opacity-50 disabled:pointer-events-none ${reconcileLoading ? 'animate-pulse' : ''}`}
                  >
                    {reconcileLoading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <CheckCircle2 className="w-5 h-5" />}
                    Start Reconciliation
                  </button>
                </div>
              </header>

              {reconcileResult ? (
                <div className="space-y-8">
                  {/* Summary Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Agent Claimed UTRs</p>
                      <p className="text-4xl font-black text-slate-900">{reconcileResult.summary.agentUtrCount}</p>
                    </div>
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Internal System UTRs</p>
                      <p className="text-4xl font-black text-slate-900">{reconcileResult.summary.internalUtrCount}</p>
                    </div>
                    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm border-l-4 border-l-emerald-500">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Matched Payments</p>
                      <p className="text-4xl font-black text-emerald-500">{reconcileResult.summary.matchedCount}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Missing Proof (Agent has it, we don't) */}
                    <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                      <div className="p-6 border-b border-slate-100 bg-rose-50/50 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-rose-100 rounded-xl flex items-center justify-center text-rose-600">
                            <AlertCircle className="w-6 h-6" />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900">Missing Proof</h3>
                            <p className="text-xs text-slate-500">Claimed by agent but not in our system</p>
                          </div>
                        </div>
                        <span className="bg-rose-100 text-rose-600 px-3 py-1 rounded-full text-xs font-black">
                          {reconcileResult.missingProof.length}
                        </span>
                      </div>
                      <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                        {reconcileResult.missingProof.length > 0 ? (
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">UTR Number</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                              {reconcileResult.missingProof.map((utr: string) => (
                                <tr key={utr} className="hover:bg-slate-50 transition-all">
                                  <td className="p-4 text-sm font-mono text-slate-600">{utr}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <div className="p-12 text-center">
                            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4 opacity-20" />
                            <p className="text-slate-400 font-medium">No missing proofs found</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Hidden/Misreported (We have it, agent didn't declare) */}
                    <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                      <div className="p-6 border-b border-slate-100 bg-amber-50/50 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-amber-100 rounded-xl flex items-center justify-center text-amber-600">
                            <AlertTriangle className="w-6 h-6" />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-900">Hidden Payments</h3>
                            <p className="text-xs text-slate-500">In our system but not declared by agent</p>
                          </div>
                        </div>
                        <span className="bg-amber-100 text-amber-600 px-3 py-1 rounded-full text-xs font-black">
                          {reconcileResult.hiddenPayments.length}
                        </span>
                      </div>
                      <div className="max-h-[500px] overflow-y-auto custom-scrollbar">
                        {reconcileResult.hiddenPayments.length > 0 ? (
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-100">
                                <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">UTR Number</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-50">
                              {reconcileResult.hiddenPayments.map((utr: string) => (
                                <tr key={utr} className="hover:bg-slate-50 transition-all">
                                  <td className="p-4 text-sm font-mono text-slate-600">{utr}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        ) : (
                          <div className="p-12 text-center">
                            <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-4 opacity-20" />
                            <p className="text-slate-400 font-medium">All payments declared by agent</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white border-2 border-dashed border-slate-200 rounded-[40px] p-20 text-center">
                  <div className="w-24 h-24 bg-slate-50 rounded-[32px] flex items-center justify-center text-slate-300 mx-auto mb-8 shadow-inner">
                    <ArrowRightLeft className="w-12 h-12" />
                  </div>
                  <h3 className="text-2xl font-black text-slate-900 mb-4 tracking-tight">Ready for Reconciliation</h3>
                  <p className="text-slate-500 max-w-md mx-auto font-medium leading-relaxed">
                    Upload the agent's payment report (Excel) to compare with our internal OCR records. 
                    We'll identify missing proofs and undeclared payments automatically.
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === "accounting" && (
            <motion.div key="accounting" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <header className="mb-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Accounting Module</h2>
                  <p className="text-slate-500 font-medium">Tally-style double-entry bookkeeping</p>
                </div>
                <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
                  {["Dashboard", "Ledgers", "Vouchers", "Outstanding", "Accounts"].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setAccountingSubTab(tab as any)}
                      className={`px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest transition-all whitespace-nowrap ${
                        accountingSubTab === tab ? "bg-brand-primary text-white shadow-lg shadow-brand-primary/20" : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </header>

              {accountingSubTab === "Dashboard" && (
                <div className="space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Total Cash Balance</p>
                      <p className="text-3xl font-black tracking-tighter text-slate-900">
                        ₹{accountingDashboard.cashBalance.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Total Bank Balance</p>
                      <p className="text-3xl font-black tracking-tighter text-slate-900">
                        ₹{accountingDashboard.bankBalance.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Total Receivables</p>
                      <p className="text-3xl font-black tracking-tighter text-rose-600">
                        ₹{accountingDashboard.receivables.toLocaleString()}
                      </p>
                    </div>
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">Total Payables</p>
                      <p className="text-3xl font-black tracking-tighter text-emerald-600">
                        ₹{accountingDashboard.payables.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                      <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                        <History className="w-5 h-5 text-brand-primary" />
                        Recent Vouchers
                      </h3>
                      <div className="space-y-4">
                        {accountingDashboard.recentVouchers.map(v => (
                          <div key={v.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100">
                            <div>
                              <p className="text-xs font-bold text-slate-900">{v.voucher_no}</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-widest">{v.type} • {format(new Date(v.date), 'dd MMM yyyy')}</p>
                            </div>
                            <p className="text-sm font-black text-slate-900">₹{v.total_amount.toLocaleString()}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                      <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                        <Users className="w-5 h-5 text-brand-primary" />
                        Top Outstanding
                      </h3>
                      <div className="space-y-4">
                        {accountingDashboard.topOutstanding.map(o => (
                          <div key={o.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-xl border border-slate-100">
                            <div>
                              <p className="text-xs font-bold text-slate-900">{o.name}</p>
                              <p className="text-[10px] text-slate-500 uppercase tracking-widest">{o.city}</p>
                            </div>
                            <p className="text-sm font-black text-rose-600">₹{o.balance.toLocaleString()}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {accountingSubTab === "Ledgers" && (
                <div className="space-y-6">
                  <div className="flex flex-col md:flex-row gap-4">
                    <div className="flex-1 relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <select
                        className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-primary/20 outline-none appearance-none font-medium text-slate-900"
                        value={selectedAccount?.id || ""}
                        onChange={async (e) => {
                          const acc = accounts.find(a => a.id === parseInt(e.target.value));
                          setSelectedAccount(acc || null);
                          if (acc) {
                            const res = await fetch(`/api/reports/ledger/${acc.id}`);
                            if (res.ok) setLedgerEntries(await res.json());
                          }
                        }}
                      >
                        <option value="">Select Account Ledger...</option>
                        {accounts.map(a => (
                          <option key={a.id} value={a.id}>{a.name} ({a.type})</option>
                        ))}
                      </select>
                    </div>
                    <button 
                      onClick={() => window.print()}
                      className="px-6 py-3 bg-slate-900 text-white rounded-xl font-bold text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-slate-800 transition-all"
                    >
                      <Printer className="w-4 h-4" /> Print Ledger
                    </button>
                  </div>

                  {selectedAccount && (
                    <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                      <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
                        <div>
                          <h3 className="text-xl font-black text-slate-900">{selectedAccount.name}</h3>
                          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest">Account Ledger Statement</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Current Balance</p>
                          <p className={`text-2xl font-black ${selectedAccount.balance >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                            ₹{Math.abs(selectedAccount.balance).toLocaleString()} {selectedAccount.balance >= 0 ? 'Dr' : 'Cr'}
                          </p>
                        </div>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200">
                              <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Date</th>
                              <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Voucher</th>
                              <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Narration</th>
                              <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Debit (₹)</th>
                              <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Credit (₹)</th>
                              <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Balance (₹)</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            <tr className="bg-amber-50/30">
                              <td className="p-4 text-xs font-bold text-slate-400" colSpan={3}>Opening Balance</td>
                              <td className="p-4 text-right text-sm font-bold">{selectedAccount.opening_balance > 0 ? selectedAccount.opening_balance.toLocaleString() : '-'}</td>
                              <td className="p-4 text-right text-sm font-bold">{selectedAccount.opening_balance < 0 ? Math.abs(selectedAccount.opening_balance).toLocaleString() : '-'}</td>
                              <td className="p-4 text-right text-sm font-bold">{Math.abs(selectedAccount.opening_balance).toLocaleString()}</td>
                            </tr>
                            {ledgerEntries.map((entry, idx) => {
                              // Calculate running balance
                              let runningBalance = selectedAccount.opening_balance;
                              for (let i = 0; i <= idx; i++) {
                                runningBalance += (ledgerEntries[i].debit - ledgerEntries[i].credit);
                              }
                              return (
                                <tr key={entry.id} className="hover:bg-slate-50 transition-all">
                                  <td className="p-4 text-xs text-slate-600">{format(new Date(entry.date), 'dd-MM-yyyy')}</td>
                                  <td className="p-4">
                                    <p className="text-xs font-bold text-slate-900">{entry.voucher_no}</p>
                                    <p className="text-[8px] text-slate-400 uppercase font-black">{entry.voucher_type}</p>
                                  </td>
                                  <td className="p-4 text-xs text-slate-500 italic max-w-xs truncate">{entry.narration || '-'}</td>
                                  <td className="p-4 text-right text-sm font-bold text-slate-900">{entry.debit > 0 ? entry.debit.toLocaleString() : '-'}</td>
                                  <td className="p-4 text-right text-sm font-bold text-slate-900">{entry.credit > 0 ? entry.credit.toLocaleString() : '-'}</td>
                                  <td className="p-4 text-right text-sm font-black text-slate-900">
                                    {Math.abs(runningBalance).toLocaleString()} {runningBalance >= 0 ? 'Dr' : 'Cr'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {accountingSubTab === "Vouchers" && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <div className="relative w-72">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search Vouchers..."
                        className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-primary/20 outline-none font-medium text-slate-900"
                        value={historySearchQuery}
                        onChange={(e) => setHistorySearchQuery(e.target.value)}
                      />
                    </div>
                    <div className="flex gap-3">
                      <button 
                        onClick={() => {
                          setNewVoucher({
                            type: 'Receipt',
                            date: new Date().toISOString().split('T')[0],
                            reference_no: "",
                            narration: "",
                            total_amount: 0,
                            entries: [{ account_id: 0, debit: 0, credit: 0 }, { account_id: 0, debit: 0, credit: 0 }]
                          });
                          setShowVoucherModal(true);
                        }}
                        className="px-6 py-3 bg-brand-primary text-white rounded-xl font-bold text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-brand-primary/90 transition-all shadow-lg shadow-brand-primary/20"
                      >
                        <Plus className="w-4 h-4" /> New Voucher
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200">
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Voucher No</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Date</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Type</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Narration</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Amount (₹)</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Created By</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {vouchers.filter(v => 
                            v.voucher_no.toLowerCase().includes(historySearchQuery.toLowerCase()) ||
                            v.narration?.toLowerCase().includes(historySearchQuery.toLowerCase())
                          ).map(v => (
                            <tr key={v.id} className="hover:bg-slate-50 transition-all">
                              <td className="p-4 text-sm font-bold text-slate-900">{v.voucher_no}</td>
                              <td className="p-4 text-xs text-slate-600">{format(new Date(v.date), 'dd-MM-yyyy')}</td>
                              <td className="p-4">
                                <span className={`px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-widest ${
                                  v.type === 'Sale' ? 'bg-emerald-100 text-emerald-700' :
                                  v.type === 'Receipt' ? 'bg-indigo-100 text-indigo-700' :
                                  v.type === 'Payment' ? 'bg-rose-100 text-rose-700' :
                                  'bg-slate-100 text-slate-700'
                                }`}>
                                  {v.type}
                                </span>
                              </td>
                              <td className="p-4 text-xs text-slate-500 italic max-w-xs truncate">{v.narration || '-'}</td>
                              <td className="p-4 text-right text-sm font-black text-slate-900">₹{v.total_amount.toLocaleString()}</td>
                              <td className="p-4 text-xs text-slate-600 font-medium">{v.creator_name}</td>
                              <td className="p-4">
                                <div className="flex items-center gap-2">
                                  {v.status !== 'Cancelled' && can('cancel') && (
                                    <button 
                                      onClick={() => handleCancelVoucher(v.id)}
                                      className="p-2 text-slate-400 hover:text-rose-500 transition-colors"
                                      title="Cancel Voucher"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </button>
                                  )}
                                  {v.status === 'Cancelled' && (
                                    <span className="text-[10px] font-bold text-rose-500 uppercase tracking-widest">Cancelled</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {accountingSubTab === "Accounts" && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <div className="relative w-72">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        placeholder="Search Accounts..."
                        className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-primary/20 outline-none font-medium text-slate-900"
                        value={globalSearch}
                        onChange={(e) => setGlobalSearch(e.target.value)}
                      />
                    </div>
                    <button 
                      onClick={() => setShowModal("account")}
                      className="px-6 py-3 bg-brand-primary text-white rounded-xl font-bold text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-brand-primary/90 transition-all shadow-lg shadow-brand-primary/20"
                    >
                      <Plus className="w-4 h-4" /> New Account
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {accounts.filter(a => a.name.toLowerCase().includes(globalSearch.toLowerCase())).map(a => (
                      <div key={a.id} className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm hover:shadow-md transition-all group">
                        <div className="flex justify-between items-start mb-6">
                          <div className="flex items-center gap-3">
                            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center border ${
                              a.type === 'Cash' ? 'bg-emerald-50 border-emerald-100 text-emerald-500' :
                              a.type === 'Bank' ? 'bg-indigo-50 border-indigo-100 text-indigo-500' :
                              a.type === 'Customer' ? 'bg-brand-primary/10 border-brand-primary/20 text-brand-primary' :
                              'bg-slate-50 border-slate-100 text-slate-500'
                            }`}>
                              {a.type === 'Cash' ? <DollarSign className="w-6 h-6" /> :
                               a.type === 'Bank' ? <CreditCard className="w-6 h-6" /> :
                               a.type === 'Customer' ? <Users className="w-6 h-6" /> :
                               <BookOpen className="w-6 h-6" />}
                            </div>
                            <div>
                              <h4 className="font-bold tracking-tight text-slate-900">{a.name}</h4>
                              <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{a.type}</p>
                            </div>
                          </div>
                          <div className={`px-2 py-1 rounded-full text-[8px] font-black uppercase tracking-tighter ${
                            a.status === 'Active' ? 'bg-emerald-50 text-emerald-500' : 'bg-rose-50 text-rose-500'
                          }`}>
                            {a.status}
                          </div>
                        </div>
                        <div className="flex justify-between items-end">
                          <div>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-1">Current Balance</p>
                            <p className={`text-xl font-black ${a.balance >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                              ₹{Math.abs(a.balance).toLocaleString()} {a.balance >= 0 ? 'Dr' : 'Cr'}
                            </p>
                          </div>
                          <button 
                            onClick={() => {
                              setSelectedAccount(a);
                              setAccountingSubTab("Ledgers");
                              // Trigger fetch ledger
                              fetch(`/api/reports/ledger/${a.id}`).then(r => r.json()).then(setLedgerEntries);
                            }}
                            className="p-2 text-slate-400 hover:text-brand-primary transition-colors"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {accountingSubTab === "Outstanding" && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-slate-800 flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 text-rose-500" />
                      Customer Outstanding Aging
                    </h3>
                    <div className="flex gap-3">
                      <button className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-all">
                        Export PDF
                      </button>
                      <button className="px-4 py-2 bg-white border border-slate-200 rounded-xl text-[10px] font-bold uppercase tracking-widest text-slate-600 hover:bg-slate-50 transition-all">
                        WhatsApp All
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200">
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Customer Name</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">City</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Total Outstanding (₹)</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500 text-right">Last Payment</th>
                            <th className="p-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {outstandingReport.map(o => (
                            <tr key={o.id} className="hover:bg-slate-50 transition-all">
                              <td className="p-4">
                                <p className="text-sm font-bold text-slate-900">{o.name}</p>
                                <p className="text-[10px] text-slate-400 font-medium">{o.phone}</p>
                              </td>
                              <td className="p-4 text-xs text-slate-600">{o.city}</td>
                              <td className="p-4 text-right text-sm font-black text-rose-600">₹{o.balance.toLocaleString()}</td>
                              <td className="p-4 text-right text-xs text-slate-500">{o.last_payment_date ? format(new Date(o.last_payment_date), 'dd MMM yyyy') : 'No Payment'}</td>
                              <td className="p-4">
                                <div className="flex items-center gap-2">
                                  <button 
                                    onClick={() => {
                                      const msg = `Dear ${o.name}, your outstanding balance is ₹${o.balance.toLocaleString()}. Please settle at the earliest.`;
                                      window.open(`https://wa.me/${o.phone}?text=${encodeURIComponent(msg)}`, '_blank');
                                    }}
                                    className="p-2 text-emerald-500 hover:bg-emerald-50 rounded-lg transition-all"
                                  >
                                    <MessageSquare className="w-4 h-4" />
                                  </button>
                                  <button 
                                    onClick={() => {
                                      setSelectedAccount(accounts.find(a => a.linked_id === o.id && a.type === 'Customer') || null);
                                      setAccountingSubTab("Ledgers");
                                    }}
                                    className="p-2 text-slate-400 hover:text-brand-primary transition-all"
                                  >
                                    <ChevronRight className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* Other tabs would go here, similar to previous version but with RBAC checks */}
          {/* For brevity, I'll focus on the Item Master and Settings for now */}
          
          {activeTab === "purchases" && (
            <motion.div key="purchases" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h2 className="text-4xl font-extrabold tracking-tight mb-2 text-slate-900">Purchase Invoices</h2>
                  <p className="text-slate-500 font-medium">Upload supplier PDFs to automate purchase entries</p>
                </div>
                {!extractedPurchase && (
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-3 bg-brand-primary text-white font-bold py-4 px-8 rounded-2xl shadow-lg shadow-brand-primary/20 hover:brightness-110 transition-all cursor-pointer">
                      <Upload className="w-5 h-5" />
                      Upload Supplier PDF
                      <input type="file" accept="application/pdf" className="hidden" onChange={handlePurchaseUpload} />
                    </label>
                    <label className="flex items-center gap-3 bg-indigo-600 text-white font-bold py-4 px-8 rounded-2xl shadow-lg shadow-indigo-600/20 hover:brightness-110 transition-all cursor-pointer">
                      {tallyLoading ? <RefreshCw className="w-5 h-5 animate-spin" /> : <FileCode className="w-5 h-5" />}
                      PDF to Tally XML
                      <input type="file" accept="application/pdf" className="hidden" onChange={handleTallyConvert} />
                    </label>
                  </div>
                )}
              </header>

              {tallyResult && (
                <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="mb-8 bg-indigo-50 border border-indigo-100 rounded-3xl p-6 flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-600/20">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div>
                      <h4 className="text-lg font-bold text-indigo-900">Tally XML Ready</h4>
                      <p className="text-sm text-indigo-600 font-medium">Voucher No: <span className="font-black">{tallyResult.voucher_no}</span></p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => downloadTallyXml(tallyResult.masters_xml, 'masters.xml')}
                      className="flex items-center gap-2 bg-white text-indigo-600 border border-indigo-200 px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest hover:bg-indigo-50 transition-all"
                    >
                      <Download className="w-4 h-4" />
                      Masters.xml
                    </button>
                    <button 
                      onClick={() => downloadTallyXml(tallyResult.voucher_xml, 'voucher.xml')}
                      className="flex items-center gap-2 bg-indigo-600 text-white px-6 py-3 rounded-xl text-xs font-bold uppercase tracking-widest shadow-lg shadow-indigo-600/20 hover:brightness-110 transition-all"
                    >
                      <Download className="w-4 h-4" />
                      Voucher.xml
                    </button>
                    <button onClick={() => setTallyResult(null)} className="p-3 text-indigo-400 hover:text-indigo-600 transition-all">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </motion.div>
              )}

              {isUploadingPurchase && (
                <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center shadow-sm">
                  <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="inline-block mb-6">
                    <RefreshCw className="w-12 h-12 text-brand-primary" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-slate-900 mb-2">Analyzing Invoice...</h3>
                  <p className="text-slate-500">Gemini is extracting supplier and item details from your PDF.</p>
                </div>
              )}

              {extractedPurchase && (
                <div className="space-y-8">
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
                    <div className="flex items-center justify-between mb-8 border-b border-slate-100 pb-6">
                      <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                        <CheckCircle2 className="w-6 h-6 text-emerald-500" />
                        Extracted Invoice Details
                      </h3>
                      <div className="flex items-center gap-3">
                        <button onClick={() => setExtractedPurchase(null)} className="px-6 py-3 rounded-xl text-sm font-bold text-slate-500 hover:bg-slate-50 transition-all">Cancel</button>
                        <button onClick={confirmPurchase} className="px-8 py-3 rounded-xl text-sm font-bold bg-emerald-500 text-white shadow-lg shadow-emerald-500/20 hover:brightness-110 transition-all">Confirm & Save Purchase</button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8">
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Supplier</p>
                        <p className="text-lg font-black text-slate-900">{extractedPurchase.supplier_name}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Invoice No</p>
                        <p className="text-lg font-black text-slate-900">{extractedPurchase.invoice_no}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Date</p>
                        <p className="text-lg font-black text-slate-900">{extractedPurchase.date}</p>
                      </div>
                      <div className="space-y-1">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Amount</p>
                        <p className="text-lg font-black text-emerald-600">₹{extractedPurchase.total_amount.toLocaleString()}</p>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-slate-100">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50">
                          <tr>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Item Name</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">HSN</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Qty</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Rate</th>
                            <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {extractedPurchase.items.map((item: any, idx: number) => (
                            <tr key={idx} className="hover:bg-slate-50/50 transition-colors">
                              <td className="px-6 py-4 font-bold text-slate-900">{item.name}</td>
                              <td className="px-6 py-4 text-sm font-mono text-slate-500">{item.hsn || 'N/A'}</td>
                              <td className="px-6 py-4 text-right font-bold text-slate-700">{item.qty}</td>
                              <td className="px-6 py-4 text-right text-slate-500">₹{item.rate.toLocaleString()}</td>
                              <td className="px-6 py-4 text-right font-black text-slate-900">₹{item.amount.toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {!extractedPurchase && !isUploadingPurchase && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                  <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-brand-primary/10 rounded-2xl flex items-center justify-center text-brand-primary mb-6">
                      <FileText className="w-8 h-8" />
                    </div>
                    <h4 className="text-lg font-bold text-slate-900 mb-2">Automatic OCR</h4>
                    <p className="text-sm text-slate-500">Upload any supplier PDF and we'll extract all details automatically using AI.</p>
                  </div>
                  <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-emerald-500/10 rounded-2xl flex items-center justify-center text-emerald-500 mb-6">
                      <Package className="w-8 h-8" />
                    </div>
                    <h4 className="text-lg font-bold text-slate-900 mb-2">Auto-Master Creation</h4>
                    <p className="text-sm text-slate-500">New items found in invoices are automatically added to your stock master.</p>
                  </div>
                  <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm flex flex-col items-center text-center">
                    <div className="w-16 h-16 bg-indigo-500/10 rounded-2xl flex items-center justify-center text-indigo-500 mb-6">
                      <BookOpen className="w-8 h-8" />
                    </div>
                    <h4 className="text-lg font-bold text-slate-900 mb-2">Accounting Sync</h4>
                    <p className="text-sm text-slate-500">Purchases are automatically posted to your ledgers and stock is updated instantly.</p>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {activeTab === "items" && (
            <motion.div key="items" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <header className="mb-10 flex items-center justify-between">
                <div>
                  <h2 className="text-4xl font-black tracking-tight text-slate-900 mb-2">Item Master</h2>
                  <p className="text-slate-500 font-medium">Manage products and inventory</p>
                </div>
                {can('create_master') && (
                  <button onClick={() => setShowModal("item")} className="flex items-center gap-2 bg-brand-primary text-white px-6 py-3 rounded-2xl font-bold shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all">
                    <Plus className="w-5 h-5" />
                    New Item
                  </button>
                )}
              </header>
              <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
                <div className="p-6 border-b border-slate-100 bg-slate-50/50">
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <div className="flex-1 relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <input 
                          type="text" 
                          placeholder="Search by name or item code..." 
                          className="w-full bg-white border border-slate-200 rounded-2xl pl-12 pr-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemSearchQuery}
                          onChange={(e) => setItemSearchQuery(e.target.value)}
                        />
                      </div>
                      <label className={`p-3 bg-brand-secondary/10 text-brand-secondary rounded-xl hover:bg-brand-secondary/20 transition-all cursor-pointer flex items-center gap-2 border border-brand-secondary/20 ${itemOcrLoading ? 'opacity-50 pointer-events-none' : ''}`}>
                        {itemOcrLoading ? (
                          <RefreshCw className="w-5 h-5 animate-spin" />
                        ) : (
                          <ImageIcon className="w-5 h-5" />
                        )}
                        <span className="text-xs font-bold uppercase tracking-widest">Scan Item Codes</span>
                        <input 
                          type="file" 
                          accept="image/*" 
                          className="hidden" 
                          onChange={(e) => e.target.files?.[0] && handleItemOCR(e.target.files[0])}
                          disabled={itemOcrLoading}
                        />
                      </label>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-7 gap-4">
                      <div className="relative">
                        <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="text" 
                          placeholder="Filter by Brand" 
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemBrandFilter}
                          onChange={(e) => setItemBrandFilter(e.target.value)}
                        />
                      </div>
                      <div className="relative">
                        <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="text" 
                          placeholder="Filter by Category" 
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemCategoryFilter}
                          onChange={(e) => setItemCategoryFilter(e.target.value)}
                        />
                      </div>
                      <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="number" 
                          placeholder="Min Price" 
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemMinPrice}
                          onChange={(e) => setItemMinPrice(e.target.value)}
                        />
                      </div>
                      <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="number" 
                          placeholder="Max Price" 
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemMaxPrice}
                          onChange={(e) => setItemMaxPrice(e.target.value)}
                        />
                      </div>
                      <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="number" 
                          placeholder="Min Cost Price" 
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemMinCostPrice}
                          onChange={(e) => setItemMinCostPrice(e.target.value)}
                        />
                      </div>
                      <div className="relative">
                        <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input 
                          type="number" 
                          placeholder="Max Cost Price" 
                          className="w-full bg-white border border-slate-200 rounded-xl pl-10 pr-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                          value={itemMaxCostPrice}
                          onChange={(e) => setItemMaxCostPrice(e.target.value)}
                        />
                      </div>
                      <button 
                        onClick={() => {
                          setItemSearchQuery("");
                          setItemBrandFilter("");
                          setItemCategoryFilter("");
                          setItemMinPrice("");
                          setItemMaxPrice("");
                          setItemMinCostPrice("");
                          setItemMaxCostPrice("");
                        }}
                        className="px-4 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl text-xs font-bold uppercase tracking-widest text-slate-600 transition-all"
                      >
                        Clear Filters
                      </button>
                    </div>
                  </div>
                </div>
                
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200">
                        <th className="px-6 py-4 w-10">
                          <input 
                            type="checkbox" 
                            className="w-4 h-4 accent-brand-primary rounded border-slate-300"
                            checked={selectedItemIds.length === items.length && items.length > 0}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedItemIds(items.map(i => i.id));
                              } else {
                                setSelectedItemIds([]);
                              }
                            }}
                          />
                        </th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Code</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Name</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Brand</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Category</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest">UOM</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Stock</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Price</th>
                        <th className="px-6 py-4 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {items.filter(i => {
                        const matchesSearch = i.name.toLowerCase().includes(itemSearchQuery.toLowerCase()) || 
                                            i.item_code?.toLowerCase().includes(itemSearchQuery.toLowerCase());
                        const matchesBrand = i.brand.toLowerCase().includes(itemBrandFilter.toLowerCase());
                        const matchesCategory = (i.category || "").toLowerCase().includes(itemCategoryFilter.toLowerCase());
                        const matchesMinPrice = itemMinPrice === "" || i.selling_price >= parseFloat(itemMinPrice);
                        const matchesMaxPrice = itemMaxPrice === "" || i.selling_price <= parseFloat(itemMaxPrice);
                        const matchesMinCost = itemMinCostPrice === "" || i.cost_price >= parseFloat(itemMinCostPrice);
                        const matchesMaxCost = itemMaxCostPrice === "" || i.cost_price <= parseFloat(itemMaxCostPrice);
                        return matchesSearch && matchesBrand && matchesCategory && matchesMinPrice && matchesMaxPrice && matchesMinCost && matchesMaxCost;
                      }).map((item) => (
                        <tr key={item.id} className={`hover:bg-slate-50/50 transition-colors ${selectedItemIds.includes(item.id) ? 'bg-brand-primary/5' : ''}`}>
                          <td className="px-6 py-4">
                            <input 
                              type="checkbox" 
                              className="w-4 h-4 accent-brand-primary rounded border-slate-300"
                              checked={selectedItemIds.includes(item.id)}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedItemIds(prev => [...prev, item.id]);
                                } else {
                                  setSelectedItemIds(prev => prev.filter(id => id !== item.id));
                                }
                              }}
                            />
                          </td>
                          <td className="px-6 py-4 text-sm font-mono text-slate-500">{item.item_code || 'N/A'}</td>
                          <td className="px-6 py-4 font-bold text-slate-900">{item.name}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{item.brand}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{item.category || 'N/A'}</td>
                          <td className="px-6 py-4 text-sm text-slate-500">{item.uom || 'PCS'}</td>
                          <td className="px-6 py-4 text-right">
                            <span className={`font-bold ${item.stock < 10 ? 'text-rose-500' : 'text-emerald-600'}`}>{item.stock} {item.uom || 'PCS'}</span>
                          </td>
                          <td className="px-6 py-4 text-right font-bold text-brand-primary">₹{item.selling_price}</td>
                          <td className="px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button onClick={() => { setSelectedItem(item); setShowModal("receiveStock"); }} className="p-2 hover:bg-emerald-50 text-emerald-600 hover:text-white rounded-lg transition-all" title="Receive Stock">
                                <Plus className="w-4 h-4" />
                              </button>
                              {can('edit_master') && (
                                <button className="p-2 hover:bg-indigo-500 text-indigo-500 hover:text-white rounded-lg transition-all">
                                  <Edit3 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* ... Other tabs would go here ... */}
          <AnimatePresence>
            {selectedItemIds.length > 0 && (
              <motion.div 
                initial={{ y: 100, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: 100, opacity: 0 }}
                className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-white border border-slate-200 rounded-2xl shadow-2xl p-4 flex items-center gap-6 z-50 backdrop-blur-xl"
              >
                <div className="flex items-center gap-3 border-r border-slate-100 pr-6">
                  <div className="bg-brand-primary text-white w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm">
                    {selectedItemIds.length}
                  </div>
                  <p className="text-sm font-bold text-slate-400 uppercase tracking-widest">Items Selected</p>
                </div>
                
                <div className="flex items-center gap-3">
                  <button 
                    onClick={() => setShowModal("bulkStockUpdate")}
                    className="flex items-center gap-2 px-4 py-2 hover:bg-slate-50 rounded-xl transition-all text-sm font-bold text-emerald-600"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Update Stock
                  </button>
                  
                  {can('delete_master') && (
                    <button 
                      onClick={handleBulkDeleteItems}
                      className="flex items-center gap-2 px-4 py-2 hover:bg-rose-50 rounded-xl transition-all text-sm font-bold text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete Selected
                    </button>
                  )}
                  
                  <button 
                    onClick={() => setSelectedItemIds([])}
                    className="p-2 hover:bg-slate-50 rounded-xl transition-all text-slate-400"
                  >
                    <XCircle className="w-5 h-5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </AnimatePresence>

        {/* User Management Modal */}
        <AnimatePresence>
          {showUserModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
              <motion.div 
                initial={{ opacity: 0 }} 
                animate={{ opacity: 1 }} 
                exit={{ opacity: 0 }}
                onClick={() => setShowUserModal(false)}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
              />
              <motion.div 
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
              >
                <div className="p-8 border-b border-slate-100">
                  <h3 className="text-2xl font-black tracking-tight text-slate-900">
                    {editingUser ? "Edit User" : "Add New User"}
                  </h3>
                  <p className="text-slate-500 font-medium">Define access credentials and role</p>
                </div>
                
                <form onSubmit={handleUserSubmit} className="p-8 space-y-6">
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-2">Username</label>
                    <input 
                      type="text" 
                      required
                      value={userForm.username}
                      onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-2">
                      {editingUser ? "New Password (leave blank to keep current)" : "Password"}
                    </label>
                    <input 
                      type="password" 
                      required={!editingUser}
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-bold text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-400 uppercase tracking-widest block mb-2">Role</label>
                    <select 
                      value={userForm.role}
                      onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-bold text-slate-900"
                    >
                      <option value="Admin">Admin (Full Access)</option>
                      <option value="Staff">Staff (Create/Edit)</option>
                      <option value="Viewer">Viewer (Read Only)</option>
                    </select>
                  </div>
                  
                  <div className="flex gap-3 pt-4">
                    <button 
                      type="button"
                      onClick={() => setShowUserModal(false)}
                      className="flex-1 px-6 py-4 bg-slate-100 text-slate-600 font-bold rounded-2xl hover:bg-slate-200 transition-all"
                    >
                      Cancel
                    </button>
                    <button 
                      type="submit"
                      className="flex-1 px-6 py-4 bg-brand-primary text-white font-bold rounded-2xl shadow-lg shadow-brand-primary/20 hover:brightness-110 transition-all"
                    >
                      {editingUser ? "Update User" : "Create User"}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </main>

      {/* Modals */}
      <AnimatePresence>
        {showModal === "account" && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl relative">
              <button onClick={() => setShowModal(null)} className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 transition-all"><XCircle className="w-6 h-6" /></button>
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                <BookOpen className="w-6 h-6 text-brand-primary" />
                New Account
              </h3>
              <form onSubmit={handleCreateAccount} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Account Name</label>
                  <input 
                    required 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={accountForm.name}
                    onChange={(e) => setAccountForm(prev => ({ ...prev, name: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Account Type</label>
                  <select 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium appearance-none"
                    value={accountForm.type}
                    onChange={(e) => setAccountForm(prev => ({ ...prev, type: e.target.value }))}
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank">Bank</option>
                    <option value="Customer">Customer</option>
                    <option value="Supplier">Supplier</option>
                    <option value="Expense">Expense</option>
                    <option value="Income">Income</option>
                    <option value="Equity">Equity</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Opening Balance (₹)</label>
                  <input 
                    type="number" 
                    placeholder="Use negative for Credit balance"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={accountForm.opening_balance}
                    onChange={(e) => setAccountForm(prev => ({ ...prev, opening_balance: e.target.value }))}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Notes</label>
                  <textarea 
                    rows={2}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium resize-none"
                    value={accountForm.notes}
                    onChange={(e) => setAccountForm(prev => ({ ...prev, notes: e.target.value }))}
                  />
                </div>
                <button type="submit" className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all">Create Account</button>
              </form>
            </motion.div>
          </div>
        )}

        {showVoucherModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-4xl bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl relative overflow-y-auto max-h-[90vh]">
              <button onClick={() => setShowVoucherModal(false)} className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 transition-all"><XCircle className="w-6 h-6" /></button>
              <h3 className="text-2xl font-bold mb-8 flex items-center gap-2 text-slate-900">
                <FileCode className="w-6 h-6 text-brand-primary" />
                New Accounting Voucher
              </h3>
              
              <form onSubmit={handleCreateVoucher} className="space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Voucher Type</label>
                    <select 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-bold appearance-none"
                      value={newVoucher.type}
                      onChange={(e) => setNewVoucher(prev => ({ ...prev, type: e.target.value as any }))}
                    >
                      <option value="Receipt">Receipt (Cash In)</option>
                      <option value="Payment">Payment (Cash Out)</option>
                      <option value="Journal">Journal (Adjustment)</option>
                      <option value="Transfer">Transfer (Bank/Cash)</option>
                      <option value="Purchase">Purchase</option>
                      <option value="Expense">Expense</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Voucher Date</label>
                    <input 
                      type="date" 
                      required 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={newVoucher.date}
                      onChange={(e) => setNewVoucher(prev => ({ ...prev, date: e.target.value }))}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Reference No</label>
                    <input 
                      placeholder="e.g. Bill #123"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={newVoucher.reference_no}
                      onChange={(e) => setNewVoucher(prev => ({ ...prev, reference_no: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest">Transaction Entries</h4>
                    <button 
                      type="button"
                      onClick={() => setNewVoucher(prev => ({ ...prev, entries: [...prev.entries, { account_id: 0, debit: 0, credit: 0 }] }))}
                      className="text-xs font-bold text-brand-primary hover:text-brand-primary/80 flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" /> Add Row
                    </button>
                  </div>
                  
                  <div className="space-y-3">
                    {newVoucher.entries.map((entry, idx) => (
                      <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end bg-slate-50 p-4 rounded-2xl border border-slate-100">
                        <div className="md:col-span-6 space-y-2">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Account</label>
                          <select 
                            required
                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-bold"
                            value={entry.account_id}
                            onChange={(e) => {
                              const newEntries = [...newVoucher.entries];
                              newEntries[idx].account_id = parseInt(e.target.value);
                              setNewVoucher(prev => ({ ...prev, entries: newEntries }));
                            }}
                          >
                            <option value="0">Select Account...</option>
                            {accounts.map(a => (
                              <option key={a.id} value={a.id}>{a.name} ({a.type})</option>
                            ))}
                          </select>
                        </div>
                        <div className="md:col-span-2 space-y-2">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Debit (₹)</label>
                          <input 
                            type="number" 
                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-black text-slate-900"
                            value={entry.debit}
                            onChange={(e) => {
                              const newEntries = [...newVoucher.entries];
                              newEntries[idx].debit = parseFloat(e.target.value) || 0;
                              if (newEntries[idx].debit > 0) newEntries[idx].credit = 0;
                              setNewVoucher(prev => ({ ...prev, entries: newEntries }));
                            }}
                          />
                        </div>
                        <div className="md:col-span-2 space-y-2">
                          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Credit (₹)</label>
                          <input 
                            type="number" 
                            className="w-full bg-white border border-slate-200 rounded-xl px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-black text-slate-900"
                            value={entry.credit}
                            onChange={(e) => {
                              const newEntries = [...newVoucher.entries];
                              newEntries[idx].credit = parseFloat(e.target.value) || 0;
                              if (newEntries[idx].credit > 0) newEntries[idx].debit = 0;
                              setNewVoucher(prev => ({ ...prev, entries: newEntries }));
                            }}
                          />
                        </div>
                        <div className="md:col-span-2 flex justify-end">
                          <button 
                            type="button"
                            onClick={() => {
                              const newEntries = newVoucher.entries.filter((_, i) => i !== idx);
                              setNewVoucher(prev => ({ ...prev, entries: newEntries }));
                            }}
                            className="p-2 text-rose-500 hover:bg-rose-50 rounded-xl transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Narration / Description</label>
                    <textarea 
                      rows={3}
                      placeholder="Enter details of the transaction..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium resize-none"
                      value={newVoucher.narration}
                      onChange={(e) => setNewVoucher(prev => ({ ...prev, narration: e.target.value }))}
                    />
                  </div>
                  <div className="bg-slate-900 text-white p-6 rounded-3xl space-y-4 shadow-xl">
                    <div className="flex justify-between items-center border-b border-white/10 pb-4">
                      <span className="text-xs font-bold uppercase tracking-widest text-white/50">Total Debit</span>
                      <span className="text-xl font-black">₹{newVoucher.entries.reduce((sum, e) => sum + Number(e.debit), 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center border-b border-white/10 pb-4">
                      <span className="text-xs font-bold uppercase tracking-widest text-white/50">Total Credit</span>
                      <span className="text-xl font-black">₹{newVoucher.entries.reduce((sum, e) => sum + Number(e.credit), 0).toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold uppercase tracking-widest text-white/50">Difference</span>
                      <span className={`text-xl font-black ${Math.abs(newVoucher.entries.reduce((sum, e) => sum + Number(e.debit), 0) - newVoucher.entries.reduce((sum, e) => sum + Number(e.credit), 0)) < 0.01 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        ₹{Math.abs(newVoucher.entries.reduce((sum, e) => sum + Number(e.debit), 0) - newVoucher.entries.reduce((sum, e) => sum + Number(e.credit), 0)).toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex gap-4">
                  <button 
                    type="button"
                    onClick={() => setShowVoucherModal(false)}
                    className="flex-1 py-4 border border-slate-200 rounded-2xl font-bold text-slate-500 hover:bg-slate-50 transition-all"
                  >
                    Discard
                  </button>
                  <button 
                    type="submit"
                    className="flex-[2] bg-brand-primary text-white font-bold py-4 rounded-2xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                  >
                    <Save className="w-5 h-5" />
                    Save Voucher (Double Entry)
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showModal === "recurringSchedule" && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl relative">
              <button 
                onClick={() => setShowModal(null)}
                className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 transition-all"
              >
                <XCircle className="w-6 h-6" />
              </button>
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                <RefreshCw className="w-6 h-6 text-brand-primary" />
                New Recurring Schedule
              </h3>
              <form onSubmit={handleCreateRecurringSchedule} className="space-y-6">
                <SearchableSelect 
                  label="Customer"
                  placeholder="Search customer..."
                  options={customers}
                  displayValue={customers.find(c => c.id === recurringForm.customer_id)?.name}
                  onSelect={(customer) => setRecurringForm(prev => ({ ...prev, customer_id: customer.id }))}
                  icon={User}
                />
                
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Amount (₹)</label>
                  <input 
                    type="number" 
                    required 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={recurringForm.amount}
                    onChange={(e) => setRecurringForm(prev => ({ ...prev, amount: e.target.value }))}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Frequency</label>
                    <select 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium appearance-none"
                      value={recurringForm.frequency}
                      onChange={(e) => setRecurringForm(prev => ({ ...prev, frequency: e.target.value as "Weekly" | "Monthly" | "Quarterly" }))}
                    >
                      <option value="Weekly">Weekly</option>
                      <option value="Monthly">Monthly</option>
                      <option value="Quarterly">Quarterly</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Start Date</label>
                    <input 
                      type="date" 
                      required 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={recurringForm.start_date}
                      onChange={(e) => setRecurringForm(prev => ({ ...prev, start_date: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Description</label>
                  <textarea 
                    rows={2}
                    placeholder="e.g., Monthly maintenance fee..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium resize-none"
                    value={recurringForm.description}
                    onChange={(e) => setRecurringForm(prev => ({ ...prev, description: e.target.value }))}
                  />
                </div>

                <button 
                  type="submit" 
                  className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
                >
                  <Save className="w-5 h-5" />
                  Create Schedule
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showModal === "bulkStockUpdate" && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl relative">
              <button 
                onClick={() => setShowModal(null)}
                className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 transition-all"
              >
                <XCircle className="w-6 h-6" />
              </button>
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                <RefreshCw className="w-6 h-6 text-brand-primary" />
                Bulk Stock Update
              </h3>
              <div className="mb-6 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                <p className="text-sm text-slate-500 mb-2 font-medium">Updating stock for <span className="text-slate-900 font-bold">{selectedItemIds.length} items</span></p>
                <p className="text-xs text-slate-400 italic">This will set the stock count of all selected items to the value below.</p>
              </div>
              <div className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">New Stock Count (PCS)</label>
                  <input 
                    type="number" 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={bulkStockValue}
                    onChange={(e) => setBulkStockValue(e.target.value)}
                    placeholder="Enter new stock count..."
                  />
                </div>
                <div className="flex gap-4">
                  <button 
                    onClick={() => setShowModal(null)}
                    className="flex-1 px-6 py-3 border border-slate-200 rounded-xl font-bold text-slate-400 hover:bg-slate-50 transition-all"
                  >
                    Cancel
                  </button>
                  <button 
                    onClick={handleBulkStockUpdate}
                    className="flex-1 bg-brand-primary text-white font-bold py-3 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all"
                  >
                    Update All
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {showModal === "editItem" && selectedItem && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">Edit Item: {selectedItem.name}</h3>
                <button onClick={() => setShowModal(null)} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><XCircle className="w-6 h-6" /></button>
              </div>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget as HTMLFormElement);
                const data = Object.fromEntries(formData.entries());
                
                if (!navigator.onLine) {
                  const itemData = { ...selectedItem, ...data, synced: 0 };
                  await db.items.put(itemData as any);
                  await db.syncQueue.add({
                    type: 'UPDATE_ITEM',
                    data: { ...itemData, userId: user?.id },
                    timestamp: new Date().toISOString()
                  });
                  alert("Item updated locally (Offline). Will sync when online.");
                  setShowModal(null);
                  fetchData();
                  return;
                }

                const res = await fetch(`/api/items/${selectedItem.id}`, {
                  method: "PUT",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ ...data, userId: user?.id })
                });
                if (res.ok) { setShowModal(null); fetchData(); }
              }} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Item Code</label>
                  <input name="item_code" defaultValue={selectedItem.item_code} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Item Name</label>
                  <input name="name" required defaultValue={selectedItem.name} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Brand</label>
                  <input name="brand" defaultValue={selectedItem.brand} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">PCS Per Box</label>
                  <input name="pcs_per_box" type="number" required defaultValue={selectedItem.pcs_per_box} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Unit of Measure</label>
                  <select name="uom" required defaultValue={selectedItem.uom} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium appearance-none">
                    <option value="PCS">PCS</option>
                    <option value="BOX">BOX</option>
                    <option value="KG">KG</option>
                    <option value="MTR">MTR</option>
                    <option value="SET">SET</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Cost Price</label>
                  <input name="cost_price" type="number" step="0.01" required defaultValue={selectedItem.cost_price} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Selling Price</label>
                  <input name="selling_price" type="number" step="0.01" required defaultValue={selectedItem.selling_price} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Category</label>
                  <input name="category" list="category-list" defaultValue={selectedItem.category} className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" placeholder="e.g., Electronics, Stationery..." />
                </div>
                <div className="md:col-span-2 pt-4">
                  <button type="submit" className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all">Update Item</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
        {showModal === "item" && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-2xl bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">Add New Item</h3>
                <button onClick={() => setShowModal(null)} className="p-2 hover:bg-slate-100 rounded-xl text-slate-400 transition-colors"><XCircle className="w-6 h-6" /></button>
              </div>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget as HTMLFormElement);
                const data = Object.fromEntries(formData.entries());
                
                if (!navigator.onLine) {
                  const itemData = { ...data, synced: 0 };
                  await db.items.add(itemData as any);
                  await db.syncQueue.add({
                    type: 'CREATE_ITEM',
                    data: { ...data, userId: user?.id },
                    timestamp: new Date().toISOString()
                  });
                  alert("Item added locally (Offline). Will sync when online.");
                  setShowModal(null);
                  fetchData();
                  return;
                }

                const res = await fetch("/api/items", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ ...data, userId: user?.id })
                });
                if (res.ok) { setShowModal(null); fetchData(); }
              }} className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Item Code</label>
                  <input autoFocus name="item_code" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Item Name</label>
                  <input name="name" required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Brand</label>
                  <input name="brand" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">PCS Per Box</label>
                  <input name="pcs_per_box" type="number" required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Unit of Measure</label>
                  <select name="uom" required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium appearance-none">
                    <option value="PCS">PCS</option>
                    <option value="BOX">BOX</option>
                    <option value="KG">KG</option>
                    <option value="MTR">MTR</option>
                    <option value="SET">SET</option>
                  </select>
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Cost Price</label>
                  <input name="cost_price" type="number" step="0.01" required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Selling Price</label>
                  <input name="selling_price" type="number" step="0.01" required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Opening Stock (PCS)</label>
                  <input name="opening_stock" type="number" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Category</label>
                  <input name="category" list="category-list" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" placeholder="e.g., Electronics, Stationery..." />
                  <datalist id="category-list">
                    {Array.from(new Set(items.map(i => i.category).filter(Boolean))).map(cat => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>
                <div className="md:col-span-2 pt-4">
                  <button type="submit" className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all">Save Item</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {showModal === "stockAdjustment" && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl relative">
              <button 
                onClick={() => setShowModal(null)}
                className="absolute top-6 right-6 text-slate-400 hover:text-slate-600 transition-all"
              >
                <XCircle className="w-6 h-6" />
              </button>
              <h3 className="text-2xl font-bold mb-6 flex items-center gap-2 text-slate-900">
                <RefreshCw className="w-6 h-6 text-brand-primary" />
                Manual Adjustment
              </h3>
              <form onSubmit={handleStockAdjustment} className="space-y-6">
                <SearchableSelect 
                  label="Select Item"
                  placeholder="Search item..."
                  options={items}
                  displayValue={items.find(i => i.id === adjustmentForm.item_id)?.name}
                  onSelect={(item) => setAdjustmentForm(prev => ({ ...prev, item_id: item.id }))}
                  icon={Package}
                />
                
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Type</label>
                    <select 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium appearance-none"
                      value={adjustmentForm.type}
                      onChange={(e) => setAdjustmentForm(prev => ({ ...prev, type: e.target.value as any }))}
                    >
                      <option value="Increase">Increase (+)</option>
                      <option value="Decrease">Decrease (-)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantity ({items.find(i => i.id === adjustmentForm.item_id)?.uom || 'PCS'})</label>
                    <input 
                      type="number" 
                      required 
                      min="1" 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={adjustmentForm.qty}
                      onChange={(e) => setAdjustmentForm(prev => ({ ...prev, qty: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Batch Number (Optional)</label>
                  <input 
                    type="text" 
                    placeholder="Enter Batch No..." 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={adjustmentForm.batch_no}
                    onChange={(e) => setAdjustmentForm(prev => ({ ...prev, batch_no: e.target.value }))}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Reason for Adjustment</label>
                  <textarea 
                    required
                    rows={3}
                    placeholder="e.g., Damaged stock, Inventory correction..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium resize-none"
                    value={adjustmentForm.reason}
                    onChange={(e) => setAdjustmentForm(prev => ({ ...prev, reason: e.target.value }))}
                  />
                </div>

                <button 
                  type="submit" 
                  className={`w-full font-bold py-4 rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 ${
                    adjustmentForm.type === 'Increase' 
                      ? 'bg-emerald-600 shadow-emerald-600/20 hover:bg-emerald-500 text-white' 
                      : 'bg-rose-600 shadow-rose-600/20 hover:bg-rose-500 text-white'
                  }`}
                >
                  <Save className="w-5 h-5" />
                  Apply Adjustment
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showModal === "receiveStock" && selectedItem && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl">
              <h3 className="text-2xl font-bold mb-6 text-slate-900">Receive Stock: {selectedItem.name}</h3>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget as HTMLFormElement);
                const qty = parseInt(formData.get("qty") as string);
                const batch_no = formData.get("batch_no") as string;
                const source = formData.get("source") as string;
                const res = await fetch("/api/stock/receive", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ item_id: selectedItem.id, qty_pcs: qty, batch_no, source, userId: user?.id })
                });
                if (res.ok) { setShowModal(null); fetchData(); }
              }} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Quantity ({selectedItem.uom || 'PCS'})</label>
                  <input name="qty" type="number" required min="1" className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Batch Number</label>
                  <input name="batch_no" type="text" placeholder="Enter Batch No..." className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium" />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Source</label>
                  <select name="source" required className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium appearance-none">
                    <option value="Supplier">Supplier</option>
                    <option value="Bhiwandi">Bhiwandi</option>
                    <option value="Return">Return</option>
                    <option value="Adjustment">Adjustment</option>
                  </select>
                </div>
                <button type="submit" className="w-full bg-emerald-600 text-white font-bold py-4 rounded-xl shadow-lg shadow-emerald-600/20 hover:shadow-xl hover:shadow-emerald-600/30 active:scale-[0.98] transition-all">Update Stock</button>
              </form>
            </motion.div>
          </div>
        )}

        {showModal === "cancel" && selectedChallan && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl">
              <h3 className="text-2xl font-bold mb-4 text-rose-500">Cancel {selectedChallan.challan_no}</h3>
              <p className="text-slate-500 mb-6 font-medium">Are you sure you want to cancel this dispatch? This action will revert stock and cannot be undone.</p>
              
              <div className="space-y-4 mb-8">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block">Cancellation Type</label>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-xl border border-slate-200">
                  {['Full', 'Partial'].map(t => (
                    <button 
                      key={t}
                      onClick={() => setCancelType(t as any)}
                      className={`py-2 rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all ${cancelType === t ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/20' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                      {t} Cancel
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-4">
                <button onClick={() => setShowModal(null)} className="flex-1 py-4 rounded-xl font-bold text-slate-400 hover:bg-slate-50 transition-all">Keep It</button>
                <button onClick={submitCancellation} className="flex-1 bg-rose-500 text-white py-4 rounded-xl font-bold shadow-lg shadow-rose-500/20 hover:shadow-xl hover:shadow-rose-500/30 active:scale-[0.98] transition-all">Confirm Cancel</button>
              </div>
            </motion.div>
          </div>
        )}

        {showCustomerModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">{editingCustomer ? "Edit Customer" : "Add New Customer"}</h3>
                <button onClick={() => { setShowCustomerModal(false); setEditingCustomer(null); setNewCustomer({ name: "", phone: "", city: "", address: "", gstin: "" }); }} className="text-slate-400 hover:text-slate-600 transition-all"><XCircle className="w-6 h-6" /></button>
              </div>
              <form onSubmit={handleAddCustomer} className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Full Name / Business Name</label>
                    <input 
                      autoFocus
                      type="text" 
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={newCustomer.name}
                      onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Phone Number</label>
                    <input 
                      type="text" 
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={newCustomer.phone}
                      onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">City</label>
                    <input 
                      type="text" 
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={newCustomer.city}
                      onChange={(e) => setNewCustomer({ ...newCustomer, city: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Address</label>
                    <textarea 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium min-h-[80px]"
                      value={newCustomer.address}
                      onChange={(e) => setNewCustomer({ ...newCustomer, address: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">GSTIN (Optional)</label>
                    <input 
                      type="text" 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                      value={newCustomer.gstin}
                      onChange={(e) => setNewCustomer({ ...newCustomer, gstin: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all">
                  {editingCustomer ? "Update Customer" : "Save Customer"}
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {showTransportModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-lg bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">Add Transport Provider</h3>
                <button onClick={() => setShowTransportModal(false)} className="text-slate-400 hover:text-slate-600 transition-all"><XCircle className="w-6 h-6" /></button>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); handleAddTransport(); }} className="space-y-6">
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Transport Name</label>
                    <input 
                      type="text" 
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.name}
                      onChange={(e) => setNewTransport({ ...newTransport, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Contact Person</label>
                    <input 
                      type="text" 
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.contact_person}
                      onChange={(e) => setNewTransport({ ...newTransport, contact_person: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Phone</label>
                    <input 
                      type="text" 
                      required
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.phone}
                      onChange={(e) => setNewTransport({ ...newTransport, phone: e.target.value })}
                    />
                  </div>
                  <div className="col-span-2 border-t border-slate-100 pt-4">
                    <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-4">Follow Up Details</p>
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Follow Up Person 1</label>
                    <input 
                      type="text" 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.follow_up_person_1}
                      onChange={(e) => setNewTransport({ ...newTransport, follow_up_person_1: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Phone 1</label>
                    <input 
                      type="text" 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.follow_up_person_1_phone}
                      onChange={(e) => setNewTransport({ ...newTransport, follow_up_person_1_phone: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Follow Up Person 2</label>
                    <input 
                      type="text" 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.follow_up_person_2}
                      onChange={(e) => setNewTransport({ ...newTransport, follow_up_person_2: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-widest block mb-2">Phone 2</label>
                    <input 
                      type="text" 
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-secondary/20 transition-all text-slate-900 font-medium"
                      value={newTransport.follow_up_person_2_phone}
                      onChange={(e) => setNewTransport({ ...newTransport, follow_up_person_2_phone: e.target.value })}
                    />
                  </div>
                </div>
                <button type="submit" className="w-full bg-brand-secondary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-secondary/20 hover:shadow-xl hover:shadow-brand-secondary/30 active:scale-[0.98] transition-all">Save Transport</button>
              </form>
            </motion.div>
          </div>
        )}

        {showModal === "paymentMaster" && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl overflow-y-auto max-h-[90vh]">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">{newPaymentMaster.isEditing ? 'Edit' : 'Add'} Payment Master</h3>
                <button onClick={() => setShowModal(null)} className="text-slate-400 hover:text-slate-600 transition-all"><XCircle className="w-6 h-6" /></button>
              </div>
              <form onSubmit={(e) => { e.preventDefault(); handleAddPaymentMaster(); }} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Master Name (e.g., Shop UPI)</label>
                  <input 
                    required
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={newPaymentMaster.name}
                    onChange={(e) => setNewPaymentMaster({ ...newPaymentMaster, name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">UPI ID</label>
                  <input 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={newPaymentMaster.upi_id}
                    onChange={(e) => setNewPaymentMaster({ ...newPaymentMaster, upi_id: e.target.value })}
                    placeholder="example@upi"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">Scanner URL (Image Link)</label>
                  <input 
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all text-slate-900 font-medium"
                    value={newPaymentMaster.scanner_url || ""}
                    onChange={(e) => setNewPaymentMaster({ ...newPaymentMaster, scanner_url: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
                {(newPaymentMaster.upi_id || newPaymentMaster.scanner_url) && (
                  <div className="p-6 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col items-center gap-4">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Live Preview</p>
                    {newPaymentMaster.scanner_url ? (
                      <div className="aspect-square w-40 bg-white p-4 rounded-xl border border-slate-100 shadow-inner flex items-center justify-center">
                        <img src={newPaymentMaster.scanner_url} alt="Scanner Preview" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                      </div>
                    ) : (
                      <div className="aspect-square w-40 bg-white p-4 rounded-xl border border-slate-100 shadow-inner flex items-center justify-center">
                        <QRCode 
                          value={`upi://pay?pa=${newPaymentMaster.upi_id}&pn=${encodeURIComponent(newPaymentMaster.name || 'Payment')}`} 
                          size={128}
                          style={{ height: "auto", maxWidth: "100%", width: "100%" }}
                          viewBox={`0 0 256 256`}
                        />
                      </div>
                    )}
                  </div>
                )}
                <button type="submit" className="w-full bg-brand-primary text-white font-bold py-4 rounded-xl shadow-lg shadow-brand-primary/20 hover:shadow-xl hover:shadow-brand-primary/30 active:scale-[0.98] transition-all">Save Payment Master</button>
              </form>
            </motion.div>
          </div>
        )}

        {showPrintModal && printingChallan && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-[100] flex items-center justify-center p-6 no-print">
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-2xl">
              <div className="flex items-center justify-between mb-8">
                <h3 className="text-2xl font-bold tracking-tight text-slate-900">Print Options</h3>
                <button onClick={() => setShowPrintModal(false)} className="text-slate-400 hover:text-slate-600 transition-all"><XCircle className="w-6 h-6" /></button>
              </div>
              <div className="space-y-4">
                <button 
                  onClick={() => executePrint("customer")}
                  className="w-full flex items-center justify-between p-6 bg-slate-50 hover:bg-brand-primary/5 border border-slate-200 hover:border-brand-primary/20 rounded-2xl transition-all group"
                >
                  <div className="text-left">
                    <h4 className="font-bold text-slate-900 group-hover:text-brand-primary transition-all">Customer Print</h4>
                    <p className="text-xs text-slate-500">Full details with prices and totals</p>
                  </div>
                  <Printer className="w-6 h-6 text-slate-400 group-hover:text-brand-primary transition-all" />
                </button>
                <button 
                  onClick={() => executePrint("internal")}
                  className="w-full flex items-center justify-between p-6 bg-slate-50 hover:bg-brand-primary/5 border border-slate-200 hover:border-brand-primary/20 rounded-2xl transition-all group"
                >
                  <div className="text-left">
                    <h4 className="font-bold text-slate-900 group-hover:text-brand-primary transition-all">Internal Print</h4>
                    <p className="text-xs text-slate-500">Duplicate copies, no prices, VPP highlight</p>
                  </div>
                  <FileCode className="w-6 h-6 text-slate-400 group-hover:text-brand-primary transition-all" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {ocrResult && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md z-[110] flex items-center justify-center p-6 overflow-y-auto">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 40 }} 
              animate={{ opacity: 1, scale: 1, y: 0 }} 
              className="w-full max-w-4xl bg-white rounded-[2.5rem] shadow-2xl relative overflow-hidden flex flex-col md:flex-row max-h-[90vh]"
            >
              <button 
                onClick={() => { setOcrResult(null); setOcrMatches([]); setOcrProofUrl(null); }} 
                className="absolute top-6 right-6 z-10 p-2 bg-white/80 backdrop-blur-md rounded-full text-slate-400 hover:text-slate-900 shadow-sm transition-all"
              >
                <X className="w-6 h-6" />
              </button>

              {/* Left: Screenshot Preview */}
              <div className="w-full md:w-1/2 bg-slate-100 p-8 flex items-center justify-center border-b md:border-b-0 md:border-r border-slate-200">
                <div className="relative w-full aspect-[3/4] rounded-2xl overflow-hidden shadow-lg">
                  <img 
                    src={ocrProofUrl || ""} 
                    alt="Payment Proof" 
                    className="w-full h-full object-contain bg-white"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>

              {/* Right: Detected Data & Matches */}
              <div className="w-full md:w-1/2 p-8 overflow-y-auto">
                <div className="mb-8">
                  <h3 className="text-2xl font-black text-slate-900 mb-2">Payment Detected</h3>
                  <p className="text-slate-500 font-medium">Verify and correct the extracted details if needed.</p>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-8">
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Amount</p>
                      {ocrResult.confidence?.amount !== undefined && (
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded-full ${
                          ocrResult.confidence.amount > 80 ? "bg-emerald-100 text-emerald-600" : 
                          ocrResult.confidence.amount > 50 ? "bg-amber-100 text-amber-600" : "bg-rose-100 text-rose-600"
                        }`}>
                          {ocrResult.confidence.amount}%
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="text-slate-400 font-bold">₹</span>
                      <input 
                        type="text"
                        inputMode="decimal"
                        value={ocrResult.amount ?? ""}
                        onChange={(e) => {
                          const valStr = e.target.value.replace(/[^0-9.]/g, '');
                          setOcrResult({ ...ocrResult, amount: valStr });
                          const val = parseFloat(valStr);
                          if (!isNaN(val)) fetchOcrMatches(val);
                        }}
                        className="bg-transparent border-none outline-none text-xl font-black text-brand-primary w-full"
                      />
                      <button 
                        onClick={() => {
                          const val = parseFloat(String(ocrResult.amount));
                          if (!isNaN(val)) fetchOcrMatches(val);
                        }}
                        className="p-1.5 hover:bg-slate-200 rounded-xl text-slate-400 transition-colors"
                        title="Search for matches"
                      >
                        <Search className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">UTR Number</p>
                      {ocrResult.confidence?.utr !== undefined && (
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded-full ${
                          ocrResult.confidence.utr > 80 ? "bg-emerald-100 text-emerald-600" : 
                          ocrResult.confidence.utr > 50 ? "bg-amber-100 text-amber-600" : "bg-rose-100 text-rose-600"
                        }`}>
                          {ocrResult.confidence.utr}%
                        </span>
                      )}
                    </div>
                    <input 
                      type="text"
                      value={ocrResult.utr || ""}
                      onChange={(e) => setOcrResult({ ...ocrResult, utr: e.target.value })}
                      className={`bg-transparent border-none outline-none text-sm font-mono font-bold w-full ${
                        ocrResult.utr && !UTR_REGEX.test(ocrResult.utr.trim()) ? "text-rose-500" : "text-slate-900"
                      }`}
                    />
                    {ocrResult.utr && !UTR_REGEX.test(ocrResult.utr.trim()) && (
                      <p className="text-[8px] font-bold text-rose-500 mt-1 uppercase tracking-tighter">
                        Invalid UTR format (12-22 alphanumeric)
                      </p>
                    )}
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Date</p>
                      {ocrResult.confidence?.date !== undefined && (
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded-full ${
                          ocrResult.confidence.date > 80 ? "bg-emerald-100 text-emerald-600" : 
                          ocrResult.confidence.date > 50 ? "bg-amber-100 text-amber-600" : "bg-rose-100 text-rose-600"
                        }`}>
                          {ocrResult.confidence.date}%
                        </span>
                      )}
                    </div>
                    <input 
                      type="text"
                      value={ocrResult.date || ""}
                      onChange={(e) => setOcrResult({ ...ocrResult, date: e.target.value })}
                      className="bg-transparent border-none outline-none text-sm font-bold text-slate-700 w-full"
                    />
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Sender</p>
                      {ocrResult.confidence?.sender_name !== undefined && (
                        <span className={`text-[8px] font-black px-2 py-0.5 rounded-full ${
                          ocrResult.confidence.sender_name > 80 ? "bg-emerald-100 text-emerald-600" : 
                          ocrResult.confidence.sender_name > 50 ? "bg-amber-100 text-amber-600" : "bg-rose-100 text-rose-600"
                        }`}>
                          {ocrResult.confidence.sender_name}%
                        </span>
                      )}
                    </div>
                    <input 
                      type="text"
                      value={ocrResult.sender_name || ""}
                      onChange={(e) => setOcrResult({ ...ocrResult, sender_name: e.target.value })}
                      className="bg-transparent border-none outline-none text-sm font-bold text-slate-700 w-full"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    Potential Matches ({ocrMatches.length})
                  </h4>
                  
                  {ocrMatches.length > 0 ? (
                    <div className="space-y-3">
                      {ocrMatches.map(match => (
                        <button
                          key={match.id}
                          onClick={() => handleMatchPayment(match.id)}
                          disabled={!ocrResult.utr || !UTR_REGEX.test(ocrResult.utr.trim())}
                          className="w-full p-4 bg-white border border-slate-200 rounded-2xl hover:border-brand-primary hover:shadow-md transition-all text-left group disabled:opacity-50 disabled:grayscale disabled:cursor-not-allowed"
                        >
                          <div className="flex justify-between items-start mb-1">
                            <p className="font-bold text-slate-900 group-hover:text-brand-primary transition-colors">{match.challan_no}</p>
                            <p className="text-sm font-black text-brand-primary">₹{match.total_amount.toLocaleString()}</p>
                          </div>
                          <p className="text-xs font-bold text-slate-500">{match.customer_name}</p>
                          <div className="mt-2 flex items-center gap-2">
                            <span className="text-[10px] font-bold bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                              {format(new Date(match.date), 'dd MMM')}
                            </span>
                            <span className="text-[10px] font-bold bg-amber-100 text-amber-600 px-2 py-0.5 rounded-full uppercase tracking-tighter">
                              Pending
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      <p className="text-sm font-bold text-slate-400">No matching pending challans found for this amount.</p>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Mobile Nav */}
      <div className="fixed bottom-0 left-0 right-0 bg-surface-card/80 backdrop-blur-xl border-t border-surface-border p-4 flex items-center justify-around lg:hidden z-40">
        {[
          { id: "dashboard", icon: LayoutDashboard },
          { id: "challan", icon: Plus },
          { id: "history", icon: History },
          { id: "payments", icon: Scan },
          { id: "items", icon: Package },
        ].map((item) => (
          <button 
            key={item.id}
            onClick={() => setActiveTab(item.id as any)}
            className={`p-3 rounded-xl transition-all ${activeTab === item.id ? "bg-brand-primary text-white" : "text-neutral-500"}`}
          >
            <item.icon className="w-6 h-6" />
          </button>
        ))}
      </div>
      </div>

      {/* Print Template */}
      {printingChallan && (
        <div className="print-only p-10 bg-white min-h-screen">
          {(() => {
            const details = typeof printingChallan.payment_details === 'string' ? JSON.parse(printingChallan.payment_details) : printingChallan.payment_details;
            const isVPP = details?.vpp > 0;

            const ChallanContent = ({ copyLabel }: { copyLabel?: string }) => (
              <div className="border-4 border-slate-900 p-10 rounded-3xl mb-12 bg-white">
                <div className="flex justify-between items-start mb-12">
                  <div>
                    <h1 className="text-5xl font-black uppercase tracking-tighter text-slate-900">
                      {printingChallan.mode === 'Quotation' ? 'QUOTATION' : (printingChallan.invoice_no ? 'INVOICE' : 'CHALLAN')}
                    </h1>
                    <p className="text-xl font-mono text-slate-500">{printingChallan.invoice_no || printingChallan.challan_no}</p>
                    {copyLabel && <p className="text-xs font-bold text-slate-400 uppercase tracking-[0.3em] mt-3">{copyLabel}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-slate-900">{format(new Date(printingChallan.date), 'dd MMM yyyy')}</p>
                    <p className="text-sm text-slate-500 uppercase tracking-widest font-black mt-1">{printingChallan.mode}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-16 mb-12">
                  <div>
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Customer Details</h4>
                    <p className="text-2xl font-black text-slate-900 mb-1">{printingChallan.customer_name}</p>
                    <p className="text-lg text-slate-600 font-bold">{printingChallan.customer_city}</p>
                    <p className="text-lg text-slate-600 font-bold">{printingChallan.customer_phone}</p>
                  </div>
                  <div className="text-right">
                    <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-4">Transport Info</h4>
                    <p className="text-2xl font-black text-slate-900 mb-1">{printingChallan.transport_name || "N/A"}</p>
                    <p className="text-lg text-slate-600 font-bold">LR No: {printingChallan.lr_no || "Pending"}</p>
                    <p className="text-lg text-slate-600 font-bold">Mode: {printingChallan.dispatch_mode}</p>
                  </div>
                </div>

                <table className="w-full mb-12 border-collapse">
                  <thead>
                    <tr className="border-b-8 border-slate-900">
                      <th className="py-6 text-left text-sm font-black uppercase tracking-widest text-slate-900">Item Description</th>
                      <th className="py-6 text-right text-sm font-black uppercase tracking-widest text-slate-900">Quantity</th>
                      {printMode === "customer" && (
                        <>
                          <th className="py-6 text-right text-sm font-black uppercase tracking-widest text-slate-900">Rate</th>
                          <th className="py-6 text-right text-sm font-black uppercase tracking-widest text-slate-900">Total</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y-4 divide-slate-100">
                    {(printingChallan as any).items?.map((item: any, i: number) => (
                      <tr key={i}>
                        <td className="py-8 text-2xl font-black text-slate-900">{item.item_name}</td>
                        <td className="py-8 text-right text-2xl font-mono font-black text-slate-700">{item.qty_pcs} {item.uom}</td>
                        {printMode === "customer" && (
                          <>
                            <td className="py-8 text-right text-2xl font-mono text-slate-500">₹{item.rate.toLocaleString()}</td>
                            <td className="py-8 text-right text-3xl font-black text-slate-900">₹{item.amount.toLocaleString()}</td>
                          </>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {printMode === "customer" ? (
                  <div className="flex justify-between items-end pt-12 border-t-8 border-slate-900">
                    <div className="text-sm text-slate-400 font-black uppercase tracking-widest">
                      Thank you for your business!
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-black text-slate-400 uppercase tracking-widest mb-2">Grand Total</p>
                      <p className="text-7xl font-black text-slate-900 tracking-tighter">₹{printingChallan.total_amount.toLocaleString()}</p>
                    </div>
                  </div>
                ) : (
                  isVPP && (
                    <div className="mt-12 p-12 border-[12px] border-slate-900 rounded-[40px] text-center">
                      <h2 className="text-6xl font-black text-slate-900 uppercase mb-6 tracking-tighter">VPP AMOUNT TO COLLECT</h2>
                      <p className="text-[12rem] leading-none font-black text-slate-900 tracking-tighter">₹{Math.round(printingChallan.total_amount).toLocaleString()}</p>
                    </div>
                  )
                )}
              </div>
            );

            return (
              <div className="space-y-32">
                {printMode === "internal" ? (
                  <>
                    <ChallanContent copyLabel="Internal Copy - 1" />
                    <div className="border-t-8 border-dashed border-slate-200 my-32"></div>
                    <ChallanContent copyLabel="Internal Copy - 2" />
                  </>
                ) : (
                  <ChallanContent copyLabel="Customer Copy" />
                )}
              </div>
            );
          })()}
        </div>
      )}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.9 }}
            className="fixed bottom-8 right-8 z-[100] flex items-center gap-3 px-6 py-4 bg-slate-900 text-white rounded-2xl shadow-2xl border border-white/10"
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-rose-400" />
            ) : (
              <Info className="w-5 h-5 text-blue-400" />
            )}
            <p className="text-sm font-bold tracking-tight">{toast.message}</p>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isCommandPaletteOpen && (
          <div className="fixed inset-0 z-[200] flex items-start justify-center pt-[15vh] px-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsCommandPaletteOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -20 }}
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-200"
            >
              <div className="p-6 border-b border-slate-100 flex items-center gap-4">
                <Search className="w-6 h-6 text-slate-400" />
                <input
                  autoFocus
                  type="text"
                  placeholder="Type a command or search..."
                  className="flex-1 bg-transparent border-none outline-none text-xl font-bold text-slate-900 placeholder:text-slate-300"
                  value={commandSearch}
                  onChange={(e) => setCommandSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      const commands = [
                        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, category: 'Navigation', action: () => openTab('dashboard', 'Dashboard', LayoutDashboard) },
                        { id: 'challan', label: 'New Challan', icon: Plus, category: 'Actions', action: () => openTab('challan', 'New Challan', FileText) },
                        { id: 'history', label: 'Challan History', icon: History, category: 'Navigation', action: () => openTab('history', 'Challan History', History) },
                        { id: 'customers', label: 'Customers', icon: Users, category: 'Navigation', action: () => openTab('masters', 'Masters', Database) },
                        { id: 'items', label: 'Items', icon: Package, category: 'Navigation', action: () => openTab('items', 'Items', Package) },
                        { id: 'transport', label: 'Transport', icon: Truck, category: 'Navigation', action: () => openTab('masters', 'Masters', Database) },
                        { id: 'accounting', label: 'Accounting', icon: IndianRupee, category: 'Navigation', action: () => openTab('accounting', 'Accounting', IndianRupee) },
                        { id: 'reports', label: 'Reports', icon: BarChart3, category: 'Navigation', action: () => openTab('reports', 'Reports', BarChart3) },
                        { id: 'settings', label: 'Settings', icon: SettingsIcon, category: 'Navigation', action: () => openTab('settings', 'Settings', SettingsIcon) },
                        { id: 'logout', label: 'Logout', icon: LogOut, category: 'System', action: handleLogout },
                      ];
                      const filtered = commands.filter(cmd => 
                        cmd.label.toLowerCase().includes(commandSearch.toLowerCase()) ||
                        cmd.category.toLowerCase().includes(commandSearch.toLowerCase())
                      );
                      if (filtered.length > 0) {
                        filtered[0].action();
                        setIsCommandPaletteOpen(false);
                        setCommandSearch("");
                      }
                    }
                  }}
                />
                <div className="px-2 py-1 bg-slate-100 rounded-lg text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  ESC to close
                </div>
              </div>
              <div className="max-h-[60vh] overflow-y-auto p-4 custom-scrollbar">
                {(() => {
                  const commands = [
                    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, category: 'Navigation', shortcut: 'Alt+D', action: () => openTab('dashboard', 'Dashboard', LayoutDashboard) },
                    { id: 'challan', label: 'New Challan', icon: Plus, category: 'Actions', shortcut: 'Alt+N', action: () => openTab('challan', 'New Challan', FileText) },
                    { id: 'history', label: 'Challan History', icon: History, category: 'Navigation', shortcut: '', action: () => openTab('history', 'Challan History', History) },
                    { id: 'customers', label: 'Customers', icon: Users, category: 'Navigation', shortcut: '', action: () => openTab('masters', 'Masters', Database) },
                    { id: 'items', label: 'Items', icon: Package, category: 'Navigation', shortcut: '', action: () => openTab('items', 'Items', Package) },
                    { id: 'accounting', label: 'Accounting', icon: IndianRupee, category: 'Navigation', shortcut: '', action: () => openTab('accounting', 'Accounting', IndianRupee) },
                    { id: 'reports', label: 'Reports', icon: BarChart3, category: 'Navigation', shortcut: '', action: () => openTab('reports', 'Reports', BarChart3) },
                    { id: 'settings', label: 'Settings', icon: SettingsIcon, category: 'Navigation', shortcut: '', action: () => openTab('settings', 'Settings', SettingsIcon) },
                    { id: 'logout', label: 'Logout', icon: LogOut, category: 'System', shortcut: '', action: handleLogout },
                  ];
                  const filtered = commands.filter(cmd => 
                    cmd.label.toLowerCase().includes(commandSearch.toLowerCase()) ||
                    cmd.category.toLowerCase().includes(commandSearch.toLowerCase())
                  );

                  if (filtered.length > 0) {
                    return (
                      <div className="space-y-6">
                        {['Actions', 'Navigation', 'System'].map(category => {
                          const catCmds = filtered.filter(c => c.category === category);
                          if (catCmds.length === 0) return null;
                          return (
                            <div key={category}>
                              <h3 className="px-4 text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-3">{category}</h3>
                              <div className="space-y-1">
                                {catCmds.map(cmd => (
                                  <button
                                    key={cmd.id}
                                    onClick={() => {
                                      cmd.action();
                                      setIsCommandPaletteOpen(false);
                                      setCommandSearch("");
                                    }}
                                    className="w-full flex items-center gap-4 px-4 py-3 rounded-2xl hover:bg-slate-50 transition-all group text-left"
                                  >
                                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 group-hover:bg-brand-primary/10 group-hover:text-brand-primary transition-all">
                                      <cmd.icon className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1">
                                      <p className="font-bold text-slate-900">{cmd.label}</p>
                                    </div>
                                    {cmd.shortcut && (
                                      <kbd className="px-2 py-1 bg-slate-100 rounded-lg text-[10px] font-bold text-slate-400 group-hover:bg-brand-primary/10 group-hover:text-brand-primary transition-all">
                                        {cmd.shortcut}
                                      </kbd>
                                    )}
                                    <ChevronRight className="w-4 h-4 text-slate-300 opacity-0 group-hover:opacity-100 transition-all" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  }
                  return (
                    <div className="py-12 text-center">
                      <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Search className="w-8 h-8 text-slate-200" />
                      </div>
                      <p className="text-slate-400 font-bold">No commands found for "{commandSearch}"</p>
                    </div>
                  );
                })()}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-6 overflow-x-auto no-scrollbar">
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">Enter</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Select</span>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">↑↓</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Navigate</span>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">Alt+N</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">New</span>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">Alt+H</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">History</span>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">Alt+Z</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Sync</span>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">/</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Search</span>
                  </div>
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <kbd className="px-2 py-1 bg-white border border-slate-200 rounded-lg text-[10px] font-bold text-slate-500 shadow-sm">?</kbd>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Help</span>
                  </div>
                </div>
                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider whitespace-nowrap ml-4">
                  Tabs: <span className="text-slate-900">Alt + 1-9</span>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
