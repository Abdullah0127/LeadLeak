import {
  Activity,
  BellRing,
  Briefcase,
  Code2,
  FileCheck2,
  Gauge,
  Globe,
  KeyRound,
  Layers,
  LineChart,
  Mail,
  Radar,
  ShieldCheck,
  Store,
  UserPlus,
  Zap,
} from "lucide-react";

// ==========================================
// PUBLIC SITE CONTENT
// ==========================================
// Copy is preserved from the previous homepage. Statements about the
// product describe what the backend actually does today; anything not
// built yet is marked "coming soon". Do not add statistics, customer
// names or ratings that are not genuine.

export const NAV_LINKS = [
  { label: "Features", href: "/#features" },
  { label: "How it works", href: "/#how-it-works" },
  { label: "Pricing", href: "/#pricing" },
  { label: "FAQ", href: "/#faq" },
];

export const HERO = {
  eyebrow: "Smart website monitoring",
  titleStart: "Never lose",
  titleAccent: "a lead.",
  description:
    "Detect website problems early, monitor performance, and protect every opportunity to connect with your customers.",
  chips: [
    { label: "Uptime checks", icon: Activity },
    { label: "SSL tracking", icon: ShieldCheck },
    { label: "Form monitoring", icon: FileCheck2, soon: true },
  ],
};

export const FEATURES = {
  eyebrow: "Complete website protection",
  titleStart: "Everything your website needs.",
  titleAccent: "Nothing important missed.",
  description:
    "From website availability to contact form health, LeadLeak helps you identify problems before they turn into lost opportunities.",
  items: [
    {
      title: "Uptime Monitoring",
      label: "Website availability",
      icon: Radar,
      tone: "blue",
      description:
        "Know immediately when your website goes offline. LeadLeak keeps checking your website so you can respond before customers notice.",
    },
    {
      title: "SSL Monitoring",
      label: "Website security",
      icon: ShieldCheck,
      tone: "lavender",
      description:
        "Keep your website secure. Track SSL certificate validity and identify certificate problems before they affect visitor trust.",
    },
    {
      title: "Response Time",
      label: "Performance tracking",
      icon: Gauge,
      tone: "cyan",
      description:
        "Understand how quickly your website responds. Track performance changes and identify slowdowns.",
    },
    {
      title: "Form Monitoring",
      label: "Lead protection",
      icon: FileCheck2,
      tone: "pink",
      soon: true,
      description:
        "Protect your incoming leads. Check whether your website contact forms are working correctly.",
    },
  ],
};

// Feature deep-dives. Each bullet describes current backend behaviour.
export const SHOWCASES = [
  {
    id: "uptime",
    eyebrow: "Uptime monitoring",
    title: "Know the moment your website stops responding.",
    description:
      "LeadLeak checks every verified website on a regular schedule and records each result, so you always know whether visitors can reach you.",
    points: [
      { icon: Radar, text: "Automatic checks every five minutes" },
      { icon: ShieldCheck, text: "Outages confirmed by a second failed check to avoid false alarms" },
      { icon: Mail, text: "Email alerts when a website goes down — and when it recovers" },
    ],
    visual: "uptime",
  },
  {
    id: "ssl",
    eyebrow: "SSL certificate monitoring",
    title: "Renew certificates before visitors see a warning.",
    description:
      "Every check also inspects your SSL certificate, so an expired or invalid certificate never quietly turns visitors away.",
    points: [
      { icon: ShieldCheck, text: "Certificate validity checked with every monitoring run" },
      { icon: BellRing, text: "An alert when a certificate expires within 30 days" },
      { icon: KeyRound, text: "Clear details when a certificate is invalid" },
    ],
    visual: "ssl",
  },
  {
    id: "analytics",
    eyebrow: "Website health analytics",
    title: "See how your website performs over time.",
    description:
      "Uptime percentages and response times are calculated from real check history, with gaps shown honestly instead of counted as uptime.",
    points: [
      { icon: LineChart, text: "Uptime for the last 24 hours, 7 days and 30 days" },
      { icon: Zap, text: "Average response time from successful checks" },
      { icon: Activity, text: "A full history of every monitoring check" },
    ],
    visual: "analytics",
  },
];

