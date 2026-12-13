import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowRight, Bell, BriefcaseBusiness, Check, CheckCircle2, ChevronDown,
  CircleHelp, ClipboardList, Clock3, Compass, FileCheck2, FileText, Handshake,
  LayoutDashboard, LogOut, MapPin, Menu, MessageSquareText, Plus, Search, Send,
  ShieldCheck, Sparkles, Users, X,
} from "lucide-react";
import { api, ApiError, json } from "./api";
import DemoExperience from "./DemoExperience";

type View = "overview" | "requirements" | "providers" | "business" | "quotes" | "workspace" | "admin";
type User = { id: string; full_name: string; email: string; is_admin: boolean };
type Component = {
  id: string; requirement_id: string; title: string; description: string; category: string;
  quantity: number | null; estimated_budget: number | null; priority: "essential" | "optional";
  source: "user" | "ai"; dependencies: string[]; status: string;
};
type Requirement = {
  id: string; creator_id: string; title: string; description: string; category: string | null;
  location: Record<string, string | number>; budget: number | null; deadline: string | null;
  expected_quantity: number | null; preferences: Record<string, unknown>; ai_analysis: Analysis | null;
  status: string; created_at: string; components?: Component[]; quotation_started?: boolean;
};
type Analysis = {
  project_type: string | null; understood_outcome: string; extracted_constraints: Record<string, unknown>;
  clarification_questions: { question: string; reason: string }[];
  suggested_components: {
    title: string; description: string; category: string; quantity: number | null;
    estimated_budget: number | null; priority: "essential" | "optional"; source: "ai";
    depends_on_titles: string[];
  }[];
  assumptions: string[];
};
type Business = {
  id: string; owner_id: string; business_name: string; description: string; categories: string[];
  capabilities: string[]; capacity: Record<string, number>; location: Record<string, string | number>;
  service_areas: string[]; availability: Record<string, unknown>; operating_hours: Record<string, unknown>;
  contact_info: Record<string, string>; price_range: Record<string, number>; portfolio: { url: string }[];
  documents?: Record<string, unknown>[]; verification_status: string; created_at: string;
};
type Match = { component_id: string; component_title: string; business: Business; score: number; explanation: string[] };
type Quote = {
  id: string; requirement_id: string; component_id: string; business_id: string; requested_by: string;
  amount: number | null; inclusions: string[]; exclusions: string[]; quantities: Record<string, unknown>;
  timeline: string | null; additional_charges: { description?: string; amount?: number }[];
  payment_terms: string | null; terms: string | null; status: string; created_at: string;
};
type ProviderRequest = { quotation: Quote; requirement: Pick<Requirement, "id" | "title" | "location" | "deadline" | "budget">; component: Component };
type Task = {
  id: string; collaboration_id: string; component_id: string | null; assigned_business_id: string;
  description: string; dependencies: string[]; deadline: string | null; status: string; updated_at: string;
};
type Collaboration = {
  id: string; requirement_id: string; requirement_title: string; status: string; deadline: string | null;
  tasks: Task[]; members: Pick<Business, "id" | "business_name">[];
};
type Notification = { id: string; type: string; content: string; read_at: string | null; created_at: string };
type Dashboard = {
  active_requirements: number; pending_quotations: number; active_collaborations: number;
  upcoming_deadlines: { id: string; title: string; deadline: string }[];
  unread_notifications: number; requirement_count: number;
};
const categories = [
  "Catering", "Stage & event infrastructure", "Sound & lighting", "Decoration",
  "Printing", "Photography & videography", "Furniture & equipment rentals",
  "Transportation", "Security", "Staffing", "Other",
];
const nav: { key: View; label: string; icon: typeof LayoutDashboard }[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "requirements", label: "Requirements", icon: ClipboardList },
  { key: "providers", label: "Provider discovery", icon: Compass },
  { key: "business", label: "Business profile", icon: BriefcaseBusiness },
  { key: "quotes", label: "Quotations", icon: FileText },
  { key: "workspace", label: "Collaboration", icon: Handshake },
];

