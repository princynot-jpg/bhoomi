"use client";

import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Command,
  Compass,
  Download,
  FileCheck2,
  FilePlus2,
  GanttChart,
  GitBranch,
  Grid2X2,
  LandPlot,
  LogOut,
  Map,
  MapPinned,
  MessageCircle,
  Menu,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  ShieldCheck,
  Users,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import ThemeToggle from "@/components/theme-toggle";
import AssistantChat from "@/components/assistant-chat";
import GisMap from "@/components/ui/gis-map";
import {
  beginMfaSetup,
  disableMfa,
  enableMfa,
  listPendingVerificationUsers,
  listProjectNotifications,
  markProjectNotificationsRead,
  restoreSession,
  reviewPendingVerificationUser,
  signOut,
  updateProfile,
  useCurrentUser,
  type AuthUser,
  type PendingVerificationUser,
  type ProjectNotification,
} from "@/lib/auth";
import {
  createWorkspaceRecord,
  createProject,
  getProjectSummary,
  listProjects,
  listWorkspaceRecords,
  projectStages,
  updateProjectStage,
  updateWorkspaceRecordStatus,
  type CreateProjectInput,
  type ProjectStage,
  type ProjectSummary,
  type WorkspaceParcelGeometry,
  type WorkspaceProject,
  type WorkspaceRecord,
} from "@/lib/workspace";

const assistantHiddenPreferenceKey = "bhoomi-assistant-hidden";

function readAssistantHiddenPreference() {
  try {
    return window.localStorage.getItem(assistantHiddenPreferenceKey) === "true";
  } catch {
    return false;
  }
}

function saveAssistantHiddenPreference(hidden: boolean) {
  try {
    window.localStorage.setItem(assistantHiddenPreferenceKey, String(hidden));
  } catch {
    // Keep the visibility choice for the current page session when storage is unavailable.
  }
}

type Proposal = {
  id: string;
  title: string;
  district: string;
  state: string;
  agency: string;
  stage: string;
  area: string;
  progress: number;
  updated: string;
  color: string;
  recordId?: string;
  activity?: WorkspaceProject["activity"];
};

type Workspace = {
  id: string;
  name: string;
  scope: "District" | "State" | "National";
  district?: string;
};

const workspaces: Workspace[] = [
  { id: "chhattisgarh", name: "Chhattisgarh · State", scope: "State" },
  { id: "surguja", name: "Surguja · District", scope: "District", district: "Surguja" },
  { id: "korba", name: "Korba · District", scope: "District", district: "Korba" },
  { id: "national", name: "National · Demo", scope: "National" },
];

const proposals: Proposal[] = [
  {
    id: "LA-2025-0842",
    title: "NH-130 · Ambikapur Bypass",
    district: "Surguja",
    state: "Chhattisgarh",
    agency: "NHAI · Regional Office",
    stage: "Under scrutiny",
    area: "42.5 ha",
    progress: 15,
    updated: "12 min ago",
    color: "sage",
  },
  {
    id: "LA-2025-0837",
    title: "Korba–Champa Rail Link",
    district: "Korba",
    state: "Chhattisgarh",
    agency: "South East Central Railway",
    stage: "Notice issued",
    area: "18.2 ha",
    progress: 48,
    updated: "38 min ago",
    color: "blue",
  },
  {
    id: "LA-2025-0821",
    title: "Mahanadi Irrigation Canal",
    district: "Dhamtari",
    state: "Chhattisgarh",
    agency: "Water Resources Department",
    stage: "Award declared",
    area: "126.8 ha",
    progress: 91,
    updated: "1 hour ago",
    color: "gold",
  },
  {
    id: "LA-2025-0798",
    title: "Raipur Outer Ring Road · P2",
    district: "Raipur",
    state: "Chhattisgarh",
    agency: "NHAI · Regional Office",
    stage: "Compensation",
    area: "64.1 ha",
    progress: 64,
    updated: "3 hours ago",
    color: "violet",
  },
  {
    id: "LA-2025-0772",
    title: "Bastar Rural Connectivity",
    district: "Bastar",
    state: "Chhattisgarh",
    agency: "PWD · Bastar Division",
    stage: "Possession",
    area: "31.6 ha",
    progress: 83,
    updated: "Yesterday",
    color: "sage",
  },
];

function proposalFromProject(project: WorkspaceProject): Proposal {
  const stageIndex = projectStages.indexOf(project.stage);
  return {
    id: project.reference,
    title: project.title,
    district: project.district,
    state: project.state,
    agency: project.agency,
    stage: project.stage,
    area: `${project.estimatedAreaHectares.toLocaleString("en-IN")} ha`,
    progress: Math.round((stageIndex / (projectStages.length - 1)) * 100),
    updated: new Date(project.updatedAt).toLocaleDateString("en-IN", { dateStyle: "medium" }),
    color: ["sage", "blue", "gold", "violet"][stageIndex % 4] ?? "sage",
    recordId: project._id,
    activity: project.activity,
  };
}

const navigation: Array<{ label: string; icon: typeof Grid2X2; count?: string }> = [
  { label: "Overview", icon: Grid2X2 },
  { label: "Proposals", icon: GanttChart },
  { label: "Project workflow", icon: GitBranch },
  { label: "Land parcels", icon: MapPinned },
  { label: "Compensation", icon: ArrowDownLeft },
  { label: "Rehabilitation", icon: Users },
];

const timeline = [
  {
    type: "success",
    title: "Section 19 notification issued",
    detail: "NH-130 · Ambikapur Bypass",
    time: "10:42 AM",
  },
  {
    type: "warning",
    title: "Scrutiny deadline in 2 days",
    detail: "Korba–Champa Rail Link",
    time: "9:18 AM",
  },
  {
    type: "info",
    title: "12 families verified",
    detail: "Mahanadi Irrigation Canal",
    time: "Yesterday",
  },
];

const modulePreviews: Record<string, { icon: typeof Map; description: string; next: string }> = {
  Insights: {
    icon: Compass,
    description: "See how acquisition activity, project timelines and district progress connect across the state.",
    next: "Spatial analytics will be available when the underlying project and parcel data is connected.",
  },
  Reports: {
    icon: FileCheck2,
    description: "Prepare a clear, exportable view of milestones, land area and project progress.",
    next: "The overview can export its illustrative proposal rows; live MIS reporting is not connected yet.",
  },
  "Help & support": {
    icon: CircleHelp,
    description: "Find guidance for using the workspace and moving acquisition projects forward.",
    next: "Contact your workspace administrator for access or account support.",
  },
};

function BrandMark() {
  return (
    <div className="brand-mark">
      <span aria-hidden="true" className="brand-symbol">
        <LandPlot size={21} strokeWidth={2.2} />
      </span>
      <span className="brand-name">Bhoomi <span>Setu</span></span>
    </div>
  );
}

