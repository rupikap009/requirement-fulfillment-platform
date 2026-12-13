import { useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft, ArrowRight, BadgeCheck, Check, CheckCircle2, ClipboardList, Clock3,
  Handshake, MapPin, MessageSquareText, RotateCcw, Send, ShieldCheck, Sparkles,
  Users,
} from "lucide-react";
import "./demo.css";

type DemoStep = "need" | "plan" | "providers" | "quotes" | "workspace" | "complete";
type SampleTask = { id: string; title: string; provider: string; status: "Not started" | "In progress" | "Completed" };

const steps: { id: DemoStep; label: string }[] = [
  { id: "need", label: "The need" },
  { id: "plan", label: "The plan" },
  { id: "providers", label: "Providers" },
  { id: "quotes", label: "Quotations" },
  { id: "workspace", label: "Coordination" },
  { id: "complete", label: "Completion" },
];

const sampleComponents = [
  { id: "venue", title: "Stage and event infrastructure", category: "Event infrastructure", priority: "Essential", dependsOn: "Venue confirmation" },
  { id: "catering", title: "Catering for 500 attendees", category: "Catering", priority: "Essential", dependsOn: "Attendance estimate" },
  { id: "sound", title: "Sound and lighting", category: "Production", priority: "Essential", dependsOn: "Stage dimensions" },
  { id: "print", title: "Signs and event materials", category: "Printing", priority: "Optional", dependsOn: "Final event schedule" },
];

const sampleProviders = [
  { id: "stage", categoryId: "venue", name: "Sample Stage & Events", category: "Event infrastructure", area: "Abids, Hyderabad", capacity: "Up to 600 guests", fit: 94 },
  { id: "food", categoryId: "catering", name: "Example Table Catering", category: "Catering", area: "Himayatnagar, Hyderabad", capacity: "Up to 700 meals", fit: 91 },
  { id: "sound", categoryId: "sound", name: "Illustrative Sound Co.", category: "Sound & lighting", area: "Secunderabad, Hyderabad", capacity: "Festival production", fit: 87 },
  { id: "print", categoryId: "print", name: "Demo City Printworks", category: "Printing", area: "Nampally, Hyderabad", capacity: "Event print runs", fit: 84 },
];

const sampleQuotes = [
  { id: "quote-stage", providerId: "stage", provider: "Sample Stage & Events", service: "Stage and infrastructure", amount: 68000, includes: "Stage, truss, delivery and setup", timeline: "Setup the day before" },
  { id: "quote-food", providerId: "food", provider: "Example Table Catering", service: "500 attendee meals", amount: 95000, includes: "Lunch and refreshments for two days", timeline: "Service across both event days" },
  { id: "quote-sound", providerId: "sound", provider: "Illustrative Sound Co.", service: "Sound and lighting", amount: 54000, includes: "PA system, microphones and stage lights", timeline: "Install after stage inspection" },
];

const initialTasks: SampleTask[] = [
  { id: "task-venue", title: "Confirm venue access and stage dimensions", provider: "Sample Stage & Events", status: "Completed" },
  { id: "task-stage", title: "Install stage and production equipment", provider: "Sample Stage & Events", status: "In progress" },
  { id: "task-food", title: "Confirm meal counts and service timings", provider: "Example Table Catering", status: "Not started" },
];

function formatRupees(amount: number) {
  return `₹${new Intl.NumberFormat("en-IN").format(amount)}`;
}

