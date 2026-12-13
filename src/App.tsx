import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Clock3,
  Compass,
  FileText,
  Handshake,
  LayoutDashboard,
  MapPin,
  Menu,
  MessageSquareText,
  Plus,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";

type View = "overview" | "requirements" | "providers" | "workspace";
type Status = "Draft" | "Plan approved" | "Requests sent" | "Completed";
type ComponentStatus = "Needed" | "Request sent" | "Confirmed" | "Complete";

type PlanComponent = {
  id: string;
  title: string;
  detail: string;
  category: string;
  priority: "Essential" | "Optional";
  dependsOn: string[];
  status: ComponentStatus;
};

type Requirement = {
  id: string;
  title: string;
  description: string;
  location: string;
  budget: number | null;
  deadline: string;
  createdAt: string;
  status: Status;
  components: PlanComponent[];
  sample?: boolean;
};

type Provider = {
  id: string;
  name: string;
  category: string;
  description: string;
  areas: string[];
  capacity: string;
  tags: string[];
  sample: boolean;
};

const demoProviders: Provider[] = [
  {
    id: "demo-catering",
    name: "Deccan Table Catering",
    category: "Catering",
    description: "Illustrative catering profile for event-scale service.",
    areas: ["Hyderabad", "Abids", "Secunderabad"],
    capacity: "Up to 800 guests",
    tags: ["Buffet", "Vegetarian options", "Events"],
    sample: true,
  },
  {
    id: "demo-stage",
    name: "CityStage Works",
    category: "Stage & infrastructure",
    description: "Illustrative profile for temporary event infrastructure.",
    areas: ["Hyderabad", "Abids", "Banjara Hills"],
    capacity: "Large events",
    tags: ["Stage", "Truss", "Setup"],
    sample: true,
  },
  {
    id: "demo-av",
    name: "Signal Audio & Light",
    category: "Sound & lighting",
    description: "Illustrative profile for event audio and lighting.",
    areas: ["Hyderabad", "Secunderabad", "Gachibowli"],
    capacity: "Up to 1,000 attendees",
    tags: ["PA systems", "Lighting", "Technicians"],
    sample: true,
  },
  {
    id: "demo-decor",
    name: "Marigold Event Decor",
    category: "Decoration",
    description: "Illustrative profile for event decoration services.",
    areas: ["Hyderabad", "Abids", "Himayatnagar"],
    capacity: "Small to large events",
    tags: ["Floral", "Backdrop", "Theming"],
    sample: true,
  },
  {
    id: "demo-print",
    name: "Inkline Print Studio",
    category: "Printing",
    description: "Illustrative profile for event and promotional print work.",
    areas: ["Hyderabad", "Abids", "Secunderabad"],
    capacity: "Bulk print runs",
    tags: ["Posters", "Badges", "Banners"],
    sample: true,
  },
  {
    id: "demo-photo",
    name: "Frame by Frame",
    category: "Photography",
    description: "Illustrative profile for event photography and video.",
    areas: ["Hyderabad", "Abids", "Gachibowli"],
    capacity: "Multi-day events",
    tags: ["Photography", "Video", "Events"],
    sample: true,
  },
  {
    id: "demo-rentals",
    name: "Gather Equipment Rentals",
    category: "Furniture & rentals",
    description: "Illustrative profile for event furniture and equipment.",
    areas: ["Hyderabad", "Abids", "Banjara Hills"],
    capacity: "Large events",
    tags: ["Seating", "Tables", "Equipment"],
    sample: true,
  },
];

const initialRequirement: Requirement = {
  id: "sample-event",
  title: "College tech festival",
  description: "Two-day college technology festival for 500 people.",
  location: "Abids, Hyderabad",
  budget: 200000,
  deadline: "",
  createdAt: new Date().toISOString(),
  status: "Plan approved",
  sample: true,
  components: [
    { id: "venue", title: "Venue & infrastructure", detail: "Confirm venue access and event infrastructure.", category: "Stage & infrastructure", priority: "Essential", dependsOn: [], status: "Needed" },
    { id: "stage", title: "Stage, sound & lighting", detail: "Arrange stage setup and technical production.", category: "Sound & lighting", priority: "Essential", dependsOn: ["venue"], status: "Needed" },
    { id: "catering", title: "Catering", detail: "Plan food service for 500 people across two days.", category: "Catering", priority: "Essential", dependsOn: [], status: "Needed" },
    { id: "decoration", title: "Decoration", detail: "Plan event decor and stage backdrop.", category: "Decoration", priority: "Optional", dependsOn: ["venue"], status: "Needed" },
    { id: "printing", title: "Printing & promotion", detail: "Prepare event signage and attendee materials.", category: "Printing", priority: "Optional", dependsOn: [], status: "Needed" },
    { id: "photo", title: "Photography & video", detail: "Capture key sessions and event highlights.", category: "Photography", priority: "Optional", dependsOn: ["venue"], status: "Needed" },
  ],
};

