import { useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { AdminPage } from "./pages/AdminPage";
import {
  auth,
  db,
  firebaseEnabled,
  googleProvider,
} from "./lib/firebase";
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Droplets,
  Eye,
  EyeOff,
  Facebook,
  Instagram,
  Leaf,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  ShieldCheck,
  Shirt,
  Sparkles,
  Star,
  Truck,
  Twitter,
  UserRound,
  Wind,
  X,
  Zap,
} from "lucide-react";
import { TikTokIcon } from "./components/TikTokIcon";

/* ─── Hook: scroll-triggered visibility ─── */
function useInView(threshold = 0.12) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [threshold]);
  return { ref, visible };
}

/* ─── Data ─── */
const NAV_LINKS = [
  { label: "Home", href: "#/home" },
  { label: "Services", href: "#/services" },
  { label: "Pricing", href: "#/pricing" },
  { label: "Track Order", href: "#/track" },
  { label: "Our Work", href: "#/ourwork" },
  { label: "About", href: "#/about" },
  { label: "Reviews", href: "#/reviews" },
  { label: "Contact", href: "#/contact" },
];

const ADMIN_ALLOWED_EMAILS = new Set(
  ["ngwewelisane@gmail.com", "jayteca15@gmail.com"].map((e) => e.toLowerCase())
);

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

type SocialIconComponent = ComponentType<{ size?: number; className?: string }>;

const SOCIAL_PLATFORMS: {
  key: SocialKey;
  label: string;
  icon: SocialIconComponent;
}[] = [
  { key: "instagram", label: "Instagram", icon: Instagram },
  { key: "facebook", label: "Facebook", icon: Facebook },
  { key: "twitter", label: "Twitter / X", icon: Twitter },
  { key: "tiktok", label: "TikTok", icon: TikTokIcon },
];

const PUBLIC_SETTINGS_CACHE_KEY = "leebrown_cleanit_public_settings_v2";

function safeJsonParse(raw: string | null): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function loadCachedPublicSettings(): {
  social: SocialSettings;
  contact: ContactSettings;
} {
  const parsed = safeJsonParse(localStorage.getItem(PUBLIC_SETTINGS_CACHE_KEY));
  const social = parsed?.social ?? parsed;
  const contact = parsed?.contact;

  const s = social ?? {};
  const c = contact ?? {};

  return {
    social: {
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
    },
    contact: {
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
    },
  };
}