export default function DemoExperience({ onExit, onCreateAccount }: { onExit: () => void; onCreateAccount: () => void }) {
  const [step, setStep] = useState<DemoStep>("need");
  const [includedComponents, setIncludedComponents] = useState(() => sampleComponents.map((component) => component.id));
  const [selectedProviders, setSelectedProviders] = useState<string[]>(sampleProviders.map((provider) => provider.id));
  const [selectedQuotes, setSelectedQuotes] = useState<string[]>(sampleQuotes.map((quote) => quote.id));
  const [tasks, setTasks] = useState(initialTasks);
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState(["Venue access confirmed for the setup day."]);
  const [markedComplete, setMarkedComplete] = useState(false);

  const currentIndex = steps.findIndex((item) => item.id === step);
  const total = sampleQuotes.filter((quote) => selectedQuotes.includes(quote.id)).reduce((sum, quote) => sum + quote.amount, 0);

  function moveTo(index: number) {
    setStep(steps[Math.max(0, Math.min(steps.length - 1, index))].id);
  }

  function toggleValue(value: string, values: string[], update: (next: string[]) => void) {
    update(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  }

  function addMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = message.trim();
    if (!text) return;
    setMessages((items) => [...items, text]);
    setMessage("");
  }

  function cycleTask(task: SampleTask) {
    const next: SampleTask["status"] = task.status === "Not started"
      ? "In progress"
      : task.status === "In progress"
        ? "Completed"
        : "Not started";
    setTasks((items) => items.map((item) => item.id === task.id ? { ...item, status: next } : item));
  }

  return (
    <main className="demo-page">
      <header className="demo-header">
        <a className="demo-brand" href="/" onClick={(event) => { event.preventDefault(); onExit(); }} aria-label="Assemble sign in">
          <span className="demo-brand-mark"><span /></span><span>assemble<span className="demo-brand-period">.</span></span>
        </a>
        <div className="demo-header-actions">
          <span className="demo-location"><MapPin size={14} /> Hyderabad scenario</span>
          <button className="demo-quiet-button" onClick={onExit}>Back to sign in</button>
          <button className="demo-primary-button" onClick={onCreateAccount}>Create your account <ArrowRight size={15} /></button>
        </div>
      </header>

      <div className="demo-content">
        <div className="demo-label"><Sparkles size={14} /> INTERACTIVE PRODUCT WALKTHROUGH</div>
        <div className="demo-title-row">
          <div><h1>From a big need to a coordinated plan<span>.</span></h1><p>Explore how Assemble can help bring a multi-provider event together.</p></div>
          <span className="demo-sample-pill"><span /> Sample scenario only</span>
        </div>

        <aside className="demo-honesty" role="note">
          <ShieldCheck size={17} />
          <span><strong>Illustrative demo — not real provider or transaction data.</strong> Names, match scores, quotations, messages and task updates below are fictional examples. Your clicks change only this demo in your browser; no request is sent to a business or saved to an account.</span>
        </aside>

        <nav className="demo-stepper" aria-label="Walkthrough steps">
          {steps.map((item, index) => (
            <button key={item.id} className={`demo-step ${step === item.id ? "is-current" : ""} ${index < currentIndex ? "is-done" : ""}`} onClick={() => moveTo(index)} aria-current={step === item.id ? "step" : undefined}>
              <span className="demo-step-number">{index < currentIndex ? <Check size={14} /> : index + 1}</span><span>{item.label}</span>
            </button>
          ))}
        </nav>

        <section className="demo-panel" aria-live="polite">
          {step === "need" && <NeedStep />}
          {step === "plan" && <PlanStep included={includedComponents} onToggle={(id) => toggleValue(id, includedComponents, setIncludedComponents)} />}
          {step === "providers" && <ProvidersStep selected={selectedProviders} onToggle={(id) => toggleValue(id, selectedProviders, setSelectedProviders)} />}
          {step === "quotes" && <QuotesStep selected={selectedQuotes} onToggle={(id) => toggleValue(id, selectedQuotes, setSelectedQuotes)} total={total} />}
          {step === "workspace" && <WorkspaceStep tasks={tasks} onCycleTask={cycleTask} messages={messages} message={message} onMessage={setMessage} onAddMessage={addMessage} />}
          {step === "complete" && <CompleteStep tasks={tasks} providerCount={selectedProviders.length} markedComplete={markedComplete} onComplete={() => setMarkedComplete(true)} onRestart={() => { setStep("need"); setIncludedComponents(sampleComponents.map((component) => component.id)); setSelectedProviders(sampleProviders.map((provider) => provider.id)); setSelectedQuotes(sampleQuotes.map((quote) => quote.id)); setTasks(initialTasks); setMessages(["Venue access confirmed for the setup day."]); setMarkedComplete(false); }} />}
        </section>

        <footer className="demo-navigation">
          <button className="demo-quiet-button" onClick={() => moveTo(currentIndex - 1)} disabled={currentIndex === 0}><ArrowLeft size={15} /> Previous</button>
          <span>Step {currentIndex + 1} of {steps.length}</span>
          {step === "complete"
            ? <button className="demo-primary-button" onClick={onCreateAccount}>Start your own requirement <ArrowRight size={15} /></button>
            : <button className="demo-primary-button" onClick={() => moveTo(currentIndex + 1)}>Next: {steps[currentIndex + 1].label} <ArrowRight size={15} /></button>}
        </footer>
        <p className="demo-footnote">The walkthrough explains the intended workflow. Real matching and collaboration use registered providers, live quotations and saved account data.</p>
      </div>
    </main>
  );
}