const storageKey = "assemble.requirements.v1";
const serviceCategories = [
  "Catering",
  "Stage & infrastructure",
  "Sound & lighting",
  "Decoration",
  "Printing",
  "Photography",
  "Furniture & rentals",
];

function readRequirements(): Requirement[] {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return JSON.parse(saved) as Requirement[];
  } catch {
    // A corrupted local draft should not prevent the workspace from opening.
  }
  return [initialRequirement];
}

function money(value: number | null) {
  return value == null ? "Not set" : `₹${new Intl.NumberFormat("en-IN").format(value)}`;
}

function titleFromDescription(description: string) {
  const cleaned = description.trim().replace(/[.!?]+$/, "");
  if (!cleaned) return "New requirement";
  return cleaned.length > 48 ? `${cleaned.slice(0, 45).trim()}…` : cleaned;
}

function inferCapacity(description: string) {
  const match = description.match(/(\d[\d,]*)\s*(?:people|attendees|guests|participants|students)/i);
  return match ? Number(match[1].replaceAll(",", "")) : null;
}

function buildPlan(description: string): PlanComponent[] {
  const text = description.toLowerCase();
  const event = /event|festival|conference|exhibition|launch|celebrat|wedding|concert/i.test(text);
  const parts: PlanComponent[] = [];
  const add = (title: string, detail: string, category: string, priority: "Essential" | "Optional", dependsOn: string[] = [], id = crypto.randomUUID()) => {
    parts.push({ id, title, detail, category, priority, dependsOn, status: "Needed" });
  };
  if (event) {
    const venueId = crypto.randomUUID();
    add("Venue & infrastructure", "Confirm the venue, access window and basic infrastructure.", "Stage & infrastructure", "Essential", [], venueId);
    const audience = inferCapacity(description);
    add("Catering", `Plan food and service${audience ? ` for ${audience.toLocaleString("en-IN")} people` : " for the expected audience"}.`, "Catering", "Essential");
    add("Stage, sound & lighting", "Confirm stage needs, technical setup and power requirements.", "Sound & lighting", "Essential", [venueId]);
    add("Decoration", "Plan event styling, signage and stage backdrop.", "Decoration", "Optional", [venueId]);
    add("Printing & promotion", "Identify signage, badges and other printed materials.", "Printing", "Optional");
    add("Photography & video", "Plan event photography and video coverage.", "Photography", "Optional", [venueId]);
    add("Furniture & equipment", "Check seating, tables and any additional equipment.", "Furniture & rentals", "Optional", [venueId]);
  } else {
    add("Scope & specifications", "Clarify quantities, quality requirements and acceptance criteria.", "Other", "Essential");
    const suppliersId = crypto.randomUUID();
    add("Suppliers & services", "Identify the providers and resources needed to deliver the outcome.", "Other", "Essential", [], suppliersId);
    add("Delivery & coordination", "Plan delivery logistics, responsibilities and hand-off timing.", "Other", "Essential", [suppliersId]);
  }
  return parts;
}