function locationLabel(location: Record<string, string | number> | undefined) {
  if (!location) return "Location not set";
  return [location.locality, location.city, location.district, location.state].filter(Boolean).join(", ") || "Location not set";
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

function money(value: number | null | undefined) {
  return value == null ? "Not quoted" : `₹${new Intl.NumberFormat("en-IN").format(value)}`;
}

function pretty(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
}

export default function AppNext() {
  const [user, setUser] = useState<User | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [demoOpen, setDemoOpen] = useState(false);
  const [startRegistration, setStartRegistration] = useState(false);
  const [view, setView] = useState<View>("overview");
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [providerRequests, setProviderRequests] = useState<ProviderRequest[]>([]);
  const [collaborations, setCollaborations] = useState<Collaboration[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [activeRequirement, setActiveRequirement] = useState<Requirement | null>(null);
  const [activeCollaboration, setActiveCollaboration] = useState<Collaboration | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [messages, setMessages] = useState<{ id: string; sender_id: string; message: string; created_at: string }[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [viewLoading, setViewLoading] = useState(false);
  const [globalError, setGlobalError] = useState("");
  const [toast, setToast] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [modal, setModal] = useState<"requirement" | "response" | "task" | "report" | null>(null);
  const [respondingRequest, setRespondingRequest] = useState<ProviderRequest | null>(null);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<string[]>([]);
  const [formBusy, setFormBusy] = useState(false);

  const refreshWorkspace = useCallback(async () => {
    if (!user) return;
    setGlobalError("");
    try {
      const [summary, reqs, owned, quoteList, inbox, collabs, notices] = await Promise.all([
        api<Dashboard>("/dashboard"),
        api<Requirement[]>("/requirements"),
        api<Business[]>("/businesses/me"),
        api<Quote[]>("/quotes"),
        api<ProviderRequest[]>("/provider/requests"),
        api<Collaboration[]>("/collaborations"),
        api<Notification[]>("/notifications"),
      ]);
      setDashboard(summary);
      setRequirements(reqs);
      setBusinesses(owned);
      setQuotes(quoteList);
      setProviderRequests(inbox);
      setCollaborations(collabs);
      setNotifications(notices);
      if (activeRequirement && !reqs.some((item) => item.id === activeRequirement.id)) setActiveRequirement(null);
    } catch (error) {
      setGlobalError(errorText(error));
    }
  }, [user, activeRequirement]);

  useEffect(() => {
    api<User>("/auth/me").then(setUser).catch((error: unknown) => {
      if (!(error instanceof ApiError) || error.status !== 401) setGlobalError(errorText(error));
    }).finally(() => setSessionLoading(false));
  }, []);

  useEffect(() => {
    function handleExpiredSession() {
      setUser(null);
      setGlobalError("Your session expired. Sign in again to continue.");
      setRequirements([]);
      setBusinesses([]);
      setQuotes([]);
      setProviderRequests([]);
      setCollaborations([]);
      setActiveRequirement(null);
      setActiveCollaboration(null);
    }
    window.addEventListener("assemble:session-expired", handleExpiredSession);
    return () => window.removeEventListener("assemble:session-expired", handleExpiredSession);
  }, []);

  useEffect(() => { void refreshWorkspace(); }, [refreshWorkspace]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!activeRequirement) return;
    setRequirements((items) => items.map((item) => item.id === activeRequirement.id ? activeRequirement : item));
  }, [activeRequirement]);

  useEffect(() => {
    if (view !== "providers" || !activeRequirement) return;
    setViewLoading(true);
    api<Match[]>(`/requirements/${activeRequirement.id}/matches`)
      .then(setMatches)
      .catch((error: unknown) => setGlobalError(errorText(error)))
      .finally(() => setViewLoading(false));
  }, [view, activeRequirement?.id]);

  useEffect(() => {
    if (!activeCollaboration) return;
    Promise.all([
      api<Task[]>(`/collaborations/${activeCollaboration.id}/tasks`),
      api<{ id: string; sender_id: string; message: string; created_at: string }[]>(`/collaborations/${activeCollaboration.id}/messages`),
    ]).then(([taskList, thread]) => { setTasks(taskList); setMessages(thread); })
      .catch((error: unknown) => setGlobalError(errorText(error)));
  }, [activeCollaboration]);

  const requireSelection = useMemo(() => activeRequirement ?? requirements[0] ?? null, [activeRequirement, requirements]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormBusy(true);
    setGlobalError("");
    const form = new FormData(event.currentTarget);
    const isRegister = form.get("mode") === "register";
    const path = isRegister ? "/auth/register" : "/auth/login";
    try {
      const result = await api<{ user: User }>(path, {
        method: "POST",
        body: json({
          ...(isRegister ? { full_name: form.get("full_name") } : {}),
          email: form.get("email"),
          password: form.get("password"),
        }),
      });
      let verifiedUser: User;
      try {
        verifiedUser = await api<User>("/auth/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) {
          throw new ApiError("Sign-in was accepted, but the browser session was not retained. Please retry; if it continues, the API cookie/CORS settings need attention.", 401);
        }
        throw error;
      }
      if (verifiedUser.id !== result.user.id) {
        throw new ApiError("The signed-in account did not match the session returned by the API.", 401);
      }
      setUser(verifiedUser);
      setStartRegistration(false);
      setGlobalError("");
      setToast(`Welcome${verifiedUser.full_name ? `, ${verifiedUser.full_name.split(" ")[0]}` : ""}.`);
    } catch (error) {
      setGlobalError(errorText(error));
    } finally { setFormBusy(false); }
  }

  async function signOut() {
    try { await api<void>("/auth/logout", { method: "POST" }); }
    catch (error) { setGlobalError(errorText(error)); }
    finally {
      setUser(null);
      setRequirements([]);
      setBusinesses([]);
      setQuotes([]);
      setProviderRequests([]);
      setCollaborations([]);
      setActiveRequirement(null);
      setView("overview");
    }
  }

  async function openRequirement(id: string) {
    setViewLoading(true);
    setActiveRequirementId(id);
    try {
      const detail = await api<Requirement>(`/requirements/${id}`);
      setActiveRequirement(detail);
      setView("requirements");
    } catch (error) { setGlobalError(errorText(error)); }
    finally { setViewLoading(false); }
  }

  function setActiveRequirementId(id: string) {
    setActiveRequirement(requirements.find((item) => item.id === id) ?? null);
  }

  async function createRequirement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setFormBusy(true);
    try {
      const created = await api<Requirement>("/requirements", {
        method: "POST",
        body: json({
          title: form.get("title"),
          description: form.get("description"),
          category: form.get("category") || null,
          location: {
            locality: form.get("locality"),
            city: form.get("city"),
            district: form.get("district"),
            state: form.get("state") || "Telangana",
            ...(form.get("latitude") ? { latitude: Number(form.get("latitude")) } : {}),
            ...(form.get("longitude") ? { longitude: Number(form.get("longitude")) } : {}),
          },
          budget: form.get("budget") ? Number(form.get("budget")) : null,
          deadline: form.get("deadline") ? new Date(`${form.get("deadline")}T00:00:00`).toISOString() : null,
          expected_quantity: form.get("quantity") ? Number(form.get("quantity")) : null,
        }),
      });
      setRequirements((items) => [created, ...items]);
      setActiveRequirement(created);
      setModal(null);
      setView("requirements");
      try {
        const analysis = await api<Analysis>(`/requirements/${created.id}/analyze`, { method: "POST" });
        const detail = await api<Requirement>(`/requirements/${created.id}`);
        setActiveRequirement({ ...detail, ai_analysis: analysis });
        setToast("Analysis is ready. Review the questions and suggested components before approval.");
      } catch (error) {
        setGlobalError(errorText(error));
        setToast("Requirement saved. Add components manually or configure Gemini analysis before proceeding.");
      }
      await refreshWorkspace();
    } catch (error) { setGlobalError(errorText(error)); }
    finally { setFormBusy(false); }
  }

  async function reanalyzeRequirement(description: string) {
    if (!activeRequirement) return;
    setFormBusy(true);
    try {
      const updated = await api<Requirement>(`/requirements/${activeRequirement.id}`, {
        method: "PATCH", body: json({ description }),
      });
      const analysis = await api<Analysis>(`/requirements/${activeRequirement.id}/analyze`, { method: "POST" });
      setActiveRequirement({ ...updated, ai_analysis: analysis });
      setToast("Updated analysis is ready to review.");
    } catch (error) { setGlobalError(errorText(error)); }
    finally { setFormBusy(false); }
  }

  async function approvePlan() {
    if (!activeRequirement?.components?.length) return;
    setFormBusy(true);
    try {
      const components = activeRequirement.components.map((component) => ({
        id: component.id,
        title: component.title,
        description: component.description,
        category: component.category,
        quantity: component.quantity,
        estimated_budget: component.estimated_budget,
        priority: component.priority,
        source: component.source,
        dependencies: component.dependencies,
      }));
      const saved = await api<Component[]>(`/requirements/${activeRequirement.id}/plan`, { method: "PUT", body: json({ components }) });
      const detail = await api<Requirement>(`/requirements/${activeRequirement.id}`);
      setActiveRequirement({ ...detail, components: saved });
      setToast("Your fulfilment plan is approved.");
      await refreshWorkspace();
    } catch (error) { setGlobalError(errorText(error)); }
    finally { setFormBusy(false); }
  }

  function useAiSuggestions() {
    if (!activeRequirement?.ai_analysis) return;
    const suggested = activeRequirement.ai_analysis.suggested_components;
    const ids = new Map(suggested.map((component) => [component.title, crypto.randomUUID()]));
    setActiveRequirement({
      ...activeRequirement,
      components: suggested.map((component) => ({
        id: ids.get(component.title)!, requirement_id: activeRequirement.id, title: component.title,
        description: component.description, category: component.category, quantity: component.quantity,
        estimated_budget: component.estimated_budget, priority: component.priority, source: "ai",
        dependencies: component.depends_on_titles.flatMap((title) => ids.has(title) ? [ids.get(title)!] : []),
        status: "needed",
      })),
    });
  }

  async function findProviders() {
    if (!requireSelection) { setGlobalError("Create a requirement and approve its plan before provider discovery."); return; }
    if (requireSelection.status !== "plan_approved" && requireSelection.status !== "in_progress") {
      setGlobalError("Approve this requirement’s fulfilment plan before searching for providers.");
      return;
    }
    setActiveRequirementId(requireSelection.id);
    setView("providers");
  }

  async function selectProviderRequirement(id: string) {
    setViewLoading(true);
    try { setActiveRequirement(await api<Requirement>(`/requirements/${id}`)); }
    catch (error) { setGlobalError(errorText(error)); }
    finally { setViewLoading(false); }
  }

  async function sendQuoteRequest(componentId: string, businessId: string): Promise<boolean> {
    if (!requireSelection) return false;
    try {
      await api<Quote>(`/requirements/${requireSelection.id}/quote-requests`, {
        method: "POST", body: json({ component_id: componentId, business_id: businessId }),
      });
      setToast("Quotation request sent to the verified provider.");
      await refreshWorkspace();
      try {
        const detail = await api<Requirement>(`/requirements/${requireSelection.id}`);
        setActiveRequirement(detail);
        const refreshedMatches = await api<Match[]>(`/requirements/${requireSelection.id}/matches`);
        setMatches(refreshedMatches);
      } catch (error) {
        setGlobalError(errorText(error));
      }
      return true;
    } catch (error) {
      setGlobalError(errorText(error));
      return false;
    }
  }

  async function createBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setFormBusy(true);
    const split = (value: FormDataEntryValue | null) => String(value ?? "").split(",").map((part) => part.trim()).filter(Boolean);
    try {
      const business = await api<Business>("/businesses", {
        method: "POST",
        body: json({
          business_name: form.get("business_name"),
          description: form.get("description"),
          categories: split(form.get("categories")),
          capabilities: split(form.get("capabilities")),
          capacity: form.get("max_quantity") ? { max_quantity: Number(form.get("max_quantity")) } : {},
          location: { locality: form.get("locality"), city: form.get("city"), district: form.get("district"), state: form.get("state") },
          service_areas: split(form.get("service_areas")),
          availability: { available: null },
          operating_hours: { description: form.get("operating_hours") },
          contact_info: { email: form.get("contact_email"), phone: form.get("contact_phone") },
          price_range: {
            ...(form.get("price_min") ? { minimum: Number(form.get("price_min")) } : {}),
            ...(form.get("price_max") ? { maximum: Number(form.get("price_max")) } : {}),
          },
          portfolio: split(form.get("portfolio")).map((url) => ({ url })),
          documents: split(form.get("documents")).map((url) => ({ url })),
        }),
      });
      setBusinesses((items) => [business, ...items]);
      setGlobalError("");
      setToast(`${business.business_name} was submitted successfully. It will be discoverable after admin verification.`);
      formElement.reset();
    } catch (error) { setGlobalError(errorText(error)); }
    finally { setFormBusy(false); }
  }

  async function submitQuoteResponse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!respondingRequest) return;
    const form = new FormData(event.currentTarget);
    setFormBusy(true);
    try {
      await api<Quote>(`/quotes/${respondingRequest.quotation.id}/respond`, {
        method: "POST",
        body: json({
          amount: Number(form.get("amount")),
          timeline: form.get("timeline"),
          inclusions: String(form.get("inclusions") || "").split(",").map((item) => item.trim()).filter(Boolean),
          exclusions: String(form.get("exclusions") || "").split(",").map((item) => item.trim()).filter(Boolean),
          quantities: {},
          additional_charges: [],
          payment_terms: form.get("payment_terms") || null,
          terms: form.get("terms") || null,
        }),
      });
      setModal(null);
      setRespondingRequest(null);
      setToast("Your quotation has been sent to the requirement creator.");
      await refreshWorkspace();
    } catch (error) { setGlobalError(errorText(error)); }
    finally { setFormBusy(false); }
  }

  async function chooseCollaboration(requirementId: string) {
    const selection = quotes.filter((quote) => selectedQuoteIds.includes(quote.id) && quote.requirement_id === requirementId);
    if (!selection.length) { setGlobalError("Select at least one submitted quotation first."); return; }
    try {
      await api(`/requirements/${requirementId}/collaboration`, {
        method: "POST", body: json({ quote_ids: selection.map((quote) => quote.id) }),
      });
      setSelectedQuoteIds([]);
      setToast("Collaboration started. Assigned providers can now see their work.");
      await refreshWorkspace();
      setView("workspace");
    } catch (error) { setGlobalError(errorText(error)); }
  }

  async function loadCollaboration(collaboration: Collaboration) {
    setActiveCollaboration(collaboration);
    setView("workspace");
  }

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCollaboration) return;
    const form = new FormData(event.currentTarget);
    try {
      await api<Task>(`/collaborations/${activeCollaboration.id}/tasks`, {
        method: "POST", body: json({
          description: form.get("description"),
          assigned_business_id: form.get("assigned_business_id"),
          dependencies: [],
          deadline: form.get("deadline") ? new Date(`${form.get("deadline")}T00:00:00`).toISOString() : null,
        }),
      });
      setModal(null);
      const tasksNow = await api<Task[]>(`/collaborations/${activeCollaboration.id}/tasks`);
      setTasks(tasksNow);
    } catch (error) { setGlobalError(errorText(error)); }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeCollaboration) return;
    const form = new FormData(event.currentTarget);
    try {
      await api(`/collaborations/${activeCollaboration.id}/messages`, { method: "POST", body: json({ message: form.get("message") }) });
      setMessages(await api(`/collaborations/${activeCollaboration.id}/messages`));
      event.currentTarget.reset();
      await refreshWorkspace();
    } catch (error) { setGlobalError(errorText(error)); }
  }

  async function markTask(task: Task, nextStatus: string) {
    try {
      const saved = await api<Task>(`/tasks/${task.id}`, { method: "PATCH", body: json({ status: nextStatus }) });
      setTasks((items) => items.map((item) => item.id === saved.id ? saved : item));
      await refreshWorkspace();
    } catch (error) { setGlobalError(errorText(error)); }
  }

  async function markRead(notification: Notification) {
    try {
      const result = await api<Notification>(`/notifications/${notification.id}/read`, { method: "PATCH" });
      setNotifications((items) => items.map((item) => item.id === result.id ? result : item));
      await refreshWorkspace();
    } catch (error) { setGlobalError(errorText(error)); }
  }

  if (sessionLoading) return <div className="loading-screen"><div className="brand"><div className="brand-mark"><span /></div><span>assemble<span className="brand-period">.</span></span></div><div className="loading-spinner" /></div>;
  if (demoOpen) return <DemoExperience onExit={() => setDemoOpen(false)} onCreateAccount={() => { setDemoOpen(false); setStartRegistration(true); }} />;
  if (!user) return <AuthScreen error={globalError} busy={formBusy} onSubmit={submitAuth} onDemo={() => setDemoOpen(true)} initialMode={startRegistration ? "register" : "login"} />;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand"><div className="brand-mark"><span /></div><span>assemble<span className="brand-period">.</span></span><button className="icon-button mobile-close" onClick={() => setMenuOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
        <div className="workspace-switcher"><div className="workspace-avatar">{user.full_name.slice(0, 1).toUpperCase()}</div><div className="workspace-meta"><strong>{user.full_name}</strong><span>Personal workspace</span></div></div>
        <div className="nav-label">FULFILMENT</div>
        <nav className="main-nav" aria-label="Main navigation">
          {nav.map(({ key, label, icon: Icon }) => <button key={key} className={`nav-item ${view === key ? "active" : ""}`} onClick={() => { setView(key); setMenuOpen(false); if (key === "requirements" && requirements[0]) void openRequirement(requirements[0].id); }}>
            <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
            {key === "requirements" && requirements.length > 0 && <span className="nav-count">{requirements.length}</span>}
            {key === "quotes" && (quotes.length + providerRequests.length > 0) && <span className="nav-count">{quotes.length + providerRequests.length}</span>}
          </button>)}
          {user.is_admin && <button className={`nav-item ${view === "admin" ? "active" : ""}`} onClick={() => { setView("admin"); setMenuOpen(false); }}><ShieldCheck size={18} /><span>Administration</span></button>}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><div><strong>Built for real work</strong><span>Plans and provider data stay transparent.</span></div></div>
          <div className="profile-row"><div className="profile-avatar">{user.full_name.slice(0, 1).toUpperCase()}</div><div className="profile-meta"><strong>{user.full_name}</strong><span>{user.is_admin ? "Platform administrator" : "Flexible workspace role"}</span></div><button className="icon-button" onClick={signOut} aria-label="Sign out"><LogOut size={15} /></button></div>
        </div>
      </aside>
      <main className="main-content">
        <header className="topbar">
          <button className="icon-button menu-button" aria-label="Open menu" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{nav.find((item) => item.key === view)?.label ?? "Administration"}</strong></div>
          <div className="topbar-right">
            <span className="location-pill"><MapPin size={14} /> Hyderabad</span>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setNotificationsOpen((open) => !open)}><Bell size={18} />{dashboard?.unread_notifications ? <i /> : null}</button>
            <div className="topbar-avatar">{user.full_name.slice(0, 1).toUpperCase()}</div>
          </div>
          {notificationsOpen && <div className="notification-popover"><div className="popover-heading">Notifications <span>{notifications.filter((item) => !item.read_at).length} unread</span></div>{notifications.length ? notifications.slice(0, 8).map((notification) => <button key={notification.id} className={`notification-item ${notification.read_at ? "" : "unread"}`} onClick={() => markRead(notification)}><span className="notification-dot" /><span><strong>{pretty(notification.type)}</strong><small>{notification.content}</small></span></button>) : <div className="popover-empty">No updates yet.</div>}</div>}
        </header>
        <div className="page-wrap">
          {globalError && <div className="error-banner" role="alert"><CircleHelp size={17} /><span>{globalError}</span><button className="icon-button" onClick={() => setGlobalError("")} aria-label="Dismiss error"><X size={16} /></button></div>}
          {view === "overview" && <DashboardPage user={user} data={dashboard} requirements={requirements} onCreate={() => setModal("requirement")} onOpen={openRequirement} onExplore={findProviders} loading={viewLoading} />}
          {view === "requirements" && <RequirementsPage requirements={requirements} active={activeRequirement ?? requireSelection} loading={viewLoading} busy={formBusy} onCreate={() => setModal("requirement")} onOpen={openRequirement} onUpdate={(requirement) => setActiveRequirement({ ...requirement, status: "draft" })} onApprove={approvePlan} onFind={findProviders} onAnalyze={reanalyzeRequirement} onSuggest={useAiSuggestions} />}
          {view === "providers" && <ProvidersPage requirements={requirements} active={requireSelection} matches={matches} loading={viewLoading} onSelectRequirement={selectProviderRequirement} onRequest={sendQuoteRequest} onEditPlan={() => setView("requirements")} />}
          {view === "business" && <BusinessPage businesses={businesses} busy={formBusy} onSubmit={createBusiness} />}
          {view === "quotes" && <QuotesPage quotes={quotes} requests={providerRequests} requirements={requirements} selected={selectedQuoteIds} onSelect={setSelectedQuoteIds} onChoose={chooseCollaboration} onRespond={(request) => { setRespondingRequest(request); setModal("response"); }} onRefresh={refreshWorkspace} onFindProviders={() => setView("providers")} onError={setGlobalError} />}
          {view === "workspace" && <WorkspacePage collaborations={collaborations} active={activeCollaboration} tasks={tasks} messages={messages} businesses={businesses} user={user} onOpen={loadCollaboration} onCreateTask={() => setModal("task")} onUpdateTask={markTask} onSendMessage={sendMessage} onReviewQuotes={() => setView("quotes")} />}
          {view === "admin" && user.is_admin && <AdminPage onError={setGlobalError} onToast={setToast} />}
        </div>
      </main>
      {modal === "requirement" && <Modal title="Start with the outcome" onClose={() => setModal(null)}><RequirementForm busy={formBusy} onSubmit={createRequirement} /></Modal>}
      {modal === "response" && respondingRequest && <Modal title={`Quote for ${respondingRequest.component.title}`} onClose={() => { setModal(null); setRespondingRequest(null); }}><QuoteResponseForm busy={formBusy} request={respondingRequest} onSubmit={submitQuoteResponse} /></Modal>}
      {modal === "task" && activeCollaboration && <Modal title="Add a responsibility" onClose={() => setModal(null)}><TaskForm businesses={activeCollaboration.members ?? businesses} busy={formBusy} onSubmit={createTask} /></Modal>}
      {toast && <div className="toast" role="status"><CheckCircle2 size={17} /><span>{toast}</span><button onClick={() => setToast("")} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  );
}