function Sidebar({
  active,
  workspace,
  onWorkspaceChange,
  onNavigate,
  open,
  onClose,
  pendingApprovals,
  onCollapse,
  collapsed,
}: {
  active: string;
  workspace: Workspace;
  onWorkspaceChange: (workspace: Workspace) => void;
  onNavigate: (label: string) => void;
  open: boolean;
  onClose: () => void;
  pendingApprovals: number;
  onCollapse: () => void;
  collapsed: boolean;
}) {
  const router = useRouter();
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const user = useCurrentUser();
  const workspaceMenuRef = useRef<HTMLDivElement>(null);
  const visibleNavigation = user?.role === "ADMIN"
    ? [
      ...navigation,
      {
        label: "Account verification",
        icon: ShieldCheck,
        ...(pendingApprovals > 0 ? { count: pendingApprovals > 99 ? "99+" : String(pendingApprovals) } : {}),
      },
    ]
    : navigation;

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!workspaceMenuOpen) return;

    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !workspaceMenuRef.current?.contains(event.target)) {
        setWorkspaceMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setWorkspaceMenuOpen(false);
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [workspaceMenuOpen]);

  return (
    <>
      {open && <button aria-label="Close navigation" className="sidebar-scrim" onClick={onClose} />}
      <aside className={`sidebar ${open ? "sidebar-open" : ""} ${collapsed ? "sidebar-collapsed" : ""}`} id="main-sidebar">
        <div className="sidebar-top">
          <div className="sidebar-brand-row">
            <BrandMark />
            <button aria-controls="main-sidebar" aria-expanded={!collapsed} aria-label="Hide sidebar" className="icon-button sidebar-collapse" onClick={onCollapse} title="Hide sidebar" type="button">
              <X size={17} />
            </button>
          </div>
          <button aria-label="Close navigation" className="icon-button sidebar-close" onClick={onClose}>
            <X size={18} />
          </button>
          <div className="workspace-picker" ref={workspaceMenuRef}>
            <button
              aria-controls="workspace-options"
              aria-expanded={workspaceMenuOpen}
              aria-haspopup="listbox"
              aria-label={`Change workspace. Current workspace: ${workspace.name}`}
              className="workspace-switch"
              onClick={() => setWorkspaceMenuOpen((isOpen) => !isOpen)}
              type="button"
            >
              <span className="workspace-avatar"><Sprout size={17} /></span>
              <span className="workspace-copy">
                <span>{workspace.scope} workspace</span>
                <strong>{workspace.name}</strong>
              </span>
              <ChevronDown className={`workspace-chevron ${workspaceMenuOpen ? "workspace-chevron-open" : ""}`} size={15} />
            </button>
            {workspaceMenuOpen && (
              <div className="workspace-menu" id="workspace-options">
                <div className="workspace-menu-heading">
                  <span>DEMO WORKSPACES</span>
                  <small>Sample views</small>
                </div>
                <div aria-label="Choose a workspace" className="workspace-options" role="listbox">
                  {workspaces.map((option) => (
                    <button
                      aria-selected={workspace.id === option.id}
                      className={`workspace-option ${workspace.id === option.id ? "workspace-option-selected" : ""}`}
                      key={option.id}
                      onClick={() => {
                        onWorkspaceChange(option);
                        setWorkspaceMenuOpen(false);
                      }}
                      role="option"
                      type="button"
                    >
                      <span className="workspace-option-icon"><Sprout size={14} /></span>
                      <span className="workspace-option-copy"><strong>{option.name}</strong><small>{option.scope} view · sample data</small></span>
                      {workspace.id === option.id && <Check className="workspace-option-check" size={14} />}
                    </button>
                  ))}
                </div>
                <p className="workspace-menu-note">District views filter the sample project list. Other figures remain illustrative.</p>
              </div>
            )}
          </div>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation" className="main-nav">
          {visibleNavigation.map(({ label, icon: Icon, count }) => (
            <button
              aria-current={active === label ? "page" : undefined}
              className={`nav-item ${active === label ? "nav-item-active" : ""}`}
              key={label}
              onClick={() => {
                onNavigate(label);
                onClose();
              }}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
              {count && <span className="nav-count">{count}</span>}
            </button>
          ))}
        </nav>

        <div className="nav-label nav-label-spaced">INTELLIGENCE</div>
        <nav aria-label="Intelligence navigation" className="main-nav">
          <button className="nav-item" onClick={() => onNavigate("Insights")}>
            <Compass size={17} strokeWidth={1.8} /><span>Spatial insights</span>
            <span className="nav-new">NEW</span>
          </button>
          <button className="nav-item" onClick={() => onNavigate("Reports")}>
            <FileCheck2 size={17} strokeWidth={1.8} /><span>Reports</span>
          </button>
        </nav>

        <div className="sidebar-spacer" />
        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <div className="tip-icon"><Sparkles size={15} /></div>
            <strong>A clearer picture,<br />together.</strong>
            <span>Explore how your work connects across districts.</span>
            <button onClick={() => onNavigate("Insights")}>Explore insights <ArrowRight size={13} /></button>
            <div className="tip-orbit tip-orbit-one" />
            <div className="tip-orbit tip-orbit-two" />
          </div>
          <button className="nav-item sidebar-help" onClick={() => onNavigate("Help & support")}>
            <CircleHelp size={17} strokeWidth={1.8} /><span>Help & support</span>
          </button>
          <div className="user-profile">
            <button
              aria-label="Open personal profile"
              className="profile-avatar"
              onClick={() => onNavigate("My profile")}
              title="Open personal profile"
              type="button"
            >
              {user?.avatarDataUrl
                ? <img alt="" src={user.avatarDataUrl} />
                : user
                  ? user.name.slice(0, 2).toUpperCase()
                  : <UserRound aria-hidden="true" size={17} />}
            </button>
            <button
              aria-label="Log out"
              className="profile-signout"
              disabled={signingOut}
              onClick={async () => {
                setSignOutError("");
                if (!user) {
                  router.replace("/login");
                  return;
                }

                setSigningOut(true);
                try {
                  await signOut();
                  router.replace("/login");
                } catch (cause) {
                  setSignOutError(cause instanceof Error ? cause.message : "Unable to sign out. Please try again.");
                } finally {
                  setSigningOut(false);
                }
              }}
              type="button"
            >
              <LogOut aria-hidden="true" size={15} />
              <span>{signingOut ? "Logging out…" : "Log out"}</span>
            </button>
          </div>
          {signOutError && <p className="profile-auth-error" role="alert">{signOutError}</p>}
        </div>
      </aside>
    </>
  );
}

async function prepareProfilePhoto(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 10 MB.");
  }

  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 256 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Unable to process this image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const photo = canvas.toDataURL("image/jpeg", 0.78);
    if (photo.length > 48_000) {
      throw new Error("This image could not be compressed enough. Choose a simpler image.");
    }
    return photo;
  } finally {
    image.close();
  }
}