function App() {
  const [requirements, setRequirements] = useState<Requirement[]>(readRequirements);
  const [activeId, setActiveId] = useState(requirements[0]?.id ?? "");
  const [view, setView] = useState<View>("overview");
  const [showCreate, setShowCreate] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showPilotNote, setShowPilotNote] = useState(true);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [locationFilter, setLocationFilter] = useState("Hyderabad");
  const [formDescription, setFormDescription] = useState("");
  const [formLocation, setFormLocation] = useState("Hyderabad");
  const [formBudget, setFormBudget] = useState("");
  const [formDeadline, setFormDeadline] = useState("");
  const [notice, setNotice] = useState("");

  const active = requirements.find((item) => item.id === activeId) ?? requirements[0];
  const activeComponents = active?.components ?? [];
  const requestedCount = requirements.reduce((count, item) => count + item.components.filter((part) => part.status === "Request sent" || part.status === "Confirmed").length, 0);

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(requirements));
  }, [requirements]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const matches = useMemo(() => {
    if (!active) return [];
    const wanted = activeComponents.filter((part) => part.category !== "Other");
    return wanted.flatMap((part) =>
      demoProviders
        .filter((provider) => provider.category === part.category)
        .filter((provider) => categoryFilter === "All categories" || provider.category === categoryFilter)
        .filter((provider) => `${provider.name} ${provider.category} ${provider.tags.join(" ")}`.toLowerCase().includes(query.toLowerCase()))
        .map((provider) => ({ ...provider, component: part })),
    );
  }, [active, activeComponents, categoryFilter, query]);

  function updateRequirement(id: string, change: (item: Requirement) => Requirement) {
    setRequirements((items) => items.map((item) => (item.id === id ? change(item) : item)));
  }

  function createRequirement(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const description = formDescription.trim();
    if (!description) return;
    const requirement: Requirement = {
      id: crypto.randomUUID(),
      title: titleFromDescription(description),
      description,
      location: formLocation.trim() || "Hyderabad",
      budget: formBudget ? Number(formBudget) : null,
      deadline: formDeadline,
      createdAt: new Date().toISOString(),
      status: "Draft",
      components: buildPlan(description),
    };
    setRequirements((items) => [requirement, ...items]);
    setActiveId(requirement.id);
    setFormDescription("");
    setFormBudget("");
    setFormDeadline("");
    setShowCreate(false);
    setView("requirements");
  }

  function updateComponent(componentId: string, update: Partial<PlanComponent>) {
    if (!active) return;
    updateRequirement(active.id, (item) => ({
      ...item,
      components: item.components.map((part) => part.id === componentId ? { ...part, ...update } : part),
    }));
  }

  function requestQuote(componentId: string, providerName: string) {
    if (!active) return;
    updateComponent(componentId, { status: "Request sent" });
    updateRequirement(active.id, (item) => ({ ...item, status: "Requests sent" }));
    setNotice(`Request prepared for ${providerName}. No message was sent; connect a provider account to contact businesses.`);
  }

  function addComponent() {
    if (!active) return;
    updateRequirement(active.id, (item) => ({
      ...item,
      components: [...item.components, {
        id: crypto.randomUUID(),
        title: "New component",
        detail: "Add details about this part of the requirement.",
        category: "Other",
        priority: "Optional",
        dependsOn: [],
        status: "Needed",
      }],
    }));
  }

  const navItems: { key: View; label: string; icon: typeof LayoutDashboard }[] = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "requirements", label: "My requirements", icon: ClipboardList },
    { key: "providers", label: "Find providers", icon: Compass },
    { key: "workspace", label: "Workspace", icon: Handshake },
  ];

  return (
    <div className="app-shell">
      <aside className={`sidebar ${showMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><span /></div>
          <span>assemble<span className="brand-period">.</span></span>
          <button className="icon-button mobile-close" onClick={() => setShowMenu(false)} aria-label="Close menu"><X size={18} /></button>
        </div>
        <div className="workspace-switcher">
          <div className="workspace-avatar">Y</div>
          <div className="workspace-meta"><strong>Your workspace</strong><span>Personal workspace</span></div>
          <ChevronDown size={15} />
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ key, label, icon: Icon }) => (
            <button key={key} className={`nav-item ${view === key ? "active" : ""}`} onClick={() => { setView(key); setShowMenu(false); }}>
              <Icon size={18} strokeWidth={1.8} /><span>{label}</span>
              {key === "requirements" && requirements.length > 0 && <span className="nav-count">{requirements.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="help-card">
            <div className="help-icon"><CircleHelp size={17} /></div>
            <div><strong>Need a hand?</strong><span>We’re here to help you get started.</span></div>
            <ArrowUpRight size={15} />
          </div>
          <div className="profile-row">
            <div className="profile-avatar">Y</div>
            <div className="profile-meta"><strong>You</strong><span>Requirement creator</span></div>
            <ChevronDown size={15} />
          </div>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <button className="icon-button menu-button" aria-label="Open menu" onClick={() => setShowMenu(true)}><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{navItems.find((item) => item.key === view)?.label}</strong></div>
          <div className="topbar-right">
            <span className="location-pill"><MapPin size={14} /> Hyderabad <ChevronDown size={13} /></span>
            <button className="icon-button notification-button" aria-label="Notifications"><Bell size={18} /><i /></button>
            <div className="topbar-avatar">Y</div>
          </div>
        </header>

        <div className="page-wrap">
          {view === "overview" && (
            <>
              <section className="welcome-row">
                <div>
                  <div className="eyebrow"><span className="eyebrow-dot" /> YOUR FULFILMENT DESK</div>
                  <h1>Make the whole<br className="mobile-break" /> thing happen<span className="heading-period">.</span></h1>
                  <p className="page-intro">Turn what you need into a clear plan, then bring the right people together to make it real.</p>
                </div>
                <button className="button button-primary create-button" onClick={() => setShowCreate(true)}><Plus size={17} /> Create a requirement</button>
              </section>

              <section className="hero-card">
                <div className="hero-copy">
                  <span className="hero-kicker"><Sparkles size={14} /> FROM NEED TO DONE</span>
                  <h2>One big idea.<br />A plan to get it done.</h2>
                  <p>Start with the outcome. We’ll help break it into the services, people and next steps it takes to bring it to life.</p>
                  <button className="button button-light" onClick={() => setShowCreate(true)}>Start with what you need <ArrowRight size={16} /></button>
                </div>
                <div className="hero-visual" aria-hidden="true">
                  <div className="orbit orbit-one" /><div className="orbit orbit-two" />
                  <div className="orbit-node node-need"><Sparkles size={19} /><span>Your need</span></div>
                  <div className="orbit-node node-plan"><ClipboardList size={18} /><span>A clear plan</span></div>
                  <div className="orbit-node node-people"><Users size={18} /><span>Right people</span></div>
                  <div className="orbit-node node-done"><Check size={18} /><span>Done together</span></div>
                  <div className="orbit-center"><div className="center-spark">✳</div><span>Make it<br />happen</span></div>
                  <div className="orbit-dot dot-a" /><div className="orbit-dot dot-b" /><div className="orbit-dot dot-c" />
                </div>
              </section>

              <section className="stats-grid" aria-label="Workspace summary">
                <div className="stat-card"><div className="stat-top"><span>Active requirements</span><span className="stat-icon mint"><ClipboardList size={17} /></span></div><div className="stat-value">{requirements.filter((item) => item.status !== "Completed").length}<span className="stat-caption">in progress</span></div><div className="stat-foot"><span className="stat-indicator">●</span> Plans you’re working on</div></div>
                <div className="stat-card"><div className="stat-top"><span>Components planned</span><span className="stat-icon lilac"><Compass size={17} /></span></div><div className="stat-value">{requirements.reduce((total, item) => total + item.components.length, 0)}<span className="stat-caption">across all plans</span></div><div className="stat-foot"><span className="stat-indicator purple">●</span> Needs made actionable</div></div>
                <div className="stat-card"><div className="stat-top"><span>Provider requests</span><span className="stat-icon peach"><Send size={17} /></span></div><div className="stat-value">{requestedCount}<span className="stat-caption">sent or in progress</span></div><div className="stat-foot"><span className="stat-indicator orange">●</span> No provider replies yet</div></div>
              </section>

              <section className="section-block">
                <div className="section-heading"><div><h2>Your requirements</h2><p>Every big outcome starts with one clear need.</p></div><button className="text-button" onClick={() => setView("requirements")}>View all <ArrowRight size={15} /></button></div>
                {requirements.length > 0 ? (
                  <div className="requirement-list">
                    {requirements.slice(0, 3).map((item) => <RequirementRow key={item.id} item={item} onClick={() => { setActiveId(item.id); setView("requirements"); }} />)}
                  </div>
                ) : <EmptyState onCreate={() => setShowCreate(true)} />}
              </section>

              {showPilotNote && <div className="pilot-note"><div className="pilot-icon"><CircleHelp size={18} /></div><div><strong>Early pilot workspace</strong><span>Plans are generated from simple, transparent rules. Provider profiles are labelled demo data; no real businesses, quotations or messages are represented.</span></div><button className="icon-button" onClick={() => setShowPilotNote(false)} aria-label="Dismiss pilot note"><X size={16} /></button></div>}
            </>
          )}

          {view === "requirements" && (
            <>
              <PageHeader eyebrow="YOUR WORK, IN ONE PLACE" title="My requirements" description="Shape the plan before you bring providers into the picture." action={<button className="button button-primary" onClick={() => setShowCreate(true)}><Plus size={17} /> New requirement</button>} />
              {requirements.length > 0 ? (
                <div className="requirement-layout">
                  <div className="requirement-list panel-list">
                    {requirements.map((item) => <RequirementRow key={item.id} item={item} active={item.id === active?.id} onClick={() => setActiveId(item.id)} />)}
                  </div>
                  {active ? <div className="detail-panel">
                    <div className="detail-head">
                      <div><div className="eyebrow"><span className="eyebrow-dot" /> {active.sample ? "DEMO REQUIREMENT" : "REQUIREMENT PLAN"}</div><h2>{active.title}</h2><p>{active.description}</p></div>
                      <StatusPill status={active.status} />
                    </div>
                    <div className="detail-metadata">
                      <div><MapPin size={15} /><span>{active.location}</span></div>
                      <div><FileText size={15} /><span>{money(active.budget)} budget</span></div>
                      <div><CalendarDays size={15} /><span>{active.deadline ? new Date(`${active.deadline}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Deadline not set"}</span></div>
                    </div>
                    <div className="plan-title-row"><div><span className="step-label">PROPOSED PLAN</span><h3>{activeComponents.length} components to arrange</h3></div><button className="text-button" onClick={addComponent}><Plus size={15} /> Add component</button></div>
                    <div className="component-list">
                      {activeComponents.map((part, index) => <ComponentCard key={part.id} component={part} index={index} allComponents={activeComponents} onUpdate={(update) => updateComponent(part.id, update)} onRemove={() => updateRequirement(active.id, (item) => ({ ...item, components: item.components.filter((entry) => entry.id !== part.id).map((entry) => ({ ...entry, dependsOn: entry.dependsOn.filter((id) => id !== part.id) })) }))} />)}
                    </div>
                    <div className="plan-actions"><div className="approval-note"><CheckCircle2 size={17} /><span>Nothing is committed until you approve it.</span></div><button className="button button-primary" onClick={() => { updateRequirement(active.id, (item) => ({ ...item, status: "Plan approved" })); setView("providers"); }}>Approve plan & find providers <ArrowRight size={16} /></button></div>
                    <div className="disclosure"><Sparkles size={14} /><span>Starter plan suggestions use transparent rules, not an AI model yet. Review and edit every item.</span></div>
                  </div> : null}
                </div>
              ) : <EmptyState onCreate={() => setShowCreate(true)} />}
            </>
          )}

          {view === "providers" && (
            <>
              <PageHeader eyebrow="LOCAL DISCOVERY" title="Find the right providers" description="Explore illustrative profiles matched to your plan. Real provider onboarding is not connected yet." action={active && <span className="for-requirement"><span>FOR</span> {active.title} <ChevronDown size={14} /></span>} />
              <div className="discovery-summary"><div className="summary-icon"><Compass size={19} /></div><div><strong>{active ? `${activeComponents.filter((part) => part.category !== "Other").length} service categories in your plan` : "Create a requirement to get started"}</strong><span>Suggestions are based on category only. No availability, price, verification or reliability claims are made.</span></div><button className="text-button" onClick={() => setView("requirements")}>Edit plan <ArrowRight size={15} /></button></div>
              <div className="provider-toolbar"><div className="search-field"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search providers or services" /></div><label className="select-field"><MapPin size={15} /><select value={locationFilter} onChange={(event) => setLocationFilter(event.target.value)}><option>Hyderabad</option><option>Abids</option><option>Secunderabad</option></select><ChevronDown size={14} /></label><label className="select-field category-select"><select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option>All categories</option>{serviceCategories.map((category) => <option key={category}>{category}</option>)}</select><ChevronDown size={14} /></label></div>
              <div className="demo-banner"><div className="demo-banner-icon"><CircleHelp size={16} /></div><span><strong>Demo profiles only.</strong> These are illustrative records created for interface testing—not real businesses or verified listings.</span></div>
              <div className="provider-grid">
                {matches.length ? matches.map((provider) => <ProviderCard key={`${provider.id}-${provider.component.id}`} provider={provider} location={locationFilter} requested={provider.component.status !== "Needed"} onRequest={() => requestQuote(provider.component.id, provider.name)} />) : <div className="no-results"><Search size={22} /><strong>No profile suggestions here yet</strong><span>Try another search or category. We won’t invent provider listings to fill the page.</span></div>}
              </div>
            </>
          )}

          {view === "workspace" && (
            <>
              <PageHeader eyebrow="COORDINATION, NOT JUST DISCOVERY" title="Collaboration workspace" description="Keep responsibilities and progress connected to the requirement they belong to." action={<button className="button button-secondary" onClick={() => setView("requirements")}><ClipboardList size={16} /> View plans</button>} />
              <div className="workspace-empty">
                <div className="workspace-empty-art"><div className="workspace-art-circle"><Handshake size={33} /></div><div className="floating-art art-one"><Check size={17} /></div><div className="floating-art art-two"><MessageSquareText size={17} /></div><div className="floating-art art-three"><Clock3 size={17} /></div></div>
                <div className="eyebrow"><span className="eyebrow-dot" /> YOUR SHARED SPACE</div>
                <h2>Good work takes<br />a good team.</h2>
                <p>Once you select real providers and confirm responsibilities, this is where tasks, deadlines and updates will come together.</p>
                <button className="button button-primary" onClick={() => setView("providers")}>Explore provider suggestions <ArrowRight size={16} /></button>
                <span className="workspace-disclaimer">No collaborators have been selected. This workspace is not connected to messaging or external providers.</span>
              </div>
            </>
          )}
        </div>
      </main>

      {showCreate && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowCreate(false); }}><div className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-title">
        <div className="modal-head"><div className="modal-symbol"><Sparkles size={19} /></div><button className="icon-button" onClick={() => setShowCreate(false)} aria-label="Close"><X size={18} /></button></div>
        <div className="eyebrow"><span className="eyebrow-dot" /> START WITH THE OUTCOME</div><h2 id="create-title">What do you need to make happen?</h2><p>Describe the outcome in your own words. Add a location, budget or deadline if you know them.</p>
        <form onSubmit={createRequirement}>
          <label className="form-label" htmlFor="requirement-description">Your requirement <span>Required</span></label>
          <textarea id="requirement-description" autoFocus required rows={4} maxLength={1200} value={formDescription} onChange={(event) => setFormDescription(event.target.value)} placeholder="e.g. Organise a two-day college technology festival for 500 people in Abids, Hyderabad…" />
          <div className="textarea-hint"><Sparkles size={13} /><span>Be as specific as you can. You can edit the plan suggestions next.</span><span>{formDescription.length}/1200</span></div>
          <div className="form-row">
            <label className="form-label">Location<input value={formLocation} onChange={(event) => setFormLocation(event.target.value)} placeholder="City or locality" /></label>
            <label className="form-label">Budget (₹)<input type="number" min="0" value={formBudget} onChange={(event) => setFormBudget(event.target.value)} placeholder="Optional" /></label>
          </div>
          <label className="form-label deadline-label">Needed by<input type="date" value={formDeadline} onChange={(event) => setFormDeadline(event.target.value)} /></label>
          <div className="modal-actions"><button type="button" className="button button-secondary" onClick={() => setShowCreate(false)}>Cancel</button><button type="submit" className="button button-primary" disabled={!formDescription.trim()}>Create plan suggestions <ArrowRight size={16} /></button></div>
        </form>
        <div className="privacy-hint"><CheckCircle2 size={14} /> Your draft stays in this browser on this device.</div>
      </div></div>}
      {notice && <div className="toast" role="status"><CheckCircle2 size={17} /><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
    </div>
  );
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <section className="page-header"><div><div className="eyebrow"><span className="eyebrow-dot" /> {eyebrow}</div><h1>{title}<span className="heading-period">.</span></h1><p className="page-intro">{description}</p></div>{action}</section>;
}