function AuthScreen({ error, busy, onSubmit, onDemo, initialMode }: {
  error: string; busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onDemo: () => void; initialMode: "login" | "register";
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  return <div className="auth-page">
    <div className="auth-brand"><div className="brand"><div className="brand-mark"><span /></div><span>assemble<span className="brand-period">.</span></span></div><span className="auth-city"><MapPin size={14} /> Built for Hyderabad. Ready for everywhere.</span></div>
    <div className="auth-layout">
      <section className="auth-story"><div className="eyebrow"><span className="eyebrow-dot" /> REQUIREMENT-FIRST FULFILMENT</div><h1>Big things don’t<br />happen alone<span className="heading-period">.</span></h1><p>Describe what you need to accomplish. Build a clear plan. Bring the right businesses together to get it done.</p><div className="auth-flow"><span><Sparkles size={16} /> Need</span><i /><span><ClipboardList size={16} /> Plan</span><i /><span><Users size={16} /> People</span><i /><span><CheckCircle2 size={16} /> Done</span></div><div className="auth-values"><span><Check size={14} /> You approve the plan</span><span><Check size={14} /> No invented providers or quotes</span><span><Check size={14} /> Your need can change as you do</span></div></section>
      <form className="auth-card" onSubmit={onSubmit}>
        <div className="auth-card-kicker">{mode === "login" ? "WELCOME BACK" : "START YOUR WORKSPACE"}</div><h2>{mode === "login" ? "Sign in to Assemble" : "Create your account"}</h2><p>{mode === "login" ? "Pick up where your fulfilment work left off." : "One account. Create needs and business offers whenever you need."}</p>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <input type="hidden" name="mode" value={mode === "register" ? "register" : "login"} />
        {mode === "register" && <label className="field-label">Your name<input required minLength={2} maxLength={120} name="full_name" autoComplete="name" placeholder="How should we address you?" /></label>}
        <label className="field-label">Email address<input required type="email" name="email" autoComplete="email" placeholder="you@organisation.com" /></label>
        <label className="field-label">Password<input required type="password" minLength={mode === "register" ? 12 : 1} maxLength={128} name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} placeholder={mode === "register" ? "At least 12 characters" : "Your password"} /></label>
        <button className="button button-primary auth-submit" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"} <ArrowRight size={16} /></button>
        <div className="auth-switch">{mode === "login" ? "New to Assemble?" : "Already have an account?"}<button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")}>{mode === "login" ? "Create an account" : "Sign in"}</button></div>
        <button className="auth-demo-button" type="button" onClick={onDemo}><Sparkles size={15} /> Explore the interactive demo</button>
        <div className="auth-security"><ShieldCheck size={15} /> Session protected with secure, HttpOnly cookies.</div>
      </form>
    </div>
    <footer className="auth-footer"><span>Assemble is a work in progress. This product is being validated with real organisers and providers.</span><span>© Assemble</span></footer>
  </div>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <section className="page-header"><div><div className="eyebrow"><span className="eyebrow-dot" /> {eyebrow}</div><h1>{title}<span className="heading-period">.</span></h1><p className="page-intro">{description}</p></div>{action}</section>;
}