export const STEPS = {
  eyebrow: "How LeadLeak works",
  titleStart: "Four steps to",
  titleAccent: "protect every opportunity.",
  description:
    "Getting started is simple. Connect your website, verify ownership and let LeadLeak help you monitor what matters.",
  closing: "Your website works for your business.",
  closingAccent: "Let LeadLeak watch over it.",
  items: [
    {
      title: "Create Your Account",
      label: "Get started",
      icon: UserPlus,
      description:
        "Sign up for LeadLeak in minutes. Create your account and set up your workspace to get started.",
    },
    {
      title: "Add Your Website",
      label: "Connect your website",
      icon: Globe,
      description:
        "Enter the website URL you want to protect. You can organize your websites inside your LeadLeak workspace.",
    },
    {
      title: "Verify Your Website",
      label: "Secure verification",
      icon: KeyRound,
      description:
        "Confirm that you own or have permission to monitor the website. This helps keep website monitoring secure.",
    },
    {
      title: "Monitor and Get Alerts",
      label: "Stay protected",
      icon: BellRing,
      description:
        "LeadLeak checks your website and supported forms. Receive alerts when a problem is detected.",
    },
  ],
};

export const AUDIENCES = {
  eyebrow: "Who it's for",
  titleStart: "One platform.",
  titleAccent: "Different needs. One goal.",
  description:
    "Whether you manage client websites or run your own business, LeadLeak helps you stay aware of website problems.",
  items: [
    {
      title: "Digital Marketing Agencies",
      tag: "Client websites",
      icon: Layers,
      tone: "lavender",
      description:
        "Manage and monitor client websites from one place. Identify website issues before they affect your clients' campaigns and leads.",
      points: ["Monitor multiple client websites", "Stay informed about website issues", "Keep clients updated"],
    },
    {
      title: "WordPress Developers",
      tag: "Site maintenance",
      icon: Code2,
      tone: "blue",
      description:
        "Keep the websites you build and maintain under control. Spot downtime, SSL problems and other supported issues without constant manual checks.",
      points: ["Keep track of client websites", "Identify technical problems", "Improve website maintenance"],
    },
    {
      title: "Small Businesses",
      tag: "Customer enquiries",
      icon: Store,
      tone: "cyan",
      description:
        "Your website helps customers reach your business. Monitor its health and get notified when something needs your attention.",
      points: ["Monitor website availability", "Receive important alerts", "Protect online opportunities"],
    },
  ],
};

/*
  TESTIMONIALS — PLACEHOLDER CONTENT
  No genuine customer testimonials exist yet. Every entry is a labelled
  placeholder. To go live, replace quote/name/role/company with real,
  approved customer content and set `placeholder: false`.
  Do NOT add ratings, logos or customer names that are not genuine.
*/
export const TESTIMONIALS = {
  eyebrow: "Testimonials",
  titleStart: "Words from the people",
  titleAccent: "who use LeadLeak.",
  description:
    "A few thoughts from the businesses, developers and agencies keeping their websites healthy with LeadLeak.",
  items: [
    {
      id: "t1",
      quote:
        "Replace this placeholder with a genuine customer testimonial describing how LeadLeak helped them keep their website healthy.",
      name: "Customer name",
      role: "Role",
      company: "Company",
      icon: Store,
      placeholder: true,
    },
    {
      id: "t2",
      quote:
        "Replace this placeholder with a genuine customer testimonial describing what changed for their business after adding LeadLeak.",
      name: "Customer name",
      role: "Role",
      company: "Company",
      icon: Briefcase,
      placeholder: true,
    },
    {
      id: "t3",
      quote:
        "Replace this placeholder with a genuine customer testimonial describing how LeadLeak fits into the way they manage client websites.",
      name: "Customer name",
      role: "Role",
      company: "Company",
      icon: Layers,
      placeholder: true,
    },
  ],
};