function RequirementRow({ item, active, onClick }: { item: Requirement; active?: boolean; onClick: () => void }) {
  return <button className={`requirement-row ${active ? "selected" : ""}`} onClick={onClick}>
    <div className={`req-icon ${item.status === "Requests sent" ? "req-icon-sent" : ""}`}><ClipboardList size={18} /></div>
    <div className="req-row-main"><div className="req-title-line"><strong>{item.title}</strong>{item.sample && <span className="demo-tag">DEMO</span>}<span className="req-mobile-status"><StatusPill status={item.status} /></span></div><span>{item.location} <i>·</i> {item.components.length} components</span></div>
    <div className="req-row-right"><StatusPill status={item.status} /><ArrowRight size={16} /></div>
  </button>;
}

function StatusPill({ status }: { status: Status }) {
  return <span className={`status-pill status-${status.toLowerCase().replaceAll(" ", "-")}`}><i />{status}</span>;
}

function ComponentCard({ component, index, allComponents, onUpdate, onRemove }: { component: PlanComponent; index: number; allComponents: PlanComponent[]; onUpdate: (update: Partial<PlanComponent>) => void; onRemove: () => void }) {
  const depCandidates = allComponents.filter((part) => part.id !== component.id);
  return <article className="component-card">
    <div className="component-index">{String(index + 1).padStart(2, "0")}</div>
    <div className="component-main">
      <div className="component-heading"><input aria-label="Component title" value={component.title} onChange={(event) => onUpdate({ title: event.target.value })} /><span className={`priority-tag ${component.priority === "Essential" ? "priority-essential" : ""}`}>{component.priority}</span><span className={`component-status status-${component.status.toLowerCase().replaceAll(" ", "-")}`}>{component.status}</span></div>
      <textarea aria-label="Component details" value={component.detail} rows={2} onChange={(event) => onUpdate({ detail: event.target.value })} />
      <div className="component-controls">
        <label><span>Service</span><select value={component.category} onChange={(event) => onUpdate({ category: event.target.value })}><option>Other</option>{serviceCategories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label><span>Priority</span><select value={component.priority} onChange={(event) => onUpdate({ priority: event.target.value as PlanComponent["priority"] })}><option>Essential</option><option>Optional</option></select></label>
        <label className="dependency-control"><span>Depends on</span><select value={component.dependsOn[0] ?? ""} onChange={(event) => onUpdate({ dependsOn: event.target.value ? [event.target.value] : [] })}><option value="">No dependency</option>{depCandidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.title}</option>)}</select></label>
      </div>
    </div>
    <button className="component-remove icon-button" onClick={onRemove} aria-label={`Remove ${component.title}`}><Trash2 size={15} /></button>
  </article>;
}