function cachePublicSettings(next: {
  social: SocialSettings;
  contact: ContactSettings;
}) {
  try {
    localStorage.setItem(
      PUBLIC_SETTINGS_CACHE_KEY,
      JSON.stringify({ ...next, cachedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

function waLink(whatsappNumber: string) {
  return `https://wa.me/${whatsappNumber.replace(/\D/g, "")}`;
}

function waPrefill(whatsappNumber: string, text: string) {
  return `${waLink(whatsappNumber)}?text=${encodeURIComponent(text)}`;
}

interface ServiceItem {
  name: string;
  detail?: string;
  price: string;
}

interface ServiceCategory {
  title: string;
  icon: typeof Droplets;
  color: string;
  bgColor: string;
  borderColor: string;
  items: ServiceItem[];
}

const SERVICES: ServiceCategory[] = [
  {
    title: "Wash & Fold",
    icon: Droplets,
    color: "text-brand-600",
    bgColor: "bg-brand-50",
    borderColor: "border-brand-200",
    items: [
      { name: "Standard Wash", detail: "Min 3kg", price: "R35/kg" },
      { name: "Premium Wash", detail: "Delicates included", price: "R45/kg" },
      { name: "Heavy Items", detail: "Jeans, Towels", price: "R40/kg" },
      {
        name: "Express Wash (Same Day)",
        detail: "Before 10am",
        price: "R55/kg",
      },
    ],
  },
  {
    title: "Dry Cleaning",
    icon: Wind,
    color: "text-brand-700",
    bgColor: "bg-brand-100",
    borderColor: "border-brand-300",
    items: [
      { name: "Suit (2-piece)", price: "R180" },
      { name: "Suit (3-piece)", price: "R250" },
      { name: "Dress", detail: "Standard", price: "R120" },
      { name: "Evening Gown", detail: "Beaded/Formal", price: "R250" },
      { name: "Jacket/Blazer", price: "R95" },
      { name: "Trousers", price: "R75" },
      { name: "Coat/Overcoat", price: "R150" },
      { name: "Tie", price: "R45" },
    ],
  },
  {
    title: "Bedding & Large Items",
    icon: Sparkles,
    color: "text-brand-600",
    bgColor: "bg-brand-50",
    borderColor: "border-brand-200",
    items: [
      { name: "Single Duvet", price: "R120" },
      { name: "Double Duvet", price: "R150" },
      { name: "King Duvet", price: "R180" },
      { name: "Blanket (Small)", price: "R80" },
      { name: "Blanket (Large)", price: "R120" },
      { name: "Curtains", price: "R45/m²" },
      { name: "Pillows (each)", price: "R60" },
    ],
  },
  {
    title: "Shirts & Ironing",
    icon: Shirt,
    color: "text-brand-700",
    bgColor: "bg-brand-100",
    borderColor: "border-brand-300",
    items: [
      { name: "Business Shirt", detail: "Wash & Iron", price: "R35" },
      { name: "Casual Shirt", price: "R30" },
      { name: "T-Shirt", price: "R20" },
      { name: "Ironing Only", detail: "Per item", price: "R20" },
      { name: "Bulk Ironing", detail: "10+ items", price: "R15/item" },
    ],
  },
];

const FEATURES = [
  {
    icon: Clock,
    title: "Quick Turnaround",
    desc: "Standard 24-48 hour service with same-day express available before 10am",
  },
  {
    icon: ShieldCheck,
    title: "Garment Care Guarantee",
    desc: "Your clothes are treated with the utmost care — we guarantee quality results",
  },
  {
    icon: Leaf,
    title: "Eco-Friendly",
    desc: "We use biodegradable detergents and energy-efficient machines",
  },
  {
    icon: Truck,
    title: "Free Pickup & Delivery",
    desc: "Convenient collection and drop-off service for orders over R200",
  },
];

/* ─── Components ─── */

function Navbar({
  onOpenBooking,
  contact,
}: {
  onOpenBooking: () => void;
  contact: ContactSettings;
}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const whatsappPrefill = useMemo(
    () =>
      waPrefill(contact.whatsappNumber, "Hi LEEBROWN CLEANIT, I’d like to book a service."),
    [contact.whatsappNumber]
  );

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", h);
    return () => window.removeEventListener("scroll", h);
  }, []);

  useEffect(() => {
    const onHash = () => setOpen(false);
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? "bg-white/95 backdrop-blur-md shadow-lg shadow-black/5"
          : "bg-transparent"
      }`}
    >
      <div className="relative z-50 mx-auto flex max-w-7xl items-center justify-between gap-4 px-6 py-4 lg:px-8">
        <a href="#/home" className="flex items-center gap-2">
          <img
            src="/logo.jpeg"
            alt="LEEBROWN CLEANIT Logo"
            className="h-10 w-10 rounded-xl object-cover"
          />
          <span
            className={`hidden text-lg font-bold tracking-[0.1em] sm:inline ${
              scrolled ? "text-brand-900" : "text-white"
            }`}
          >
            LEEBROWN <span className="text-brand-400">CLEANIT</span>
          </span>
        </a>

        <div className="flex items-center gap-2 sm:gap-3">
          <a
            href={`tel:${contact.phoneTel}`}
            className={`hidden h-11 w-11 items-center justify-center rounded-full border text-sm font-semibold transition-all sm:inline-flex ${
              scrolled
                ? "border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
                : "border-white/20 bg-white/10 text-white hover:bg-white/15"
            }`}
            aria-label={`Call ${contact.phoneDisplay}`}
            title={`Call ${contact.phoneDisplay}`}
          >
            <Phone size={18} />
          </a>

          <a
            href={whatsappPrefill}
            target="_blank"
            rel="noopener noreferrer"
            className={`hidden h-11 w-11 items-center justify-center rounded-full border text-sm font-semibold transition-all sm:inline-flex ${
              scrolled
                ? "border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
                : "border-white/20 bg-white/10 text-white hover:bg-white/15"
            }`}
            aria-label="Chat with us on WhatsApp"
            title="WhatsApp"
          >
            <MessageCircle size={18} />
          </a>

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition-all ${
                scrolled
                  ? "border-brand-200 bg-white text-brand-900 hover:bg-brand-50"
                  : "border-white/20 bg-white/10 text-white hover:bg-white/15"
              }`}
              aria-expanded={open}
              aria-haspopup="menu"
            >
              <Menu size={16} />
              <span className="hidden sm:inline">Menu</span>
              <ChevronDown
                size={16}
                className={`transition-transform duration-300 ${
                  open ? "rotate-180" : ""
                }`}
              />
            </button>

            <div
              className={`absolute right-0 mt-3 w-[min(90vw,340px)] origin-top-right overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-2xl shadow-black/10 transition-all duration-300 ${
                open
                  ? "pointer-events-auto translate-y-0 scale-100 opacity-100 animate-menu-pop"
                  : "pointer-events-none -translate-y-2 scale-95 opacity-0"
              }`}
              role="menu"
            >
              <div className="p-2">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold text-gray-800 transition-colors hover:bg-brand-50 hover:text-brand-900"
                    role="menuitem"
                  >
                    <span>{link.label}</span>
                    <ArrowRight size={16} className="text-brand-400" />
                  </a>
                ))}
              </div>

              <div className="border-t border-brand-100 p-3">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenBooking();
                  }}
                  className="w-full rounded-xl bg-brand-700 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                >
                  Book Now
                </button>

                <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
                  <a
                    href={`tel:${contact.phoneTel}`}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50"
                  >
                    <Phone size={16} /> Call
                  </a>
                  <a
                    href={whatsappPrefill}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white py-2.5 text-sm font-semibold text-brand-900 hover:bg-brand-50"
                  >
                    <MessageCircle size={16} /> WhatsApp
                  </a>
                </div>

                <p className="mt-3 text-center text-xs text-gray-500">
                  {contact.phoneDisplay}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenBooking}
            className="hidden rounded-full bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white transition-all hover:bg-brand-700 hover:shadow-lg hover:shadow-brand-600/25 sm:inline-flex"
          >
            Book
          </button>
        </div>
      </div>

      <div
        className={`fixed inset-0 z-40 bg-black/20 transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={() => setOpen(false)}
        aria-hidden
      />
    </nav>
  );
}

function Hero({ onOpenBooking }: { onOpenBooking: () => void }) {
  return (
    <section className="relative flex min-h-screen items-center overflow-hidden bg-brand-950">
      <div className="absolute inset-0">
        <img
          src="/logo.jpeg"
          alt="LEEBROWN CLEANIT"
          className="h-full w-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-brand-950 via-brand-950/90 to-brand-950/60" />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-950/80 via-transparent to-transparent" />
      </div>

      <div className="absolute right-10 top-1/4 hidden lg:block">
        <div className="animate-float h-20 w-20 rounded-full bg-brand-400/20 backdrop-blur-sm" />
        <div
          className="animate-float mt-8 ml-12 h-14 w-14 rounded-full bg-brand-300/20 backdrop-blur-sm"
          style={{ animationDelay: "1s" }}
        />
        <div
          className="animate-float mt-4 -ml-4 h-10 w-10 rounded-full bg-accent-400/20 backdrop-blur-sm"
          style={{ animationDelay: "2s" }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-6 py-32 lg:px-8">
        <div className="max-w-2xl">
          <p className="animate-fade-in-up mb-4 inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-900/50 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.15em] text-brand-300">
            <Sparkles size={14} />
            Professional Laundry & Dry Cleaning
          </p>
          <h1 className="animate-fade-in-up animation-delay-200 font-display text-5xl font-bold leading-tight text-white sm:text-6xl lg:text-7xl">
            Fresh, Clean &{" "}
            <span className="bg-gradient-to-r from-brand-400 to-accent-400 bg-clip-text text-transparent">
              Perfectly
            </span>{" "}
            Pressed
          </h1>
          <p className="animate-fade-in-up animation-delay-400 mt-6 max-w-lg text-lg leading-relaxed text-brand-200">
            From everyday wash & fold to expert dry cleaning — we treat your garments
            with care and deliver spotless results every time.
          </p>
          <div className="animate-fade-in-up animation-delay-600 mt-10 flex flex-wrap gap-4">
            <button
              type="button"
              onClick={onOpenBooking}
              className="group flex items-center gap-2 rounded-full bg-brand-600 px-8 py-4 text-sm font-bold uppercase tracking-wider text-white transition-all hover:bg-brand-500 hover:shadow-2xl hover:shadow-brand-600/30"
            >
              Book Now
              <ArrowRight
                size={16}
                className="transition-transform group-hover:translate-x-1"
              />
            </button>
            <a
              href="#/pricing"
              className="flex items-center gap-2 rounded-full border-2 border-white/20 px-8 py-4 text-sm font-bold uppercase tracking-wider text-white transition-all hover:border-white/50 hover:bg-white/10"
            >
              View Our Prices
            </a>
          </div>

          <div className="animate-fade-in-up animation-delay-800 mt-16 flex gap-10 border-t border-white/10 pt-8">
            {[
              ["24–48hr", "Turnaround"],
              ["4–8hrs", "Express Option"],
              ["Pretoria", "Service Area"],
            ].map(([n, l]) => (
              <div key={l}>
                <p className="text-2xl font-bold text-white">{n}</p>
                <p className="text-xs tracking-wide text-brand-300">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce text-white/50">
        <ChevronDown size={28} />
      </div>
    </section>
  );
}

function FeaturesSection() {
  const { ref, visible } = useInView();
  return (
    <section ref={ref} className="relative -mt-16 z-20 px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-4 rounded-2xl bg-white p-6 shadow-2xl shadow-brand-900/10 sm:grid-cols-2 lg:grid-cols-4 lg:p-8">
          {FEATURES.map((f, i) => (
            <div
              key={f.title}
              className={`flex items-start gap-4 rounded-xl p-4 transition-colors hover:bg-brand-50 ${
                visible ? "animate-fade-in-up" : "opacity-0"
              }`}
              style={{ animationDelay: `${i * 0.1}s` }}
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                <f.icon size={22} />
              </div>
              <div>
                <h3 className="font-semibold text-gray-900">{f.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-gray-500">{f.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function ServicesOverview({
  onOpenBooking,
}: {
  onOpenBooking: () => void;
}) {
  const { ref, visible } = useInView();

  const services = [
    {
      icon: Droplets,
      title: "Wash & Fold",
      desc: "Our signature service where we wash, dry, and neatly fold your everyday laundry with premium detergents.",
      features: [
        "Sorted by color & fabric",
        "Eco-friendly detergents",
        "Fabric softener included",
        "48-hour turnaround",
      ],
      price: "R35/kg",
      color: "bg-brand-600",
      image: "/wash.jpeg",
    },
    {
      icon: Wind,
      title: "Dry Cleaning",
      desc: "Expert dry cleaning for your delicate garments, suits, formal wear, and items requiring special care.",
      features: [
        "Gentle on delicates",
        "Stain pre-treatment",
        "Professional pressing",
        "Protective packaging",
      ],
      price: "From R85",
      color: "bg-brand-700",
      image:
        "https://images.unsplash.com/photo-1558171813-4c088753af8f?w=800&h=600&fit=crop",
    },
    {
      icon: Zap,
      title: "Express Service",
      desc: "Need it fast? Our express service delivers your clean laundry in just 4-8 hours.",
      features: [
        "Same-day turnaround",
        "Priority processing",
        "SMS notification",
        "Available 7 days",
      ],
      price: "+50% fee",
      color: "bg-amber-600",
      image:
        "https://images.unsplash.com/photo-1460353581641-37baddab0fa2?w=800&h=600&fit=crop",
    },
    {
      icon: Truck,
      title: "Pickup & Delivery",
      desc: "Free pickup and delivery service across Pretoria. We come to you at your convenience.",
      features: [
        "Free in Pretoria",
        "Flexible scheduling",
        "Track your order",
        "Contactless option",
      ],
      price: "Free",
      color: "bg-green-600",
      image: "/delivery.jpeg",
    },
    {
      icon: Sparkles,
      title: "Bedding & Linens",
      desc: "Specialized cleaning for large items like duvets, blankets, comforters, and curtains.",
      features: ["Deep clean", "Allergen removal", "Fluffed & fresh", "Large capacity machines"],
      price: "From R120",
      color: "bg-brand-600",
      image:
        "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1600&h=1200&q=80",
    },
    {
      icon: Droplets,
      title: "Stain Removal",
      desc: "Advanced stain treatment for tough stains. We tackle wine, grease, ink, and more.",
      features: [
        "Expert assessment",
        "Multiple techniques",
        "Safe for fabrics",
        "Satisfaction guaranteed",
      ],
      price: "From R50",
      color: "bg-rose-600",
      image:
        "https://images.unsplash.com/photo-1604335399105-a0c585fd81a1?w=800&h=600&fit=crop",
    },
    {
      icon: Shirt,
      title: "Ironing Service",
      desc: "Professional ironing and pressing service for crisp, wrinkle-free garments.",
      features: [
        "Steam pressing",
        "Collar & cuff care",
        "Hung on hangers",
        "Business shirts special",
      ],
      price: "R20/item",
      color: "bg-brand-700",
      image:
        "https://images.unsplash.com/photo-1489274495757-95c7c837b101?w=800&h=600&fit=crop",
    },
    {
      icon: CheckCircle2,
      title: "Alterations",
      desc: "Basic alterations and repairs including hemming, button replacement, and minor fixes.",
      features: ["Quick repairs", "Quality materials", "Expert tailors", "Fair pricing"],
      price: "From R45",
      color: "bg-purple-600",
      image: "/alt.jpeg",
    },
  ];

  return (
    <section id="services" ref={ref} className="bg-brand-50 py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div
          className={`text-center ${visible ? "animate-fade-in-up" : "opacity-0"}`}
        >
          <h2 className="font-display text-4xl font-bold text-gray-900 sm:text-5xl">
            Complete Laundry Solutions
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-gray-500">
            From everyday wash to specialty care, we offer a full range of professional
            laundry services tailored to your needs.
          </p>
        </div>

        <div className="mt-16 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {services.map((s, i) => (
            <div
              key={s.title}
              className={`group relative overflow-hidden rounded-2xl bg-white shadow-sm transition-all duration-500 hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-900/10 ${
                visible ? "animate-fade-in-up" : "opacity-0"
              }`}
              style={{ animationDelay: `${0.05 + i * 0.08}s` }}
            >
              <div className="relative h-48 overflow-hidden">
                <img
                  src={s.image}
                  alt={s.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  loading="lazy"
                  onError={(e) => {
                    const img = e.currentTarget;
                    img.onerror = null;
                    img.src =
                      "https://images.unsplash.com/photo-1520975682071-a77e3d3ad6f7?auto=format&fit=crop&w=800&q=80";
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-4">
                  <div className="flex items-center justify-between">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${s.color} text-white`}
                    >
                      <s.icon size={20} />
                    </div>
                    <span className="rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-gray-900 backdrop-blur-sm">
                      {s.price}
                    </span>
                  </div>
                  <h3 className="mt-2 text-xl font-bold text-white">{s.title}</h3>
                </div>
              </div>

              <div className="p-6">
                <p className="text-sm leading-relaxed text-gray-600">{s.desc}</p>

                <ul className="mt-4 space-y-2">
                  {s.features.map((feature, idx) => (
                    <li
                      key={idx}
                      className="flex items-center gap-2 text-sm text-gray-500"
                    >
                      <CheckCircle2 size={14} className="shrink-0 text-brand-500" />
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>

        <div
          className={`mt-16 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-700 to-brand-900 p-8 text-center text-white sm:p-12 ${
            visible ? "animate-fade-in-up" : "opacity-0"
          }`}
          style={{ animationDelay: "0.6s" }}
        >
          <h3 className="text-2xl font-bold sm:text-3xl">
            Ready to Experience Premium Laundry Service?
          </h3>
          <p className="mx-auto mt-3 max-w-xl text-brand-200">
            Book your first order today and see why thousands of Pretoria residents trust
            LEEBROWN CLEANIT.
          </p>
          <button
            type="button"
            onClick={onOpenBooking}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-sm font-bold uppercase tracking-wider text-brand-700 transition-all hover:bg-brand-50 hover:shadow-lg"
          >
            Book Now
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}

function PricingSection({ onOpenBooking }: { onOpenBooking: () => void }) {
  const { ref, visible } = useInView();
  const [activeTab, setActiveTab] = useState(0);

  return (
    <section id="pricing" ref={ref} className="bg-white py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div
          className={`text-center ${visible ? "animate-fade-in-up" : "opacity-0"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            Transparent Pricing
          </p>
          <h2 className="mt-3 font-display text-4xl font-bold text-gray-900 sm:text-5xl">
            Our Price List
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-gray-500">
            Fair, competitive pricing with no hidden costs.
          </p>
        </div>

        <div
          className={`mt-12 flex flex-wrap justify-center gap-3 ${
            visible ? "animate-fade-in-up animation-delay-200" : "opacity-0"
          }`}
        >
          {SERVICES.map((s, i) => (
            <button
              key={s.title}
              onClick={() => setActiveTab(i)}
              className={`flex items-center gap-2 rounded-full px-6 py-3 text-sm font-medium transition-all ${
                activeTab === i
                  ? "bg-brand-700 text-white shadow-lg shadow-brand-700/25"
                  : "bg-brand-50 text-brand-700 hover:bg-brand-100"
              }`}
            >
              <s.icon size={16} />
              {s.title}
            </button>
          ))}
        </div>

        <div
          className={`mx-auto mt-10 max-w-2xl ${
            visible ? "animate-fade-in-up animation-delay-400" : "opacity-0"
          }`}
        >
          {SERVICES.map((category, catIdx) => (
            <div
              key={category.title}
              className={`${activeTab === catIdx ? "block" : "hidden"}`}
            >
              <div
                className={`overflow-hidden rounded-2xl border-2 ${category.borderColor} ${category.bgColor}/30`}
              >
                <div className={`${category.bgColor} px-8 py-6`}>
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-12 w-12 items-center justify-center rounded-xl bg-white/80 ${category.color}`}
                    >
                      <category.icon size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-bold text-gray-900">
                        {category.title}
                      </h3>
                      <p className="text-sm text-brand-700">
                        {category.items.length} services available
                      </p>
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-brand-100 bg-white">
                  {category.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between px-8 py-4 transition-colors hover:bg-brand-50"
                    >
                      <div className="flex items-center gap-3">
                        <CheckCircle2
                          size={18}
                          className={`${category.color} opacity-60`}
                        />
                        <div>
                          <p className="font-medium text-gray-900">{item.name}</p>
                          {item.detail && (
                            <p className="text-sm text-gray-400">{item.detail}</p>
                          )}
                        </div>
                      </div>
                      <span className="rounded-lg bg-brand-50 px-4 py-1.5 text-sm font-bold text-brand-800">
                        {item.price}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className={`mt-20 ${visible ? "animate-fade-in-up" : "opacity-0"}`}>
          <h3 className="mb-8 text-center font-display text-2xl font-bold text-gray-900">
            All Services at a Glance
          </h3>
          <div className="grid gap-6 sm:grid-cols-2">
            {SERVICES.map((category) => (
              <div
                key={category.title}
                className={`overflow-hidden rounded-2xl border ${category.borderColor} transition-shadow hover:shadow-lg hover:shadow-brand-900/10`}
              >
                <div
                  className={`${category.bgColor} flex items-center gap-3 px-6 py-4`}
                >
                  <category.icon size={20} className={category.color} />
                  <h4 className="font-bold text-gray-900">{category.title}</h4>
                </div>
                <div className="divide-y divide-brand-50 bg-white px-6">
                  {category.items.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between py-3">
                      <div>
                        <span className="text-sm font-medium text-gray-700">
                          {item.name}
                        </span>
                        {item.detail && (
                          <span className="ml-2 text-xs text-gray-400">
                            ({item.detail})
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-bold text-brand-700">
                        {item.price}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className={`mt-12 overflow-hidden rounded-2xl bg-gradient-to-r from-brand-700 to-brand-900 p-8 text-white sm:p-12 ${
            visible ? "animate-fade-in-up" : "opacity-0"
          }`}
        >
          <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20">
              <Zap size={30} className="text-yellow-300" />
            </div>
            <div className="flex-1">
              <h3 className="text-2xl font-bold">Need It Today?</h3>
              <p className="mt-2 text-brand-200">
                Our Express Same-Day service is available for drop-offs before 10am.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBooking}
              className="shrink-0 rounded-full bg-white px-8 py-3.5 text-sm font-bold uppercase tracking-wider text-brand-700 transition-all hover:bg-brand-50 hover:shadow-lg"
            >
              Book Express
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function PricingPage({
  onOpenBooking,
  user,
  authReady,
  onGoogleSignIn,
  onGoogleSignOut,
}: {
  onOpenBooking: () => void;
  user: User | null;
  authReady: boolean;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
}) {
  const { ref, visible } = useInView();

  type OfferKey = "every_other_15" | "bulk_10_plus_25";
  const OFFERS: { key: OfferKey; title: string; desc: string }[] = [
    {
      key: "every_other_15",
      title: "15% discount on every other order",
      desc: "Subscribe to qualify for a 15% discount on every other service (applied at checkout).",
    },
    {
      key: "bulk_10_plus_25",
      title: "R25 discount on 10+ shoes",
      desc: "Subscribe to qualify for R25 off when you bring 10 or more shoes for cleaning.",
    },
  ];

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [selected, setSelected] = useState<Record<OfferKey, boolean>>({
    every_other_15: false,
    bulk_10_plus_25: false,
  });

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setStatus(null);
      if (!firebaseEnabled || !db || !user) return;

      setLoading(true);
      try {
        const ref = doc(db, "customers", user.uid);
        const snap = await getDoc(ref);
        const data = snap.exists() ? (snap.data() as any) : null;
        const offers = (data?.offers ?? {}) as Partial<Record<OfferKey, boolean>>;
        if (!cancelled) {
          setSelected({
            every_other_15: Boolean(offers.every_other_15),
            bulk_10_plus_25: Boolean(offers.bulk_10_plus_25),
          });
        }
      } catch (err: any) {
        console.error("Subscription load failed:", err);
        if (!cancelled) {
          const code = typeof err?.code === "string" ? err.code : "";
          const msg = typeof err?.message === "string" ? err.message : "Unknown error";
          setStatus(`Could not load${code ? ` (${code})` : ""}. ${msg}`);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [user]);

  const save = async () => {
    setStatus(null);

    if (!firebaseEnabled) {
      setStatus("Firebase is not configured yet.");
      return;
    }
    if (!db) {
      setStatus("Database is not available.");
      return;
    }
    if (!user) {
      setStatus("Please sign in with Google first.");
      return;
    }

    setSaving(true);
    try {
      const ref = doc(db, "customers", user.uid);
      await setDoc(
        ref,
        {
          uid: user.uid,
          email: user.email ?? null,
          displayName: user.displayName ?? null,
          photoURL: user.photoURL ?? null,
          offers: selected,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        },
        { merge: true }
      );
      setStatus("Saved! Your subscription preferences were updated.");
    } catch (err: any) {
      console.error("Subscription save failed:", err);
      const code = typeof err?.code === "string" ? err.code : "";
      const msg = typeof err?.message === "string" ? err.message : "Unknown error";
      setStatus(`Could not save${code ? ` (${code})` : ""}. ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <main ref={ref} className="bg-white">
      <section className="bg-brand-950 pt-28">
        <div className="mx-auto max-w-7xl px-6 pb-14 pt-10 lg:px-8">
          <div className={`max-w-2xl ${visible ? "animate-fade-in-up" : "opacity-0"}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">
              Pricing
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white sm:text-5xl">
              Our Price List
            </h1>
            <p className="mt-4 text-brand-200">
              Transparent pricing with optional subscription discounts for returning customers.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={onOpenBooking}
                className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-500"
              >
                Book Now <ArrowRight size={16} />
              </button>
              <a
                href="#/home"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15"
              >
                Back to Home
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="py-14">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid gap-6 lg:grid-cols-5">
            <div className="lg:col-span-2">
              <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-7 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
                  Special Services
                </p>
                <h2 className="mt-2 font-display text-2xl font-bold text-gray-900">
                  Subscribe & Save
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-gray-600">
                  Sign in with Google to subscribe to special discounts.
                </p>

                {!firebaseEnabled && (
                  <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    Firebase isn’t configured yet.
                  </div>
                )}

                <div className="mt-6 rounded-2xl border border-brand-200 bg-white p-5">
                  {!authReady ? (
                    <p className="text-sm text-gray-600">Loading…</p>
                  ) : !user ? (
                    <button
                      type="button"
                      disabled={!firebaseEnabled}
                      onClick={onGoogleSignIn}
                      className="w-full rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Sign in with Google
                    </button>
                  ) : (
                    <div>
                      <div className="flex items-center gap-3">
                        <img
                          src={user.photoURL || "/logo.jpeg"}
                          alt="User"
                          className="h-10 w-10 rounded-full object-cover ring-2 ring-brand-200"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-gray-900">
                            {user.displayName || "Signed in"}
                          </p>
                          <p className="truncate text-xs text-gray-500">
                            {user.email}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={onGoogleSignOut}
                        className="mt-4 w-full rounded-xl border border-brand-200 bg-white py-3 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                      >
                        Sign out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-3">
              <div className="rounded-2xl border border-brand-200 bg-white p-7 shadow-sm">
                <h3 className="text-lg font-bold text-gray-900">Your Discounts</h3>
                <p className="mt-2 text-sm text-gray-600">
                  Choose what you want to subscribe to.
                </p>

                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  {OFFERS.map((o) => (
                    <label
                      key={o.key}
                      className={`group cursor-pointer rounded-2xl border p-5 transition-colors ${
                        selected[o.key]
                          ? "border-brand-400 bg-brand-50"
                          : "border-brand-200 bg-white hover:bg-brand-50/50"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-gray-900">{o.title}</p>
                          <p className="mt-2 text-sm text-gray-600">{o.desc}</p>
                        </div>
                        <input
                          type="checkbox"
                          disabled={!user || loading}
                          checked={selected[o.key]}
                          onChange={(e) =>
                            setSelected((prev) => ({
                              ...prev,
                              [o.key]: e.target.checked,
                            }))
                          }
                          className="mt-1 h-5 w-5 accent-[color:var(--color-brand-700)]"
                        />
                      </div>
                    </label>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-gray-600">
                    {loading ? "Loading your subscription…" : null}
                  </div>
                  <button
                    type="button"
                    onClick={save}
                    disabled={!user || loading || saving || !firebaseEnabled}
                    className="rounded-full bg-brand-700 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? "Saving…" : "Save Subscription"}
                  </button>
                </div>

                {status && (
                  <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
                    {status}
                  </div>
                )}

                <p className="mt-5 text-xs text-gray-500">
                  Note: Discounts are not automatically applied yet.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <PricingSection onOpenBooking={onOpenBooking} />
    </main>
  );
}

type BookingStatus = "new" | "in_progress" | "ready" | "completed" | "cancelled";

type LocalBooking = {
  id: string;
  trackingCode: string;
  services: string[];
  method: "dropoff" | "pickup";
  date: string;
  timeWindow: string;
  fullName: string;
  phone: string;
  email?: string;
  address?: string;
  notes?: string;
  status: BookingStatus;
  createdAt: number;
  updatedAt?: number;
};

function BookingModal({
  open,
  onClose,
  contact,
}: {
  open: boolean;
  onClose: () => void;
  contact: ContactSettings;
}) {
  const visible = true;
  const STORAGE_KEY = "leebrown_cleanit_bookings_v1";

  const SERVICE_OPTIONS = [
    { id: "wash_fold", title: "Wash & Fold", hint: "From R35/kg" },
    { id: "dry_cleaning", title: "Dry Cleaning", hint: "From R85" },
    { id: "express", title: "Express Service", hint: "+50% fee" },
    { id: "pickup_delivery", title: "Pickup & Delivery", hint: "Free (Pretoria)" },
    { id: "bedding", title: "Bedding & Linens", hint: "From R120" },
    { id: "stain_removal", title: "Stain Removal", hint: "From R50" },
    { id: "ironing", title: "Ironing Service", hint: "R20/item" },
    { id: "alterations", title: "Alterations", hint: "From R45" },
  ] as const;

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [services, setServices] = useState<string[]>([]);
  const [method, setMethod] = useState<"dropoff" | "pickup">("dropoff");
  const [date, setDate] = useState<string>("");
  const [timeWindow, setTimeWindow] = useState<string>("");
  const [fullName, setFullName] = useState<string>("");
  const [phone, setPhone] = useState<string>("");
  const [email, setEmail] = useState<string>("");
  const [address, setAddress] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [confirmedId, setConfirmedId] = useState<string | null>(null);
  const [confirmedTrackingCode, setConfirmedTrackingCode] = useState<string | null>(null);
  const [savingOnline, setSavingOnline] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveInfo, setSaveInfo] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "synced" | "offline">(
    "idle"
  );

  const confirmSeqRef = useRef(0);

  const getId = () =>
    typeof globalThis.crypto !== "undefined" &&
    "randomUUID" in globalThis.crypto &&
    typeof globalThis.crypto.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(16).slice(2)}`;

  const saveBooking = (booking: LocalBooking) => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const existing = raw ? (JSON.parse(raw) as LocalBooking[]) : [];
      const next = [booking, ...(Array.isArray(existing) ? existing : [])];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const reset = () => {
    setStep(0);
    setServices([]);
    setMethod("dropoff");
    setDate("");
    setTimeWindow("");
    setFullName("");
    setPhone("");
    setEmail("");
    setAddress("");
    setNotes("");
    setConfirmedId(null);
    setConfirmedTrackingCode(null);
    setSaveError(null);
    setSaveInfo(null);
    setSyncStatus("idle");
    setSavingOnline(false);
  };

  useEffect(() => {
    if (!open) return;
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const today = new Date();
  const minDate = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    .toISOString()
    .slice(0, 10);

  const selectedTitles = services
    .map((id) => SERVICE_OPTIONS.find((s) => s.id === id)?.title)
    .filter(Boolean) as string[];

  const canNext = (() => {
    if (confirmedId) return false;
    if (step === 0) return services.length > 0;
    if (step === 1) return Boolean(date) && Boolean(timeWindow);
    if (step === 2) {
      if (!fullName.trim()) return false;
      if (!phone.trim()) return false;
      if (method === "pickup" && !address.trim()) return false;
      return true;
    }
    return true;
  })();

  const confirm = () => {
    setSaveError(null);
    setSaveInfo(null);

    const localId = getId();

    const makeTrackingCode = () => {
      const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let out = "";
      for (let i = 0; i < 8; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
      return out;
    };

    const trackingCode = makeTrackingCode();

    setConfirmedId(localId);
    setConfirmedTrackingCode(trackingCode);

    const localBooking: LocalBooking = {
      id: localId,
      trackingCode,
      services,
      method,
      date,
      timeWindow,
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: method === "pickup" ? address.trim() : undefined,
      notes: notes.trim() || undefined,
      status: "new",
      createdAt: Date.now(),
    };
    saveBooking(localBooking);

    if (!(firebaseEnabled && db)) {
      setSyncStatus("offline");
      setSaveInfo(
        "Saved on this device (offline). WhatsApp us if you need urgent confirmation."
      );
      return;
    }

    setSyncStatus("syncing");
    setSaveInfo("Syncing online…");
    setSavingOnline(true);

    const payload = {
      trackingCode,
      services,
      method,
      date,
      timeWindow,
      fullName: fullName.trim(),
      phone: phone.trim(),
      email: email.trim() || null,
      address: method === "pickup" ? address.trim() : null,
      notes: notes.trim() || null,
      status: "new" as const,
      paymentStatus: "unpaid" as const,
      contacted: false as const,
      adminNote: null as string | null,
      source: "web" as const,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };

    const seq = (confirmSeqRef.current += 1);

    void (async () => {
      try {
        const appointmentRef = doc(collection(db, "appointments"));
        const trackingRef = doc(db, "tracking", trackingCode);

        const batch = writeBatch(db);
        batch.set(appointmentRef, payload);
        batch.set(trackingRef, {
          trackingCode,
          status: "new",
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });
        await batch.commit();

        if (confirmSeqRef.current !== seq) return;
        setSyncStatus("synced");
        setSaveInfo("Saved online.");
      } catch (err: any) {
        if (confirmSeqRef.current !== seq) return;
        console.error("Booking Firestore save failed:", err);
        const code = typeof err?.code === "string" ? err.code : "";
        const msg = typeof err?.message === "string" ? err.message : "Unknown error";
        setSyncStatus("offline");
        setSaveError(`Online save failed${code ? ` (${code})` : ""}. ${msg}`);
        setSaveInfo(null);
      } finally {
        if (confirmSeqRef.current !== seq) return;
        setSavingOnline(false);
      }
    })();
  };

  const summaryLines = [
    `Services: ${selectedTitles.length ? selectedTitles.join(", ") : "—"}`,
    `Method: ${method === "pickup" ? "Pickup & Delivery" : "Drop-off"}`,
    `Schedule: ${date || "—"} • ${timeWindow || "—"}`,
    `Name: ${fullName || "—"}`,
    `Phone: ${phone || "—"}`,
    method === "pickup" ? `Address: ${address || "—"}` : null,
    email ? `Email: ${email}` : null,
    notes ? `Notes: ${notes}` : null,
  ].filter(Boolean) as string[];

  const whatsappBookingLink = waPrefill(
    contact.whatsappNumber,
    `Hi LEEBROWN CLEANIT, I'd like to book:\n\n${summaryLines.join("\n")}`
  );

  const quickWhatsAppPrefill = waPrefill(
    contact.whatsappNumber,
    "Hi LEEBROWN CLEANIT, I’d like to book a service."
  );

  const StepPill = ({
    index,
    label,
    icon: Icon,
  }: {
    index: 0 | 1 | 2 | 3;
    label: string;
    icon: typeof CalendarDays;
  }) => {
    const done = index < step || Boolean(confirmedId);
    const active = index === step && !confirmedId;
    return (
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 transition-colors ${
            done
              ? "bg-brand-700 text-white ring-brand-700"
              : active
                ? "bg-brand-100 text-brand-800 ring-brand-300"
                : "bg-white text-brand-400 ring-brand-200"
          }`}
        >
          <Icon size={18} />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-500">
            Step {index + 1}
          </p>
          <p className="truncate text-sm font-semibold text-gray-900">{label}</p>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Booking"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-brand-100 bg-brand-50/70 px-6 py-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
              Booking
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-gray-900 sm:text-3xl">
              Book a Service
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-gray-700 ring-1 ring-brand-200 transition-colors hover:bg-brand-50"
            aria-label="Close booking"
          >
            <X size={18} />
          </button>
        </div>

        <div className="max-h-[80vh] overflow-y-auto px-6 py-6">
          <p className="text-sm text-gray-600">
            Choose your service, schedule a time, fill in your details, and confirm.
          </p>

          <div
            className={`mx-auto mt-6 max-w-5xl ${
              visible ? "animate-fade-in-up" : "opacity-0"
            }`}
          >
            <div className="grid gap-4 rounded-2xl border border-brand-200 bg-white p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-4">
              <StepPill index={0} label="Services" icon={ClipboardList} />
              <StepPill index={1} label="Schedule" icon={CalendarDays} />
              <StepPill index={2} label="Fill Details" icon={UserRound} />
              <StepPill index={3} label="Confirm" icon={CheckCircle2} />
            </div>

            <div className="mt-6 overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
              <div className="border-b border-brand-100 bg-brand-50/50 px-6 py-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">
                      {step === 0 && "Services"}
                      {step === 1 && "Schedule"}
                      {step === 2 && "Fill Details"}
                      {step === 3 && "Confirm"}
                    </h3>
                    <p className="mt-1 text-sm text-gray-600">
                      {step === 0 && "Choose one or more services."}
                      {step === 1 && "Choose a date and time window."}
                      {step === 2 && "Fill in your details."}
                      {step === 3 && "Review everything and confirm."}
                    </p>
                  </div>
                  {confirmedId && (
                    <span className="inline-flex items-center gap-2 rounded-full bg-green-50 px-4 py-2 text-sm font-semibold text-green-800 ring-1 ring-green-200">
                      <CheckCircle2 size={16} /> Confirmed
                    </span>
                  )}
                </div>
              </div>

              <div className="px-6 py-6">
                {step === 0 && (
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {SERVICE_OPTIONS.map((opt) => {
                      const checked = services.includes(opt.id);
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setServices((prev) =>
                              prev.includes(opt.id)
                                ? prev.filter((x) => x !== opt.id)
                                : [...prev, opt.id]
                            );
                          }}
                          className={`rounded-2xl border p-4 text-left transition-all hover:shadow-md ${
                            checked
                              ? "border-brand-400 bg-brand-50 shadow-sm"
                              : "border-brand-200 bg-white"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-semibold text-gray-900">{opt.title}</p>
                              <p className="mt-1 text-xs text-gray-500">{opt.hint}</p>
                            </div>
                            <div
                              className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                                checked
                                  ? "border-brand-600 bg-brand-600 text-white"
                                  : "border-brand-200 bg-white text-transparent"
                              }`}
                              aria-hidden
                            >
                              <CheckCircle2 size={16} />
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {step === 1 && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Booking Method
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {(
                          [
                            { id: "dropoff", label: "Drop-off" },
                            { id: "pickup", label: "Pickup & Delivery" },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setMethod(m.id)}
                            className={`rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
                              method === m.id
                                ? "border-brand-400 bg-brand-50 text-brand-800"
                                : "border-brand-200 bg-white text-gray-700 hover:bg-brand-50"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      <p className="mt-2 text-xs text-gray-500">
                        Note: Pickup & delivery is free in Pretoria for eligible orders.
                      </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-2 block text-sm font-medium text-gray-700">
                          Date
                        </label>
                        <input
                          type="date"
                          min={minDate}
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        />
                      </div>
                      <div>
                        <label className="mb-2 block text-sm font-medium text-gray-700">
                          Time Window
                        </label>
                        <select
                          value={timeWindow}
                          onChange={(e) => setTimeWindow(e.target.value)}
                          className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm text-gray-700 outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        >
                          <option value="">Select...</option>
                          <option value="08:00 - 10:00">08:00 - 10:00</option>
                          <option value="10:00 - 12:00">10:00 - 12:00</option>
                          <option value="12:00 - 14:00">12:00 - 14:00</option>
                          <option value="14:00 - 16:00">14:00 - 16:00</option>
                          <option value="16:00 - 18:00">16:00 - 18:00</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="grid gap-4 lg:grid-cols-2">
                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Full Name
                      </label>
                      <input
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        type="text"
                        required
                        className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="Your name"
                        autoComplete="name"
                      />
                    </div>
                    <div>
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Phone
                      </label>
                      <input
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        type="tel"
                        required
                        className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="Your phone number"
                        autoComplete="tel"
                      />
                    </div>

                    <div className="lg:col-span-2">
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Email (optional)
                      </label>
                      <input
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        type="email"
                        className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="you@example.com"
                        autoComplete="email"
                      />
                    </div>

                    {method === "pickup" && (
                      <div className="lg:col-span-2">
                        <label className="mb-2 block text-sm font-medium text-gray-700">
                          Pickup Address
                        </label>
                        <textarea
                          value={address}
                          onChange={(e) => setAddress(e.target.value)}
                          rows={3}
                          required
                          className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                          placeholder="Street address, suburb, gate code, etc."
                        />
                      </div>
                    )}

                    <div className="lg:col-span-2">
                      <label className="mb-2 block text-sm font-medium text-gray-700">
                        Notes (optional)
                      </label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={3}
                        className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="Anything we should know?"
                      />
                    </div>
                  </div>
                )}

                {step === 3 && (
                  <div className="grid gap-6 lg:grid-cols-5">
                    <div className="lg:col-span-3">
                      <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-5">
                        <h4 className="font-semibold text-gray-900">Booking Summary</h4>
                        <ul className="mt-4 space-y-2 text-sm text-gray-700">
                          {summaryLines.map((line) => (
                            <li key={line} className="flex items-start gap-2">
                              <CheckCircle2
                                size={16}
                                className="mt-0.5 shrink-0 text-brand-600"
                              />
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    <div className="lg:col-span-2">
                      {!confirmedId ? (
                        <div className="rounded-2xl border border-brand-200 bg-white p-5">
                          <h4 className="font-semibold text-gray-900">Confirm</h4>
                          <p className="mt-2 text-sm text-gray-600">
                            {firebaseEnabled && db
                              ? "This will save your booking online and it will appear in Admin Settings."
                              : "Online booking is currently unavailable, so we’ll save it on this device."}
                          </p>

                          {saveError && (
                            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                              {saveError}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={confirm}
                            disabled={savingOnline}
                            className="mt-5 w-full rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition-all hover:bg-brand-800 hover:shadow-lg hover:shadow-brand-700/25 disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {savingOnline ? "Saving…" : "Confirm Booking"}
                          </button>
                          <a
                            href={whatsappBookingLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-3 block w-full rounded-xl border border-brand-200 bg-white py-3.5 text-center text-sm font-semibold text-brand-800 transition-colors hover:bg-brand-50"
                          >
                            Send via WhatsApp
                          </a>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-green-200 bg-green-50 p-5">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <h4 className="font-semibold text-green-900">Booking Confirmed</h4>
                              <p className="mt-2 text-sm text-green-800">
                                Booking ref:{" "}
                                <span className="font-mono font-semibold">
                                  {confirmedId.slice(0, 8).toUpperCase()}
                                </span>
                              </p>
                            </div>

                            <span
                              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${
                                syncStatus === "synced"
                                  ? "bg-green-100 text-green-900 ring-green-200"
                                  : syncStatus === "syncing"
                                    ? "bg-brand-100 text-brand-900 ring-brand-200"
                                    : syncStatus === "offline"
                                      ? "bg-amber-100 text-amber-900 ring-amber-200"
                                      : "bg-white text-gray-700 ring-brand-200"
                              }`}
                            >
                              {syncStatus === "synced"
                                ? "Saved online"
                                : syncStatus === "syncing"
                                  ? "Syncing…"
                                  : syncStatus === "offline"
                                    ? "Saved offline"
                                    : ""}
                            </span>
                          </div>

                          {saveInfo && (
                            <div className="mt-4 rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm text-brand-900">
                              {saveInfo}
                            </div>
                          )}
                          {saveError && (
                            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                              {saveError}
                            </div>
                          )}

                          {confirmedTrackingCode && (
                            <div className="mt-4 rounded-xl border border-green-200 bg-white px-4 py-3">
                              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-green-700">
                                Tracking code
                              </p>
                              <div className="mt-2 flex items-center justify-between gap-3">
                                <span className="font-mono text-lg font-bold text-green-900">
                                  {confirmedTrackingCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await navigator.clipboard.writeText(confirmedTrackingCode);
                                    } catch {
                                      // ignore
                                    }
                                  }}
                                  className="rounded-full bg-green-700 px-4 py-2 text-xs font-semibold text-white hover:bg-green-800"
                                >
                                  Copy
                                </button>
                              </div>

                              {syncStatus !== "offline" ? (
                                <a
                                  href={`#/track?code=${encodeURIComponent(confirmedTrackingCode)}`}
                                  className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-green-800 underline decoration-green-300 underline-offset-2 hover:text-green-900"
                                >
                                  Track your order <ArrowRight size={16} />
                                </a>
                              ) : (
                                <p className="mt-3 text-xs text-amber-900">
                                  Tracking will be available once the booking is synced online.
                                </p>
                              )}
                            </div>
                          )}

                          <div className="mt-4 grid gap-3">
                            <a
                              href={whatsappBookingLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="w-full rounded-xl bg-green-700 py-3.5 text-center text-sm font-semibold text-white transition-colors hover:bg-green-800"
                            >
                              Share on WhatsApp
                            </a>
                            <button
                              type="button"
                              onClick={reset}
                              className="w-full rounded-xl border border-green-200 bg-white py-3.5 text-sm font-semibold text-green-900 transition-colors hover:bg-green-100"
                            >
                              Make Another Booking
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {!confirmedId && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-brand-100 bg-white px-6 py-5">
                  <button
                    type="button"
                    onClick={() =>
                      setStep((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2 | 3) : s))
                    }
                    className={`rounded-full border px-6 py-2.5 text-sm font-semibold transition-colors ${
                      step === 0
                        ? "border-brand-100 text-gray-400"
                        : "border-brand-200 text-gray-700 hover:bg-brand-50"
                    }`}
                    disabled={step === 0}
                  >
                    Back
                  </button>

                  {step < 3 && (
                    <button
                      type="button"
                      onClick={() =>
                        setStep((s) => (Math.min(3, s + 1) as 0 | 1 | 2 | 3))
                      }
                      disabled={!canNext}
                      className="rounded-full bg-brand-700 px-8 py-2.5 text-sm font-semibold text-white transition-all hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      Next
                    </button>
                  )}
                </div>
              )}
            </div>

            <p className="mt-4 text-center text-xs text-gray-500">
              Prefer to book quickly?{" "}
              <a
                className="font-semibold text-brand-700 hover:text-brand-900"
                href={quickWhatsAppPrefill}
                target="_blank"
                rel="noopener noreferrer"
              >
                Chat on WhatsApp
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function OurWorkSection() {
  const { ref, visible } = useInView();
  const images = Array.from({ length: 8 }, (_, i) => `/shoe${i + 1}.jpeg`);
  const [active, setActive] = useState<string | null>(null);

  return (
    <section id="ourwork" ref={ref} className="bg-brand-50 py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div
          className={`text-center ${visible ? "animate-fade-in-up" : "opacity-0"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            Results You Can See
          </p>
          <h2 className="mt-3 font-display text-4xl font-bold text-gray-900 sm:text-5xl">
            Our Work
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-gray-500">
            Real shoe-cleaning work done by LEEBROWN CLEANIT. Tap any photo to view it full
            screen.
          </p>
        </div>

        <div className="mt-14 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {images.map((src, i) => (
            <button
              type="button"
              key={src}
              onClick={() => setActive(src)}
              className={`group relative overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-brand-100 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-900/10 focus:outline-none focus:ring-2 focus:ring-brand-300 ${
                visible ? "animate-fade-in-up" : "opacity-0"
              }`}
              style={{ animationDelay: `${0.05 + i * 0.06}s` }}
              aria-label="Open work photo"
            >
              <div className="relative aspect-[4/3] overflow-hidden">
                <img
                  src={src}
                  alt="Work photo"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent opacity-80" />

                <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex items-center justify-between opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-gray-900 backdrop-blur">
                    View
                  </span>
                  <span className="rounded-full bg-brand-700/85 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                    Our Work
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>

        {active && (
          <div
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-6"
            role="dialog"
            aria-modal="true"
            aria-label="Image viewer"
            onClick={() => setActive(null)}
          >
            <div
              className="relative w-full max-w-5xl overflow-hidden rounded-2xl bg-black"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setActive(null)}
                className="absolute right-4 top-4 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition-colors hover:bg-white/20"
                aria-label="Close"
              >
                <X size={20} />
              </button>
              <img
                src={active}
                alt="Shoe cleaning work"
                className="max-h-[80vh] w-full object-contain"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function HowItWorks() {
  const { ref, visible } = useInView();
  const steps = [
    {
      num: "01",
      title: "Drop Off or Schedule Pickup",
      desc: "Bring your laundry to our store or schedule a free pickup for orders over R200.",
      icon: Truck,
    },
    {
      num: "02",
      title: "We Clean & Care",
      desc: "Your garments are expertly cleaned, pressed, and folded with the utmost care.",
      icon: Sparkles,
    },
    {
      num: "03",
      title: "Collect or We Deliver",
      desc: "Pick up your fresh laundry or we'll deliver it right to your door.",
      icon: CheckCircle2,
    },
  ];

  return (
    <section ref={ref} className="bg-brand-950 py-24 text-white">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div
          className={`text-center ${visible ? "animate-fade-in-up" : "opacity-0"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-400">
            Simple Process
          </p>
          <h2 className="mt-3 font-display text-4xl font-bold sm:text-5xl">
            How It Works
          </h2>
          <p className="mx-auto mt-4 max-w-xl text-brand-300">
            Getting your laundry done has never been easier.
          </p>
        </div>

        <div className="mt-16 grid gap-8 sm:grid-cols-3">
          {steps.map((s, i) => (
            <div
              key={s.num}
              className={`relative text-center ${
                visible ? "animate-fade-in-up" : "opacity-0"
              }`}
              style={{ animationDelay: `${0.1 + i * 0.15}s` }}
            >
              {i < 2 && (
                <div className="absolute right-0 top-12 hidden h-0.5 w-full translate-x-1/2 bg-gradient-to-r from-brand-600 to-brand-800 sm:block" />
              )}
              <div className="relative mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-2xl bg-brand-900 ring-4 ring-brand-800">
                <s.icon size={32} className="text-brand-400" />
                <span className="absolute -right-2 -top-2 flex h-8 w-8 items-center justify-center rounded-full bg-brand-600 text-xs font-bold">
                  {s.num}
                </span>
              </div>
              <h3 className="text-xl font-bold">{s.title}</h3>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-brand-300">
                {s.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function AboutSection() {
  const { ref, visible } = useInView();
  return (
    <section id="about" ref={ref} className="bg-white py-24">
      <div className="mx-auto grid max-w-7xl gap-16 px-6 lg:grid-cols-2 lg:px-8">
        <div
          className={`relative ${visible ? "animate-slide-left" : "opacity-0"}`}
        >
          <div className="aspect-[4/5] overflow-hidden rounded-2xl">
            <img
              src="https://images.unsplash.com/photo-1517677208171-0bc6725a3e60?w=800&h=1000&fit=crop"
              alt="Our laundry facility"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <div
          className={`flex flex-col justify-center ${
            visible ? "animate-slide-right" : "opacity-0"
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            About LEEBROWN CLEANIT
          </p>
          <h2 className="mt-3 font-display text-4xl font-bold text-gray-900 sm:text-5xl">
            Your Trusted Laundry Partner
          </h2>
          <p className="mt-6 leading-relaxed text-gray-600">
            At LEEBROWN CLEANIT, we believe everyone deserves clean, fresh, perfectly pressed
            clothes without the hassle.
          </p>
          <p className="mt-4 leading-relaxed text-gray-600">
            We invest in the latest equipment and eco-friendly products to ensure your garments
            receive the best possible treatment.
          </p>

          <div className="mt-10 grid grid-cols-2 gap-6">
            {[
              ["Professional Equipment", "Industrial-grade machines for perfect results"],
              ["Eco-Friendly Products", "Biodegradable, gentle on fabrics & planet"],
              ["Trained Staff", "Expert handlers for all fabric types"],
              ["Affordable Rates", "Quality cleaning that fits your budget"],
            ].map(([title, desc]) => (
              <div key={title}>
                <h4 className="font-semibold text-brand-700">{title}</h4>
                <p className="mt-1 text-sm text-gray-500">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-10">
            <a
              href="#/contact"
              className="group inline-flex items-center gap-2 rounded-full bg-brand-700 px-8 py-3.5 text-sm font-bold uppercase tracking-wider text-white transition-all hover:bg-brand-800 hover:shadow-lg"
            >
              Get In Touch{" "}
              <ArrowRight
                size={16}
                className="transition-transform group-hover:translate-x-1"
              />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

type ReviewStatus = "pending" | "approved" | "hidden";

type PublicReview = {
  id: string;
  name: string;
  rating: number;
  message: string;
  status: ReviewStatus;
  featured: boolean;
  createdAt: Timestamp | null;
};

function ReviewsSection() {
  const { ref, visible } = useInView();
  const FALLBACK_STORAGE_KEY = "leebrown_cleanit_reviews_fallback_v1";

  const [reviews, setReviews] = useState<PublicReview[]>([]);
  const [name, setName] = useState("");
  const [message, setMessage] = useState("");
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [submitted, setSubmitted] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!firebaseEnabled || !db) {
      const parsed = safeJsonParse(localStorage.getItem(FALLBACK_STORAGE_KEY));
      if (Array.isArray(parsed)) setReviews(parsed);
      return;
    }

    const q = query(
      collection(db, "reviews"),
      where("status", "==", "approved"),
      limit(50)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows: PublicReview[] = snap.docs.map((d) => {
          const data = d.data() as any;
          return {
            id: d.id,
            name: typeof data?.name === "string" ? data.name : "Anonymous",
            rating: typeof data?.rating === "number" ? data.rating : 0,
            message: typeof data?.message === "string" ? data.message : "",
            status:
              data?.status === "approved" || data?.status === "pending" || data?.status === "hidden"
                ? data.status
                : "approved",
            featured: Boolean(data?.featured),
            createdAt: (data?.createdAt as Timestamp) ?? null,
          };
        });

        rows.sort((a, b) => {
          const f = Number(b.featured) - Number(a.featured);
          if (f !== 0) return f;
          const ta = a.createdAt ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });

        setReviews(rows.slice(0, 24));
      },
      () => {
        const parsed = safeJsonParse(localStorage.getItem(FALLBACK_STORAGE_KEY));
        if (Array.isArray(parsed)) setReviews(parsed);
      }
    );

    return () => unsub();
  }, []);

  const average =
    reviews.length === 0
      ? 0
      : Math.round(
          (reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length) * 10
        ) / 10;

  const persistFallbackApproved = (next: PublicReview[]) => {
    try {
      localStorage.setItem(FALLBACK_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(false);
    setSubmitStatus(null);

    const trimmedName = name.trim();
    const trimmedMessage = message.trim();

    if (!trimmedMessage || rating < 1) {
      setSubmitStatus("Please add a rating and a review message.");
      return;
    }

    setSubmitting(true);
    try {
      if (!firebaseEnabled || !db) {
        const id =
          typeof globalThis.crypto !== "undefined" &&
          "randomUUID" in globalThis.crypto &&
          typeof globalThis.crypto.randomUUID === "function"
            ? globalThis.crypto.randomUUID()
            : `${Date.now()}_${Math.random().toString(16).slice(2)}`;

        const newReview: PublicReview = {
          id,
          name: trimmedName || "Anonymous",
          rating,
          message: trimmedMessage,
          status: "approved",
          featured: false,
          createdAt: null,
        };

        const next = [newReview, ...reviews].slice(0, 24);
        setReviews(next);
        persistFallbackApproved(next);

        setSubmitted(true);
        setSubmitStatus("Thanks! Your review was saved on this device (offline mode). ");
      } else {
        await addDoc(collection(db, "reviews"), {
          name: trimmedName || "Anonymous",
          rating,
          message: trimmedMessage,
          status: "approved",
          featured: false,
          source: "web",
          createdAt: Timestamp.now(),
          updatedAt: Timestamp.now(),
        });

        setSubmitted(true);
        setSubmitStatus("Thanks! Your review is now live.");
      }

      setName("");
      setMessage("");
      setRating(0);
      setHoverRating(0);
    } catch (err: any) {
      console.error("Review submit failed:", err);
      const code = typeof err?.code === "string" ? err.code : "";
      const msg = typeof err?.message === "string" ? err.message : "Unknown error";
      setSubmitStatus(
        `Could not submit your review${code ? ` (${code})` : ""}. ${msg}`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="reviews" ref={ref} className="bg-white py-24">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div
          className={`text-center ${visible ? "animate-fade-in-up" : "opacity-0"}`}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
            Reviews
          </p>
          <h2 className="mt-3 font-display text-4xl font-bold text-gray-900 sm:text-5xl">
            Customer Reviews
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-gray-500">
            Leave a review directly on this site. Your review will appear immediately.
          </p>
        </div>

        <div
          className={`mx-auto mt-12 grid max-w-5xl gap-8 lg:grid-cols-5 ${
            visible ? "animate-fade-in-up" : "opacity-0"
          }`}
        >
          <div className="lg:col-span-2">
            <form
              onSubmit={onSubmit}
              className="rounded-2xl border border-brand-200 bg-brand-50/30 p-6 shadow-sm"
            >
              <h3 className="text-lg font-bold text-gray-900">Write a review</h3>
              <p className="mt-1 text-sm text-gray-600">Your feedback helps us improve.</p>

              <div className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Name (optional)
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    type="text"
                    className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    placeholder="Your name"
                    autoComplete="name"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="block text-sm font-medium text-gray-700">
                      Rating
                    </label>
                    <span className="text-xs text-gray-500">
                      {rating ? `${rating}/5` : "Select"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: 5 }, (_, i) => {
                      const v = i + 1;
                      const active = (hoverRating || rating) >= v;
                      return (
                        <button
                          key={v}
                          type="button"
                          onMouseEnter={() => setHoverRating(v)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => setRating(v)}
                          className="rounded-md p-1 focus:outline-none focus:ring-2 focus:ring-brand-300"
                          aria-label={`Set rating to ${v} out of 5`}
                        >
                          <Star
                            size={22}
                            className={active ? "text-accent-500" : "text-brand-200"}
                            fill={active ? "currentColor" : "none"}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Review
                  </label>
                  <textarea
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    rows={5}
                    required
                    className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    placeholder="Tell us how your experience was..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || rating < 1 || message.trim().length === 0}
                  className="w-full rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition-all hover:bg-brand-800 hover:shadow-lg hover:shadow-brand-700/25 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? "Submitting…" : "Submit Review"}
                </button>

                {(submitted || submitStatus) && (
                  <div
                    className={`rounded-xl border px-4 py-3 text-sm ${
                      submitted
                        ? "border-green-200 bg-green-50 text-green-800"
                        : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    {submitStatus ?? "Thanks!"}
                  </div>
                )}
              </div>
            </form>
          </div>

          <div className="lg:col-span-3">
            <div className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Latest reviews</h3>
                  <p className="mt-1 text-sm text-gray-600">
                    {reviews.length === 0
                      ? "No reviews yet. Be the first to leave one."
                      : `${reviews.length} review${
                          reviews.length === 1 ? "" : "s"
                        } • Average ${average}/5`}
                  </p>
                </div>
                {reviews.length > 0 && (
                  <div className="flex items-center gap-1" aria-label="Average rating">
                    {Array.from({ length: 5 }, (_, i) => {
                      const v = i + 1;
                      const active = average >= v;
                      return (
                        <Star
                          key={v}
                          size={18}
                          className={active ? "text-accent-500" : "text-brand-200"}
                          fill={active ? "currentColor" : "none"}
                        />
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="mt-6 space-y-4">
                {reviews.slice(0, 8).map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-brand-100 bg-brand-50/30 p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-gray-900">{r.name}</p>
                        <p className="mt-1 text-xs text-gray-500">
                          {(r.createdAt ? r.createdAt.toDate() : new Date()).toLocaleDateString(
                            undefined,
                            {
                              year: "numeric",
                              month: "short",
                              day: "numeric",
                            }
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-1" aria-label={`${r.rating} out of 5`}>
                        {Array.from({ length: 5 }, (_, i) => {
                          const v = i + 1;
                          const active = r.rating >= v;
                          return (
                            <Star
                              key={v}
                              size={16}
                              className={active ? "text-accent-500" : "text-brand-200"}
                              fill={active ? "currentColor" : "none"}
                            />
                          );
                        })}
                      </div>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-gray-700">
                      {r.message}
                    </p>
                  </div>
                ))}
              </div>

              {reviews.length > 8 && (
                <p className="mt-5 text-xs text-gray-500">Showing the latest 8 reviews.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function TrackOrderPage({ contact }: { contact: ContactSettings }) {
  const { ref, visible } = useInView();
  const [code, setCode] = useState<string>("");
  const [activeCode, setActiveCode] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appt, setAppt] = useState<null | {
    id: string;
    trackingCode: string;
    status: BookingStatus;
    date: string;
    timeWindow: string;
    services: string[];
    method: "dropoff" | "pickup";
    updatedAt: Timestamp | null;
  }>(null);

  const whatsappPrefill = useMemo(
    () =>
      waPrefill(
        contact.whatsappNumber,
        "Hi LEEBROWN CLEANIT, I need help tracking my order."
      ),
    [contact.whatsappNumber]
  );

  const parseInitialCode = () => {
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    const queryStr = hash.includes("?") ? hash.split("?").slice(1).join("?") : "";
    const params = new URLSearchParams(queryStr);
    const c = params.get("code") || "";
    return c.trim().toUpperCase();
  };

  useEffect(() => {
    const initial = parseInitialCode();
    if (initial) {
      setCode(initial);
      setActiveCode(initial);
    }
    const onHash = () => {
      const next = parseInitialCode();
      if (next && next !== activeCode) {
        setCode(next);
        setActiveCode(next);
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setError(null);
    setAppt(null);

    const c = activeCode.trim().toUpperCase();
    if (!c) return;

    if (!firebaseEnabled || !db) {
      setError(
        "Order tracking is unavailable right now. Please WhatsApp us for an update."
      );
      return;
    }

    setLoading(true);

    const trackingRef = doc(db, "tracking", c);

    const unsub = onSnapshot(
      trackingRef,
      (snap) => {
        if (!snap.exists()) {
          setAppt(null);
          setError(
            "No order found for that tracking code. Please check and try again."
          );
          setLoading(false);
          return;
        }

        const data = snap.data() as any;
        setAppt({
          id: snap.id,
          trackingCode: typeof data?.trackingCode === "string" ? data.trackingCode : c,
          status:
            data?.status === "new" ||
            data?.status === "in_progress" ||
            data?.status === "ready" ||
            data?.status === "completed" ||
            data?.status === "cancelled"
              ? data.status
              : "new",
          date: typeof data?.date === "string" ? data.date : "",
          timeWindow: typeof data?.timeWindow === "string" ? data.timeWindow : "",
          services: Array.isArray(data?.services)
            ? data.services.filter((x: any) => typeof x === "string")
            : [],
          method: data?.method === "pickup" ? "pickup" : "dropoff",
          updatedAt: (data?.updatedAt as Timestamp) ?? null,
        });
        setError(null);
        setLoading(false);
      },
      () => {
        setError("Could not load status right now. Please try again.");
        setLoading(false);
      }
    );

    return () => unsub();
  }, [activeCode]);

  const steps: { key: BookingStatus; label: string; desc: string }[] = [
    { key: "new", label: "Received", desc: "We’ve received your order." },
    {
      key: "in_progress",
      label: "In Progress",
      desc: "Your items are being cleaned.",
    },
    { key: "ready", label: "Ready", desc: "Ready for pickup / delivery." },
    { key: "completed", label: "Completed", desc: "Order completed." },
  ];

  const statusRank: Record<BookingStatus, number> = {
    new: 0,
    in_progress: 1,
    ready: 2,
    completed: 3,
    cancelled: -1,
  };

  const currentRank = appt ? statusRank[appt.status] : -1;

  return (
    <main ref={ref} className="min-h-screen bg-white">
      <section className="bg-brand-950 pt-28">
        <div className="mx-auto max-w-7xl px-6 pb-14 pt-10 lg:px-8">
          <div className={`max-w-2xl ${visible ? "animate-fade-in-up" : "opacity-0"}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">
              Track Order
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white sm:text-5xl">
              Track your laundry in real-time
            </h1>
            <p className="mt-4 text-brand-200">
              Enter your tracking code to see your laundry status in real-time.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a
                href="#/home"
                className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15"
              >
                <ArrowRight size={16} className="rotate-180" /> Back to Home
              </a>
              <a
                href={whatsappPrefill}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-brand-600 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-500"
              >
                <MessageCircle size={16} /> WhatsApp Support
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <div className="rounded-2xl border border-brand-200 bg-brand-50/30 p-6 shadow-sm">
                <h2 className="text-lg font-bold text-gray-900">Tracking Code</h2>
                <p className="mt-2 text-sm text-gray-600">
                  Use the code you received after confirming your booking.
                </p>

                <div className="mt-5">
                  <label className="mb-1 block text-sm font-medium text-gray-700">
                    Enter code
                  </label>
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    className="w-full rounded-xl border border-brand-200 bg-white px-4 py-3 font-mono text-sm uppercase tracking-wider outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    placeholder="e.g. A1B2C3D4"
                    inputMode="text"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setActiveCode(code.trim().toUpperCase())}
                  className="mt-4 w-full rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                >
                  Track Order
                </button>

                <p className="mt-3 text-xs text-gray-500">
                  Tip: Tracking codes are 8 characters.
                </p>
              </div>
            </div>

            <div className="lg:col-span-2">
              <div className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-gray-900">Status</h2>
                    <p className="mt-1 text-sm text-gray-600">
                      {loading
                        ? "Loading…"
                        : appt
                          ? `Tracking: ${appt.trackingCode}`
                          : "Enter a tracking code to see your status."}
                    </p>
                  </div>
                  {appt?.updatedAt && (
                    <p className="text-xs text-gray-500">
                      Updated {appt.updatedAt.toDate().toLocaleString()}
                    </p>
                  )}
                </div>

                {error && (
                  <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {error}
                  </div>
                )}

                {appt && appt.status === "cancelled" && (
                  <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
                    This order was cancelled. If you think this is a mistake, please WhatsApp us.
                  </div>
                )}

                {appt && appt.status !== "cancelled" && (
                  <div className="mt-6">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-2xl border border-brand-100 bg-brand-50/30 p-5">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                          Booking
                        </p>
                        <p className="mt-2 text-sm text-gray-700">
                          <span className="font-semibold text-gray-900">Schedule:</span> {appt.date || "—"} • {appt.timeWindow || "—"}
                        </p>
                        <p className="mt-2 text-sm text-gray-700">
                          <span className="font-semibold text-gray-900">Method:</span> {appt.method === "pickup" ? "Pickup & Delivery" : "Drop-off"}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-brand-100 bg-brand-50/30 p-5">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                          Services
                        </p>
                        <p className="mt-2 text-sm text-gray-700">
                          {appt.services.length ? appt.services.join(", ") : "—"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 rounded-2xl border border-brand-100 bg-white p-5">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
                        Progress
                      </p>
                      <div className="mt-4 grid gap-3">
                        {steps.map((s, idx) => {
                          const done = currentRank >= idx;
                          const active = currentRank === idx;
                          return (
                            <div key={s.key} className="flex items-start gap-3">
                              <div
                                className={`mt-0.5 flex h-7 w-7 items-center justify-center rounded-full ring-1 ${
                                  done
                                    ? "bg-brand-700 text-white ring-brand-700"
                                    : "bg-white text-brand-400 ring-brand-200"
                                }`}
                              >
                                {done ? (
                                  <CheckCircle2 size={16} />
                                ) : (
                                  <span className="text-xs font-bold">{idx + 1}</span>
                                )}
                              </div>
                              <div>
                                <p
                                  className={`text-sm font-semibold ${
                                    active ? "text-brand-900" : "text-gray-900"
                                  }`}
                                >
                                  {s.label}
                                </p>
                                <p className="text-sm text-gray-600">{s.desc}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {!loading && !error && !appt && activeCode && (
                  <div className="mt-6 rounded-2xl border border-brand-200 bg-brand-50/30 p-6 text-sm text-gray-700">
                    No order found yet. If you just booked, wait a moment and try again.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function ContactPage({
  socialSettings,
  contact,
}: {
  socialSettings: SocialSettings;
  contact: ContactSettings;
}) {
  const { ref, visible } = useInView();
  const [submitted, setSubmitted] = useState(false);

  const ADDRESS_LINES = [
    "455 General Beyers Street,",
    "Pretoria North, 0182",
    "South Africa",
  ];

  const MAP_SEARCH_URL =
    "https://www.google.com/maps/search/?api=1&query=455+General+Beyers+Street+Pretoria+North+0182+South+Africa";
  const MAP_EMBED_URL =
    "https://www.google.com/maps?q=455%20General%20Beyers%20Street%20Pretoria%20North%200182%20South%20Africa&output=embed";

  const HOURS = [
    { label: "Mon - Sat", value: "8:00 AM – 4:30 PM" },
    { label: "Sunday", value: "8:00 AM – 1:00 PM" },
  ];

  const whatsappPrefill = useMemo(
    () =>
      waPrefill(
        contact.whatsappNumber,
        "Hi LEEBROWN CLEANIT, I need assistance."
      ),
    [contact.whatsappNumber]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <main ref={ref} className="bg-white">
      <section className="bg-brand-950 pt-28">
        <div className="mx-auto max-w-7xl px-6 pb-16 pt-10 lg:px-8">
          <div className={`max-w-2xl ${visible ? "animate-fade-in-up" : "opacity-0"}`}>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">
              Get In Touch
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white sm:text-5xl">
              Contact Us
            </h1>
            <p className="mt-4 text-brand-200">
              We're here to help! Reach out to us with any questions, feedback, or special requests.
            </p>
          </div>
        </div>
      </section>

      <section className="py-20">
        <div className="mx-auto max-w-7xl px-6 lg:px-8">
          <div className="grid gap-12 lg:grid-cols-2">
            <div className={`${visible ? "animate-slide-left" : "opacity-0"}`}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <MapPin size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900">Visit Us</h3>
                      <a
                        href={MAP_SEARCH_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 block text-sm leading-relaxed text-brand-700 underline decoration-brand-300 underline-offset-2 hover:text-brand-900"
                      >
                        {ADDRESS_LINES.map((l) => (
                          <span key={l}>
                            {l}
                            <br />
                          </span>
                        ))}
                      </a>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <Phone size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900">Call Us</h3>
                      <a
                        href={`tel:${contact.phoneTel}`}
                        className="mt-2 block text-sm font-semibold text-gray-800 hover:text-brand-900"
                      >
                        {contact.phoneDisplay}
                      </a>
                      <p className="mt-1 text-xs text-gray-500">
                        Available during business hours
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <Mail size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900">Email Us</h3>
                      <a
                        href={`mailto:${contact.emailPrimary}`}
                        className="mt-2 block text-sm text-gray-700 hover:text-brand-900"
                      >
                        {contact.emailPrimary}
                      </a>
                      <a
                        href={`mailto:${contact.emailSupport}`}
                        className="mt-1 block text-sm text-gray-700 hover:text-brand-900"
                      >
                        {contact.emailSupport}
                      </a>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-brand-200 bg-brand-50/40 p-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <Clock size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-gray-900">Business Hours</h3>
                      <div className="mt-2 space-y-1 text-sm text-gray-700">
                        {HOURS.map((h) => (
                          <p key={h.label}>
                            <span className="font-semibold text-gray-900">{h.label}:</span> {h.value}
                          </p>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-8 rounded-2xl border border-brand-200 bg-white p-6">
                <h3 className="text-lg font-bold text-gray-900">Need Immediate Assistance?</h3>
                <p className="mt-2 text-sm text-gray-600">
                  For urgent orders or immediate support, reach us directly via WhatsApp or phone.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <a
                    href={whatsappPrefill}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
                  >
                    <MessageCircle size={18} /> WhatsApp
                  </a>
                  <a
                    href={`tel:${contact.phoneTel}`}
                    className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-6 py-3 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
                  >
                    <Phone size={18} /> Call Now
                  </a>
                </div>
              </div>

              <div className="mt-8 rounded-2xl border border-brand-200 bg-brand-50/30 p-6">
                <h3 className="text-lg font-bold text-gray-900">Follow Us</h3>
                <p className="mt-2 text-sm text-gray-600">
                  Stay updated with our latest offers and laundry tips.
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  {SOCIAL_PLATFORMS.filter(
                    (p) =>
                      socialSettings[p.key]?.enabled && Boolean(socialSettings[p.key]?.url)
                  ).map((p) => (
                    <a
                      key={p.key}
                      href={socialSettings[p.key].url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white text-brand-800 ring-1 ring-brand-200 transition-colors hover:bg-brand-700 hover:text-white"
                      aria-label={p.label}
                      title={p.label}
                    >
                      <p.icon size={18} />
                    </a>
                  ))}
                </div>
              </div>
            </div>

            <div className={`${visible ? "animate-slide-right" : "opacity-0"}`}>
              {submitted ? (
                <div className="flex h-full items-center justify-center rounded-2xl bg-green-50 p-12 text-center">
                  <div>
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                      <CheckCircle2 size={32} className="text-green-600" />
                    </div>
                    <h3 className="mt-4 text-2xl font-bold text-green-900">Message Sent!</h3>
                    <p className="mt-2 text-green-700">
                      Thanks for reaching out. We'll get back to you as soon as possible.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSubmitted(false)}
                      className="mt-6 rounded-full bg-green-700 px-8 py-3 text-sm font-semibold text-white transition-colors hover:bg-green-800"
                    >
                      Send another message
                    </button>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleSubmit}
                  className="rounded-2xl border border-brand-200 bg-white p-8 shadow-sm"
                >
                  <h3 className="text-xl font-bold text-gray-900">Send Us a Message</h3>
                  <p className="mt-1 text-sm text-gray-500">
                    We'll respond as soon as possible.
                  </p>

                  <div className="mt-6 space-y-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Full Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="w-full rounded-xl border border-brand-200 px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="Full Name"
                        autoComplete="name"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Phone Number
                      </label>
                      <input
                        type="tel"
                        className="w-full rounded-xl border border-brand-200 px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="e.g. +27..."
                        autoComplete="tel"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Email Address <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="email"
                        required
                        className="w-full rounded-xl border border-brand-200 px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="you@example.com"
                        autoComplete="email"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Subject <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        className="w-full rounded-xl border border-brand-200 px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="What can we help you with?"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">
                        Message <span className="text-red-500">*</span>
                      </label>
                      <textarea
                        rows={5}
                        required
                        className="w-full rounded-xl border border-brand-200 px-4 py-3 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="Write your message..."
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition-all hover:bg-brand-800 hover:shadow-lg hover:shadow-brand-700/25"
                    >
                      Send Message
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-6 overflow-hidden rounded-2xl border border-brand-200 bg-white shadow-sm">
                <div className="flex items-center justify-between gap-4 border-b border-brand-100 px-6 py-4">
                  <div>
                    <h3 className="font-bold text-gray-900">Map</h3>
                    <p className="text-sm text-gray-600">Find us in Pretoria North</p>
                  </div>
                  <a
                    href={MAP_SEARCH_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-full bg-brand-50 px-4 py-2 text-sm font-semibold text-brand-800 ring-1 ring-brand-200 transition-colors hover:bg-brand-100"
                  >
                    Open in Google Maps
                  </a>
                </div>
                <div className="aspect-[16/10]">
                  <iframe
                    title="LEEBROWN CLEANIT location"
                    src={MAP_EMBED_URL}
                    loading="lazy"
                    className="h-full w-full"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

function HomeContactTeaser({ contact }: { contact: ContactSettings }) {
  const { ref, visible } = useInView();
  const whatsappPrefill = useMemo(
    () =>
      waPrefill(
        contact.whatsappNumber,
        "Hi LEEBROWN CLEANIT, I’d like to ask a question."
      ),
    [contact.whatsappNumber]
  );

  return (
    <section ref={ref} className="bg-white py-20">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div
          className={`overflow-hidden rounded-2xl border border-brand-200 bg-brand-50/40 p-10 text-center shadow-sm sm:p-14 ${
            visible ? "animate-fade-in-up" : "opacity-0"
          }`}
        >
          <h3 className="font-display text-3xl font-bold text-gray-900">
            Questions or Special Requests?
          </h3>
          <p className="mx-auto mt-3 max-w-2xl text-gray-600">
            Visit us in Pretoria North, call/WhatsApp us, or send a message on our Contact page.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a
              href="#/contact"
              className="inline-flex items-center gap-2 rounded-full bg-brand-700 px-8 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800"
            >
              Contact Us
              <ArrowRight size={16} />
            </a>
            <a
              href={whatsappPrefill}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white px-8 py-3.5 text-sm font-semibold text-brand-900 transition-colors hover:bg-brand-50"
            >
              WhatsApp
              <MessageCircle size={16} />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function AdminAccess({
  user,
  authReady,
  onAdminSignIn,
  onResetPassword,
  onSignOut,
}: {
  user: User | null;
  authReady: boolean;
  onAdminSignIn: (email: string, password: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const email = user?.email?.toLowerCase() ?? null;
  const allowed = email ? ADMIN_ALLOWED_EMAILS.has(email) : false;

  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  const Header = ({ title, subtitle }: { title: string; subtitle: string }) => (
    <section className="bg-brand-950 pt-28">
      <div className="mx-auto max-w-7xl px-6 pb-14 pt-10 lg:px-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">
          Admin
        </p>
        <h1 className="mt-3 font-display text-4xl font-bold leading-tight text-white sm:text-5xl">
          {title}
        </h1>
        <p className="mt-4 max-w-2xl text-brand-200">{subtitle}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a
            href="#/home"
            className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-white/15"
          >
            <ArrowRight size={16} className="rotate-180" /> Back to Home
          </a>
        </div>
      </div>
    </section>
  );

  if (!firebaseEnabled) {
    return (
      <main className="min-h-screen bg-white">
        <Header
          title="Admin Settings"
          subtitle="Firebase is not configured yet, so admin sign-in is disabled."
        />
        <section className="py-14">
          <div className="mx-auto max-w-3xl px-6 lg:px-8">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-amber-900">
              Enable <b>Email/Password</b> sign-in in Firebase Authentication.
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (!authReady) {
    return (
      <main className="min-h-screen bg-white">
        <Header title="Admin Settings" subtitle="Loading…" />
      </main>
    );
  }

  if (!user) {
    return (
      <main className="min-h-screen bg-brand-950 pt-24">
        <div className="mx-auto max-w-6xl px-6 py-14 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div className="text-white">
              <a
                href="#/home"
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm font-semibold text-white/90 transition-colors hover:bg-white/10"
              >
                <ArrowRight size={16} className="rotate-180" /> Back to Home
              </a>

              <div className="mt-8 flex items-center gap-3">
                <img
                  src="/logo.jpeg"
                  alt="LEEBROWN CLEANIT"
                  className="h-12 w-12 rounded-2xl object-cover ring-2 ring-white/10"
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-300">
                    Admin Portal
                  </p>
                  <p className="mt-1 text-xl font-bold tracking-[0.12em]">
                    LEEBROWN <span className="text-brand-400">CLEANIT</span>
                  </p>
                </div>
              </div>

              <h1 className="mt-6 font-display text-4xl font-bold leading-tight sm:text-5xl">
                Sign in to manage appointments
              </h1>
              <p className="mt-4 max-w-xl text-brand-200">
                Access your business dashboard to view bookings, update statuses, and manage settings.
              </p>
            </div>

            <div className="lg:justify-self-end">
              <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white p-8 shadow-2xl shadow-black/20">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">
                  Admin Login
                </p>
                <h2 className="mt-2 text-2xl font-bold text-gray-900">Welcome back</h2>
                <p className="mt-2 text-sm text-gray-600">
                  Sign in with your admin email and password.
                </p>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setStatus(null);
                    setLoading(true);
                    try {
                      await onAdminSignIn(loginEmail.trim(), loginPassword);
                    } catch (err: any) {
                      const msg =
                        typeof err?.message === "string"
                          ? err.message
                          : "Sign-in failed. Please check your details.";
                      setStatus(msg);
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="mt-6 space-y-4"
                >
                  <div>
                    <label className="mb-1 block text-sm font-medium text-gray-700">
                      Email
                    </label>
                    <div className="relative">
                      <Mail
                        size={16}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-500"
                      />
                      <input
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        type="email"
                        required
                        className="w-full rounded-xl border border-brand-200 bg-white py-3 pl-11 pr-4 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="you@company.com"
                        autoComplete="email"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="block text-sm font-medium text-gray-700">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={async () => {
                          setStatus(null);
                          const e = loginEmail.trim();
                          if (!e) {
                            setStatus("Enter your email above to reset your password.");
                            return;
                          }
                          setLoading(true);
                          try {
                            await onResetPassword(e);
                            setStatus(
                              "Password reset email sent (if the account exists). Check your inbox."
                            );
                          } catch (err: any) {
                            const msg =
                              typeof err?.message === "string"
                                ? err.message
                                : "Could not send reset email.";
                            setStatus(msg);
                          } finally {
                            setLoading(false);
                          }
                        }}
                        disabled={loading}
                        className="text-xs font-semibold text-brand-700 hover:text-brand-900 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Forgot?
                      </button>
                    </div>

                    <div className="relative">
                      <input
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        type={showPassword ? "text" : "password"}
                        required
                        className="w-full rounded-xl border border-brand-200 bg-white py-3 pl-4 pr-11 text-sm outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                        placeholder="Your password"
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-brand-600 transition-colors hover:bg-brand-50 hover:text-brand-900"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-xl bg-brand-700 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? "Signing in…" : "Sign in"}
                  </button>

                  {status && (
                    <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-900">
                      {status}
                    </div>
                  )}

                  <p className="pt-1 text-xs text-gray-500">
                    Tip: If you don’t have admin access yet, contact LEEBROWN CLEANIT to be added.
                  </p>
                </form>
              </div>
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (!allowed) {
    return (
      <main className="min-h-screen bg-white">
        <Header
          title="Access Denied"
          subtitle={`Signed in as ${user.email}. This account is not permitted to access Admin Settings.`}
        />
        <section className="py-14">
          <div className="mx-auto max-w-3xl px-6 lg:px-8">
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-rose-900">
              <p className="font-semibold">This admin area is restricted.</p>
              <p className="mt-2 text-sm">
                Please sign out and sign in with an authorized admin account.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="rounded-full bg-rose-700 px-7 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-800"
                >
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>
    );
  }

  return (
    <>
      <div className="fixed right-5 top-24 z-[70] hidden items-center gap-2 rounded-full border border-brand-200 bg-white/95 px-3 py-2 shadow-lg shadow-black/5 backdrop-blur sm:flex">
        <span className="max-w-[260px] truncate text-xs font-semibold text-gray-800">
          Admin: {user.email}
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="rounded-full bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-brand-800"
        >
          Sign out
        </button>
      </div>
      <AdminPage />
    </>
  );
}

function Footer({
  socialSettings,
  contact,
}: {
  socialSettings: SocialSettings;
  contact: ContactSettings;
}) {
  return (
    <footer className="bg-brand-950 pt-20 text-brand-200">
      <div className="mx-auto max-w-7xl px-6 lg:px-8">
        <div className="grid gap-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <div className="flex items-center gap-2">
              <img
                src="/logo.jpeg"
                alt="LEEBROWN CLEANIT Logo"
                className="h-10 w-10 rounded-xl object-cover"
              />
              <span className="text-xl font-bold tracking-[0.1em] text-white">
                LEEBROWN <span className="text-brand-400">CLEANIT</span>
              </span>
            </div>
            <p className="mt-4 text-sm leading-relaxed text-brand-300">
              Professional laundry and dry cleaning services. Fresh, clean, and perfectly pressed — every time.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              {SOCIAL_PLATFORMS.filter(
                (p) => socialSettings[p.key]?.enabled && Boolean(socialSettings[p.key]?.url)
              ).map((p) => (
                <a
                  key={p.key}
                  href={socialSettings[p.key].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition-colors hover:bg-brand-600 hover:text-white"
                  aria-label={p.label}
                  title={p.label}
                >
                  <p.icon size={18} />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 className="mb-4 font-semibold uppercase tracking-wider text-white">
              Services
            </h4>
            {[
              "Wash & Fold",
              "Dry Cleaning",
              "Bedding & Large Items",
              "Shirts & Ironing",
              "Express Same-Day",
            ].map((l) => (
              <a
                key={l}
                href="#/services"
                className="block py-1.5 text-sm transition-colors hover:text-brand-400"
              >
                {l}
              </a>
            ))}
            <a
              href="#/ourwork"
              className="mt-2 inline-block py-1.5 text-sm font-semibold text-brand-300 transition-colors hover:text-brand-100"
            >
              View Our Work
            </a>
          </div>

          <div>
            <h4 className="mb-4 font-semibold uppercase tracking-wider text-white">
              Company
            </h4>
            {[
              { label: "About Us", href: "#/about" },
              { label: "Pricing", href: "#/pricing" },
              { label: "Track Order", href: "#/track" },
              { label: "Our Work", href: "#/ourwork" },
              { label: "Reviews", href: "#/reviews" },
              { label: "Contact", href: "#/contact" },
            ].map((l) => (
              <a
                key={l.label}
                href={l.href}
                className="block py-1.5 text-sm transition-colors hover:text-brand-400"
              >
                {l.label}
              </a>
            ))}
          </div>

          <div>
            <h4 className="mb-4 font-semibold uppercase tracking-wider text-white">
              Contact
            </h4>
            <div className="space-y-3 text-sm">
              <a
                href="https://www.google.com/maps/search/?api=1&query=455+General+Beyers+Street+Pretoria+North+0182+South+Africa"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-2 transition-colors hover:text-brand-300"
              >
                <MapPin size={16} className="mt-0.5 shrink-0 text-brand-400" />
                <span>
                  455 General Beyers St,<br />Pretoria North, 0182
                </span>
              </a>
              <a
                href={`tel:${contact.phoneTel}`}
                className="flex items-center gap-2 transition-colors hover:text-brand-300"
              >
                <Phone size={16} className="text-brand-400" /> {contact.phoneDisplay}
              </a>
              <a
                href={waPrefill(contact.whatsappNumber, "Hi LEEBROWN CLEANIT!")}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 transition-colors hover:text-brand-300"
              >
                <MessageCircle size={16} className="text-brand-400" /> WhatsApp us
              </a>
              <a
                href={`mailto:${contact.emailPrimary}`}
                className="flex items-center gap-2 transition-colors hover:text-brand-300"
              >
                <Mail size={16} className="text-brand-400" /> {contact.emailPrimary}
              </a>
              <p className="flex items-center gap-2">
                <Clock size={16} className="text-brand-400" /> Mon - Sat: 8:00am - 4:30pm
              </p>
              <p className="flex items-center gap-2">
                <Clock size={16} className="text-brand-400" /> Sunday: 8:00am - 1:00pm
              </p>
            </div>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-center justify-center gap-4 border-t border-white/10 py-8 text-sm text-brand-400 sm:flex-row">
          <p>© {new Date().getFullYear()} LEEBROWN. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}

/* ─── App ─── */
export function App() {
  const [bookingOpen, setBookingOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!firebaseEnabled);

  const initialCached = useMemo(() => {
    try {
      return loadCachedPublicSettings();
    } catch {
      return { social: SOCIAL_DEFAULTS, contact: CONTACT_DEFAULTS };
    }
  }, []);

  const [socialSettings, setSocialSettings] = useState<SocialSettings>(
    initialCached.social
  );
  const [contactSettings, setContactSettings] = useState<ContactSettings>(
    initialCached.contact
  );

  useEffect(() => {
    if (!firebaseEnabled || !auth) {
      setAuthReady(true);
      return;
    }

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseEnabled || !db) {
      setSocialSettings(SOCIAL_DEFAULTS);
      setContactSettings(CONTACT_DEFAULTS);
      return;
    }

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

        setSocialSettings(nextSocial);
        setContactSettings(nextContact);
        cachePublicSettings({ social: nextSocial, contact: nextContact });
      },
      () => {
        // Keep cached values
      }
    );

    return () => unsub();
  }, []);

  const parseHash = (hash: string) => {
    const raw = hash || "";
    const cleaned = raw.startsWith("#/")
      ? raw.slice(2)
      : raw.startsWith("#")
        ? raw.slice(1)
        : raw;
    const path = cleaned.split("?")[0].split("&")[0];
    return path;
  };

  const deriveRoute = (
    path: string
  ): "home" | "contact" | "pricing" | "track" | "admin" => {
    if (path === "contact") return "contact";
    if (path === "pricing") return "pricing";
    if (path === "track") return "track";
    if (path === "admin") return "admin";
    return "home";
  };

  const [hashPath, setHashPath] = useState<string>(() => {
    if (typeof window === "undefined") return "home";
    return parseHash(window.location.hash) || "home";
  });

  const [route, setRoute] = useState<
    "home" | "contact" | "pricing" | "track" | "admin"
  >(() => {
    if (typeof window === "undefined") return "home";
    return deriveRoute(parseHash(window.location.hash));
  });

  const openBooking = () => setBookingOpen(true);
  const closeBooking = () => setBookingOpen(false);

  const onGoogleSignIn = async () => {
    if (!firebaseEnabled || !auth) return;
    await signInWithPopup(auth, googleProvider);
  };

  const onSignOut = async () => {
    if (!firebaseEnabled || !auth) return;
    await signOut(auth);
  };

  const onGoogleSignOut = onSignOut;

  const onAdminSignIn = async (email: string, password: string) => {
    if (!firebaseEnabled || !auth) return;
    await signInWithEmailAndPassword(auth, email, password);
  };

  const onResetPassword = async (email: string) => {
    if (!firebaseEnabled || !auth) return;
    await sendPasswordResetEmail(auth, email);
  };

  useEffect(() => {
    const onHashChange = () => {
      const path = parseHash(window.location.hash) || "home";
      setHashPath(path);
      setRoute(deriveRoute(path));
    };
    window.addEventListener("hashchange", onHashChange);
    onHashChange();
    return () => window.removeEventListener("hashchange", onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const base = "LEEBROWN CLEANIT | Professional Laundry & Dry Cleaning in Pretoria";
    document.title =
      route === "contact"
        ? `Contact Us | ${base}`
        : route === "pricing"
          ? `Pricing | ${base}`
          : route === "track"
            ? `Track Order | ${base}`
            : route === "admin"
              ? `Admin Settings | ${base}`
              : base;

    if (
      route === "contact" ||
      route === "pricing" ||
      route === "track" ||
      route === "admin"
    ) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [route]);

  useEffect(() => {
    if (route !== "home") return;

    const path = hashPath;
    if (!path || path === "home") {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (path === "contact" || path === "pricing" || path === "track" || path === "admin") {
      return;
    }

    window.setTimeout(() => {
      const el = document.getElementById(path);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }, [route, hashPath]);

  return (
    <div className="min-h-screen font-sans antialiased">
      <Navbar onOpenBooking={openBooking} contact={contactSettings} />

      {route === "contact" ? (
        <ContactPage socialSettings={socialSettings} contact={contactSettings} />
      ) : route === "pricing" ? (
        <PricingPage
          onOpenBooking={openBooking}
          user={user}
          authReady={authReady}
          onGoogleSignIn={onGoogleSignIn}
          onGoogleSignOut={onGoogleSignOut}
        />
      ) : route === "track" ? (
        <TrackOrderPage contact={contactSettings} />
      ) : route === "admin" ? (
        <AdminAccess
          user={user}
          authReady={authReady}
          onAdminSignIn={onAdminSignIn}
          onResetPassword={onResetPassword}
          onSignOut={onSignOut}
        />
      ) : (
        <>
          <Hero onOpenBooking={openBooking} />
          <FeaturesSection />
          <ServicesOverview onOpenBooking={openBooking} />
          <OurWorkSection />
          <HowItWorks />
          <AboutSection />
          <ReviewsSection />
          <HomeContactTeaser contact={contactSettings} />
        </>
      )}

      <Footer socialSettings={socialSettings} contact={contactSettings} />

      <button
        type="button"
        onClick={openBooking}
        className="fixed bottom-5 right-5 z-[70] inline-flex items-center gap-2 rounded-full bg-brand-700 px-5 py-3 text-sm font-semibold text-white shadow-xl shadow-brand-950/30 transition-all hover:bg-brand-800"
        aria-label="Open booking"
      >
        <CalendarDays size={18} />
        Book
      </button>

      <BookingModal open={bookingOpen} onClose={closeBooking} contact={contactSettings} />
    </div>
  );
}