function ProfileEditor({ user, onClose }: { user: AuthUser; onClose: () => void }) {
  const [name, setName] = useState(user.name);
  const [position, setPosition] = useState(user.position ?? "");
  const [state, setState] = useState(user.state ?? "");
  const [district, setDistrict] = useState(user.district ?? "");
  const [avatarDataUrl, setAvatarDataUrl] = useState(user.avatarDataUrl ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const photoInputRef = useRef<HTMLInputElement>(null);

  async function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setError("");
    try {
      setAvatarDataUrl(await prepareProfilePhoto(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to use this image.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateProfile({ name, position, state, district, avatarDataUrl });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update your profile. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="profile-title" aria-modal="true" className="create-modal profile-modal" role="dialog">
        <button aria-label="Close profile editor" className="icon-button modal-close" onClick={onClose} type="button"><X size={17} /></button>
        <div className="modal-symbol"><UserRound size={18} /></div>
        <div className="modal-kicker">ACCOUNT SETTINGS</div>
        <h2 id="profile-title">Edit profile</h2>
        <p>Update your personal details and profile photo.</p>
        <form onSubmit={handleSubmit}>
          <div className="profile-photo-editor">
            <div className="profile-photo-preview">
              {avatarDataUrl
                ? <img alt="" src={avatarDataUrl} />
                : name.trim()
                  ? name.trim().slice(0, 2).toUpperCase()
                  : <UserRound aria-hidden="true" size={23} />}
            </div>
            <div className="profile-photo-actions">
              <input
                accept="image/jpeg,image/png,image/webp"
                aria-label="Choose profile photo"
                className="visually-hidden"
                onChange={handlePhotoChange}
                ref={photoInputRef}
                type="file"
              />
              <button className="button button-secondary" onClick={() => photoInputRef.current?.click()} type="button">
                <Camera size={14} /> Add photo
              </button>
              {avatarDataUrl && (
                <button className="profile-photo-remove" onClick={() => setAvatarDataUrl(null)} type="button">
                  Remove photo
                </button>
              )}
              <span>JPEG, PNG or WebP · max 10 MB</span>
            </div>
          </div>
          <label className="modal-label">Full name<input autoComplete="name" maxLength={120} minLength={2} onChange={(event) => setName(event.target.value)} required value={name} /></label>
          <label className="modal-label">Position<input autoComplete="organization-title" maxLength={160} onChange={(event) => setPosition(event.target.value)} value={position} /></label>
          <div className="modal-form-row">
            <label className="modal-label">State<input autoComplete="address-level1" maxLength={100} onChange={(event) => setState(event.target.value)} required value={state} /></label>
            <label className="modal-label">District<input autoComplete="address-level2" maxLength={100} onChange={(event) => setDistrict(event.target.value)} required value={district} /></label>
          </div>
          {error && <p className="profile-editor-error" role="alert">{error}</p>}
          <div className="profile-editor-actions">
            <button className="button button-secondary" onClick={onClose} type="button">Cancel</button>
            <button className="button button-primary" disabled={saving} type="submit">{saving ? "Saving…" : "Save profile"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function StatCard({
  label,
  value,
  unit,
  change,
  positive = true,
  icon: Icon,
  tone,
  index,
  live = false,
  period = "vs. last month",
}: {
  label: string;
  value: string;
  unit: string;
  change: string;
  positive?: boolean;
  icon: typeof Map;
  tone: string;
  index: string;
  live?: boolean;
  period?: string;
}) {
  return (
    <article className={`stat-card stat-card-${tone}`}>
      <div className="stat-topline">
        <span>{label}</span>
        <span className="stat-index">{index}</span>
      </div>
      <div className="stat-value-row"><strong>{value}</strong><span>{unit}</span></div>
      <div className="stat-foot">
        <span className={`stat-change ${live ? "change-neutral" : positive ? "change-positive" : "change-neutral"}`}>
          {live ? <Clock3 size={13} /> : positive ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
          {change}
        </span>
        <span className="stat-period">{period}</span>
        <span className="stat-icon"><Icon size={15} strokeWidth={1.8} /></span>
      </div>
    </article>
  );
}

function StageBadge({ stage }: { stage: string }) {
  const style =
    stage === "Under scrutiny" ? "badge-blue" :
      stage === "Notice issued" ? "badge-amber" :
        stage === "Award declared" ? "badge-green" :
          stage === "Compensation" ? "badge-violet" : "badge-sage";
  return <span className={`stage-badge ${style}`}><span />{stage}</span>;
}

function ProposalTable({ items, onShowWorkflow }: { items: Proposal[]; onShowWorkflow: (proposal: Proposal) => void }) {
  return (
    <div className="table-scroll">
      <table className="proposal-table">
        <thead>
          <tr><th>PROJECT</th><th>LOCATION</th><th>STAGE</th><th>LAND AREA</th><th>PROGRESS</th><th>UPDATED</th><th /></tr>
        </thead>
        <tbody>
          {items.map((proposal) => (
            <tr key={proposal.id}>
              <td>
                <div className="project-cell">
                  <span className={`project-marker marker-${proposal.color}`}><Map size={15} /></span>
                  <span><strong>{proposal.title}</strong><small>{proposal.id} <i /> {proposal.agency}</small></span>
                </div>
              </td>
              <td><span className="location-cell">{proposal.district}<small>{proposal.state}</small></span></td>
              <td><StageBadge stage={proposal.stage} /></td>
              <td className="area-cell">{proposal.area}</td>
              <td>
                <div className="progress-cell"><div className="progress-track"><span style={{ width: `${proposal.progress}%` }} /></div><small>{proposal.progress}%</small></div>
              </td>
              <td className="updated-cell">{proposal.updated}</td>
              <td><button aria-label={`Show project workflow for ${proposal.title}`} className="workflow-button" onClick={() => onShowWorkflow(proposal)}><GitBranch size={14} /><span>Workflow</span></button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const resourceConfig = {
  "Land parcels": {
    path: "land-parcels",
    noun: "land parcel",
    statuses: ["Identified", "Verified", "Under acquisition", "Possession"],
    fields: [
      { name: "reference", label: "Parcel reference", placeholder: "LP-2026-001" },
      { name: "project", label: "Project", placeholder: "Project name" },
      { name: "surveyNumber", label: "Survey number", placeholder: "Survey number" },
      { name: "houseNumber", label: "House number", placeholder: "House or building number", optional: true },
      { name: "ownerName", label: "Landowner", placeholder: "Landowner name" },
      { name: "areaHectares", label: "Area (hectares)", placeholder: "0.00", type: "number" },
      { name: "geometry", label: "Parcel boundary (GeoJSON)", type: "file", optional: true },
    ],
  },
  Compensation: {
    path: "compensation",
    noun: "compensation record",
    statuses: ["Assessment", "Approved", "Partially paid", "Paid"],
    fields: [
      { name: "reference", label: "Award reference", placeholder: "CA-2026-001" },
      { name: "project", label: "Project", placeholder: "Project name" },
      { name: "parcelReference", label: "Parcel reference", placeholder: "LP-2026-001" },
      { name: "recipient", label: "Recipient", placeholder: "Recipient name" },
      { name: "awardAmount", label: "Award amount (INR)", placeholder: "0", type: "number" },
      { name: "paidAmount", label: "Amount paid (INR)", placeholder: "0", type: "number" },
    ],
  },
  Rehabilitation: {
    path: "rehabilitation",
    noun: "rehabilitation case",
    statuses: ["Verification", "Eligible", "Support in progress", "Completed"],
    fields: [
      { name: "reference", label: "Case reference", placeholder: "RR-2026-001" },
      { name: "project", label: "Project", placeholder: "Project name" },
      { name: "familyName", label: "Family name", placeholder: "Family name" },
      { name: "affectedMembers", label: "Affected members", placeholder: "1", type: "number" },
      { name: "entitlement", label: "Entitlement / support", placeholder: "Describe the entitlement" },
    ],
  },
} as const;

const sampleWorkspaceRecords: Record<keyof typeof resourceConfig, WorkspaceRecord[]> = {
  "Land parcels": [
    {
      _id: "sample-parcel-001",
      reference: "LP-DEMO-001",
      project: "NH-130 · Ambikapur Bypass",
      district: "Surguja",
      state: "Chhattisgarh",
      status: "Verified",
      updatedAt: "2026-01-15T10:00:00.000Z",
      surveyNumber: "112/3",
      houseNumber: "D-11",
      ownerName: "Sample landholder A",
      areaHectares: 0.84,
    },
    {
      _id: "sample-parcel-002",
      reference: "LP-DEMO-002",
      project: "Korba–Champa Rail Link",
      district: "Korba",
      state: "Chhattisgarh",
      status: "Under acquisition",
      updatedAt: "2026-01-14T10:00:00.000Z",
      surveyNumber: "48/2A",
      houseNumber: "C-07",
      ownerName: "Sample landholder B",
      areaHectares: 1.26,
    },
    {
      _id: "sample-parcel-003",
      reference: "LP-DEMO-003",
      project: "Raipur Outer Ring Road · P2",
      district: "Raipur",
      state: "Chhattisgarh",
      status: "Identified",
      updatedAt: "2026-01-13T10:00:00.000Z",
      surveyNumber: "219/1",
      houseNumber: "R-03",
      ownerName: "Sample landholder C",
      areaHectares: 0.57,
    },
  ],
  Compensation: [
    {
      _id: "sample-compensation-001",
      reference: "CA-DEMO-001",
      project: "NH-130 · Ambikapur Bypass",
      district: "Surguja",
      state: "Chhattisgarh",
      status: "Partially paid",
      updatedAt: "2026-01-15T10:00:00.000Z",
      parcelReference: "LP-DEMO-001",
      recipient: "Sample recipient A",
      awardAmount: 1250000,
      paidAmount: 750000,
    },
    {
      _id: "sample-compensation-002",
      reference: "CA-DEMO-002",
      project: "Korba–Champa Rail Link",
      district: "Korba",
      state: "Chhattisgarh",
      status: "Approved",
      updatedAt: "2026-01-14T10:00:00.000Z",
      parcelReference: "LP-DEMO-002",
      recipient: "Sample recipient B",
      awardAmount: 1840000,
      paidAmount: 0,
    },
    {
      _id: "sample-compensation-003",
      reference: "CA-DEMO-003",
      project: "Raipur Outer Ring Road · P2",
      district: "Raipur",
      state: "Chhattisgarh",
      status: "Paid",
      updatedAt: "2026-01-13T10:00:00.000Z",
      parcelReference: "LP-DEMO-003",
      recipient: "Sample recipient C",
      awardAmount: 960000,
      paidAmount: 960000,
    },
  ],
  Rehabilitation: [
    {
      _id: "sample-rehabilitation-001",
      reference: "RR-DEMO-001",
      project: "NH-130 · Ambikapur Bypass",
      district: "Surguja",
      state: "Chhattisgarh",
      status: "Eligible",
      updatedAt: "2026-01-15T10:00:00.000Z",
      familyName: "Sample household A",
      affectedMembers: 4,
      entitlement: "Residential plot and transition support",
    },
    {
      _id: "sample-rehabilitation-002",
      reference: "RR-DEMO-002",
      project: "Korba–Champa Rail Link",
      district: "Korba",
      state: "Chhattisgarh",
      status: "Support in progress",
      updatedAt: "2026-01-14T10:00:00.000Z",
      familyName: "Sample household B",
      affectedMembers: 3,
      entitlement: "Livelihood assistance",
    },
    {
      _id: "sample-rehabilitation-003",
      reference: "RR-DEMO-003",
      project: "Raipur Outer Ring Road · P2",
      district: "Raipur",
      state: "Chhattisgarh",
      status: "Verification",
      updatedAt: "2026-01-13T10:00:00.000Z",
      familyName: "Sample household C",
      affectedMembers: 5,
      entitlement: "Housing and relocation assistance",
    },
  ],
};

function isWorkspaceParcelGeometry(value: unknown): value is WorkspaceParcelGeometry {
  return typeof value === "object" && value !== null && "type" in value &&
    (value.type === "Polygon" || value.type === "MultiPolygon") &&
    "coordinates" in value && Array.isArray(value.coordinates);
}

function parseWorkspaceParcelGeometry(value: unknown): WorkspaceParcelGeometry {
  const geometry = typeof value === "object" && value !== null && "type" in value &&
    value.type === "Feature" && "geometry" in value ? value.geometry : value;
  if (!isWorkspaceParcelGeometry(geometry)) {
    throw new Error("Boundary file must contain a GeoJSON Polygon or MultiPolygon.");
  }
  return geometry;
}

function isResourceModule(title: string): title is keyof typeof resourceConfig {
  return Object.hasOwn(resourceConfig, title);
}

function ResourceModule({ title, sampleMode, authLoading }: {
  title: keyof typeof resourceConfig;
  sampleMode: boolean;
  authLoading: boolean;
}) {
  const config = resourceConfig[title];
  const [records, setRecords] = useState<WorkspaceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const isShowingSamples = sampleMode || (!loading && !error && records.length === 0);
  const displayedRecords = isShowingSamples ? sampleWorkspaceRecords[title] : records;

  async function loadRecords() {
    setLoading(true);
    setError("");
    try {
      setRecords(await listWorkspaceRecords(config.path));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (authLoading) {
      setLoading(true);
      setError("");
      return;
    }
    if (sampleMode) {
      setRecords([]);
      setLoading(false);
      setError("");
      setShowForm(false);
      return;
    }
    void loadRecords();
  }, [authLoading, config.path, sampleMode]);

  async function submitRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const record: Record<string, string | number | WorkspaceParcelGeometry> = {};
    for (const [name, value] of form.entries()) {
      const field = config.fields.find((candidate) => candidate.name === name);
      if (field && "type" in field && field.type === "file") {
        if (!(value instanceof File) || value.size === 0) continue;
        record.geometry = parseWorkspaceParcelGeometry(JSON.parse(await value.text()) as unknown);
        continue;
      }
      if (field && "optional" in field && field.optional && !String(value).trim()) continue;
      if (field && "type" in field && field.type === "number") record[name] = Number(value);
      else record[name] = String(value).trim();
    }
    try {
      const created = await createWorkspaceRecord(config.path, record);
      setRecords((current) => [created, ...current]);
      setShowForm(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Unable to create ${config.noun}.`);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(record: WorkspaceRecord, status: string) {
    setError("");
    try {
      const updated = await updateWorkspaceRecordStatus(config.path, record._id, status);
      setRecords((current) => current.map((item) => item._id === updated._id ? updated : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update status.");
    }
  }

  return (
    <section className="surface resource-module">
      <div className="resource-heading">
        <div className="section-heading">
          <div className="section-kicker">{isShowingSamples ? "ILLUSTRATIVE SAMPLE DATA" : "LIVE WORKSPACE RECORDS"}</div>
          <h2>{title}<span>.</span></h2>
          <p>{isShowingSamples
            ? "These examples are for preview only and are not saved to your workspace."
            : "Records are saved to the backend and scoped to your assigned district."}</p>
        </div>
        {!isShowingSamples && <button className="button button-primary" onClick={() => setShowForm((current) => !current)}><Plus size={15} /> Add {config.noun}</button>}
      </div>

      {error && <p className="resource-error" role="alert">{error}</p>}

      {showForm && (
        <form className="resource-form" onSubmit={submitRecord}>
          <div className="resource-form-grid">
            {config.fields.map((field) => (
              <label className="modal-label" key={field.name}>
                {field.label}
                <input
                  accept={"type" in field && field.type === "file" ? ".geojson,application/geo+json,application/json" : undefined}
                  max={"type" in field && field.type === "number" ? "1000000000000" : undefined}
                  min={"type" in field && field.type === "number" ? (field.name === "areaHectares" || field.name === "affectedMembers" ? "1" : "0") : undefined}
                  name={field.name}
                  placeholder={"placeholder" in field ? field.placeholder : undefined}
                  required={!("optional" in field && field.optional)}
                  step={"type" in field && field.type === "number" && field.name !== "affectedMembers" ? "any" : undefined}
                  type={"type" in field ? field.type : "text"}
                />
              </label>
            ))}
          </div>
          <div className="resource-form-actions">
            <button className="button button-secondary" onClick={() => setShowForm(false)} type="button">Cancel</button>
            <button className="button button-primary" disabled={saving} type="submit">{saving ? "Saving…" : "Save record"}</button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="resource-state">Loading workspace records…</p>
      ) : displayedRecords.length === 0 ? (
        <div className="resource-state"><strong>No {title.toLowerCase()} records yet</strong><span>Add a record to start tracking this workflow.</span></div>
      ) : (
        <div className="resource-records">
          {displayedRecords.map((record) => {
            const isSampleRecord = record._id.startsWith("sample-");
            return (
            <article className="resource-record" key={record._id}>
              <div className="resource-record-main">
                <div className="section-kicker">{record.reference} <span className="eyebrow-line" /> {record.district}, {record.state}{isSampleRecord && <span className="resource-demo-badge">SAMPLE</span>}</div>
                <strong>{record.project}</strong>
                <span>{title === "Land parcels"
                  ? `${record.surveyNumber} · House ${record.houseNumber || "not recorded"} · ${record.ownerName} · ${record.areaHectares} ha`
                  : title === "Compensation"
                    ? `${record.recipient} · Parcel ${record.parcelReference} · ₹${Number(record.paidAmount).toLocaleString("en-IN")} / ₹${Number(record.awardAmount).toLocaleString("en-IN")}`
                    : `${record.familyName} · ${record.affectedMembers} members · ${record.entitlement}`}</span>
              </div>
              <label className="resource-status-label">
                <span>Status</span>
                <select aria-label={`Status for ${record.reference}`} disabled={isSampleRecord} onChange={(event) => void changeStatus(record, event.target.value)} value={record.status}>
                  {config.statuses.map((status) => <option key={status}>{status}</option>)}
                </select>
              </label>
            </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function ProjectWorkflowDialog({
  proposal,
  onClose,
  onAdvance,
  canAdvance,
}: {
  proposal: Proposal;
  onClose: () => void;
  onAdvance: (proposal: Proposal, stage: ProjectStage) => Promise<void>;
  canAdvance: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const stages = [
    "Project Proposal",
    "Verification",
    "Approval",
    "GIS Land Mapping",
    "Notification",
    "Compensation",
    "Possession",
    "R&R",
    "Final Status",
  ];
  const currentStage = getWorkflowStage(proposal.stage);
  const nextStage = projectStages[currentStage + 1];

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="workflow-title" aria-modal="true" className="create-modal workflow-modal" role="dialog">
        <button aria-label="Close workflow" className="icon-button modal-close" onClick={onClose}><X size={18} /></button>
        <span className="modal-symbol"><GitBranch size={21} /></span>
        <span className="modal-kicker">PROJECT WORKFLOW · {proposal.id}</span>
        <h2 id="workflow-title">{proposal.title}</h2>
        <p>{proposal.district}, {proposal.state} · Current stage: {stages[currentStage]}</p>
        <WorkflowStages stages={stages} currentStage={currentStage} />
        {proposal.activity && proposal.activity.length > 0 && (
          <div className="workflow-activity">
            <strong>Project history</strong>
            {proposal.activity.slice().reverse().map((entry, index) => (
              <p key={`${entry.occurredAt}-${index}`}>
                <span>{entry.action === "created" ? "Project created" : `Stage changed to ${entry.toStage}`}</span>
                <small>{entry.actorName} · {new Date(entry.occurredAt).toLocaleString("en-IN")}</small>
                {entry.note && <small>{entry.note}</small>}
              </p>
            ))}
          </div>
        )}
        {error && <p className="resource-error" role="alert">{error}</p>}
        <div className="workflow-form-actions">
          {proposal.recordId && nextStage && canAdvance && (
            <button
              className="button button-primary"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                setError("");
                try {
                  await onAdvance(proposal, nextStage);
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : "Unable to advance this project.");
                } finally {
                  setSaving(false);
                }
              }}
              type="button"
            >
              {saving ? "Saving…" : `Advance to ${nextStage}`} <ArrowRight size={15} />
            </button>
          )}
          <button className="button button-secondary" onClick={onClose} type="button">Done <Check size={15} /></button>
        </div>
      </section>
    </div>
  );
}

function getWorkflowStage(stage: string) {
  const savedStage = projectStages.indexOf(stage as ProjectStage);
  if (savedStage >= 0) return savedStage;
  if (stage === "Under scrutiny") return 1;
  if (stage === "Notice issued") return 4;
  if (stage === "Award declared" || stage === "Compensation") return 5;
  if (stage === "Possession") return 6;
  return 0;
}

function WorkflowStages({ stages, currentStage }: { stages: string[]; currentStage: number }) {
  const [selectedStage, setSelectedStage] = useState<number | null>(null);

  return (
    <div aria-label="Project stages" className="workflow-track-scroll">
      <ol className="workflow-track">
        {stages.map((stage, index) => {
          const status = index < currentStage ? "Completed" : index === currentStage ? "In progress" : "Upcoming";
          const stageClass = index < currentStage ? "workflow-stage-complete" : index === currentStage ? "workflow-stage-current" : "";
          return (
            <li className={`workflow-track-stage ${stageClass}`} key={stage}>
              <button
                aria-pressed={selectedStage === index}
                className={`workflow-track-button ${selectedStage === index ? "workflow-stage-selected" : ""}`}
                onClick={() => setSelectedStage(index)}
                type="button"
              >
                <span className="workflow-track-label">{stage}</span>
                <small>{status}</small>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function ProjectWorkflowPage({
  items,
  onShowWorkflow,
}: {
  items: Proposal[];
  onShowWorkflow: (proposal: Proposal) => void;
}) {
  const [projectId, setProjectId] = useState(items[0]?.id ?? "");
  const proposal = items.find((item) => item.id === projectId) ?? items[0];
  if (!proposal) {
    return <section className="surface resource-state"><strong>No projects in this workspace</strong><span>Create a project proposal to begin tracking its lifecycle.</span></section>;
  }
  const stages = [
    "Project Proposal",
    "Verification",
    "Approval",
    "GIS Land Mapping",
    "Notification",
    "Compensation",
    "Possession",
    "R&R",
    "Final Status",
  ];

  return (
    <section className="surface project-workflow-page">
      <div className="resource-heading">
        <div className="section-heading">
          <div className="section-kicker"><GitBranch size={12} /> PROJECT LIFECYCLE</div>
          <h2>Project workflow<span>.</span></h2>
          <p>Follow each project from proposal submission through final status.</p>
        </div>
        <label className="workflow-project-select">
          <span>Project</span>
          <select aria-label="Choose project workflow" onChange={(event) => setProjectId(event.target.value)} value={proposal.id}>
            {items.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
      </div>
      <div className="workflow-project-summary">
        <div><span>{proposal.id}</span><strong>{proposal.title}</strong></div>
        <div><span>LOCATION</span><strong>{proposal.district}, {proposal.state}</strong></div>
        <div><span>CURRENT STAGE</span><strong>{stages[getWorkflowStage(proposal.stage)]}</strong></div>
        <div><span>PROGRESS</span><strong>{proposal.progress}%</strong></div>
      </div>
      <WorkflowStages key={proposal.id} stages={stages} currentStage={getWorkflowStage(proposal.stage)} />
      {proposal.recordId ? (
        <button className="button button-secondary" onClick={() => onShowWorkflow(proposal)} type="button">View project history <ArrowRight size={14} /></button>
      ) : (
        <p className="workflow-demo-note">Workflow stages shown for the illustrative project register.</p>
      )}
    </section>
  );
}

function ModulePreview({
  title,
  onOverview,
}: {
  title: string;
  onOverview: () => void;
}) {
  const preview = modulePreviews[title] ?? modulePreviews.Insights;
  const Icon = preview.icon;

  return (
    <section className="surface module-preview">
      <div className="module-preview-graphic"><div className="module-orbit module-orbit-one" /><div className="module-orbit module-orbit-two" /><span><Icon size={24} /></span></div>
      <div className="module-preview-copy">
        <div className="section-kicker">WORKSPACE MODULE <span className="module-preview-dot" /></div>
        <h2>{title}<span>.</span></h2>
        <p>{preview.description}</p>
        <div className="module-status"><Clock3 size={14} /><span>{preview.next}</span></div>
        <button className="button button-secondary" onClick={onOverview}>Return to overview <ArrowRight size={14} /></button>
      </div>
      <span className="module-preview-watermark">BH</span>
    </section>
  );
}

function AccountVerificationModule({ onReviewComplete }: { onReviewComplete: () => void }) {
  const [accounts, setAccounts] = useState<PendingVerificationUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [detailsId, setDetailsId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void listPendingVerificationUsers()
      .then((pendingAccounts) => {
        if (!cancelled) setAccounts(pendingAccounts);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load pending registrations.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function reviewAccount(id: string, decision: "verified" | "rejected") {
    setReviewingId(id);
    setError("");
    setNotice("");
    try {
      await reviewPendingVerificationUser(id, decision);
      setAccounts((current) => current.filter((account) => account.id !== id));
      onReviewComplete();
      setNotice(decision === "verified"
        ? "Account approved. The user can now sign in."
        : "Account rejected. Workspace access remains blocked.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update account verification.");
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <section className="surface resource-module">
      <div className="resource-heading">
        <div className="section-heading">
          <div className="section-kicker">ADMINISTRATOR REVIEW</div>
          <h2>Account verification<span>.</span></h2>
          <p>Check each registration against authorized records before granting workspace access.</p>
        </div>
      </div>
      {error && <p className="resource-error" role="alert">{error}</p>}
      {notice && <p className="verification-notice" role="status">{notice}</p>}
      {loading ? (
        <p aria-live="polite" className="resource-state">Loading pending registrations…</p>
      ) : accounts.length === 0 ? (
        <div aria-live="polite" className="resource-state"><strong>No pending registrations</strong><span>New account requests will appear here for review.</span></div>
      ) : (
        <div className="verification-accounts">
          {accounts.map((account) => (
            <article className="verification-account" key={account.id}>
              <div className="resource-record-main">
                <div className="section-kicker">{account.email}<span className="eyebrow-line" />{account.district}, {account.state}</div>
                <strong>{account.name}</strong>
                <span>{account.position || "Position not provided"} · Submitted {new Date(account.createdAt).toLocaleDateString("en-IN")}</span>
              </div>
              <div className="verification-actions">
                <button
                  aria-controls={`verification-details-${account.id}`}
                  aria-expanded={detailsId === account.id}
                  className="button button-secondary"
                  onClick={() => setDetailsId((current) => current === account.id ? null : account.id)}
                  type="button"
                >
                  {detailsId === account.id ? "Hide details" : "View details"}
                </button>
                <button className="button button-secondary" disabled={reviewingId !== null} onClick={() => void reviewAccount(account.id, "rejected")} type="button">
                  {reviewingId === account.id ? "Updating…" : "Reject"}
                </button>
                <button className="button button-primary" disabled={reviewingId !== null} onClick={() => void reviewAccount(account.id, "verified")} type="button">
                  {reviewingId === account.id ? "Updating…" : "Approve"}
                </button>
              </div>
              {detailsId === account.id && (
                <dl className="verification-details" id={`verification-details-${account.id}`}>
                  <div><dt>Full name</dt><dd>{account.name}</dd></div>
                  <div><dt>Email address</dt><dd>{account.email}</dd></div>
                  <div><dt>Agency</dt><dd>{account.agency || "Not provided"}</dd></div>
                  <div><dt>Position / designation</dt><dd>{account.position || "Not provided"}</dd></div>
                  <div><dt>State</dt><dd>{account.state || "Not provided"}</dd></div>
                  <div><dt>District</dt><dd>{account.district || "Not provided"}</dd></div>
                  <div><dt>Requested role</dt><dd>{account.role}</dd></div>
                  <div><dt>Verification status</dt><dd>{account.verificationStatus}</dd></div>
                  <div><dt>Submitted</dt><dd>{new Date(account.createdAt).toLocaleString("en-IN")}</dd></div>
                </dl>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function PersonalProfile({
  user,
  loading,
  error,
  onEdit,
  onRetry,
}: {
  user: AuthUser | null;
  loading: boolean;
  error: string;
  onEdit: () => void;
  onRetry: () => void;
}) {
  if (loading) {
    return <section aria-live="polite" className="surface profile-page-state">Restoring your profile…</section>;
  }

  if (error) {
    return (
      <section className="surface profile-page-state">
        <p className="profile-editor-error" role="alert">{error}</p>
        <button className="button button-secondary" onClick={onRetry} type="button">Try again</button>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="surface profile-page-state">
        <div className="profile-page-icon"><UserRound size={24} /></div>
        <h2>Sign in to view your profile</h2>
        <p>Your name, email, designation, and profile photo will appear here after you sign in.</p>
        <Link className="button button-primary" href="/login">Sign in</Link>
      </section>
    );
  }

  const initials = user.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();

  return (
    <section aria-labelledby="personal-profile-title" className="surface personal-profile">
      <div className="profile-page-heading">
        <div>
          <div className="section-kicker">ACCOUNT DETAILS</div>
          <h2 id="personal-profile-title">Personal profile<span>.</span></h2>
          <p>Your account information and contact details.</p>
        </div>
        <button className="button button-primary" onClick={onEdit} type="button">
          <UserRound size={14} /> Edit profile
        </button>
      </div>
      <div className="profile-summary">
        <div className="profile-summary-avatar">
          {user.avatarDataUrl ? <img alt="" src={user.avatarDataUrl} /> : initials || <UserRound size={26} />}
        </div>
        <div>
          <h3>{user.name}</h3>
          <span>{user.position || user.role}</span>
        </div>
      </div>
      <dl className="profile-details-grid">
        <div><dt>Full name</dt><dd>{user.name}</dd></div>
        <div><dt>Email address</dt><dd>{user.email}</dd></div>
        <div><dt>Designation</dt><dd>{user.position || "Not provided"}</dd></div>
        <div><dt>Account role</dt><dd>{user.role}</dd></div>
        <div><dt>Account verification</dt><dd><span className={`account-verification-badge verification-${user.verificationStatus}`}>{user.verificationStatus}</span></dd></div>
        <div><dt>State</dt><dd>{user.state || "Not provided"}</dd></div>
        <div><dt>District</dt><dd>{user.district || "Not provided"}</dd></div>
      </dl>
      <MfaSettings user={user} />
    </section>
  );
}

function MfaSettings({ user }: { user: AuthUser }) {
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const privileged = user.role === "ADMIN" || user.role === "CENTRAL";
  if (!privileged) return null;

  async function startSetup() {
    setBusy(true);
    setError("");
    try {
      const setup = await beginMfaSetup();
      setSecret(setup.secret);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start MFA setup.");
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (user.mfaEnabled) {
        await disableMfa(code);
      } else {
        await enableMfa(code);
        setSecret("");
      }
      setCode("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify the authenticator code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="mfa-settings-title" className="mfa-settings">
      <div>
        <h3 id="mfa-settings-title">Authenticator MFA</h3>
        <p>{user.mfaEnabled
          ? "Enabled. Privileged actions require an authenticator code at sign-in."
          : "Required before this account can perform privileged workspace actions."}</p>
      </div>
      {user.mfaEnabled ? (
        <form className="mfa-verify-form" onSubmit={(event) => void submitCode(event)}>
          <label className="modal-label">Current authenticator code<input autoComplete="one-time-code" inputMode="numeric" maxLength={6} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} pattern="[0-9]{6}" required value={code} /></label>
          <button className="button button-secondary" disabled={busy} type="submit">{busy ? "Verifying…" : "Disable MFA"}</button>
        </form>
      ) : secret ? (
        <form className="mfa-verify-form" onSubmit={(event) => void submitCode(event)}>
          <p>Enter this key in an authenticator app, then verify its current code:</p>
          <code className="mfa-secret">{secret}</code>
          <label className="modal-label">Authenticator code<input autoComplete="one-time-code" inputMode="numeric" maxLength={6} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} pattern="[0-9]{6}" required value={code} /></label>
          <button className="button button-primary" disabled={busy} type="submit">{busy ? "Verifying…" : "Enable MFA"}</button>
        </form>
      ) : (
        <button className="button button-primary" disabled={busy} onClick={() => void startSetup()} type="button">
          {busy ? "Preparing…" : "Set up authenticator"}
        </button>
      )}
      {error && <p className="resource-error" role="alert">{error}</p>}
    </section>
  );
}

export default function Dashboard() {
  const [activeNav, setActiveNav] = useState("Overview");
  const [workspace, setWorkspace] = useState(workspaces[0]);
  const [search, setSearch] = useState("");
  const [searchDialogOpen, setSearchDialogOpen] = useState(false);
  const [searchFocusRequested, setSearchFocusRequested] = useState(false);
  const [stageFilter, setStageFilter] = useState("All stages");
  const [showFilters, setShowFilters] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [assistantHidden, setAssistantHidden] = useState(false);
  const [workflowProposal, setWorkflowProposal] = useState<Proposal | null>(null);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authRestoreError, setAuthRestoreError] = useState("");
  const [authRetry, setAuthRetry] = useState(0);
  const [pendingApprovals, setPendingApprovals] = useState<number | null>(null);
  const [verificationNotificationError, setVerificationNotificationError] = useState("");
  const [projectRecords, setProjectRecords] = useState<WorkspaceProject[]>([]);
  const [projectSummary, setProjectSummary] = useState<ProjectSummary | null>(null);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [projectsError, setProjectsError] = useState("");
  const [projectNotifications, setProjectNotifications] = useState<ProjectNotification[]>([]);
  const [projectNotificationsLoading, setProjectNotificationsLoading] = useState(false);
  const [projectNotificationsError, setProjectNotificationsError] = useState("");
  const [projectUnreadCount, setProjectUnreadCount] = useState(0);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const mapCardRef = useRef<HTMLElement>(null);
  const proposalSearchRef = useRef<HTMLInputElement>(null);
  const notificationWrapRef = useRef<HTMLDivElement>(null);
  const user = useCurrentUser();
  const canManageProjects = Boolean(user && ["ADMIN", "CENTRAL", "STATE", "LAA", "PIA"].includes(user.role));

  useEffect(() => {
    setAssistantHidden(readAssistantHiddenPreference());
  }, []);

  function setAssistantVisibility(hidden: boolean) {
    setAssistantHidden(hidden);
    saveAssistantHiddenPreference(hidden);
  }

  useEffect(() => {
    let mounted = true;
    if (!user) {
      setProjectRecords([]);
      setProjectSummary(null);
      setProjectsError("");
      setProjectsLoading(false);
      return () => {
        mounted = false;
      };
    }

    setProjectsLoading(true);
    setProjectsError("");
    void Promise.all([listProjects(), getProjectSummary()])
      .then(([records, summary]) => {
        if (mounted) {
          setProjectRecords(records);
          setProjectSummary(summary);
        }
      })
      .catch((cause: unknown) => {
        if (mounted) {
          setProjectsError(cause instanceof Error ? cause.message : "Unable to load projects.");
        }
      })
      .finally(() => {
        if (mounted) setProjectsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [user?.id]);

  useEffect(() => {
    let mounted = true;
    if (!notificationsOpen || !user) return;
    setProjectNotificationsLoading(true);
    setProjectNotificationsError("");
    void listProjectNotifications()
      .then((result) => {
        if (mounted) {
          setProjectNotifications(result.notifications);
          setProjectUnreadCount(result.unreadCount);
        }
      })
      .catch((cause: unknown) => {
        if (mounted) setProjectNotificationsError(cause instanceof Error ? cause.message : "Unable to load project notifications.");
      })
      .finally(() => {
        if (mounted) setProjectNotificationsLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [notificationsOpen, user?.id]);

  const refreshPendingApprovals = useCallback(async () => {
    try {
      const users = await listPendingVerificationUsers();
      setPendingApprovals(users.length);
      setVerificationNotificationError("");
    } catch (cause) {
      setVerificationNotificationError(
        cause instanceof Error ? cause.message : "Unable to check pending account registrations.",
      );
    }
  }, []);

  useEffect(() => {
    if (user?.role !== "ADMIN") {
      setPendingApprovals(null);
      setVerificationNotificationError("");
      return;
    }

    void refreshPendingApprovals();
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshPendingApprovals();
    }, 30_000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") void refreshPendingApprovals();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [refreshPendingApprovals, user?.role]);

  useEffect(() => {
    if (!searchFocusRequested) return;
    const input = proposalSearchRef.current;
    if (!input) return;

    input.scrollIntoView({ behavior: "smooth", block: "center" });
    input.focus({ preventScroll: true });
    setSearchFocusRequested(false);
  }, [activeNav, searchFocusRequested]);

  useEffect(() => {
    const handleSearchShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchDialogOpen(true);
      } else if (event.key === "Escape") {
        setSearchDialogOpen(false);
      }
    };

    document.addEventListener("keydown", handleSearchShortcut);
    return () => document.removeEventListener("keydown", handleSearchShortcut);
  }, []);

  useEffect(() => {
    if (!notificationsOpen) return;

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !notificationWrapRef.current?.contains(target)) {
        setNotificationsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => document.removeEventListener("pointerdown", handleOutsidePointerDown);
  }, [notificationsOpen]);

  useEffect(() => {
    const handleFullscreenChange = () => setMapFullscreen(document.fullscreenElement === mapCardRef.current);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, []);

  async function toggleMapFullscreen() {
    if (!mapCardRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await mapCardRef.current.requestFullscreen();
    }
  }

  useEffect(() => {
    let mounted = true;
    setAuthLoading(true);
    setAuthRestoreError("");
    restoreSession()
      .catch((cause: unknown) => {
        if (mounted) {
          setAuthRestoreError(cause instanceof Error ? cause.message : "Unable to restore your account session.");
        }
      })
      .finally(() => {
        if (mounted) setAuthLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [authRetry]);

  const workspaceProposals = useMemo(
    () => {
      const source = user ? projectRecords.map(proposalFromProject) : proposals;
      return workspace.district
        ? source.filter((proposal) => proposal.district === workspace.district)
        : source;
    },
    [projectRecords, user, workspace],
  );
  const recentProjectActivity = useMemo(
    () => projectRecords.flatMap((project) => project.activity.map((activity, index) => ({
      id: `${project._id}-${activity.occurredAt}-${index}`,
      title: activity.action === "created" ? "Project created" : `Stage changed to ${activity.toStage}`,
      detail: `${project.title} · ${project.reference}`,
      actorName: activity.actorName,
      occurredAt: activity.occurredAt,
    })))
      .sort((left, right) => new Date(right.occurredAt).getTime() - new Date(left.occurredAt).getTime())
      .slice(0, 3),
    [projectRecords],
  );

  const filteredProposals = useMemo(
    () => workspaceProposals.filter((proposal) => {
      const query = search.trim().toLowerCase();
      const matchesSearch = !query || `${proposal.id} ${proposal.title} ${proposal.district} ${proposal.agency}`.toLowerCase().includes(query);
      const matchesStage = stageFilter === "All stages" || proposal.stage === stageFilter;
      return matchesSearch && matchesStage;
    }),
    [search, stageFilter, workspaceProposals],
  );
  const searchResults = search.trim() ? filteredProposals : workspaceProposals;

  function exportReport() {
    const rows = [
      ["Reference", "Project", "District", "State", "Agency", "Stage", "Land area", "Progress"],
      ...filteredProposals.map((p) => [p.id, p.title, p.district, p.state, p.agency, p.stage, p.area, `${p.progress}%`]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "bhoomi-setu-proposals.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleCreateProject(input: CreateProjectInput) {
    const created = await createProject(input);
    setProjectRecords((current) => [created, ...current]);
    setActiveNav("Proposals");
    setShowCreate(false);
  }

  async function handleAdvanceProject(proposal: Proposal, stage: ProjectStage) {
    if (!proposal.recordId) return;
    const updated = await updateProjectStage(proposal.recordId, stage);
    setProjectRecords((current) => current.map((project) => project._id === updated._id ? updated : project));
    setWorkflowProposal(proposalFromProject(updated));
  }

  async function handleMarkProjectNotificationsRead() {
    setProjectNotificationsError("");
    try {
      await markProjectNotificationsRead();
      setProjectUnreadCount(0);
      setProjectNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    } catch (cause) {
      setProjectNotificationsError(cause instanceof Error ? cause.message : "Unable to mark notifications as read.");
    }
  }

  const sectionTitle = activeNav === "Overview" ? "Statewide overview" : activeNav;
  const sectionSubtitle = activeNav === "Overview"
    ? `A considered view of projects, people and land across ${workspace.scope === "National" ? "India" : workspace.district ?? "your state"}.`
    : `A clear view of ${activeNav.toLowerCase()} across ${workspace.scope === "National" ? "India" : workspace.district ?? "Chhattisgarh"}.`;

  return (
    <div className="app-frame">
      <Sidebar
        active={activeNav}
        workspace={workspace}
        pendingApprovals={pendingApprovals ?? 0}
        onWorkspaceChange={(nextWorkspace) => {
          setWorkspace(nextWorkspace);
          setSearch("");
          setStageFilter("All stages");
        }}
        onNavigate={(label) => {
          setActiveNav(label);
          setMobileNavOpen(false);
        }}
        open={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        onCollapse={() => setSidebarCollapsed(true)}
        collapsed={sidebarCollapsed}
      />
      <main className={`main-area ${sidebarCollapsed ? "main-area-expanded" : ""}`}>
        <header className="topbar">
          {sidebarCollapsed && (
            <button aria-controls="main-sidebar" aria-expanded="false" aria-label="Show sidebar" className="icon-button sidebar-expand" onClick={() => setSidebarCollapsed(false)} title="Show sidebar" type="button">
              <Menu size={18} />
            </button>
          )}
          <button aria-label="Open navigation" className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
          <div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{activeNav}</strong></div>
          <div className="topbar-actions">
            <button
              aria-label="Search anything"
              className="command-hint"
              onClick={() => {
                setSearchDialogOpen(true);
                setNotificationsOpen(false);
              }}
              type="button"
            >
              <Search size={15} /><span>Search anything...</span><kbd><Command size={11} /> K</kbd>
            </button>
            <ThemeToggle />
            <div className="notification-wrap" ref={notificationWrapRef}>
              <button
                aria-controls="notification-popover"
                aria-expanded={notificationsOpen}
                aria-label={
                  verificationNotificationError
                    ? "Notifications. Unable to check pending account approvals."
                    : `Notifications. ${(pendingApprovals ?? 0) + projectUnreadCount} unread item${(pendingApprovals ?? 0) + projectUnreadCount === 1 ? "" : "s"}.`
                }
                className="icon-button notification-button"
                onClick={() => setNotificationsOpen((open) => !open)}
                type="button"
              >
                <Bell size={17} />
                {(pendingApprovals ?? 0) + projectUnreadCount > 0 && (
                  <span aria-hidden="true" className="notification-count">
                    {(pendingApprovals ?? 0) + projectUnreadCount > 99 ? "99+" : (pendingApprovals ?? 0) + projectUnreadCount}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <div className="notification-popover" id="notification-popover">
                  <button aria-label="Close notifications" className="notification-close" onClick={() => setNotificationsOpen(false)} type="button"><X size={14} /></button>
                  {verificationNotificationError ? (
                    <>
                      <strong>Could not check account requests</strong>
                      <span className="notification-error">{verificationNotificationError}</span>
                      <button className="notification-retry" onClick={() => void refreshPendingApprovals()} type="button">Try again</button>
                    </>
                  ) : pendingApprovals === null ? (
                    <><strong>Checking account requests…</strong><span>Pending registrations will appear here.</span></>
                  ) : pendingApprovals > 0 ? (
                    <button
                      className="notification-review"
                      onClick={() => {
                        setActiveNav("Account verification");
                        setNotificationsOpen(false);
                      }}
                      type="button"
                    >
                      <strong>{pendingApprovals} account{pendingApprovals === 1 ? "" : "s"} awaiting review</strong>
                      <span>Review new registrations before granting access.</span>
                    </button>
                  ) : (
                    <><strong>You’re all caught up</strong><span>New account requests will appear here.</span></>
                  )}
                  {user && (
                    <section aria-label="Project notifications" className="notification-project-section">
                      <div className="notification-project-heading">
                        <strong>Project updates</strong>
                        {projectUnreadCount > 0 && (
                          <button onClick={() => void handleMarkProjectNotificationsRead()} type="button">Mark read</button>
                        )}
                      </div>
                      {projectNotificationsError ? (
                        <span className="notification-error" role="alert">{projectNotificationsError}</span>
                      ) : projectNotificationsLoading ? (
                        <span>Loading project updates…</span>
                      ) : projectNotifications.length > 0 ? (
                        projectNotifications.map((item) => (
                          <button
                            className={`notification-project-item ${item.isRead ? "" : "notification-project-unread"}`}
                            key={item.id}
                            onClick={() => {
                              setSearch(item.reference);
                              setActiveNav("Proposals");
                              setSearchFocusRequested(true);
                              setNotificationsOpen(false);
                            }}
                            type="button"
                          >
                            <strong>{item.action === "created" ? "Project created" : `Stage: ${item.stage}`}</strong>
                            <span>{item.projectTitle} · {item.reference}</span>
                            <small>{item.actorName} · {new Date(item.occurredAt).toLocaleString("en-IN")}</small>
                          </button>
                        ))
                      ) : (
                        <span>No project updates yet.</span>
                      )}
                    </section>
                  )}
                </div>
              )}
            </div>
            {assistantHidden && (
              <button
                aria-label="Show assistant"
                className="icon-button assistant-restore-button"
                onClick={() => setAssistantVisibility(false)}
                title="Show Bhoomi assistant"
                type="button"
              >
                <MessageCircle aria-hidden="true" size={16} />
              </button>
            )}
            <div className="topbar-divider" />
            <span className="topbar-date">{workspace.scope === "National" ? "INDIA · DEMO" : `${workspace.district ?? "CHHATTISGARH"} · ${workspace.scope.toUpperCase()}`}</span>
          </div>
        </header>

        <div className="page-content" key={activeNav}>
          <section className="welcome-row">
            <div className="welcome-copy">
              <div className="eyebrow"><span className="eyebrow-dot" /> {user ? "LIVE WORKSPACE" : "DEMO WORKSPACE"} <span className="eyebrow-line" /> {workspace.scope === "National" ? "INDIA" : workspace.district?.toUpperCase() ?? "CHHATTISGARH"}</div>
              <h1>{sectionTitle}<span className="greeting-comma">.</span></h1>
              <p>{sectionSubtitle}</p>
            </div>
            <div className="welcome-actions">
              {(activeNav === "Overview" || activeNav === "Proposals") && <button className="button button-secondary" onClick={exportReport}><Download size={15} /> Export report</button>}
              {(activeNav === "Overview" || activeNav === "Proposals") && (canManageProjects
                ? <button className="button button-primary" onClick={() => setShowCreate(true)}><Plus size={16} /> New proposal</button>
                : !user && <Link className="button button-primary welcome-signin-cta" href="/login"><ArrowRight aria-hidden="true" size={16} /> Sign in to create</Link>)}
            </div>
          </section>
          {pendingApprovals !== null && pendingApprovals > 0 && activeNav !== "Account verification" && (
            <button
              aria-live="polite"
              className="pending-approval-banner"
              onClick={() => setActiveNav("Account verification")}
              type="button"
            >
              <ShieldCheck aria-hidden="true" className="pending-approval-icon" size={18} />
              <span>
                <strong>Account review</strong>
                <small>{pendingApprovals} registration{pendingApprovals === 1 ? "" : "s"} ready for your review</small>
              </span>
              <span className="pending-approval-action">Review <ArrowRight aria-hidden="true" size={14} /></span>
            </button>
          )}

          {activeNav === "Overview" && (
            <>
              {!user && (
                <section aria-label="Illustrative state overview metrics" className="stats-grid">
                  <StatCard label="ACTIVE PROPOSALS" value="248" unit="projects" change="+12.8%" icon={GanttChart} tone="green" index="01" />
                  <StatCard label="LAND UNDER ACQUISITION" value="18,426" unit="hectares" change="+8.4%" icon={MapPinned} tone="blue" index="02" />
                  <StatCard label="FAMILIES IDENTIFIED" value="12,804" unit="families" change="+5.2%" icon={Users} tone="gold" index="03" />
                  <StatCard label="ON-TIME MILESTONES" value="94.2" unit="%" change="+2.1%" icon={Clock3} tone="lavender" index="04" />
                </section>
              )}

              <section className="spatial-grid surface spatial-overview-card">
                <article ref={mapCardRef} className="map-card">
                  <div className="section-heading map-heading">
                    <div><div className="section-kicker"><span className="live-dot" /> SPATIAL OVERVIEW</div><h2>Land, in context<span>.</span></h2><p>Search locations, draw parcels and inspect saved boundaries.</p></div>
                    <button className="icon-button map-fullscreen-button" type="button" onClick={toggleMapFullscreen} title={mapFullscreen ? "Exit fullscreen" : "View map fullscreen"} aria-label={mapFullscreen ? "Exit fullscreen" : "View map fullscreen"}>
                      {mapFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    </button>
                  </div>
                  <GisMap className="dashboard-gis-map" />
                </article>

                <article className="activity-card">
                  <div className="section-heading activity-heading">
                    <div><div className="section-kicker">{user ? "PROJECT HISTORY" : "FIELD NOTES"} <span className="note-count">{user ? recentProjectActivity.length : "03"}</span></div><h2>Moving forward<span>.</span></h2><p>{user ? "Recent activity in your authorized workspace" : "The latest across your districts"}</p></div>
                    {!user && <button aria-label="More field notes" className="icon-button tiny-more"><MoreHorizontal size={18} /></button>}
                  </div>
                  <div className="activity-list">
                    {user
                      ? recentProjectActivity.length > 0
                        ? recentProjectActivity.map((event, index) => (
                          <div className="activity-item" key={event.id}>
                            <div className={`activity-marker activity-marker-${index === 0 ? "success" : "info"}`}>{index === 0 ? <Check size={12} /> : <GitBranch size={12} />}</div>
                            <div className="activity-body"><strong>{event.title}</strong><span>{event.detail}</span><time>{event.actorName} · {new Date(event.occurredAt).toLocaleString("en-IN")}</time></div>
                            {index < recentProjectActivity.length - 1 && <span className="activity-connector" />}
                          </div>
                        ))
                        : <p className="resource-state">Project activity will appear here as your team progresses through the workflow.</p>
                      : timeline.map((event, index) => (
                        <div className="activity-item" key={event.title}>
                          <div className={`activity-marker activity-marker-${event.type}`}>{event.type === "success" ? <Check size={12} /> : event.type === "warning" ? <Clock3 size={12} /> : <Users size={12} />}</div>
                          <div className="activity-body"><strong>{event.title}</strong><span>{event.detail}</span><time>{event.time}</time></div>
                          {index < timeline.length - 1 && <span className="activity-connector" />}
                        </div>
                      ))}
                  </div>
                  <button className="activity-link" onClick={() => setActiveNav(user ? "Project workflow" : "Proposals")}>View all activity <ArrowRight size={14} /></button>
                  <div className="activity-glow" />
                </article>
              </section>
            </>
          )}
          {activeNav === "Overview" && user && (
            projectsError
              ? <section aria-label="Live project overview" className="surface resource-state"><strong>Project metrics unavailable</strong><span>{projectsError}</span></section>
              : projectsLoading || !projectSummary
                ? <section aria-label="Live project overview" className="surface resource-state">Loading your project metrics…</section>
                : <section aria-label="Live project overview" className="stats-grid">
                  <StatCard label="PROJECTS" value={projectSummary.totalProjects.toLocaleString("en-IN")} unit="projects" change="Live" period="in this workspace" icon={GanttChart} tone="green" index="01" live />
                  <StatCard label="ESTIMATED PROJECT AREA" value={projectSummary.estimatedAreaHectares.toLocaleString("en-IN", { maximumFractionDigits: 1 })} unit="hectares" change="Live" period="proposal estimates" icon={MapPinned} tone="blue" index="02" live />
                  <StatCard label="IN PROGRESS" value={(projectSummary.totalProjects - (projectSummary.byStage.find((item) => item.stage === "Final Status")?.count ?? 0)).toLocaleString("en-IN")} unit="projects" change="Live" period="not at final stage" icon={Clock3} tone="gold" index="03" live />
                  <StatCard label="FINAL STATUS" value={(projectSummary.byStage.find((item) => item.stage === "Final Status")?.count ?? 0).toLocaleString("en-IN")} unit="projects" change="Live" period="completed workflow" icon={Check} tone="lavender" index="04" live />
                </section>
          )}

          {(activeNav === "Overview" || activeNav === "Proposals") && <section className="surface proposals-card">
            <div className="proposals-heading">
              <div className="section-heading">
                <div className="section-kicker">{user ? "LIVE PROJECT REGISTER" : activeNav === "Overview" ? "THE WORK, AT A GLANCE" : "SAMPLE REGISTER · 05 PROJECTS"}</div>
                <h2>{activeNav === "Overview" ? "Active proposals" : "Project register"}<span>.</span></h2>
                <p>{user ? "Projects and workflow stages saved in your authorized workspace." : activeNav === "Overview" ? "Keep every milestone moving in the right direction." : "Illustrative project records for the Chhattisgarh workspace."}</p>
              </div>
              {activeNav === "Overview" && <button className="view-all-button" onClick={() => setActiveNav("Proposals")}>View all proposals <ArrowRight size={14} /></button>}
            </div>
            {projectsError && user && <p className="resource-error" role="alert">{projectsError}</p>}
            {projectsLoading && user && <p className="resource-state">Loading live projects…</p>}
            <div className="table-toolbar">
              <label className="table-search"><Search size={15} /><input aria-label="Search proposals" onChange={(event) => setSearch(event.target.value)} placeholder="Find a project, district or ID..." ref={proposalSearchRef} value={search} /><kbd>⌘ K</kbd></label>
              <div className="toolbar-controls">
                <button className={`filter-button ${showFilters ? "filter-active" : ""}`} onClick={() => setShowFilters(!showFilters)}><SlidersHorizontal size={15} /> Filters{stageFilter !== "All stages" && <i />}</button>
                <button className="filter-button filter-short" onClick={exportReport}><Download size={15} /><span>Export</span></button>
                <button aria-label="More list options" className="icon-button list-more"><MoreHorizontal size={18} /></button>
              </div>
            </div>
            {showFilters && (
              <div className="filter-panel">
                <label htmlFor="stage-filter">Stage</label>
                <select id="stage-filter" onChange={(event) => setStageFilter(event.target.value)} value={stageFilter}>
                  <option>All stages</option>
                  {(user ? projectStages : proposals.map((proposal) => proposal.stage).filter((stage, index, stages) => stages.indexOf(stage) === index)).map((stage) => <option key={stage}>{stage}</option>)}
                </select>
                {stageFilter !== "All stages" && <button onClick={() => setStageFilter("All stages")}>Clear</button>}
              </div>
            )}
            {!projectsLoading && <ProposalTable items={filteredProposals} onShowWorkflow={setWorkflowProposal} />}
            {!projectsLoading && <div className="table-footer"><span>Showing <strong>{filteredProposals.length}</strong> of <strong>{workspaceProposals.length}</strong> {user ? "projects" : "sample proposals"}</span><div className="pagination"><button aria-label="Previous page" disabled><ChevronLeft size={15} /></button><span><strong>1</strong> / 1</span><button aria-label="Next page" disabled><ChevronRight size={15} /></button></div></div>}
          </section>}

          {isResourceModule(activeNav) && (
            <ResourceModule title={activeNav} sampleMode={!user && !authLoading} authLoading={authLoading} />
          )}

          {activeNav === "Project workflow" && <ProjectWorkflowPage items={workspaceProposals} onShowWorkflow={setWorkflowProposal} />}

          {activeNav === "Account verification" && user?.role === "ADMIN" && (
            <AccountVerificationModule onReviewComplete={() => void refreshPendingApprovals()} />
          )}

          {activeNav === "My profile" && (
            <PersonalProfile
              user={user}
              loading={authLoading}
              error={authRestoreError}
              onEdit={() => setProfileEditorOpen(true)}
              onRetry={() => setAuthRetry((attempt) => attempt + 1)}
            />
          )}

          {activeNav !== "Overview" && activeNav !== "Proposals" && activeNav !== "Project workflow" && activeNav !== "My profile" && activeNav !== "Account verification" && !isResourceModule(activeNav) && (
            <ModulePreview title={activeNav} onOverview={() => setActiveNav("Overview")} />
          )}

          <footer className="page-footer"><span>© 2025 Bhoomi Setu · Land, managed with care.</span><span><span className="footer-status" /> {user ? "Authorized workspace" : "Sample workspace"} <i /> {user ? "Live project records" : "Dashboard figures are illustrative"}</span></footer>
        </div>
      </main>

      <AssistantChat
        authLoading={authLoading}
        hidden={assistantHidden}
        onHide={() => setAssistantVisibility(true)}
        user={user}
      />

      {searchDialogOpen && (
        <div className="search-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) setSearchDialogOpen(false); }}>
          <section aria-label="Workspace search" aria-modal="true" className="search-dialog" role="dialog">
            <button aria-label="Close search" className="icon-button modal-close" onClick={() => setSearchDialogOpen(false)} type="button"><X size={17} /></button>
            <span className="modal-kicker">WORKSPACE SEARCH</span>
            <p>Find proposals by project, district, agency or reference.</p>
            <label className="global-search-field">
              <Search aria-hidden="true" size={17} />
              <input
                autoFocus
                aria-label="Search projects, districts or references"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Type a project, district or ID..."
                value={search}
              />
            </label>
            <div aria-label="Search results" className="global-search-results">
              {searchResults.length > 0 ? searchResults.map((proposal) => (
                <button
                  className="global-search-result"
                  key={proposal.id}
                  onClick={() => {
                    setSearch(proposal.title);
                    setActiveNav("Proposals");
                    setSearchFocusRequested(true);
                    setSearchDialogOpen(false);
                  }}
                  type="button"
                >
                  <span><strong>{proposal.title}</strong><small>{proposal.id} · {proposal.district}</small></span>
                  <ArrowUpRight aria-hidden="true" size={16} />
                </button>
              )) : <p className="global-search-empty">No proposals match that search.</p>}
            </div>
          </section>
        </div>
      )}
      {showCreate && user && <CreateProposalModal
        onClose={() => setShowCreate(false)}
        onCreate={handleCreateProject}
        defaultState={user.state ?? ""}
        defaultDistrict={user.district ?? ""}
        defaultAgency={user.agency ?? ""}
      />}
      {workflowProposal && <ProjectWorkflowDialog
        proposal={workflowProposal}
        onClose={() => setWorkflowProposal(null)}
        onAdvance={handleAdvanceProject}
        canAdvance={canManageProjects}
      />}
      {profileEditorOpen && user && (
        <ProfileEditor user={user} onClose={() => setProfileEditorOpen(false)} />
      )}
    </div>
  );
}

function CreateProposalModal({
  onClose,
  onCreate,
  defaultState,
  defaultDistrict,
  defaultAgency,
}: {
  onClose: () => void;
  onCreate: (input: CreateProjectInput) => Promise<void>;
  defaultState: string;
  defaultDistrict: string;
  defaultAgency: string;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submitProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setError("");
    try {
      await onCreate({
        reference: String(formData.get("reference")).trim(),
        title: String(formData.get("title")).trim(),
        state: String(formData.get("state")).trim(),
        district: String(formData.get("district")).trim(),
        agency: String(formData.get("agency")).trim(),
        projectType: String(formData.get("projectType")).trim(),
        estimatedAreaHectares: Number(formData.get("area")),
        description: String(formData.get("description")).trim(),
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create the project.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section aria-labelledby="create-title" aria-modal="true" className="create-modal" role="dialog">
        <button aria-label="Close dialog" className="icon-button modal-close" onClick={onClose} type="button"><X size={18} /></button>
        <span className="modal-symbol"><FilePlus2 size={21} /></span>
        <span className="modal-kicker">NEW ACQUISITION</span>
        <h2 id="create-title">Start a project.</h2>
        <p>Save a project proposal to your authorized workspace. Its stage history is recorded as it progresses.</p>
        <form onSubmit={submitProject}>
          <label className="modal-label">Project reference<input autoComplete="off" maxLength={40} name="reference" placeholder="e.g. LA-2026-001" required /></label>
          <label className="modal-label">Project name<input maxLength={160} name="title" placeholder="e.g. NH-130 widening, Phase 2" required /></label>
          <div className="modal-form-row">
            <label className="modal-label">State<input defaultValue={defaultState} maxLength={100} name="state" required /></label>
            <label className="modal-label">District<input defaultValue={defaultDistrict} maxLength={100} name="district" required /></label>
          </div>
          <div className="modal-form-row">
            <label className="modal-label">Implementing agency<input defaultValue={defaultAgency} maxLength={160} name="agency" required /></label>
            <label className="modal-label">Project type<input maxLength={80} name="projectType" placeholder="Highway, railway, irrigation…" required /></label>
          </div>
          <label className="modal-label">Estimated area <div className="input-with-unit"><input min="0.01" name="area" placeholder="0.00" required step="any" type="number" /><span>hectares</span></div></label>
          <label className="modal-label">Description <textarea maxLength={2000} name="description" rows={3} /></label>
          {error && <p className="resource-error" role="alert">{error}</p>}
          <div className="modal-note"><Sparkles size={14} /><span>Only authorized users can create projects in their assigned area.</span></div>
          <button className="button button-primary modal-submit" disabled={saving} type="submit">{saving ? "Saving…" : "Create project"} <ArrowRight size={15} /></button>
        </form>
      </section>
    </div>
  );
}