function ProviderCard({ provider, location, requested, onRequest }: { provider: Provider & { component: PlanComponent }; location: string; requested: boolean; onRequest: () => void }) {
  const localMatch = provider.areas.some((area) => location.toLowerCase().includes(area.toLowerCase()) || area.toLowerCase().includes(location.toLowerCase()));
  return <article className="provider-card">
    <div className="provider-card-top"><div className={`provider-avatar avatar-${provider.category.toLowerCase().replaceAll(/[^a-z]/g, "").slice(0, 6)}`}>{provider.category === "Catering" ? "DT" : provider.category === "Printing" ? "IP" : provider.category === "Photography" ? "FF" : provider.category === "Decoration" ? "ME" : provider.category === "Sound & lighting" ? "SA" : provider.category === "Furniture & rentals" ? "GE" : "CS"}</div><span className="demo-tag">DEMO PROFILE</span></div>
    <div className="provider-name-row"><div><h3>{provider.name}</h3><span>{provider.category}</span></div><button className="provider-more icon-button" aria-label="Provider details"><ArrowUpRight size={17} /></button></div>
    <p className="provider-description">{provider.description}</p>
    <div className="provider-facts"><span><MapPin size={14} />{provider.areas.slice(0, 2).join(", ")}</span><span><Users size={14} />{provider.capacity}</span></div>
    <div className="provider-tags">{provider.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
    <div className="provider-match-reason"><span className="match-dot" />Category match for <strong>{provider.component.title}</strong>{localMatch ? <span className="location-fit"> · area listed</span> : <span className="location-fit"> · service area needs confirmation</span>}</div>
    <button className={`button ${requested ? "button-requested" : "button-secondary provider-action"}`} disabled={requested} onClick={onRequest}>{requested ? <><Check size={16} /> Request marked</> : <>Prepare quote request <ArrowRight size={15} /></>}</button>
  </article>;
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><ClipboardList size={23} /></div><h3>Your next big thing starts here.</h3><p>Create a requirement and turn it into a plan you can review, shape and take forward.</p><button className="button button-primary" onClick={onCreate}><Plus size={16} /> Create a requirement</button></div>;
}

export default App;
