import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardCopy,
  Download,
  MessageCircle,
  RefreshCcw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  UserRound,
  CreditCard,
  Phone,
  Mail,
  X,
  Eye,
  EyeOff,
  Bell,
  ClipboardList,
  Instagram,
  Facebook,
  Twitter,
  ToggleLeft,
  ToggleRight,
  Settings,
  Link2,
} from "lucide-react";
import { TikTokIcon } from "../components/TikTokIcon";
import { db, firebaseEnabled } from "../lib/firebase";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type DocumentData,
} from "firebase/firestore";

type AppointmentStatus =
  | "new"
  | "in_progress"
  | "ready"
  | "completed"
  | "cancelled";

type PaymentStatus = "unpaid" | "partial" | "paid" | "waived";

type Appointment = {
  id: string;
  trackingCode?: string;
  services: string[];
  method: "dropoff" | "pickup";
  date: string; // yyyy-mm-dd
  timeWindow: string;
  fullName: string;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string | null;
  status: AppointmentStatus;
  paymentStatus: PaymentStatus;
  contacted: boolean;
  adminNote: string | null;
  source: "web" | string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

type ReviewStatus = "pending" | "approved" | "hidden";

type Review = {
  id: string;
  name: string;
  rating: number;
  message: string;
  status: ReviewStatus;
  featured: boolean;
  source: "web" | string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
};

type SocialKey = "instagram" | "facebook" | "twitter" | "tiktok";

type SocialSettings = Record<SocialKey, { enabled: boolean; url: string }>;

type ContactSettings = {
  phoneDisplay: string;
  phoneTel: string;
  whatsappNumber: string;
  emailPrimary: string;
  emailSupport: string;
};

const SOCIAL_DEFAULTS: SocialSettings = {
  instagram: { enabled: false, url: "" },
  facebook: { enabled: false, url: "" },
  twitter: { enabled: false, url: "" },
  tiktok: { enabled: false, url: "" },
};

const CONTACT_DEFAULTS: ContactSettings = {
  phoneDisplay: "+27 60 699 5820",
  phoneTel: "+27606995820",
  whatsappNumber: "27606995820",
  emailPrimary: "info@leebrowncleanit.co.za",
  emailSupport: "support@leebrowncleanit.co.za",
};

const CACHE_APPTS_KEY = "leebrown_cleanit_admin_appts_cache_v2";
const CACHE_REVIEWS_KEY = "leebrown_cleanit_admin_reviews_cache_v2";
const CACHE_SETTINGS_KEY = "leebrown_cleanit_admin_settings_cache_v2";

type CachedAppointment = Omit<Appointment, "createdAt" | "updatedAt"> & {
  createdAtMs: number | null;
  updatedAtMs: number | null;
};

type CachedReview = Omit<Review, "createdAt" | "updatedAt"> & {
  createdAtMs: number | null;
  updatedAtMs: number | null;
};

function safeJsonParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function cacheSet(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function loadCachedAppointments(): Appointment[] {
  const parsed = safeJsonParse<{ items: CachedAppointment[] }>(
    localStorage.getItem(CACHE_APPTS_KEY)
  );
  const items = parsed?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((x) => x && typeof x.id === "string")
    .map((x) => ({
      ...(x as any),
      createdAt: typeof x.createdAtMs === "number" ? Timestamp.fromMillis(x.createdAtMs) : null,
      updatedAt: typeof x.updatedAtMs === "number" ? Timestamp.fromMillis(x.updatedAtMs) : null,
    }));
}

function loadCachedReviews(): Review[] {
  const parsed = safeJsonParse<{ items: CachedReview[] }>(
    localStorage.getItem(CACHE_REVIEWS_KEY)
  );
  const items = parsed?.items;
  if (!Array.isArray(items)) return [];
  return items
    .filter((x) => x && typeof x.id === "string")
    .map((x) => ({
      ...(x as any),
      createdAt: typeof x.createdAtMs === "number" ? Timestamp.fromMillis(x.createdAtMs) : null,
      updatedAt: typeof x.updatedAtMs === "number" ? Timestamp.fromMillis(x.updatedAtMs) : null,
    }));
}

function loadCachedPublicSettings(): { social: SocialSettings; contact: ContactSettings } {
  const parsed = safeJsonParse<{ social?: Partial<SocialSettings>; contact?: Partial<ContactSettings> }>(
    localStorage.getItem(CACHE_SETTINGS_KEY)
  );
  const s = parsed?.social ?? {};
  const c = parsed?.contact ?? {};

  return {
    social: {
      instagram: {
        enabled: Boolean((s as any)?.instagram?.enabled),
        url: typeof (s as any)?.instagram?.url === "string" ? (s as any).instagram.url : "",
      },
      facebook: {
        enabled: Boolean((s as any)?.facebook?.enabled),
        url: typeof (s as any)?.facebook?.url === "string" ? (s as any).facebook.url : "",
      },
      twitter: {
        enabled: Boolean((s as any)?.twitter?.enabled),
        url: typeof (s as any)?.twitter?.url === "string" ? (s as any).twitter.url : "",
      },
      tiktok: {
        enabled: Boolean((s as any)?.tiktok?.enabled),
        url: typeof (s as any)?.tiktok?.url === "string" ? (s as any).tiktok.url : "",
      },
    },
    contact: {
      phoneDisplay:
        typeof (c as any)?.phoneDisplay === "string" && (c as any).phoneDisplay.trim()
          ? (c as any).phoneDisplay
          : CONTACT_DEFAULTS.phoneDisplay,
      phoneTel:
        typeof (c as any)?.phoneTel === "string" && (c as any).phoneTel.trim()
          ? (c as any).phoneTel
          : CONTACT_DEFAULTS.phoneTel,
      whatsappNumber:
        typeof (c as any)?.whatsappNumber === "string" && (c as any).whatsappNumber.trim()
          ? (c as any).whatsappNumber
          : CONTACT_DEFAULTS.whatsappNumber,
      emailPrimary:
        typeof (c as any)?.emailPrimary === "string" && (c as any).emailPrimary.trim()
          ? (c as any).emailPrimary
          : CONTACT_DEFAULTS.emailPrimary,
      emailSupport:
        typeof (c as any)?.emailSupport === "string" && (c as any).emailSupport.trim()
          ? (c as any).emailSupport
          : CONTACT_DEFAULTS.emailSupport,
    },
  };
}

function cacheAppointments(items: Appointment[]) {
  cacheSet(CACHE_APPTS_KEY, {
    cachedAt: Date.now(),
    items: items.map((a) => ({
      ...(a as any),
      createdAtMs: a.createdAt ? a.createdAt.toMillis() : null,
      updatedAtMs: a.updatedAt ? a.updatedAt.toMillis() : null,
    })) as CachedAppointment[],
  });
}

function cacheReviews(items: Review[]) {
  cacheSet(CACHE_REVIEWS_KEY, {
    cachedAt: Date.now(),
    items: items.map((r) => ({
      ...(r as any),
      createdAtMs: r.createdAt ? r.createdAt.toMillis() : null,
      updatedAtMs: r.updatedAt ? r.updatedAt.toMillis() : null,
    })) as CachedReview[],
  });
}

function cachePublicSettings(next: { social: SocialSettings; contact: ContactSettings }) {
  cacheSet(CACHE_SETTINGS_KEY, {
    cachedAt: Date.now(),
    social: next.social,
    contact: next.contact,
  });
}

type SocialIconComponent = (props: { size?: number; className?: string }) => any;

const SOCIAL_PLATFORMS: {
  key: SocialKey;
  label: string;
  icon: SocialIconComponent;
  placeholder: string;
}[] = [
  {
    key: "instagram",
    label: "Instagram",
    icon: Instagram,
    placeholder: "https://instagram.com/yourpage",
  },
  {
    key: "facebook",
    label: "Facebook",
    icon: Facebook,
    placeholder: "https://facebook.com/yourpage",
  },
  {
    key: "twitter",
    label: "Twitter / X",
    icon: Twitter,
    placeholder: "https://x.com/yourpage",
  },
  {
    key: "tiktok",
    label: "TikTok",
    icon: TikTokIcon,
    placeholder: "https://www.tiktok.com/@yourpage",
  },
];

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
}

function asBool(v: unknown, fallback = false) {
  return typeof v === "boolean" ? v : fallback;
}

function asStr(v: unknown, fallback: string | null = null) {
  return typeof v === "string" ? v : fallback;
}

function asStatus(v: unknown): AppointmentStatus {
  const s = typeof v === "string" ? v : "";
  if (
    s === "new" ||
    s === "in_progress" ||
    s === "ready" ||
    s === "completed" ||
    s === "cancelled"
  )
    return s;
  return "new";
}

function asPayment(v: unknown): PaymentStatus {
  const s = typeof v === "string" ? v : "";
  if (s === "unpaid" || s === "partial" || s === "paid" || s === "waived")
    return s;
  return "unpaid";
}

function asReviewStatus(v: unknown): ReviewStatus {
  const s = typeof v === "string" ? v : "";
  if (s === "pending" || s === "approved" || s === "hidden") return s;
  return "pending";
}

function asTimestamp(v: unknown): Timestamp | null {
  return v instanceof Timestamp ? v : null;
}

function toAppointment(id: string, d: DocumentData): Appointment {
  return {
    id,
    trackingCode: asStr(d.trackingCode, null) ?? undefined,
    services: asStringArray(d.services),
    method: d.method === "pickup" ? "pickup" : "dropoff",
    date: asStr(d.date, "") ?? "",
    timeWindow: asStr(d.timeWindow, "") ?? "",
    fullName: asStr(d.fullName, "") ?? "",
    phone: asStr(d.phone, "") ?? "",
    email: asStr(d.email, null),
    address: asStr(d.address, null),
    notes: asStr(d.notes, null),
    status: asStatus(d.status),
    paymentStatus: asPayment(d.paymentStatus),
    contacted: asBool(d.contacted, false),
    adminNote: asStr(d.adminNote, null),
    source: asStr(d.source, "web") ?? "web",
    createdAt: asTimestamp(d.createdAt),
    updatedAt: asTimestamp(d.updatedAt),
  };
}

function toReview(id: string, d: DocumentData): Review {
  return {
    id,
    name: asStr(d.name, "Anonymous") ?? "Anonymous",
    rating: typeof d.rating === "number" ? d.rating : 0,
    message: asStr(d.message, "") ?? "",
    status: asReviewStatus(d.status),
    featured: asBool(d.featured, false),
    source: asStr(d.source, "web") ?? "web",
    createdAt: asTimestamp(d.createdAt),
    updatedAt: asTimestamp(d.updatedAt),
  };
}

function formatDate(date: string) {
  if (!date) return "—";
  try {
    const d = new Date(date);
    return d.toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return date;
  }
}

function formatTs(ts: Timestamp | null) {
  if (!ts) return "—";
  try {
    return ts.toDate().toLocaleString();
  } catch {
    return "—";
  }
}

function getStatusLabel(s: AppointmentStatus) {
  switch (s) {
    case "new":
      return "New";
    case "in_progress":
      return "In progress";
    case "ready":
      return "Ready";
    case "completed":
      return "Completed";
    case "cancelled":
      return "Cancelled";
  }
}

function getPaymentLabel(s: PaymentStatus) {
  switch (s) {
    case "unpaid":
      return "Unpaid";
    case "partial":
      return "Partial";
    case "paid":
      return "Paid";
    case "waived":
      return "Waived";
  }
}

function normalizePhoneToWa(phone: string) {
  return phone.replace(/\D/g, "");
}

function localISODate(d = new Date()) {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function timeWindowStartMinutes(tw: string) {
  // expects “HH:MM - HH:MM”
  const m = tw.match(/(\d{2}):(\d{2})/);
  if (!m) return Number.POSITIVE_INFINITY;
  return Number(m[1]) * 60 + Number(m[2]);
}

function buildCustomerUpdateMessage(a: {
  fullName: string;
  trackingCode?: string;
  status: AppointmentStatus;
  date: string;
  timeWindow: string;
  method: "dropoff" | "pickup";
}) {
  const statusText = getStatusLabel(a.status);
  const methodText = a.method === "pickup" ? "Pickup & Delivery" : "Drop-off";
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const trackLink = a.trackingCode
    ? origin
      ? `${origin}/#/track?code=${encodeURIComponent(a.trackingCode)}`
      : `#/track?code=${encodeURIComponent(a.trackingCode)}`
    : null;

  const lines = [
    `Hi ${a.fullName},`,
    `This is LEEBROWN CLEANIT with an update on your order.`,
    `Status: ${statusText}`,
    a.trackingCode ? `Tracking code: ${a.trackingCode}` : null,
    trackLink ? `Track here: ${trackLink}` : null,
    `Booking: ${a.date || "—"} • ${a.timeWindow || "—"} (${methodText})`,
    "",
    "Thank you!",
    "LEEBROWN CLEANIT",
  ].filter(Boolean) as string[];

  return lines.join("\n");
}

function stars(rating: number) {
  const r = Math.max(0, Math.min(5, Math.round(rating)));
  return Array.from({ length: 5 }, (_, i) => i < r);
}

export function AdminPage() {
  const [tab, setTab] = useState<"appointments" | "reviews" | "settings">(
    "appointments"
  );

  // Shared UI
  const [error, setError] = useState<string | null>(null);

  // ── Appointments
  const initialAppointments = useMemo(() => loadCachedAppointments(), []);
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments);
  const [loadingAppointments, setLoadingAppointments] = useState(
    firebaseEnabled && Boolean(db) && initialAppointments.length === 0
  );
  const [queryText, setQueryText] = useState("");
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | "all">(
    "all"
  );
  const [hideCompleted, setHideCompleted] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<string, boolean>>({});

  const selectedIds = useMemo(
    () => Object.keys(selected).filter((id) => selected[id]),
    [selected]
  );

  const allSelected =
    appointments.length > 0 && selectedIds.length === appointments.length;

  // ── Reviews
  const initialReviews = useMemo(() => loadCachedReviews(), []);
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
  const [loadingReviews, setLoadingReviews] = useState(
    firebaseEnabled && Boolean(db) && initialReviews.length === 0
  );
  const [reviewQuery, setReviewQuery] = useState("");
  const [reviewStatusFilter, setReviewStatusFilter] = useState<
    ReviewStatus | "all"
  >("all");
  const [hideHiddenReviews, setHideHiddenReviews] = useState(true);
  const [selectedReviews, setSelectedReviews] = useState<Record<string, boolean>>(
    {}
  );

  // ── Settings (public website)
  const initialSettings = useMemo(() => loadCachedPublicSettings(), []);
  const [social, setSocial] = useState<SocialSettings>(initialSettings.social);
  const [contact, setContact] = useState<ContactSettings>(initialSettings.contact);
  const [loadingSettings, setLoadingSettings] = useState(
    firebaseEnabled && Boolean(db)
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);

  const selectedReviewIds = useMemo(
    () => Object.keys(selectedReviews).filter((id) => selectedReviews[id]),
    [selectedReviews]
  );

  const allSelectedReviews =
    reviews.length > 0 && selectedReviewIds.length === reviews.length;

  const loadAppointmentsOnce = async () => {
    const firestore = db;
    if (!firebaseEnabled || !firestore) return;
    setLoadingAppointments(true);
    setError(null);
    try {
      const q = query(
        collection(firestore, "appointments"),
        orderBy("createdAt", "desc")
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => toAppointment(d.id, d.data()));
      setAppointments(rows);
    } catch {
      setError("Could not load appointments. Please try again.");
    } finally {
      setLoadingAppointments(false);
    }
  };

  const loadReviewsOnce = async () => {
    const firestore = db;
    if (!firebaseEnabled || !firestore) return;
    setLoadingReviews(true);
    setError(null);
    try {
      const q = query(
        collection(firestore, "reviews"),
        orderBy("createdAt", "desc"),
        limit(200)
      );
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => toReview(d.id, d.data()));
      setReviews(rows);
    } catch {
      setError("Could not load reviews. Please try again.");
    } finally {
      setLoadingReviews(false);
    }
  };

  // Subscribe to appointments
  useEffect(() => {
    if (!firebaseEnabled || !db) {
      setLoadingAppointments(false);
      setError(
        "Firebase is not configured. Appointments cannot be loaded from Firestore."
      );
      return;
    }

    setLoadingAppointments(true);

    const q = query(
      collection(db, "appointments"),
      orderBy("createdAt", "desc")
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => toAppointment(d.id, d.data()));
        setAppointments(rows);
        cacheAppointments(rows);
        setLoadingAppointments(false);
      },
      () => {
        setError("Could not subscribe to appointments updates.");
        setLoadingAppointments(false);
      }
    );

    return () => unsub();
  }, []);

  // Subscribe to reviews
  useEffect(() => {
    if (!firebaseEnabled || !db) {
      setLoadingReviews(false);
      return;
    }

    setLoadingReviews(true);

    const q = query(
      collection(db, "reviews"),
      orderBy("createdAt", "desc"),
      limit(200)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => toReview(d.id, d.data()));
        setReviews(rows);
        cacheReviews(rows);
        setLoadingReviews(false);
      },
      () => {
        setError("Could not subscribe to reviews updates.");
        setLoadingReviews(false);
      }
    );

    return () => unsub();
  }, []);

  // Subscribe to public website settings (social links + business contact)
  useEffect(() => {
    if (!firebaseEnabled || !db) {
      setLoadingSettings(false);
      setSocial(SOCIAL_DEFAULTS);
      setContact(CONTACT_DEFAULTS);
      return;
    }

    setLoadingSettings(true);

    const settingsRef = doc(db, "settings", "public");
    const unsub = onSnapshot(
      settingsRef,
      (snap) => {
        const raw = snap.exists() ? (snap.data() as any) : null;
        const s = raw?.social ?? {};
        const c = raw?.contact ?? {};

        const nextSocial: SocialSettings = {
          instagram: {
            enabled: Boolean(s?.instagram?.enabled),
            url: typeof s?.instagram?.url === "string" ? s.instagram.url : "",
          },
          facebook: {
            enabled: Boolean(s?.facebook?.enabled),
            url: typeof s?.facebook?.url === "string" ? s.facebook.url : "",
          },
          twitter: {
            enabled: Boolean(s?.twitter?.enabled),
            url: typeof s?.twitter?.url === "string" ? s.twitter.url : "",
          },
          tiktok: {
            enabled: Boolean(s?.tiktok?.enabled),
            url: typeof s?.tiktok?.url === "string" ? s.tiktok.url : "",
          },
        };

        const nextContact: ContactSettings = {
          phoneDisplay:
            typeof c?.phoneDisplay === "string" && c.phoneDisplay.trim()
              ? c.phoneDisplay
              : CONTACT_DEFAULTS.phoneDisplay,
          phoneTel:
            typeof c?.phoneTel === "string" && c.phoneTel.trim()
              ? c.phoneTel
              : CONTACT_DEFAULTS.phoneTel,
          whatsappNumber:
            typeof c?.whatsappNumber === "string" && c.whatsappNumber.trim()
              ? c.whatsappNumber
              : CONTACT_DEFAULTS.whatsappNumber,
          emailPrimary:
            typeof c?.emailPrimary === "string" && c.emailPrimary.trim()
              ? c.emailPrimary
              : CONTACT_DEFAULTS.emailPrimary,
          emailSupport:
            typeof c?.emailSupport === "string" && c.emailSupport.trim()
              ? c.emailSupport
              : CONTACT_DEFAULTS.emailSupport,
        };

        setSocial(nextSocial);
        setContact(nextContact);
        cachePublicSettings({ social: nextSocial, contact: nextContact });
        setLoadingSettings(false);
      },
      () => {
        setLoadingSettings(false);
        setError("Could not load settings.");
      }
    );

    return () => unsub();
  }, []);

  const saveSettings = () => {
    if (!db) return;

    // Optimistic UI: show instant feedback and sync in the background.
    setSettingsStatus("Saving…");
    setSavingSettings(true);

    // Update cache immediately so refreshes don’t “lose” settings while loading
    cachePublicSettings({ social, contact });

    void setDoc(
      doc(db, "settings", "public"),
      {
        social,
        contact,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    )
      .then(() => {
        setSettingsStatus("Saved.");
        window.setTimeout(() => setSettingsStatus(null), 1500);
      })
      .catch((err) => {
        console.error("Admin settings save failed:", err);
        const code = typeof (err as any)?.code === "string" ? (err as any).code : "";
        const msg = typeof (err as any)?.message === "string" ? (err as any).message : "Unknown error";
        setSettingsStatus(`Could not save settings${code ? ` (${code})` : ""}. ${msg}`);
      })
      .finally(() => {
        setSavingSettings(false);
      });
  };
  const appointmentStats = useMemo(() => {
    const base: Record<AppointmentStatus, number> = {
      new: 0,
      in_progress: 0,
      ready: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const a of appointments) base[a.status] += 1;
    return base;
  }, [appointments]);

  const reviewStats = useMemo(() => {
    const base: Record<ReviewStatus, number> = {
      pending: 0,
      approved: 0,
      hidden: 0,
    };
    for (const r of reviews) base[r.status] += 1;
    return base;
  }, [reviews]);

  // ── Daily dashboard summary
  const todayKey = useMemo(() => localISODate(), []);
  const todayAppointments = useMemo(
    () => appointments.filter((a) => a.date === todayKey),
    [appointments, todayKey]
  );
  const todayOpen = useMemo(
    () => todayAppointments.filter((a) => a.status !== "completed" && a.status !== "cancelled"),
    [todayAppointments]
  );
  const todayPickups = useMemo(
    () => todayOpen.filter((a) => a.method === "pickup"),
    [todayOpen]
  );
  const todayDropoffs = useMemo(
    () => todayOpen.filter((a) => a.method === "dropoff"),
    [todayOpen]
  );
  const todayUnpaid = useMemo(
    () => todayOpen.filter((a) => a.paymentStatus === "unpaid" || a.paymentStatus === "partial"),
    [todayOpen]
  );
  const overdue = useMemo(
    () =>
      appointments.filter(
        (a) =>
          Boolean(a.date) &&
          a.date < todayKey &&
          a.status !== "completed" &&
          a.status !== "cancelled"
      ),
    [appointments, todayKey]
  );
  const todaySchedule = useMemo(() => {
    const list = [...todayOpen];
    list.sort((a, b) => timeWindowStartMinutes(a.timeWindow) - timeWindowStartMinutes(b.timeWindow));
    return list;
  }, [todayOpen]);

  const filteredAppointments = useMemo(() => {
    const q = queryText.trim().toLowerCase();

    return appointments.filter((a) => {
      if (hideCompleted && (a.status === "completed" || a.status === "cancelled"))
        return false;
      if (statusFilter !== "all" && a.status !== statusFilter) return false;

      if (!q) return true;
      const hay = [
        a.id,
        a.trackingCode ?? "",
        a.fullName,
        a.phone,
        a.email ?? "",
        a.address ?? "",
        a.notes ?? "",
        a.adminNote ?? "",
        a.services.join(","),
        a.method,
        a.date,
        a.timeWindow,
        a.status,
        a.paymentStatus,
        a.contacted ? "contacted" : "not contacted",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [appointments, queryText, statusFilter, hideCompleted]);

  const filteredReviews = useMemo(() => {
    const q = reviewQuery.trim().toLowerCase();

    return reviews
      .filter((r) => {
        if (hideHiddenReviews && r.status === "hidden") return false;
        if (reviewStatusFilter !== "all" && r.status !== reviewStatusFilter)
          return false;

        if (!q) return true;
        const hay = [
          r.id,
          r.name,
          r.message,
          r.status,
          r.featured ? "featured" : "",
          r.source,
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const f = Number(b.featured) - Number(a.featured);
        if (f !== 0) return f;
        const ta = a.createdAt ? a.createdAt.toMillis() : 0;
        const tb = b.createdAt ? b.createdAt.toMillis() : 0;
        return tb - ta;
      });
  }, [reviews, reviewQuery, reviewStatusFilter, hideHiddenReviews]);

  const updateAppointment = async (id: string, patch: Partial<Appointment>) => {
    const firestore = db;
    if (!firestore) return;

    // Find existing appointment to sync public tracking doc
    const existing = appointments.find((a) => a.id === id);
    const trackingCode = existing?.trackingCode;

    try {
      await updateDoc(doc(firestore, "appointments", id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });

      // Sync a public-safe tracking doc so customers can track without exposing PII.
      if (trackingCode) {
        const nextStatus = (patch.status ?? existing?.status ?? "new") as AppointmentStatus;
        const nextDate = (patch.date ?? existing?.date ?? "") as string;
        const nextTimeWindow = (patch.timeWindow ?? existing?.timeWindow ?? "") as string;
        const nextMethod = (patch.method ?? existing?.method ?? "dropoff") as "dropoff" | "pickup";
        const nextServices = (patch.services ?? existing?.services ?? []) as string[];

        await setDoc(
          doc(firestore, "tracking", trackingCode),
          {
            trackingCode,
            status: nextStatus,
            date: nextDate,
            timeWindow: nextTimeWindow,
            method: nextMethod,
            services: nextServices,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }
    } catch {
      setError("Could not update appointment. Please try again.");
    }
  };

  const deleteAppointment = async (id: string) => {
    const firestore = db;
    if (!firestore) return;
    const ok = window.confirm("Delete this appointment? This cannot be undone.");
    if (!ok) return;

    const existing = appointments.find((a) => a.id === id);
    const trackingCode = existing?.trackingCode;

    try {
      await deleteDoc(doc(firestore, "appointments", id));
      if (trackingCode) {
        // Best-effort cleanup of public tracking doc
        try {
          await deleteDoc(doc(firestore, "tracking", trackingCode));
        } catch {
          // ignore
        }
      }

      setSelected((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch {
      setError("Could not delete appointment.");
    }
  };

  const bulkUpdateStatus = async (status: AppointmentStatus) => {
    if (!db) return;
    if (selectedIds.length === 0) return;
    const ok = window.confirm(
      `Update ${selectedIds.length} appointment(s) to status: ${getStatusLabel(
        status
      )}?`
    );
    if (!ok) return;

    await Promise.all(selectedIds.map((id) => updateAppointment(id, { status })));
  };

  const bulkDelete = async () => {
    const firestore = db;
    if (!firestore) return;
    if (selectedIds.length === 0) return;
    const ok = window.confirm(
      `Delete ${selectedIds.length} appointment(s)? This cannot be undone.`
    );
    if (!ok) return;

    // Best-effort: delete tracking docs too
    const trackingCodes = selectedIds
      .map((id) => appointments.find((a) => a.id === id)?.trackingCode)
      .filter((c): c is string => typeof c === "string" && c.length > 0);

    await Promise.all([
      ...selectedIds.map((id) => deleteDoc(doc(firestore, "appointments", id))),
      ...trackingCodes.map((c) => deleteDoc(doc(firestore, "tracking", c))),
    ]);

    setSelected({});
  };

  const exportAppointmentsJson = () => {
    const blob = new Blob([JSON.stringify(filteredAppointments, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leebrown-appointments-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportReviewsJson = () => {
    const blob = new Blob([JSON.stringify(filteredReviews, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leebrown-reviews-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const copyAppointment = async (a: Appointment) => {
    const lines = [
      `Ref: ${a.id.slice(0, 8).toUpperCase()}`,
      a.trackingCode ? `Tracking: ${a.trackingCode}` : null,
      `Status: ${getStatusLabel(a.status)}`,
      `Payment: ${getPaymentLabel(a.paymentStatus)}`,
      `Contacted: ${a.contacted ? "Yes" : "No"}`,
      `Services: ${a.services.join(", ") || "—"}`,
      `Method: ${a.method === "pickup" ? "Pickup & Delivery" : "Drop-off"}`,
      `Schedule: ${a.date || "—"} • ${a.timeWindow || "—"}`,
      `Name: ${a.fullName}`,
      `Phone: ${a.phone}`,
      a.email ? `Email: ${a.email}` : null,
      a.address ? `Address: ${a.address}` : null,
      a.notes ? `Notes: ${a.notes}` : null,
      a.adminNote ? `Admin note: ${a.adminNote}` : null,
      `Created: ${formatTs(a.createdAt)}`,
      `Updated: ${formatTs(a.updatedAt)}`,
    ].filter(Boolean) as string[];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopiedId(a.id);
      window.setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore
    }
  };

  const updateReview = async (id: string, patch: Partial<Review>) => {
    const firestore = db;
    if (!firestore) return;
    try {
      await updateDoc(doc(firestore, "reviews", id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch {
      setError("Could not update review. Please try again.");
    }
  };

  const deleteReview = async (id: string) => {
    const firestore = db;
    if (!firestore) return;
    const ok = window.confirm("Delete this review? This cannot be undone.");
    if (!ok) return;

    try {
      await deleteDoc(doc(firestore, "reviews", id));
      setSelectedReviews((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch {
      setError("Could not delete review.");
    }
  };

  const bulkUpdateReviewStatus = async (status: ReviewStatus) => {
    if (!db) return;
    if (selectedReviewIds.length === 0) return;
    const ok = window.confirm(
      `Update ${selectedReviewIds.length} review(s) to: ${status}?`
    );
    if (!ok) return;

    await Promise.all(
      selectedReviewIds.map((id) => updateReview(id, { status }))
    );
  };

  const bulkDeleteReviews = async () => {
    const firestore = db;
    if (!firestore) return;
    if (selectedReviewIds.length === 0) return;
    const ok = window.confirm(
      `Delete ${selectedReviewIds.length} review(s)? This cannot be undone.`
    );
    if (!ok) return;

    await Promise.all(
      selectedReviewIds.map((id) => deleteDoc(doc(firestore, "reviews", id)))
    );
    setSelectedReviews({});
  };

  return (
    <main className="min-h-screen bg-white">
      {/* Header */}
      <section className="bg-brand-950 pt-28">
        <div className="mx-auto max-w-7xl px-6 pb-10 pt-10 lg:px-8">
          <a
            href="#/home"
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand-200 hover:text-white"
          >
            <ArrowLeft size={16} /> Back to Home
          </a>

          <div className="mt-5 max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">
              Admin
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold text-white sm:text-5xl">
              Admin Settings
            </h1>
            <p className="mt-4 text-brand-200">
              Manage appointments, moderate customer reviews, and update public website settings.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setTab("appointments")}
              className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors ${
                tab === "appointments"
                  ? "bg-white text-brand-900"
                  : "border border-white/20 bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <CalendarDays size={16} />
              Appointments ({appointments.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("reviews")}
              className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors ${
                tab === "reviews"
                  ? "bg-white text-brand-900"
                  : "border border-white/20 bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <Star size={16} />
              Reviews ({reviews.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("settings")}
              className={`inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition-colors ${
                tab === "settings"
                  ? "bg-white text-brand-900"
                  : "border border-white/20 bg-white/10 text-white hover:bg-white/15"
              }`}
            >
              <Settings size={16} />
              Settings
            </button>
          </div>
        </div>
      </section>

      {/* Content */}
      <section className="py-14">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          {error && (
            <div className="mb-6 flex items-start justify-between gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-rose-900">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 text-rose-700" size={18} />
                <p className="text-sm">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => setError(null)}
                className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200 hover:bg-rose-100"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {tab === "appointments" ? (
            <>
              {/* Daily Dashboard */}
              <div className="mb-8 grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-12 overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-100 bg-brand-50/40 px-6 py-5">
                    <div className="flex items-start gap-3">
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                        <ClipboardList size={20} />
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                          Daily Dashboard
                        </p>
                        <h2 className="mt-1 text-lg font-bold text-gray-900">
                          Today ({todayKey})
                        </h2>
                        <p className="mt-1 text-sm text-gray-600">
                          Quick view of today’s workload + pending reviews.
                        </p>
                      </div>
                    </div>

                    <a
                      href="#/track"
                      className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                      title="Open customer tracking page"
                    >
                      <ArrowLeft size={16} className="rotate-180" /> Track page
                    </a>
                  </div>

                  <div className="grid gap-4 px-6 py-6 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-5">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                            Today (open)
                          </p>
                          <p className="mt-2 text-3xl font-bold text-gray-900">{todayOpen.length}</p>
                          <p className="mt-1 text-sm text-gray-600">Excludes completed/cancelled</p>
                        </div>
                        <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-5">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                            Pickups
                          </p>
                          <p className="mt-2 text-3xl font-bold text-gray-900">{todayPickups.length}</p>
                          <p className="mt-1 text-sm text-gray-600">Pickup & delivery</p>
                        </div>
                        <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-5">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                            Drop-offs
                          </p>
                          <p className="mt-2 text-3xl font-bold text-gray-900">{todayDropoffs.length}</p>
                          <p className="mt-1 text-sm text-gray-600">In-store drop-off</p>
                        </div>
                        <div className="rounded-2xl border border-brand-200 bg-amber-50/60 p-5">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-amber-900">
                            Unpaid/Partial
                          </p>
                          <p className="mt-2 text-3xl font-bold text-amber-950">{todayUnpaid.length}</p>
                          <p className="mt-1 text-sm text-amber-900/80">Today’s open orders</p>
                        </div>
                        <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-5">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-rose-800">
                            Overdue
                          </p>
                          <p className="mt-2 text-3xl font-bold text-rose-950">{overdue.length}</p>
                          <p className="mt-1 text-sm text-rose-900/80">Before today & not completed</p>
                        </div>
                        <div className="rounded-2xl border border-brand-200 bg-white p-5">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                            Pending reviews
                          </p>
                          <p className="mt-2 text-3xl font-bold text-gray-900">{reviewStats.pending}</p>
                          <p className="mt-1 text-sm text-gray-600">Moderate in Reviews tab</p>
                        </div>
                      </div>
                    </div>

                    <div className="lg:col-span-5">
                      <div className="rounded-2xl border border-brand-200 bg-white p-5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                              Today’s schedule
                            </p>
                            <p className="mt-1 text-sm text-gray-600">
                              Sorted by time window start
                            </p>
                          </div>
                          <div className="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-200">
                            <Bell size={14} /> Notify
                          </div>
                        </div>

                        {todaySchedule.length === 0 ? (
                          <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/30 px-4 py-4 text-sm text-gray-700">
                            No appointments scheduled for today.
                          </div>
                        ) : (
                          <div className="mt-4 space-y-3">
                            {todaySchedule.slice(0, 8).map((a) => {
                              const msg = buildCustomerUpdateMessage(a);
                              const wa = normalizePhoneToWa(a.phone);
                              const waLink = wa
                                ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`
                                : undefined;
                              const subject = `LEEBROWN CLEANIT update${a.trackingCode ? ` (${a.trackingCode})` : ""}`;
                              const mailto = a.email
                                ? `mailto:${a.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg)}`
                                : undefined;

                              return (
                                <div key={a.id} className="rounded-xl border border-brand-100 bg-brand-50/30 p-4">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold text-gray-900">
                                        {a.timeWindow || "—"} • {a.fullName}
                                      </p>
                                      <p className="mt-1 text-xs text-gray-600">
                                        {getStatusLabel(a.status)}{a.trackingCode ? ` • ${a.trackingCode}` : ""}
                                      </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                      {waLink && (
                                        <a
                                          href={waLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={() => void updateAppointment(a.id, { contacted: true })}
                                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
                                          title="WhatsApp"
                                        >
                                          <MessageCircle size={16} />
                                        </a>
                                      )}
                                      {mailto && (
                                        <a
                                          href={mailto}
                                          onClick={() => void updateAppointment(a.id, { contacted: true })}
                                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
                                          title="Email"
                                        >
                                          <Mail size={16} />
                                        </a>
                                      )}
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            await navigator.clipboard.writeText(msg);
                                          } catch {
                                            // ignore
                                          }
                                        }}
                                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
                                        title="Copy message"
                                      >
                                        <ClipboardCopy size={16} />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                            {todaySchedule.length > 8 && (
                              <p className="text-xs text-gray-500">
                                Showing first 8 items.
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Appointments Controls */}
              <div className="flex flex-col gap-4 rounded-2xl border border-brand-200 bg-brand-50/30 p-6 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                      <Search
                        size={18}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-500"
                      />
                      <input
                        value={queryText}
                        onChange={(e) => setQueryText(e.target.value)}
                        className="w-full rounded-xl border border-brand-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:w-[360px]"
                        placeholder="Search tracking code, name, phone, service, status..."
                      />
                    </div>

                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(
                          e.target.value as AppointmentStatus | "all"
                        )
                      }
                      className="rounded-xl border border-brand-200 bg-white px-3 py-2.5 text-sm font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      aria-label="Filter by status"
                    >
                      <option value="all">All statuses</option>
                      <option value="new">New</option>
                      <option value="in_progress">In progress</option>
                      <option value="ready">Ready</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    <label className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800">
                      <input
                        type="checkbox"
                        checked={hideCompleted}
                        onChange={(e) => setHideCompleted(e.target.checked)}
                        className="h-4 w-4 accent-[color:var(--color-brand-700)]"
                      />
                      Hide completed/cancelled
                    </label>

                    <button
                      type="button"
                      onClick={loadAppointmentsOnce}
                      className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                    >
                      <RefreshCcw size={16} /> Refresh
                    </button>

                    <button
                      type="button"
                      onClick={exportAppointmentsJson}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                    >
                      <Download size={16} /> Export JSON
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      Total: <b>{appointments.length}</b>
                    </span>
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      New: <b>{appointmentStats.new}</b>
                    </span>
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      In progress: <b>{appointmentStats.in_progress}</b>
                    </span>
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      Ready: <b>{appointmentStats.ready}</b>
                    </span>
                  </div>
                </div>

                {/* Bulk actions */}
                <div className="flex flex-col gap-3 border-t border-brand-200/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-800">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSelected(
                            checked
                              ? Object.fromEntries(
                                  appointments.map((a) => [a.id, true])
                                )
                              : {}
                          );
                        }}
                        className="h-4 w-4 accent-[color:var(--color-brand-700)]"
                      />
                      Select all
                    </label>

                    <span className="text-sm text-gray-600">
                      Selected: <b>{selectedIds.length}</b>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      defaultValue=""
                      onChange={(e) => {
                        const v = e.target.value as AppointmentStatus;
                        if (!v) return;
                        void bulkUpdateStatus(v);
                        e.currentTarget.value = "";
                      }}
                    >
                      <option value="" disabled>
                        Bulk set status…
                      </option>
                      <option value="new">New</option>
                      <option value="in_progress">In progress</option>
                      <option value="ready">Ready</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void bulkDelete()}
                      disabled={selectedIds.length === 0}
                      className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 size={16} /> Bulk delete
                    </button>
                  </div>
                </div>
              </div>

              {/* Appointments List */}
              <div className="mt-8">
                <div>
                  <h2 className="font-display text-2xl font-bold text-gray-900">
                    Appointments
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    {loadingAppointments
                      ? "Loading…"
                      : `${filteredAppointments.length} shown`}
                  </p>
                </div>

                {!loadingAppointments && filteredAppointments.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-brand-200 bg-white p-10 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-brand-200">
                      <CalendarDays size={24} />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-gray-900">
                      No appointments found
                    </h3>
                    <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600">
                      New bookings will appear here automatically when customers confirm a booking.
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    {filteredAppointments.map((a) => {
                      const msg = buildCustomerUpdateMessage(a);
                      const wa = normalizePhoneToWa(a.phone);
                      const waLink = wa
                        ? `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`
                        : undefined;
                      const subject = `LEEBROWN CLEANIT update${a.trackingCode ? ` (${a.trackingCode})` : ""}`;
                      const mailto = a.email
                        ? `mailto:${a.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg)}`
                        : undefined;

                      return (
                        <div
                          key={a.id}
                          className="overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-brand-100 bg-brand-50/40 px-6 py-5">
                            <div className="flex items-start gap-3">
                              <label className="mt-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(selected[a.id])}
                                  onChange={(e) =>
                                    setSelected((prev) => ({
                                      ...prev,
                                      [a.id]: e.target.checked,
                                    }))
                                  }
                                  className="h-4 w-4 accent-[color:var(--color-brand-700)]"
                                  aria-label={`Select appointment ${a.id}`}
                                />
                              </label>
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                                  Ref {a.id.slice(0, 8).toUpperCase()}
                                  {a.trackingCode ? ` • Track ${a.trackingCode}` : ""}
                                </p>
                                <p className="mt-1 text-lg font-bold text-gray-900">
                                  {a.fullName}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-gray-600">
                                  <span className="inline-flex items-center gap-1">
                                    <Phone
                                      size={14}
                                      className="text-brand-500"
                                    />{" "}
                                    {a.phone}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <UserRound
                                      size={14}
                                      className="text-brand-500"
                                    />
                                    {a.method === "pickup" ? "Pickup" : "Drop-off"}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-2">
                              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-brand-900 ring-1 ring-brand-200">
                                <CalendarDays
                                  size={14}
                                  className="text-brand-700"
                                />
                                {formatDate(a.date)} • {a.timeWindow || "—"}
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2">
                                <select
                                  value={a.status}
                                  onChange={(e) =>
                                    void updateAppointment(a.id, {
                                      status: e.target.value as AppointmentStatus,
                                    })
                                  }
                                  className="rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                  aria-label="Update status"
                                >
                                  {(
                                    [
                                      "new",
                                      "in_progress",
                                      "ready",
                                      "completed",
                                      "cancelled",
                                    ] as AppointmentStatus[]
                                  ).map((s) => (
                                    <option key={s} value={s}>
                                      {getStatusLabel(s)}
                                    </option>
                                  ))}
                                </select>

                                <select
                                  value={a.paymentStatus}
                                  onChange={(e) =>
                                    void updateAppointment(a.id, {
                                      paymentStatus: e.target.value as PaymentStatus,
                                    })
                                  }
                                  className="rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                  aria-label="Update payment status"
                                >
                                  {(
                                    [
                                      "unpaid",
                                      "partial",
                                      "paid",
                                      "waived",
                                    ] as PaymentStatus[]
                                  ).map((s) => (
                                    <option key={s} value={s}>
                                      {getPaymentLabel(s)}
                                    </option>
                                  ))}
                                </select>

                                <button
                                  type="button"
                                  onClick={() =>
                                    void updateAppointment(a.id, {
                                      contacted: !a.contacted,
                                    })
                                  }
                                  className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                    a.contacted
                                      ? "border-green-200 bg-green-50 text-green-800 hover:bg-green-100"
                                      : "border-brand-200 bg-white text-gray-800 hover:bg-brand-50"
                                  }`}
                                  aria-label="Toggle contacted"
                                  title="Toggle contacted"
                                >
                                  <CheckCircle2 size={14} />
                                  {a.contacted ? "Contacted" : "Not contacted"}
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="px-6 py-5">
                            <div className="flex flex-wrap gap-2">
                              {a.services.map((s) => (
                                <span
                                  key={s}
                                  className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-200"
                                >
                                  {s}
                                </span>
                              ))}
                            </div>

                            <div className="mt-4 grid gap-2 text-sm text-gray-700">
                              {a.address && (
                                <p>
                                  <span className="font-semibold text-gray-900">
                                    Address:
                                  </span>{" "}
                                  {a.address}
                                </p>
                              )}
                              {a.email && (
                                <p>
                                  <span className="font-semibold text-gray-900">
                                    Email:
                                  </span>{" "}
                                  {a.email}
                                </p>
                              )}
                              {a.notes && (
                                <p>
                                  <span className="font-semibold text-gray-900">
                                    Customer notes:
                                  </span>{" "}
                                  {a.notes}
                                </p>
                              )}
                            </div>

                            <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/30 p-4">
                              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                                Admin note
                              </p>
                              <textarea
                                value={a.adminNote ?? ""}
                                onChange={(e) =>
                                  setAppointments((prev) =>
                                    prev.map((x) =>
                                      x.id === a.id
                                        ? { ...x, adminNote: e.target.value }
                                        : x
                                    )
                                  )
                                }
                                onBlur={(e) =>
                                  void updateAppointment(a.id, {
                                    adminNote: e.target.value.trim() || null,
                                  })
                                }
                                rows={3}
                                className="mt-2 w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                placeholder="Internal notes (not visible to customer)"
                              />
                              <p className="mt-2 text-xs text-gray-500">
                                Saves automatically when you click out.
                              </p>
                            </div>

                            <div className="mt-5 flex flex-wrap gap-3">
                              <button
                                type="button"
                                onClick={() => void copyAppointment(a)}
                                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                              >
                                <ClipboardCopy size={16} />
                                {copiedId === a.id ? "Copied" : "Copy"}
                              </button>

                              {waLink && (
                                <a
                                  href={waLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => void updateAppointment(a.id, { contacted: true })}
                                  className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                                  title="Send status update via WhatsApp"
                                >
                                  <MessageCircle size={16} /> WhatsApp Update
                                </a>
                              )}

                              {mailto && (
                                <a
                                  href={mailto}
                                  onClick={() => void updateAppointment(a.id, { contacted: true })}
                                  className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                                  title="Send status update via email"
                                >
                                  <Mail size={16} /> Email Update
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(msg);
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                                title="Copy update message"
                              >
                                <ClipboardCopy size={16} /> Copy Update
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void updateAppointment(a.id, {
                                    status: "completed",
                                  })
                                }
                                className="inline-flex items-center gap-2 rounded-xl border border-green-200 bg-white px-4 py-2.5 text-sm font-semibold text-green-700 transition-colors hover:bg-green-50"
                              >
                                <CheckCircle2 size={16} /> Mark Completed
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  void updateAppointment(a.id, {
                                    paymentStatus: "paid",
                                  })
                                }
                                className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                                title="Mark payment as paid"
                              >
                                <CreditCard size={16} /> Paid
                              </button>

                              <button
                                type="button"
                                onClick={() => void deleteAppointment(a.id)}
                                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50"
                              >
                                <Trash2 size={16} /> Delete
                              </button>
                            </div>

                            <p className="mt-4 text-xs text-gray-500">
                              Created: {formatTs(a.createdAt)} • Updated: {formatTs(a.updatedAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : tab === "reviews" ? (
            <>
              {/* Reviews Controls */}
              <div className="flex flex-col gap-4 rounded-2xl border border-brand-200 bg-brand-50/30 p-6 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="relative">
                      <Search
                        size={18}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-brand-500"
                      />
                      <input
                        value={reviewQuery}
                        onChange={(e) => setReviewQuery(e.target.value)}
                        className="w-full rounded-xl border border-brand-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100 sm:w-[360px]"
                        placeholder="Search reviews…"
                      />
                    </div>

                    <select
                      value={reviewStatusFilter}
                      onChange={(e) =>
                        setReviewStatusFilter(
                          e.target.value as ReviewStatus | "all"
                        )
                      }
                      className="rounded-xl border border-brand-200 bg-white px-3 py-2.5 text-sm font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      aria-label="Filter by review status"
                    >
                      <option value="all">All</option>
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="hidden">Hidden</option>
                    </select>

                    <label className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800">
                      <input
                        type="checkbox"
                        checked={hideHiddenReviews}
                        onChange={(e) => setHideHiddenReviews(e.target.checked)}
                        className="h-4 w-4 accent-[color:var(--color-brand-700)]"
                      />
                      Hide hidden
                    </label>

                    <button
                      type="button"
                      onClick={loadReviewsOnce}
                      className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                    >
                      <RefreshCcw size={16} /> Refresh
                    </button>

                    <button
                      type="button"
                      onClick={exportReviewsJson}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                    >
                      <Download size={16} /> Export JSON
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      Pending: <b>{reviewStats.pending}</b>
                    </span>
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      Approved: <b>{reviewStats.approved}</b>
                    </span>
                    <span className="rounded-full bg-white px-3 py-1.5 text-brand-900 ring-1 ring-brand-200">
                      Hidden: <b>{reviewStats.hidden}</b>
                    </span>
                  </div>
                </div>

                {/* Bulk actions */}
                <div className="flex flex-col gap-3 border-t border-brand-200/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-800">
                      <input
                        type="checkbox"
                        checked={allSelectedReviews}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSelectedReviews(
                            checked
                              ? Object.fromEntries(reviews.map((r) => [r.id, true]))
                              : {}
                          );
                        }}
                        className="h-4 w-4 accent-[color:var(--color-brand-700)]"
                      />
                      Select all
                    </label>

                    <span className="text-sm text-gray-600">
                      Selected: <b>{selectedReviewIds.length}</b>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      className="rounded-xl border border-brand-200 bg-white px-3 py-2 text-sm font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                      defaultValue=""
                      onChange={(e) => {
                        const v = e.target.value as ReviewStatus;
                        if (!v) return;
                        void bulkUpdateReviewStatus(v);
                        e.currentTarget.value = "";
                      }}
                    >
                      <option value="" disabled>
                        Bulk set status…
                      </option>
                      <option value="pending">Pending</option>
                      <option value="approved">Approved</option>
                      <option value="hidden">Hidden</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => void bulkDeleteReviews()}
                      disabled={selectedReviewIds.length === 0}
                      className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <Trash2 size={16} /> Bulk delete
                    </button>
                  </div>
                </div>
              </div>

              {/* Reviews List */}
              <div className="mt-8">
                <div>
                  <h2 className="font-display text-2xl font-bold text-gray-900">
                    Reviews
                  </h2>
                  <p className="mt-1 text-sm text-gray-600">
                    {loadingReviews ? "Loading…" : `${filteredReviews.length} shown`}
                  </p>
                </div>

                {!loadingReviews && filteredReviews.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-brand-200 bg-white p-10 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-700 ring-1 ring-brand-200">
                      <Star size={24} />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-gray-900">
                      No reviews found
                    </h3>
                    <p className="mx-auto mt-2 max-w-xl text-sm text-gray-600">
                      Reviews submitted by customers will show up here for approval.
                    </p>
                  </div>
                ) : (
                  <div className="mt-6 grid gap-6 lg:grid-cols-2">
                    {filteredReviews.map((r) => {
                      const created = r.createdAt ? r.createdAt.toDate() : null;
                      return (
                        <div
                          key={r.id}
                          className="overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm"
                        >
                          <div className="flex items-start justify-between gap-4 border-b border-brand-100 bg-brand-50/40 px-6 py-5">
                            <div className="flex items-start gap-3">
                              <label className="mt-1">
                                <input
                                  type="checkbox"
                                  checked={Boolean(selectedReviews[r.id])}
                                  onChange={(e) =>
                                    setSelectedReviews((prev) => ({
                                      ...prev,
                                      [r.id]: e.target.checked,
                                    }))
                                  }
                                  className="h-4 w-4 accent-[color:var(--color-brand-700)]"
                                  aria-label={`Select review ${r.id}`}
                                />
                              </label>
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                                  {r.status.toUpperCase()}
                                  {r.featured ? " • FEATURED" : ""}
                                </p>
                                <p className="mt-1 text-lg font-bold text-gray-900">
                                  {r.name}
                                </p>
                                <div className="mt-1 flex items-center gap-1" aria-label={`${r.rating} out of 5`}>
                                  {stars(r.rating).map((on, idx) => (
                                    <Star
                                      key={idx}
                                      size={16}
                                      className={on ? "text-accent-500" : "text-brand-200"}
                                      fill={on ? "currentColor" : "none"}
                                    />
                                  ))}
                                </div>
                                <p className="mt-2 text-xs text-gray-500">
                                  {created
                                    ? created.toLocaleDateString(undefined, {
                                        year: "numeric",
                                        month: "short",
                                        day: "numeric",
                                      })
                                    : "—"}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-2">
                              <select
                                value={r.status}
                                onChange={(e) =>
                                  void updateReview(r.id, {
                                    status: e.target.value as ReviewStatus,
                                  })
                                }
                                className="rounded-xl border border-brand-200 bg-white px-3 py-2 text-xs font-semibold text-gray-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                aria-label="Update review status"
                              >
                                <option value="pending">Pending</option>
                                <option value="approved">Approved</option>
                                <option value="hidden">Hidden</option>
                              </select>

                              <button
                                type="button"
                                onClick={() =>
                                  void updateReview(r.id, {
                                    featured: !r.featured,
                                  })
                                }
                                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                  r.featured
                                    ? "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                    : "border-brand-200 bg-white text-gray-800 hover:bg-brand-50"
                                }`}
                                title="Toggle featured"
                              >
                                {r.featured ? (
                                  <EyeOff size={14} />
                                ) : (
                                  <Eye size={14} />
                                )}
                                {r.featured ? "Featured" : "Feature"}
                              </button>
                            </div>
                          </div>

                          <div className="px-6 py-5">
                            <p className="text-sm leading-relaxed text-gray-700">
                              {r.message}
                            </p>

                            <div className="mt-5 flex flex-wrap gap-3">
                              <button
                                type="button"
                                onClick={() => void updateReview(r.id, { status: "approved" })}
                                className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                              >
                                <CheckCircle2 size={16} /> Approve
                              </button>

                              <button
                                type="button"
                                onClick={() => void updateReview(r.id, { status: "hidden" })}
                                className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                              >
                                <EyeOff size={16} /> Hide
                              </button>

                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(
                                      `${r.name} (${r.rating}/5)\n${r.message}`
                                    );
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                              >
                                <ClipboardCopy size={16} /> Copy
                              </button>

                              <button
                                type="button"
                                onClick={() => void deleteReview(r.id)}
                                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2.5 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-50"
                              >
                                <Trash2 size={16} /> Delete
                              </button>
                            </div>

                            <p className="mt-4 text-xs text-gray-500">
                              Created: {formatTs(r.createdAt)} • Updated: {formatTs(r.updatedAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="rounded-2xl border border-brand-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-brand-100 bg-brand-50/40 px-6 py-5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <Settings size={20} />
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                        Public Website
                      </p>
                      <h2 className="mt-1 text-lg font-bold text-gray-900">
                        Business Settings
                      </h2>
                      <p className="mt-1 text-sm text-gray-600">
                        Update your public contact details and social media links. You can also hide/show each social icon on the website.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSocial(SOCIAL_DEFAULTS);
                        setContact(CONTACT_DEFAULTS);
                        setSettingsStatus(null);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                      title="Reset to defaults"
                    >
                      <RefreshCcw size={16} /> Reset
                    </button>

                    <button
                      type="button"
                      disabled={savingSettings || loadingSettings}
                      onClick={() => void saveSettings()}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {savingSettings ? "Saving…" : "Save"}
                    </button>
                  </div>
                </div>

                <div className="px-6 py-6">
                  {loadingSettings ? (
                    <p className="text-sm text-gray-600">Loading settings…</p>
                  ) : (
                    <div className="grid gap-6 lg:grid-cols-2">
                      {/* Contact settings */}
                      <div className="rounded-2xl border border-brand-200 bg-white p-6">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                            <Phone size={20} />
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                              Public Contact
                            </p>
                            <h3 className="mt-1 text-lg font-bold text-gray-900">
                              Phone, WhatsApp & Email
                            </h3>
                            <p className="mt-1 text-sm text-gray-600">
                              These details will be shown across the website (Navbar, Footer, Contact page).
                            </p>
                          </div>
                        </div>

                        <div className="mt-6 grid gap-4">
                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              Phone (display)
                            </label>
                            <input
                              value={contact.phoneDisplay}
                              onChange={(e) => setContact((p) => ({ ...p, phoneDisplay: e.target.value }))}
                              className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                              placeholder="+27 60 699 5820"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              Phone (tel link)
                            </label>
                            <input
                              value={contact.phoneTel}
                              onChange={(e) => setContact((p) => ({ ...p, phoneTel: e.target.value }))}
                              className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                              placeholder="+27606995820"
                            />
                            <p className="mt-2 text-xs text-gray-500">
                              Tip: Use international format without spaces.
                            </p>
                          </div>

                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              WhatsApp number
                            </label>
                            <input
                              value={contact.whatsappNumber}
                              onChange={(e) => setContact((p) => ({ ...p, whatsappNumber: e.target.value }))}
                              className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                              placeholder="27606995820"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              Primary email
                            </label>
                            <div className="relative">
                              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-500" />
                              <input
                                value={contact.emailPrimary}
                                onChange={(e) => setContact((p) => ({ ...p, emailPrimary: e.target.value }))}
                                className="w-full rounded-xl border border-brand-200 bg-white py-3 pl-11 pr-4 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                placeholder="info@yourbusiness.co.za"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-sm font-medium text-gray-700">
                              Support email
                            </label>
                            <div className="relative">
                              <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-500" />
                              <input
                                value={contact.emailSupport}
                                onChange={(e) => setContact((p) => ({ ...p, emailSupport: e.target.value }))}
                                className="w-full rounded-xl border border-brand-200 bg-white py-3 pl-11 pr-4 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                placeholder="support@yourbusiness.co.za"
                              />
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Social settings */}
                      <div className="rounded-2xl border border-brand-200 bg-white p-6">
                        <div className="flex items-start gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-800 ring-1 ring-brand-200">
                            <Link2 size={20} />
                          </div>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                              Social Media
                            </p>
                            <h3 className="mt-1 text-lg font-bold text-gray-900">
                              Social Links & Visibility
                            </h3>
                            <p className="mt-1 text-sm text-gray-600">
                              Enabled icons will appear on the public website (Footer + Contact page).
                            </p>
                          </div>
                        </div>

                        <div className="mt-6 grid gap-4">
                          {SOCIAL_PLATFORMS.map((p) => {
                            const Icon = p.icon;
                            const entry = social[p.key];
                            const enabled = Boolean(entry?.enabled);
                            const url = entry?.url ?? "";

                            return (
                              <div key={p.key} className="rounded-2xl border border-brand-200 bg-brand-50/20 p-5">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="flex items-start gap-3">
                                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-brand-800 ring-1 ring-brand-200">
                                      <Icon size={20} />
                                    </div>
                                    <div>
                                      <p className="font-bold text-gray-900">{p.label}</p>
                                      <p className="mt-1 text-sm text-gray-600">
                                        Show / hide this icon.
                                      </p>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSocial((prev) => ({
                                        ...prev,
                                        [p.key]: {
                                          ...prev[p.key],
                                          enabled: !prev[p.key].enabled,
                                        },
                                      }))
                                    }
                                    className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                                      enabled
                                        ? "border-green-200 bg-green-50 text-green-800 hover:bg-green-100"
                                        : "border-brand-200 bg-white text-gray-800 hover:bg-brand-50"
                                    }`}
                                    title={enabled ? "Disable" : "Enable"}
                                  >
                                    {enabled ? (
                                      <ToggleRight size={18} />
                                    ) : (
                                      <ToggleLeft size={18} />
                                    )}
                                    {enabled ? "Enabled" : "Disabled"}
                                  </button>
                                </div>

                                <div className="mt-4">
                                  <label className="mb-1 block text-sm font-medium text-gray-700">
                                    Link URL
                                  </label>
                                  <div className="relative">
                                    <Link2
                                      size={16}
                                      className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-500"
                                    />
                                    <input
                                      value={url}
                                      onChange={(e) =>
                                        setSocial((prev) => ({
                                          ...prev,
                                          [p.key]: { ...prev[p.key], url: e.target.value },
                                        }))
                                      }
                                      type="url"
                                      placeholder={p.placeholder}
                                      className="w-full rounded-xl border border-brand-200 bg-white py-3 pl-11 pr-4 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                                    />
                                  </div>
                                  {enabled && !url.trim() && (
                                    <p className="mt-2 text-xs text-amber-700">
                                      Add a URL to show this icon publicly.
                                    </p>
                                  )}
                                  {url.trim() && (
                                    <a
                                      href={url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="mt-3 inline-flex items-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                                    >
                                      Preview <ArrowLeft size={16} className="rotate-180" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {settingsStatus && (
                    <div className="mt-6 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
                      {settingsStatus}
                    </div>
                  )}

                  <div className="mt-6 rounded-2xl border border-brand-200 bg-brand-50/30 p-5 text-sm text-gray-700">
                    <p className="font-semibold text-gray-900">Where these settings are used</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5">
                      <li>Navbar (phone + WhatsApp)</li>
                      <li>Footer (phone/email + social icons)</li>
                      <li>Contact page (Visit/Call/Email + Follow Us icons)</li>
                    </ul>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