function NeedStep() {
  return <div className="demo-step-content">
    <div className="demo-section-heading"><div className="demo-icon"><Sparkles size={19} /></div><div><span className="demo-eyebrow">01 · REQUIREMENT INPUT</span><h2>Start with the outcome</h2><p>A natural-language brief becomes the starting point for the fulfilment plan.</p></div></div>
    <div className="demo-brief-card"><span>ILLUSTRATIVE ORGANISER BRIEF</span><blockquote>“Organise a two-day college technology festival for 500 people in Abids, Hyderabad, with a budget of ₹2 lakh.”</blockquote></div>
    <div className="demo-facts-grid"><Fact icon={<MapPin size={15} />} label="Location" value="Abids, Hyderabad" /><Fact icon={<Users size={15} />} label="Attendance" value="About 500 people" /><Fact icon={<Clock3 size={15} />} label="Duration" value="Two event days" /><Fact icon={<ClipboardList size={15} />} label="Budget" value="₹2,00,000 total" /></div>
    <div className="demo-callout"><MessageSquareText size={16} /><span><strong>Clarify before committing.</strong> The real workflow can ask whether the venue is confirmed, which meals are needed and whether the budget includes taxes. It does not silently treat missing details as facts.</span></div>
  </div>;
}

function PlanStep({ included, onToggle }: { included: string[]; onToggle: (id: string) => void }) {
  return <div className="demo-step-content">
    <div className="demo-section-heading"><div className="demo-icon"><ClipboardList size={19} /></div><div><span className="demo-eyebrow">02 · EDITABLE FULFILMENT PLAN</span><h2>Break the outcome into parts</h2><p>Review suggested services, choose what belongs in your plan, and inspect the dependencies.</p></div></div>
    <div className="demo-edit-note"><CheckCircle2 size={15} /> Select or clear items to try editing. Sample choices are not saved to an account.</div>
    <div className="demo-plan-list">{sampleComponents.map((component) => <label className={`demo-plan-item ${included.includes(component.id) ? "selected" : ""}`} key={component.id}>
      <input type="checkbox" checked={included.includes(component.id)} onChange={() => onToggle(component.id)} />
      <span className="demo-plan-check">{included.includes(component.id) && <Check size={13} />}</span>
      <span className="demo-plan-copy"><strong>{component.title}</strong><small>{component.category} · {component.priority}</small></span>
      <span className="demo-dependency">Depends on <b>{component.dependsOn}</b></span>
    </label>)}</div>
    <p className="demo-disclaimer">In the live app, a plan is approved by the requirement creator before provider matching begins. This screen uses a pre-written sample plan.</p>
  </div>;
}

function ProvidersStep({ selected, onToggle }: { selected: string[]; onToggle: (id: string) => void }) {
  return <div className="demo-step-content">
    <div className="demo-section-heading"><div className="demo-icon"><Users size={19} /></div><div><span className="demo-eyebrow">03 · PROVIDER DISCOVERY</span><h2>Assemble the right combination</h2><p>The plan may need several independent services, not one all-purpose vendor.</p></div></div>
    <div className="demo-fake-warning"><BadgeCheck size={16} /><span>Every profile on this screen is fictional and labelled as a sample. These are not verified real businesses.</span></div>
    <div className="demo-provider-list">{sampleProviders.map((provider) => <label className={`demo-provider ${selected.includes(provider.id) ? "selected" : ""}`} key={provider.id}>
      <input type="checkbox" checked={selected.includes(provider.id)} onChange={() => onToggle(provider.id)} />
      <span className="demo-provider-icon"><Handshake size={17} /></span>
      <span className="demo-provider-details"><strong>{provider.name} <i>DEMO</i></strong><small>{provider.category} · {provider.area}</small><small>{provider.capacity}</small></span>
      <span className="demo-fit">{provider.fit}<small>% sample fit</small></span>
    </label>)}</div>
    <p className="demo-disclaimer">Live discovery only displays profiles that platform administrators have verified. The demo scores above are illustrative, not calculated recommendations.</p>
  </div>;
}

function QuotesStep({ selected, onToggle, total }: { selected: string[]; onToggle: (id: string) => void; total: number }) {
  return <div className="demo-step-content">
    <div className="demo-section-heading"><div className="demo-icon"><ClipboardList size={19} /></div><div><span className="demo-eyebrow">04 · QUOTATIONS</span><h2>Compare before selecting</h2><p>In the real workflow, providers submit the amounts and terms shown to the organiser.</p></div></div>
    <div className="demo-fake-warning"><ShieldCheck size={16} /><span>These example prices are fictional—not provider offers, market estimates or budget advice.</span></div>
    <div className="demo-quote-list">{sampleQuotes.map((quote) => <label className={`demo-quote ${selected.includes(quote.id) ? "selected" : ""}`} key={quote.id}>
      <input type="checkbox" checked={selected.includes(quote.id)} onChange={() => onToggle(quote.id)} />
      <span className="demo-quote-copy"><strong>{quote.provider} <i>DEMO</i></strong><small>{quote.service}</small><small>Includes: {quote.includes}</small><small>Timeline: {quote.timeline}</small></span>
      <strong className="demo-quote-price">{formatRupees(quote.amount)}</strong>
    </label>)}</div>
    <div className="demo-quote-total"><span>{selected.length} sample quotations selected</span><strong>Illustrative total: {formatRupees(total)}</strong></div>
    <p className="demo-disclaimer">A live collaboration can only start from quotations actually submitted by providers. Selecting these demo cards does not contact them.</p>
  </div>;
}