function DashboardPage({ user, data, requirements, onCreate, onOpen, onExplore, loading }: {
  user: User; data: Dashboard | null; requirements: Requirement[];
  onCreate: () => void; onOpen: (id: string) => void; onExplore: () => void; loading: boolean;
}) {
  return <>
    <section className="welcome-row"><div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR FULFILMENT DESK</div><h1>Make the whole<br className="mobile-break" /> thing happen<span className="heading-period">.</span></h1><p className="page-intro">Welcome, {user.full_name.split(" ")[0]}. Turn a real-world need into a plan, then bring the right people together.</p></div><button className="button button-primary create-button" onClick={onCreate}><Plus size={17} /> Create a requirement</button></section>
    <section className="hero-card"><div className="hero-copy"><span className="hero-kicker"><Sparkles size={14} /> FROM NEED TO DONE</span><h2>One big idea.<br />A plan to get it done.</h2><p>Start with the outcome. Review each suggested component, find verified providers and coordinate the work in one place.</p><button className="button button-light" onClick={onCreate}>Start with what you need <ArrowRight size={16} /></button></div><div className="hero-visual" aria-hidden="true"><div className="orbit orbit-one" /><div className="orbit orbit-two" /><div className="orbit-node node-need"><Sparkles size={19} /><span>Your need</span></div><div className="orbit-node node-plan"><ClipboardList size={18} /><span>A clear plan</span></div><div className="orbit-node node-people"><Users size={18} /><span>Right people</span></div><div className="orbit-node node-done"><Check size={18} /><span>Done together</span></div><div className="orbit-center"><div className="center-spark">✳</div><span>Make it<br />happen</span></div></div></section>
    <section className="stats-grid" aria-label="Workspace summary">
      <Stat title="Active requirements" value={data?.active_requirements ?? 0} caption="Needs in progress" icon={<ClipboardList size={17} />} tone="mint" />
      <Stat title="Pending quotations" value={data?.pending_quotations ?? 0} caption="Awaiting a decision" icon={<FileText size={17} />} tone="lilac" />
      <Stat title="Active collaborations" value={data?.active_collaborations ?? 0} caption="Teams at work" icon={<Handshake size={17} />} tone="peach" />
    </section>
    <section className="section-block"><div className="section-heading"><div><h2>Your requirements</h2><p>Your plans are private to your account until providers are invited.</p></div><button className="text-button" onClick={onCreate}><Plus size={15} /> New requirement</button></div>
      {loading ? <LoadingLine /> : requirements.length ? <div className="requirement-list">{requirements.slice(0, 5).map((item) => <RequirementRow key={item.id} item={item} onClick={() => onOpen(item.id)} />)}</div> : <EmptyState title="Start with what you need." text="No requirements yet. Tell Assemble what outcome you want to achieve, and build a plan you can control." action="Create a requirement" onClick={onCreate} />}
    </section>
    {data?.upcoming_deadlines.length ? <section className="section-block deadline-section"><div className="section-heading"><div><h2>Coming up</h2><p>Dates attached to your active requirements.</p></div></div><div className="deadline-grid">{data.upcoming_deadlines.map((deadline) => <button className="deadline-card" key={deadline.id} onClick={() => onOpen(deadline.id)}><CalendarIcon /><span><strong>{deadline.title}</strong><small>{new Date(deadline.deadline).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</small></span><ArrowRight size={15} /></button>)}</div></section> : null}
    <div className="pilot-note"><div className="pilot-icon"><ShieldCheck size={18} /></div><div><strong>Built for real fulfilment.</strong><span>Provider discovery only includes verified businesses. AI plans are suggestions, not commitments; you remain in control.</span></div></div>
    <div className="dashboard-quicklinks"><button onClick={onExplore}><Compass size={17} /><span><strong>Find providers</strong><small>Explore matches for an approved plan</small></span><ArrowRight size={15} /></button><button onClick={onCreate}><BriefcaseBusiness size={17} /><span><strong>Offer a service</strong><small>Set up a discoverable business profile</small></span><ArrowRight size={15} /></button></div>
  </>;
}

function Stat({ title, value, caption, icon, tone }: { title: string; value: number; caption: string; icon: ReactNode; tone: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{title}</span><span className={`stat-icon ${tone}`}>{icon}</span></div><div className="stat-value">{value}<span className="stat-caption">{caption}</span></div><div className="stat-foot"><span className="stat-indicator">●</span> Live from your workspace</div></div>;
}

function RequirementRow({ item, onClick, active = false }: { item: Requirement; onClick: () => void; active?: boolean }) {
  return <button className={`requirement-row ${active ? "selected" : ""}`} onClick={onClick}><div className="req-icon"><ClipboardList size={18} /></div><div className="req-row-main"><strong>{item.title}</strong><span>{locationLabel(item.location)} <i>·</i> {item.components?.length ?? 0} components</span></div><div className="req-row-right"><span className={`status-pill status-${item.status}`}><i />{pretty(item.status)}</span><ArrowRight size={16} /></div></button>;
}

function RequirementsPage({ requirements, active, loading, busy, onCreate, onOpen, onUpdate, onApprove, onFind, onAnalyze, onSuggest }: {
  requirements: Requirement[]; active: Requirement | null; loading: boolean; busy: boolean;
  onCreate: () => void; onOpen: (id: string) => void; onUpdate: (requirement: Requirement) => void;
  onApprove: () => void; onFind: () => void; onAnalyze: (description: string) => void; onSuggest: () => void;
}) {
  const components = active?.components ?? [];
  function addComponent() {
    if (!active) return;
    const component: Component = {
      id: crypto.randomUUID(), requirement_id: active.id, title: "New component",
      description: "Describe this part of the requirement.", category: "Other", quantity: null,
      estimated_budget: null, priority: "optional", source: "user", dependencies: [], status: "needed",
    };
    onUpdate({ ...active, components: [...components, component] });
  }
  function removeComponent(id: string) {
    if (!active) return;
    onUpdate({ ...active, components: components.filter((item) => item.id !== id).map((item) => ({ ...item, dependencies: item.dependencies.filter((dependency) => dependency !== id) })) });
  }
  return <>
    <PageHeader eyebrow="YOUR WORK, IN ONE PLACE" title="My requirements" description="Review what the system understood, answer important questions, and approve a fulfilment plan." action={<button className="button button-primary" onClick={onCreate}><Plus size={16} /> New requirement</button>} />
    {requirements.length ? <div className="requirement-layout"><div className="requirement-list panel-list">{requirements.map((item) => <RequirementRow key={item.id} item={item.id === active?.id && active.components ? { ...item, components: active.components } : item} active={item.id === active?.id} onClick={() => onOpen(item.id)} />)}</div>
      {active ? <div className="detail-panel">
        <div className="detail-head"><div><div className="eyebrow"><span className="eyebrow-dot" /> REQUIREMENT · {pretty(active.status)}</div><h2>{active.title}</h2><p>{active.description}</p></div><span className={`status-pill status-${active.status}`}><i />{pretty(active.status)}</span></div>
        <div className="detail-metadata"><div><MapPin size={15} /><span>{locationLabel(active.location)}</span></div><div><FileText size={15} /><span>{money(active.budget)} budget</span></div><div><Clock3 size={15} /><span>{active.deadline ? new Date(active.deadline).toLocaleDateString("en-IN") : "Deadline not set"}</span></div></div>
        {active.ai_analysis && <AnalysisPanel analysis={active.ai_analysis} busy={busy || !!active.quotation_started} onAnswer={(question, answer) => onAnalyze(`${active.description}\n\nClarification — ${question}\nAnswer — ${answer}`)} />}
        <div className="plan-title-row"><div><span className="step-label">PROPOSED FULFILMENT PLAN</span><h3>{components.length} components · {active.quotation_started ? "read-only after quotation requests" : active.status === "plan_approved" ? "edit before requesting quotes" : "edit before approval"}</h3></div>{!active.quotation_started && <div className="plan-buttons">{active.ai_analysis && <button className="text-button" onClick={onSuggest}><Sparkles size={14} /> Use AI suggestions</button>}<button className="text-button" onClick={addComponent}><Plus size={15} /> Add component</button></div>}</div>
        {active.quotation_started && <div className="disclosure" role="note"><ShieldCheck size={14} /><span>Quotation requests have begun. This plan and its requirement scope are read-only to preserve quoted scope and quotation history. Create a separate requirement for scope changes.</span></div>}
        {loading ? <LoadingLine /> : components.length ? <div className="component-list">{components.map((component, index) => <article className="component-card" key={component.id}><div className="component-index">{String(index + 1).padStart(2, "0")}</div><div className="component-main"><div className="component-heading"><input aria-label="Component title" value={component.title} disabled={active.quotation_started} onChange={(event) => onUpdate({ ...active, components: components.map((item) => item.id === component.id ? { ...item, title: event.target.value } : item) })} /><span className={`priority-tag ${component.priority === "essential" ? "priority-essential" : ""}`}>{pretty(component.priority)}</span><span className="component-status">{pretty(component.source)} suggestion</span></div><textarea aria-label="Component details" value={component.description} rows={2} disabled={active.quotation_started} onChange={(event) => onUpdate({ ...active, components: components.map((item) => item.id === component.id ? { ...item, description: event.target.value } : item) })} /><div className="component-controls"><label><span>Service category</span><select value={component.category} disabled={active.quotation_started} onChange={(event) => onUpdate({ ...active, components: components.map((item) => item.id === component.id ? { ...item, category: event.target.value } : item) })}>{categories.map((category) => <option key={category}>{category}</option>)}</select></label><label><span>Priority</span><select value={component.priority} disabled={active.quotation_started} onChange={(event) => onUpdate({ ...active, components: components.map((item) => item.id === component.id ? { ...item, priority: event.target.value as Component["priority"] } : item) })}><option value="essential">Essential</option><option value="optional">Optional</option></select></label><label><span>Quantity</span><input type="number" min="1" value={component.quantity ?? ""} placeholder="Not set" disabled={active.quotation_started} onChange={(event) => onUpdate({ ...active, components: components.map((item) => item.id === component.id ? { ...item, quantity: event.target.value ? Number(event.target.value) : null } : item) })} /></label><label className="dependency-control"><span>Depends on</span><select value={component.dependencies[0] ?? ""} disabled={active.quotation_started} onChange={(event) => onUpdate({ ...active, components: components.map((item) => item.id === component.id ? { ...item, dependencies: event.target.value ? [event.target.value] : [] } : item) })}><option value="">No dependency</option>{components.filter((item) => item.id !== component.id).map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label></div></div>{!active.quotation_started && <button className="component-remove icon-button" onClick={() => removeComponent(component.id)} aria-label={`Remove ${component.title}`}><X size={15} /></button>}</article>)}</div> : <EmptyState title="Add the first component." text="Use AI suggestions when Gemini is configured, or add services yourself. Nothing becomes mandatory without your approval." action="Add a component" onClick={addComponent} />}
        <div className="plan-actions"><div className="approval-note"><CheckCircle2 size={17} /><span>{active.quotation_started ? "Plan locked after quotation requests began." : "Only you can approve or change this plan."}</span></div>{!active.quotation_started && <div className="action-group"><button className="button button-secondary" onClick={() => onAnalyze(active.description)} disabled={busy}><Sparkles size={15} /> Re-analyze</button><button className="button button-primary" onClick={onApprove} disabled={busy || components.length === 0}>{busy ? "Saving…" : "Approve plan & find providers"} <ArrowRight size={16} /></button></div>}</div>
        {!active.quotation_started && <div className="disclosure"><ShieldCheck size={14} /><span>AI suggestions are stored separately and remain editable. Provider matches are unavailable until an approved plan has components.</span></div>}
        {active.status === "plan_approved" && <button className="text-button find-inline" onClick={onFind}><Compass size={15} /> Find matching providers <ArrowRight size={15} /></button>}
      </div> : <div className="detail-panel"><LoadingLine /></div>}
    </div> : <EmptyState title="Describe what you need." text="A requirement is the beginning of every fulfilment plan. Create your first one in plain language." action="Create a requirement" onClick={onCreate} />}
  </>;
}

function AnalysisPanel({ analysis, busy, onAnswer }: { analysis: Analysis; busy: boolean; onAnswer: (description: string, answer: string) => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  return <section className="analysis-panel"><div className="analysis-heading"><span className="analysis-icon"><Sparkles size={16} /></span><div><strong>What Assemble understood</strong><small>{analysis.project_type || "Requirement analysis"} · review before you approve</small></div></div><p>{analysis.understood_outcome}</p>{Object.keys(analysis.extracted_constraints).length > 0 && <div className="constraint-list">{Object.entries(analysis.extracted_constraints).map(([key, value]) => <span key={key}><small>{pretty(key)}</small><strong>{typeof value === "string" || typeof value === "number" ? String(value) : JSON.stringify(value)}</strong></span>)}</div>}
    {analysis.clarification_questions.length > 0 && <div className="clarification-list"><h4>Important details to confirm</h4>{analysis.clarification_questions.map((item) => <form key={item.question} className="clarification-item" onSubmit={(event) => { event.preventDefault(); onAnswer(item.question, answers[item.question] ?? ""); }}><span>{item.question}</span><small>{item.reason}</small><div><input value={answers[item.question] ?? ""} onChange={(event) => setAnswers((current) => ({ ...current, [item.question]: event.target.value }))} placeholder="Your answer" /><button className="button button-secondary" disabled={busy || !answers[item.question]?.trim()}>Save & re-analyze</button></div></form>)}</div>}
    {analysis.assumptions.length > 0 && <div className="assumptions"><strong>Assumptions to review</strong>{analysis.assumptions.map((item) => <span key={item}>· {item}</span>)}</div>}
  </section>;
}

function ProvidersPage({ requirements, active, matches, loading, onSelectRequirement, onRequest, onEditPlan }: {
  requirements: Requirement[];
  active: Requirement | null; matches: Match[]; loading: boolean; onSelectRequirement: (id: string) => void;
  onRequest: (componentId: string, businessId: string) => Promise<boolean>; onEditPlan: () => void;
}) {
  const [category, setCategory] = useState("All categories");
  const [query, setQuery] = useState("");
  const filtered = matches.filter((match) => (category === "All categories" || match.business.categories.includes(category)) && `${match.business.business_name} ${match.business.description}`.toLowerCase().includes(query.toLowerCase()));
  return <>
    <PageHeader eyebrow="VERIFIED BUSINESS NETWORK" title="Find the right providers" description="Compare real verified businesses against the approved components in your requirement." action={<button className="button button-secondary" onClick={onEditPlan}><ClipboardList size={16} /> Edit fulfilment plan</button>} />
    {!active ? <EmptyState title="Start with an approved plan." text="Provider suggestions are built from the services and constraints in your approved fulfilment plan." action="Go to requirements" onClick={onEditPlan} /> : active.status !== "plan_approved" && active.status !== "in_progress" ? <EmptyState title="Approve a plan first." text="Provider matches are calculated from an approved plan. Review the components and constraints before discovery." action="Review requirement" onClick={onEditPlan} /> : <>
      <div className="discovery-summary"><div className="summary-icon"><Compass size={19} /></div><div><strong>Providers for {active.title}</strong><span>{locationLabel(active.location)} · Category, listed capacity, location, budget, availability and verified history are considered.</span></div><label className="requirement-picker"><span>Requirement</span><select value={active.id} onChange={(event) => onSelectRequirement(event.target.value)}>{requirements.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select><ChevronDown size={13} /></label></div>
      <div className="provider-toolbar"><div className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search verified providers" /></div><label className="select-field"><select value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option>{[...new Set(matches.flatMap((item) => item.business.categories))].map((item) => <option key={item}>{item}</option>)}</select><ChevronDown size={14} /></label></div>
      <div className="verified-banner"><ShieldCheck size={16} /><span><strong>Real profiles only.</strong> Every result is verified. Capacity or availability not supplied by a provider is shown as unknown—not assumed.</span></div>
      {loading ? <LoadingLine /> : filtered.length ? <div className="provider-grid">{filtered.map((match) => <ProviderCard key={`${match.component_id}-${match.business.id}`} match={match} onRequest={onRequest} />)}</div> : <EmptyState title="No verified matches yet." text="We don’t invent businesses to fill this page. Add providers to the network or broaden the plan’s service area." action="Review your plan" onClick={onEditPlan} />}
    </>}
  </>;
}

function ProviderCard({ match, onRequest }: { match: Match; onRequest: (componentId: string, businessId: string) => Promise<boolean> }) {
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  async function requestQuote() {
    setBusy(true);
    try {
      if (await onRequest(match.component_id, match.business.id)) setSent(true);
    } finally {
      setBusy(false);
    }
  }
  return <article className="provider-card"><div className="provider-card-top"><div className="provider-avatar"><BriefcaseBusiness size={17} /></div><span className="verified-tag"><ShieldCheck size={12} /> VERIFIED</span></div><div className="provider-name-row"><div><h3>{match.business.business_name}</h3><span>{match.business.categories.join(" · ")}</span></div><span className="match-score">{Math.round(match.score * 100)}<small>%</small><em>fit</em></span></div><p className="provider-description">{match.business.description}</p><div className="provider-facts"><span><MapPin size={14} />{locationLabel(match.business.location)}</span><span><Users size={14} />{match.business.capacity.max_quantity ? `Up to ${match.business.capacity.max_quantity}` : "Capacity not listed"}</span><span><ClipboardList size={14} />For: {match.component_title}</span></div><div className="provider-tags">{match.explanation.slice(0, 4).map((reason) => <span key={reason}>{reason}</span>)}</div><div className="provider-match-reason"><span className="match-dot" />Ranked for category, location, capacity, budget, availability and verified feedback.</div><button className={`button ${sent ? "button-requested" : "button-primary provider-action"}`} disabled={sent || busy} onClick={() => void requestQuote()}>{busy ? "Sending request…" : sent ? <><Check size={15} /> Request sent</> : <>Request a quotation <ArrowRight size={15} /></>}</button></article>;
}

function BusinessPage({ businesses, busy, onSubmit }: { businesses: Business[]; busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <>
    <PageHeader eyebrow="OFFER WHAT YOU DO" title="Your business network" description="Businesses describe their capabilities once and can be discovered for relevant requirements. Your account can also create requirements." />
    {businesses.length > 0 && <section className="business-owned-list" aria-label="Submitted business profiles">{businesses.map((business) => <div className="business-owned-card" key={business.id}><div className="provider-avatar"><BriefcaseBusiness size={17} /></div><div><strong>{business.business_name}</strong><span>{business.categories.join(" · ")} · {locationLabel(business.location)}</span><small>{business.description}</small><small>Capabilities: {business.capabilities.join(", ") || "Not specified"} · Service areas: {business.service_areas.join(", ") || "Not specified"} · Capacity: {business.capacity.max_quantity ?? "Not specified"}</small></div><span className={`status-pill status-${business.verification_status}`}><i />{pretty(business.verification_status)}</span></div>)}</section>}
    <div className="business-form-layout"><div className="form-aside"><div className="aside-icon"><BriefcaseBusiness size={21} /></div><h2>Let the right work find you.</h2><p>Share what your team can reliably deliver, where you work, your capacity and how you operate.</p><div className="verification-steps"><span><i>1</i> Submit your profile and proof</span><span><i>2</i> Platform admin reviews it</span><span><i>3</i> Verified services can be matched</span></div><div className="privacy-hint"><ShieldCheck size={15} /> No paid placement. Suitability determines discovery.</div></div>
      <form className="business-form" onSubmit={onSubmit}><div className="form-section-title"><strong>Business details</strong><span>Required fields are marked</span></div><div className="form-grid"><Field label="Business name" name="business_name" required placeholder="Registered or trading name" /><Field label="Service categories" name="categories" required placeholder="Catering, Sound & lighting" hint="Separate categories with commas." /><Field label="About your business" name="description" required minLength={20} wide placeholder="Describe the work you do and what makes your team capable." /><Field label="Capabilities" name="capabilities" placeholder="Buffet service, live sound, setup" hint="Specific capabilities help relevant matching." /><Field label="Maximum capacity" name="max_quantity" type="number" placeholder="People, units or jobs" /><Field label="Locality" name="locality" placeholder="Abids" /><Field label="City" name="city" placeholder="Hyderabad" /><Field label="District / State" name="district" placeholder="Hyderabad / Telangana" /><Field label="Service areas" name="service_areas" placeholder="Abids, Secunderabad, Hyderabad" hint="Nearby areas, comma-separated." /><Field label="Contact email" name="contact_email" type="email" placeholder="business@example.com" /><Field label="Contact phone" name="contact_phone" placeholder="+91…" /><Field label="Operating hours" name="operating_hours" placeholder="Mon–Sat, 9am–6pm" /><Field label="Price range minimum (₹)" name="price_min" type="number" placeholder="Optional" /><Field label="Price range maximum (₹)" name="price_max" type="number" placeholder="Optional" /><Field label="Portfolio links" name="portfolio" wide placeholder="https://… (separate links with commas)" /><Field label="Verification document links" name="documents" wide placeholder="Private document URL (secure file uploads coming next)" /></div><div className="form-footer"><span>Profiles are not publicly discoverable until reviewed and verified by an administrator.</span><button className="button button-primary" disabled={busy}>{busy ? "Submitting…" : "Submit for verification"} <ArrowRight size={15} /></button></div></form>
    </div>
  </>;
}

function QuotesPage({ quotes, requests, requirements, selected, onSelect, onChoose, onRespond, onRefresh, onFindProviders, onError }: {
  quotes: Quote[]; requests: ProviderRequest[]; requirements: Requirement[]; selected: string[];
  onSelect: (ids: string[]) => void; onChoose: (requirementId: string) => void;
  onRespond: (request: ProviderRequest) => void; onRefresh: () => void; onFindProviders: () => void;
  onError: (error: string) => void;
}) {
  async function decline(request: ProviderRequest) {
    try {
      await api(`/quotes/${request.quotation.id}/decline`, { method: "POST" });
      await onRefresh();
    } catch (error) { onError(errorText(error)); }
  }
  const submittedByRequirement = new Map<string, Quote[]>();
  quotes.filter((quote) => quote.status === "submitted").forEach((quote) => {
    submittedByRequirement.set(quote.requirement_id, [...(submittedByRequirement.get(quote.requirement_id) ?? []), quote]);
  });
  return <>
    <PageHeader eyebrow="COMPARE BEFORE YOU COMMIT" title="Quotations" description="Review provider responses, compare inclusions and timelines, and select the providers you want to work with." />
    <div className="quote-columns"><section className="quote-section"><div className="section-heading"><div><h2>Requests you sent</h2><p>Quotes from invited providers.</p></div></div>
      {quotes.length ? <div className="quote-list">{quotes.map((quote) => {
        const requirement = requirements.find((item) => item.id === quote.requirement_id);
        const selectionAllowed = quote.status === "submitted";
        return <article className="quote-card" key={quote.id}><div className="quote-card-heading"><div><strong>{requirement?.title ?? "Requirement"}</strong><span>{pretty(quote.status)} · component {quote.component_id.slice(0, 8)}…</span></div><span className={`status-pill status-${quote.status}`}><i />{pretty(quote.status)}</span></div>{quote.amount != null ? <div className="quote-total">{money(quote.amount)}<small> provider quote</small></div> : <div className="quote-pending">Waiting for provider response</div>}<div className="quote-comparison"><div><small>Includes</small><span>{quote.inclusions.length ? quote.inclusions.join(", ") : "Not specified"}</span></div><div><small>Excludes</small><span>{quote.exclusions.length ? quote.exclusions.join(", ") : "Not specified"}</span></div><div><small>Timeline</small><span>{quote.timeline ?? "Not specified"}</span></div><div><small>Payment terms</small><span>{quote.payment_terms ?? "Not specified"}</span></div></div>{selectionAllowed && <label className="quote-select"><input type="checkbox" checked={selected.includes(quote.id)} onChange={(event) => onSelect(event.target.checked ? [...selected, quote.id] : selected.filter((id) => id !== quote.id))} /> Select this provider for collaboration</label>}</article>;
      })}</div> : <EmptyState title="No quotation requests yet." text="Approved plans let you request quotes from verified providers. Replies show price, inclusions, exclusions and timeline." action="Find providers" onClick={onFindProviders} />}
      {[...submittedByRequirement.keys()].map((requirementId) => <button key={requirementId} className="button button-primary choose-providers" disabled={!selected.some((id) => submittedByRequirement.get(requirementId)?.some((quote) => quote.id === id))} onClick={() => onChoose(requirementId)}>Create collaboration from selected quotes <ArrowRight size={15} /></button>)}
    </section><section className="quote-section"><div className="section-heading"><div><h2>Requests for your business</h2><p>Respond to real requirement creators.</p></div></div>
      {requests.length ? <div className="quote-list">{requests.map((request) => <article className="quote-card" key={request.quotation.id}><div className="quote-card-heading"><div><strong>{request.requirement.title}</strong><span>{request.component.title} · {locationLabel(request.requirement.location)}</span></div><span className={`status-pill status-${request.quotation.status}`}><i />{pretty(request.quotation.status)}</span></div><div className="provider-request-facts"><span><Users size={14} />Capacity: {request.component.quantity ?? "Not specified"}</span><span><Clock3 size={14} />Deadline: {request.requirement.deadline ? new Date(request.requirement.deadline).toLocaleDateString("en-IN") : "Not set"}</span><span><FileText size={14} />Budget: {money(request.requirement.budget)}</span></div>{request.quotation.status === "requested" ? <div className="quote-actions"><button className="button button-secondary" onClick={() => decline(request)}>Decline</button><button className="button button-primary" onClick={() => onRespond(request)}>Submit a quotation <ArrowRight size={15} /></button></div> : <button className="text-button" onClick={() => onRespond(request)}>Revise quotation <ArrowRight size={14} /></button>}</article>)}</div> : <div className="empty-mini"><FileCheck2 size={21} /><strong>No incoming enquiries</strong><span>Once your business is verified and matched, requests appear here.</span></div>}
    </section></div>
  </>;
}

function WorkspacePage({ collaborations, active, tasks, messages, businesses, user, onOpen, onCreateTask, onUpdateTask, onSendMessage, onReviewQuotes }: {
  collaborations: Collaboration[]; active: Collaboration | null; tasks: Task[]; messages: { id: string; sender_id: string; message: string; created_at: string }[];
  businesses: Business[]; user: User; onOpen: (item: Collaboration) => void; onCreateTask: () => void;
  onUpdateTask: (task: Task, status: string) => void; onSendMessage: (event: FormEvent<HTMLFormElement>) => void; onReviewQuotes: () => void;
}) {
  return <>
    <PageHeader eyebrow="COORDINATE THE WORK" title="Collaboration workspace" description="Selected providers see their assigned responsibilities. Keep updates attached to the work—not a general social feed." />
    {!collaborations.length ? <div className="workspace-empty"><div className="workspace-empty-art"><div className="workspace-art-circle"><Handshake size={33} /></div><div className="floating-art art-one"><Check size={17} /></div><div className="floating-art art-two"><MessageSquareText size={17} /></div><div className="floating-art art-three"><Clock3 size={17} /></div></div><div className="eyebrow"><span className="eyebrow-dot" /> YOUR SHARED SPACE</div><h2>Good work takes<br />a good team.</h2><p>After selecting submitted provider quotations, responsibilities, dependencies, deadlines and updates will come together here.</p><button className="button button-primary" onClick={onReviewQuotes}>Review quotations <ArrowRight size={16} /></button><span className="workspace-disclaimer">No sample collaborators or fake execution updates are shown.</span></div> : <div className="workspace-grid"><aside className="collab-picker"><div className="step-label">ACTIVE COLLABORATIONS</div>{collaborations.map((item) => <button key={item.id} className={`collab-picker-item ${item.id === active?.id ? "selected" : ""}`} onClick={() => onOpen(item)}><Handshake size={16} /><span><strong>{item.requirement_title}</strong><small>{item.tasks.length} assigned tasks · {pretty(item.status)}</small></span><ArrowRight size={14} /></button>)}</aside>
      {active ? <section className="collab-detail"><div className="collab-title"><div><div className="eyebrow"><span className="eyebrow-dot" /> COORDINATION SPACE</div><h2>{active.requirement_title}</h2><p>{active.members.map((member) => member.business_name).join(" · ") || businesses.map((business) => business.business_name).join(" · ")}</p></div><button className="button button-secondary" onClick={onCreateTask}><Plus size={15} /> Add task</button></div><div className="task-list">{tasks.length ? tasks.map((task) => <article className="task-card" key={task.id}><div className={`task-check task-${task.status}`}><Check size={15} /></div><div><strong>{task.description}</strong><small>{businesses.find((business) => business.id === task.assigned_business_id)?.business_name ?? "Assigned provider"} · {task.deadline ? `Due ${new Date(task.deadline).toLocaleDateString("en-IN")}` : "No deadline"}</small>{task.dependencies.length > 0 && <small className="dependency-note">Waiting on {task.dependencies.length} upstream task(s)</small>}</div><label className="task-status"><span>Progress</span><select value={task.status} onChange={(event) => onUpdateTask(task, event.target.value)}><option value="not_started">Not started</option><option value="awaiting_confirmation">Awaiting confirmation</option><option value="in_progress">In progress</option><option value="blocked">Blocked</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label></article>) : <div className="empty-mini"><ClipboardList size={20} /><strong>No tasks have been assigned.</strong><span>Add tasks to set clear responsibilities.</span></div>}</div>
        <div className="message-panel"><div className="section-heading"><div><h3>Requirement updates</h3><p>Shared with participants in this workspace.</p></div></div><div className="message-list">{messages.map((message) => <div className={`message-bubble ${message.sender_id === user.id ? "mine" : ""}`} key={message.id}><span>{message.message}</span><small>{new Date(message.created_at).toLocaleString("en-IN")}</small></div>)}</div><form className="message-form" onSubmit={onSendMessage}><input name="message" maxLength={5000} required placeholder="Share a project-specific update…" /><button className="button button-primary" aria-label="Send update"><Send size={15} /></button></form></div>
      </section> : <div className="collab-detail"><LoadingLine /></div>}
    </div>}
  </>;
}

function AdminPage({ onError, onToast }: { onError: (message: string) => void; onToast: (message: string) => void }) {
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [reports, setReports] = useState<{ id: string; target_type: string; target_id: string; reason: string; description: string; status: string }[]>([]);
  const [users, setUsers] = useState<{ id: string; full_name: string; email: string; is_active: boolean; is_admin: boolean }[]>([]);
  const [requirements, setRequirements] = useState<Requirement[]>([]);
  useEffect(() => {
    Promise.all([api<Business[]>("/admin/businesses"), api<typeof reports>("/admin/reports"), api<typeof users>("/admin/users"), api<Requirement[]>("/admin/requirements")])
      .then(([businessList, reportList, userList, requirementList]) => { setBusinesses(businessList); setReports(reportList); setUsers(userList); setRequirements(requirementList); })
      .catch((error: unknown) => onError(errorText(error)));
  }, [onError]);
  async function verify(id: string, decision: "verified" | "rejected") {
    try {
      await api(`/admin/businesses/${id}/verification?decision=${decision}`, { method: "PATCH" });
      setBusinesses((items) => items.filter((item) => item.id !== id));
      onToast(`Business ${decision}.`);
    } catch (error) { onError(errorText(error)); }
  }
  async function closeReport(id: string, status: "resolved" | "dismissed") {
    try {
      await api(`/admin/reports/${id}`, { method: "PATCH", body: json({ status }) });
      setReports((items) => items.filter((item) => item.id !== id));
    } catch (error) { onError(errorText(error)); }
  }
  return <>
    <PageHeader eyebrow="PLATFORM OPERATIONS" title="Administration" description="Review businesses, manage user access and resolve reports. Verification is a human decision." />
    <div className="admin-stats"><Stat title="Pending verification" value={businesses.length} caption="Business profiles" icon={<ShieldCheck size={17} />} tone="mint" /><Stat title="Open reports" value={reports.length} caption="Need review" icon={<CircleHelp size={17} />} tone="peach" /><Stat title="Accounts" value={users.length} caption="Registered users" icon={<Users size={17} />} tone="lilac" /></div>
    <section className="admin-section"><div className="section-heading"><div><h2>Business verification</h2><p>Review submitted capabilities, documents and contact details.</p></div></div>{businesses.length ? businesses.map((business) => <div className="admin-row" key={business.id}><div><strong>{business.business_name}</strong><span>{business.categories.join(" · ")} · {locationLabel(business.location)}</span><small>{business.description}</small><DocumentMetadata documents={business.documents ?? []} /></div><button className="button button-secondary" onClick={() => verify(business.id, "rejected")}>Reject</button><button className="button button-primary" onClick={() => verify(business.id, "verified")}><ShieldCheck size={14} /> Verify</button></div>) : <div className="admin-empty">No businesses are waiting for verification.</div>}</section>
    <section className="admin-section"><div className="section-heading"><div><h2>Reports</h2><p>Review suspicious listings or requirement concerns.</p></div></div>{reports.length ? reports.map((report) => <div className="admin-row" key={report.id}><div><strong>{pretty(report.target_type)} report · {report.reason}</strong><span>Target: {report.target_id}</span><small>{report.description}</small></div><button className="button button-secondary" onClick={() => closeReport(report.id, "dismissed")}>Dismiss</button><button className="button button-primary" onClick={() => closeReport(report.id, "resolved")}>Resolve</button></div>) : <div className="admin-empty">No open reports.</div>}</section>
    <section className="admin-section"><div className="section-heading"><div><h2>Users & requirements</h2><p>{users.length} accounts · {requirements.length} requirements visible to platform administrators.</p></div></div><div className="admin-data-table"><div className="table-heading"><span>Account</span><span>Status</span><span>Action</span></div>{users.slice(0, 12).map((account) => <AdminUserRow key={account.id} account={account} onError={onError} onUpdate={(active) => setUsers((items) => items.map((item) => item.id === account.id ? { ...item, is_active: active } : item))} />)}</div></section>
  </>;
}

function DocumentMetadata({ documents }: { documents: Record<string, unknown>[] }) {
  if (documents.length === 0) return <small>No documents submitted.</small>;
  return <div className="document-metadata">{documents.map((document, index) => <div key={index}><strong>Submitted document {index + 1}</strong>{Object.entries(document).map(([key, value]) => {
    const displayValue = typeof value === "string" ? value : JSON.stringify(value);
    const href = safeHttpUrl(value);
    return <span key={key}>{pretty(key)}: {href ? <a href={href} target="_blank" rel="noopener noreferrer">{displayValue}</a> : displayValue}</span>;
  })}</div>)}</div>;
}

function AdminUserRow({ account, onError, onUpdate }: {
  account: { id: string; full_name: string; email: string; is_active: boolean; is_admin: boolean };
  onError: (message: string) => void; onUpdate: (active: boolean) => void;
}) {
  async function toggle() {
    try {
      const updated = await api<{ is_active: boolean }>(`/admin/users/${account.id}/status`, { method: "PATCH", body: json({ is_active: !account.is_active }) });
      onUpdate(updated.is_active);
    } catch (error) { onError(errorText(error)); }
  }
  return <div className="table-row"><span><strong>{account.full_name}</strong><small>{account.email}</small></span><span>{account.is_admin ? "Administrator" : account.is_active ? "Active" : "Disabled"}</span><span><button className="text-button" disabled={account.is_admin} onClick={toggle}>{account.is_active ? "Disable" : "Enable"}</button></span></div>;
}

function RequirementForm({ busy, onSubmit }: { busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className="modal-form" onSubmit={onSubmit}><p>Describe the result you want in your own words. Analysis will identify missing information and suggest editable components—nothing is approved automatically.</p><div className="form-grid"><Field label="Requirement title" name="title" required placeholder="College technology festival" /><Field label="Project type" name="category" placeholder="Event, expansion, launch…" /><Field label="What are you trying to accomplish?" name="description" required minLength={10} wide as="textarea" placeholder="Describe the outcome, context and anything already arranged." /><Field label="Locality" name="locality" placeholder="Abids" /><Field label="City" name="city" placeholder="Hyderabad" /><Field label="District" name="district" placeholder="Hyderabad" /><Field label="State" name="state" defaultValue="Telangana" /><Field label="Budget (₹)" name="budget" type="number" placeholder="Optional" /><Field label="Expected people / quantity" name="quantity" type="number" placeholder="Optional" /><Field label="Needed by" name="deadline" type="date" /><Field label="Latitude (optional)" name="latitude" type="number" step="any" placeholder="For distance matching" /><Field label="Longitude (optional)" name="longitude" type="number" step="any" placeholder="For distance matching" /></div><div className="ai-privacy-note"><ShieldCheck size={15} /><span>When you create this requirement, its title, description and constraints are sent to Google Gemini for analysis. Don’t include sensitive personal information.</span></div><div className="modal-actions"><span className="form-footnote"><ShieldCheck size={14} /> Saved to your private account.</span><button className="button button-primary" disabled={busy}>{busy ? "Creating and analyzing…" : "Create & understand requirement"} <ArrowRight size={15} /></button></div></form>;
}

function QuoteResponseForm({ busy, request, onSubmit }: { busy: boolean; request: ProviderRequest; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className="modal-form" onSubmit={onSubmit}><div className="quote-context"><strong>{request.requirement.title}</strong><span>{request.component.title} · {locationLabel(request.requirement.location)}</span><span>Quantity: {request.component.quantity ?? "not specified"} · Budget: {money(request.requirement.budget)}</span></div><div className="form-grid"><Field label="Total price (₹)" name="amount" type="number" required placeholder="Your quotation total" /><Field label="Delivery timeline" name="timeline" required placeholder="For example, delivery and setup dates" /><Field label="Included items" name="inclusions" wide placeholder="Separate inclusions with commas" /><Field label="Excluded items" name="exclusions" wide placeholder="Separate exclusions with commas" /><Field label="Payment terms" name="payment_terms" placeholder="Deposit, milestones, balance…" /><Field label="Additional terms" name="terms" placeholder="Conditions or notes" /></div><div className="modal-actions"><span className="form-footnote">The organiser will see a structured comparison.</span><button className="button button-primary" disabled={busy}>{busy ? "Submitting…" : "Submit quotation"} <Send size={15} /></button></div></form>;
}

function TaskForm({ businesses, busy, onSubmit }: { businesses: Pick<Business, "id" | "business_name">[]; busy: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  return <form className="modal-form" onSubmit={onSubmit}><div className="form-grid"><Field label="Responsibility" name="description" required minLength={3} wide as="textarea" placeholder="Describe a concrete deliverable." /><label className="field-label">Assigned provider<select required name="assigned_business_id">{businesses.map((business) => <option key={business.id} value={business.id}>{business.business_name}</option>)}</select></label><Field label="Deadline" name="deadline" type="date" /></div><div className="modal-actions"><span className="form-footnote">The assigned business and requirement creator can see this task.</span><button className="button button-primary" disabled={busy}>Add responsibility <ArrowRight size={15} /></button></div></form>;
}

function Field({ label, name, required, type = "text", placeholder, hint, wide, minLength, defaultValue, as = "input", step }: {
  label: string; name: string; required?: boolean; type?: string; placeholder?: string; hint?: string; wide?: boolean;
  minLength?: number; defaultValue?: string; as?: "input" | "textarea"; step?: string;
}) {
  return <label className={`field-label ${wide ? "field-wide" : ""}`}>{label}{required && <span className="required-label">Required</span>}{as === "textarea" ? <textarea name={name} required={required} minLength={minLength} placeholder={placeholder} rows={4} /> : <input name={name} required={required} type={type} minLength={minLength} placeholder={placeholder} defaultValue={defaultValue} step={step} />}{hint && <small>{hint}</small>}</label>;
}

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><div className="create-modal" role="dialog" aria-modal="true" aria-labelledby="modal-heading"><div className="modal-head"><div className="modal-symbol"><Sparkles size={19} /></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div><div className="eyebrow"><span className="eyebrow-dot" /> ASSEMBLE WORKSPACE</div><h2 id="modal-heading">{title}</h2>{children}</div></div>;
}

function EmptyState({ title, text, action, onClick }: { title: string; text: string; action: string; onClick: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><ClipboardList size={23} /></div><h3>{title}</h3><p>{text}</p><button className="button button-primary" onClick={onClick}>{action} <ArrowRight size={15} /></button></div>;
}

function LoadingLine() {
  return <div className="loading-line"><span className="loading-spinner" /> Loading workspace data…</div>;
}

function CalendarIcon() {
  return <span className="calendar-icon"><Clock3 size={17} /></span>;
}