export const PRICING = {
  eyebrow: "Simple, transparent pricing",
  titleStart: "Plans that work best",
  titleAccent: "for your business.",
  description:
    "Choose the right level of protection for your websites. Start small and grow whenever your business needs more.",
  note: "Need a different setup?",
  noteLink: "Let's find the right plan for you.",
  plans: [
    {
      name: "Starter",
      description: "Everything you need to keep your first website healthy.",
      price: "5",
      period: "per month",
      websites: "1 website",
      buttonText: "Get started",
      popular: false,
      features: [
        "Website uptime monitoring",
        "SSL certificate monitoring",
        "Response time tracking",
        "Email notifications",
        "Basic monitoring history",
      ],
    },
    {
      name: "Pro",
      description: "More protection and visibility for growing businesses.",
      price: "15",
      period: "per month",
      websites: "5 websites",
      buttonText: "Choose Pro",
      popular: true,
      features: [
        "Everything in Starter",
        "Contact form monitoring",
        "Incident notifications",
        "Recovery notifications",
        "Detailed monitoring history",
      ],
    },
    {
      name: "Agency",
      description: "A simpler way to monitor and manage client websites.",
      price: "39",
      period: "per month",
      websites: "20 websites",
      buttonText: "Choose Agency",
      popular: false,
      features: [
        "Everything in Pro",
        "Client website organization",
        "Agency workspace",
        "Consolidated reports",
        "Manage multiple client websites",
      ],
    },
  ],
};

// FAQ answers updated only where the product has since changed:
// uptime / response time / SSL checks and email alerts are now built;
// contact form monitoring and billing are not yet.
export const FAQ = {
  eyebrow: "FAQ",
  titleStart: "Got questions?",
  titleAccent: "We've got answers.",
  description: "Here are a few things you might want to know about protecting your website with LeadLeak.",
  supportNote: "Here to help you keep your website protected.",
  items: [
    {
      question: "What is LeadLeak?",
      answer:
        "LeadLeak helps businesses, developers, and agencies monitor their websites and identify problems that could cause them to lose potential customers.",
    },
    {
      question: "What can LeadLeak monitor?",
      answer:
        "LeadLeak checks website uptime, response time, and SSL certificate health. Contact form monitoring is in development.",
    },
    {
      question: "Do I need to install anything on my website?",
      answer:
        "No software is needed. Uptime, SSL, and response-time checks work externally. You only add a small verification meta tag to your homepage to prove you own the website.",
    },
    {
      question: "Can I monitor multiple websites?",
      answer:
        "Yes. Plans have different website limits. The Agency plan is designed for managing multiple client websites from one workspace.",
    },
    {
      question: "How will I know if my website goes down?",
      answer:
        "LeadLeak emails the members of your workspace when a monitored website goes down and again when it recovers.",
    },
    {
      question: "Does contact form monitoring create fake leads?",
      answer:
        "No. Only forms you add are tested, as often as you choose (once a day by default). Each test message is clearly labelled as an automated LeadLeak test, so it is easy to recognise and filter.",
    },
    {
      question: "Can I change my plan later?",
      answer:
        "Yes. Every workspace starts with a 14-day free Pro trial, no card needed. You can then pay by card, bank transfer or EasyPaisa and switch plans whenever your needs change.",
    },
  ],
};

export const FINAL_CTA = {
  eyebrow: "Your website deserves better",
  titleStart: "Don't let a broken website",
  titleAccent: "cost you another lead.",
  description:
    "Keep an eye on your website, catch problems early, and protect every opportunity with LeadLeak. Start monitoring your website with confidence.",
  trust: "Simple setup. Clear monitoring. Better visibility.",
  signals: [
    { title: "Website monitoring", text: "Stay informed about website issues", icon: Globe },
    { title: "Uptime tracking", text: "Know when your site is down", icon: Activity },
    { title: "SSL Security", text: "Certificate monitoring", icon: ShieldCheck },
  ],
};

// Footer: every link points at a real route, section or address.
export const FOOTER = {
  description:
    "Website monitoring and lead protection for businesses, developers, and agencies. Keep your website healthy and every opportunity protected.",
  email: "support@leadleak.com",
  columns: [
    {
      title: "Product",
      links: [
        { label: "Features", href: "/#features" },
        { label: "How it works", href: "/#how-it-works" },
        { label: "Pricing", href: "/#pricing" },
      ],
    },
    {
      title: "Get started",
      links: [
        { label: "Create an account", href: "/register" },
        { label: "Sign in", href: "/login" },
        { label: "Who it's for", href: "/#who-its-for" },
      ],
    },
    {
      title: "Support",
      links: [
        { label: "FAQs", href: "/#faq" },
        { label: "Email support", href: "mailto:support@leadleak.com", external: true },
      ],
    },
  ],
  tagline: "Built to protect every opportunity.",
};