function WorkspaceStep({ tasks, onCycleTask, messages, message, onMessage, onAddMessage }: {
  tasks: SampleTask[]; onCycleTask: (task: SampleTask) => void; messages: string[]; message: string;
  onMessage: (value: string) => void; onAddMessage: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return <div className="demo-step-content">
    <div className="demo-section-heading"><div className="demo-icon"><Handshake size={19} /></div><div><span className="demo-eyebrow">05 · COORDINATION WORKSPACE</span><h2>Keep responsibilities visible</h2><p>Try changing a sample task or post a local-only sample update.</p></div></div>
    <div className="demo-fake-warning"><ShieldCheck size={16} /><span>Tasks, participant names and updates here are fictional examples stored only in this page's temporary state.</span></div>
    <div className="demo-task-list">{tasks.map((task) => <div className="demo-task" key={task.id}>
      <span className={`demo-task-status ${task.status.toLowerCase().replace(" ", "-")}`}><Check size={14} /></span>
      <span className="demo-task-copy"><strong>{task.title}</strong><small>{task.provider} · DEMO provider</small></span>
      <button className="demo-task-button" onClick={() => onCycleTask(task)} aria-label={`Change status for ${task.title}`}>{task.status} <ArrowRight size={13} /></button>
    </div>)}</div>
    <div className="demo-message-box"><span className="demo-eyebrow"><MessageSquareText size={13} /> SAMPLE PROJECT UPDATES</span><div className="demo-messages">{messages.map((item, index) => <p key={`${index}-${item}`}>{item}<small>Demo workspace · not sent</small></p>)}</div>
      <form className="demo-message-form" onSubmit={onAddMessage}><input aria-label="Sample message" value={message} onChange={(event) => onMessage(event.target.value)} placeholder="Write a sample-only update…" maxLength={240} /><button className="demo-primary-button" type="submit" disabled={!message.trim()}><Send size={14} /> Add locally</button></form>
    </div>
  </div>;
}

function CompleteStep({ tasks, providerCount, markedComplete, onComplete, onRestart }: {
  tasks: SampleTask[]; providerCount: number; markedComplete: boolean; onComplete: () => void; onRestart: () => void;
}) {
  const completedTasks = tasks.filter((task) => task.status === "Completed").length;
  return <div className="demo-step-content demo-complete-content">
    <div className={`demo-complete-mark ${markedComplete ? "complete" : ""}`}>{markedComplete ? <CheckCircle2 size={31} /> : <Sparkles size={29} />}</div>
    <span className="demo-eyebrow">06 · COMPLETION</span>
    <h2>{markedComplete ? "Sample journey complete." : "Bring the work to a close."}</h2>
    <p>{markedComplete ? "You marked this illustrative scenario complete in the demo only. No real requirement or provider record was changed." : "The requirement creator confirms delivery after agreed work is complete. Try the button to see this sample journey finish."}</p>
    <div className="demo-completion-summary"><span><ClipboardList size={15} /> {tasks.length} sample tasks</span><span><CheckCircle2 size={15} /> {completedTasks} marked complete</span><span><Users size={15} /> {providerCount} sample providers</span></div>
    {!markedComplete
      ? <button className="demo-primary-button demo-completion-button" onClick={onComplete}>Mark this sample complete <CheckCircle2 size={15} /></button>
      : <div className="demo-completion-actions"><button className="demo-quiet-button" onClick={onRestart}><RotateCcw size={14} /> Replay walkthrough</button><button className="demo-primary-button" onClick={onRestart}>Explore the journey again <ArrowRight size={15} /></button></div>}
    <p className="demo-disclaimer">In the live product, completion is recorded only after the assigned collaboration tasks have been completed and the requirement creator confirms delivery.</p>
  </div>;
}

function Fact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <div className="demo-fact">{icon}<span><small>{label}</small><strong>{value}</strong></span></div>;
}
