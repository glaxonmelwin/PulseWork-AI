import WorkspaceAdmin from "./WorkspaceAdmin";
import {io} from "socket.io-client";
import {apiFetch,api} from "../api";
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  LayoutDashboard,
  ClipboardList,
  Users,
  CalendarDays,
  ChartNoAxesCombined,
  Settings,
  Bell,
  Search,
  Plus,
  Menu,
  X,
  ChevronDown,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  CircleAlert,
  Pencil,
  Trash2,
  ShieldCheck,
  LogOut,
  Filter,
  Download,
  TrendingUp,
  Zap,
  Target,
  UserRound,
  Check,
  CircleDot,
} from "lucide-react";

import "./Dashboard.css";
import GeminiAssistant from "../components/GeminiAssistant";

// Set VITE_API_URL in the frontend .env if your backend is hosted elsewhere.
const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000"
).replace(/\/$/, "");

async function readApiResponse(response, fallbackMessage) {
  const raw = await response.text();
  let data = {};

  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(
        "The server returned an invalid response. Check the backend terminal.",
      );
    }
  }

  if (!response.ok) {
    throw new Error(data.message || data.error || fallbackMessage);
  }

  return data;
}

function getArrayResponse(data, key) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  return [];
}

const navItems = [
  {name:"Projects",icon:ClipboardList},
  {name:"Profile",icon:UserRound},
  { name: "Overview", icon: LayoutDashboard },
  { name: "My Tasks", icon: ClipboardList },
  { name: "Team Members", icon: Users },
  { name: "Calendar", icon: CalendarDays },
  { name: "Analytics", icon: ChartNoAxesCombined },
];

const emptyForm = {
  title: "",
  description: "",
  assignedTo: "",
  priority: "Medium",
  status: "Pending",
  dueDate: "",
};

export default function EmployeeDashboard() {
  // --------------------------------------------------
  // USER AND TASK STATES
  // --------------------------------------------------

  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [isLoadingTasks, setIsLoadingTasks] = useState(true);

  const [activePage, setActivePage] = useState("Overview");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [showNotifications, setShowNotifications] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState("");

  const [form, setForm] = useState(emptyForm);
  const [selectedAttachment, setSelectedAttachment] = useState(null);
  const [isSavingTask, setIsSavingTask] = useState(false);

  const userEmail = sessionStorage.getItem("pulseworkUser") || "";
  const userRole = sessionStorage.getItem("pulseworkRole") || "employee";

  const currentUser = users.find(
    (user) => user.email?.toLowerCase() === userEmail.toLowerCase(),
  );

  const employeeName =
    currentUser?.name ||
    userEmail
      .split("@")[0]
      .replace(/[._-]/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase()) ||
    "Employee";

  const employees = users.filter((user) => user.role === "employee");

  // --------------------------------------------------
  // TOAST
  // --------------------------------------------------

  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  };

  // --------------------------------------------------
  // NORMALIZE MONGODB TASK DATA
  // --------------------------------------------------

  const normalizeTask = (task) => ({
    ...task,

    id: task._id,

    assignedToId: task.assignedTo?._id || task.assignedTo,

    assignedTo: task.assignedTo?.name || "",

    createdById: task.createdBy?._id || task.createdBy,

    dueDate: task.dueDate
      ? new Date(task.dueDate).toISOString().slice(0, 10)
      : "",

    attachment: task.attachment?.id
      ? {
          id: task.attachment.id,
          name: task.attachment.name,
          type: task.attachment.type,
          size: task.attachment.size,
        }
      : null,
  });

  // --------------------------------------------------
  // LOAD USERS AND TASKS FROM MONGODB
  // --------------------------------------------------

  useEffect(()=>{const socket=io(API_BASE_URL,{withCredentials:true});socket.on('changed',()=>{loadDashboardData();setToast('Workspace updated');});return ()=>socket.disconnect();},[]);
  const loadDashboardData = async () => {
    try {
      if (!userEmail) {
        throw new Error(
          "Your login session was not found. Please log in again.",
        );
      }

      const usersResponse = await apiFetch(`${API_BASE_URL}/api/users/all`);
      const usersResult = await readApiResponse(
        usersResponse,
        "Could not load users.",
      );
      const usersData = getArrayResponse(usersResult, "users");

      if (!usersData.length) {
        throw new Error("No users were returned by the server.");
      }

      setUsers(usersData);

      const loggedInUser = usersData.find(
        (user) => user.email?.toLowerCase() === userEmail.toLowerCase(),
      );

      if (!loggedInUser) {
        throw new Error(
          "Logged-in user was not found in MongoDB. Please check your login.",
        );
      }

      const query =
        loggedInUser.role === "manager"
          ? "role=manager"
          : `role=employee&userId=${loggedInUser._id}`;

      const tasksResponse = await apiFetch(`${API_BASE_URL}/api/tasks?${query}`);
      const tasksResult = await readApiResponse(
        tasksResponse,
        "Could not load tasks.",
      );
      const tasksData = getArrayResponse(tasksResult, "tasks");

      setTasks(tasksData.map(normalizeTask));
    } catch (error) {
      console.error("Dashboard loading error:", error);
      showToast(error.message || "Could not load dashboard data.");
    } finally {
      setIsLoadingTasks(false);
    }
  };

  useEffect(() => {
    const timerId = window.setTimeout(() => {
      loadDashboardData();
    }, 0);

    return () => window.clearTimeout(timerId);
  }, []);

  // --------------------------------------------------
  // TASK STATISTICS
  // --------------------------------------------------

  const stats = useMemo(() => {
    const completed = tasks.filter(
      (task) => task.status === "Completed",
    ).length;

    const pending = tasks.filter((task) => task.status === "Pending").length;

    const progress = tasks.filter(
      (task) => task.status === "In Progress",
    ).length;

    const overdue = tasks.filter(
      (task) =>
        task.status !== "Completed" &&
        task.dueDate &&
        new Date(task.dueDate + "T23:59:59") < new Date(),
    ).length;

    return {
      total: tasks.length,
      completed,
      pending,
      progress,
      overdue,
      rate: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
    };
  }, [tasks]);

  // --------------------------------------------------
  // TASK FILTERING
  // --------------------------------------------------

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      const matchesSearch =
        (task.title || "").toLowerCase().includes(search.toLowerCase()) ||
        (task.assignedTo || "").toLowerCase().includes(search.toLowerCase());

      const matchesFilter = filter === "All" || task.status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [tasks, search, filter]);

  // --------------------------------------------------
  // CREATE AND EDIT MODALS
  // --------------------------------------------------

  const openCreateModal = () => {
    setEditingTask(null);
    setForm({
      ...emptyForm,
      assignedTo: userRole === "employee" && currentUser ? currentUser._id : "",
    });
    setSelectedAttachment(null);
    setShowModal(true);
  };

  const openEditModal = (task) => {
    setEditingTask(task);

    setForm({
      title: task.title || "",
      description: task.description || "",
      assignedTo: task.assignedToId || "",
      priority: task.priority || "Medium",
      status: task.status || "Pending",
      dueDate: task.dueDate || "",
    });

    setSelectedAttachment(task.attachment || null);
    setShowModal(true);
  };

  // --------------------------------------------------
  // FILE ATTACHMENT VALIDATION
  // --------------------------------------------------

  const handleAttachmentChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const maxFileSize = 10 * 1024 * 1024;

    const allowedTypes = [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "text/plain",
      "text/csv",
    ];

    if (file.size > maxFileSize) {
      showToast("File is too large. Maximum size is 10 MB.");
      event.target.value = "";
      return;
    }

    if (!allowedTypes.includes(file.type)) {
      showToast("This file type is not supported.");
      event.target.value = "";
      return;
    }

    setSelectedAttachment(file);
  };

  // --------------------------------------------------
  // CREATE OR UPDATE TASK IN MONGODB
  // --------------------------------------------------

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!form.title.trim() || !form.assignedTo || !form.dueDate) {
      showToast("Please complete all required fields.");
      return;
    }

    if (!currentUser?._id) {
      showToast("Your user account could not be identified.");
      return;
    }

    if (isSavingTask) return;

    setIsSavingTask(true);

    try {
      let attachmentData = editingTask?.attachment || null;

      // Upload a newly selected file first
      if (typeof File !== "undefined" && selectedAttachment instanceof File) {
        const formData = new FormData();
        formData.append("file", selectedAttachment);

        const uploadResponse = await apiFetch(`${API_BASE_URL}/api/uploads`, {
          method: "POST",
          body: formData,
        });

        const uploadResult = await readApiResponse(
          uploadResponse,
          "File upload failed.",
        );
        const uploadedFile = uploadResult.file || uploadResult.upload;

        if (!uploadedFile?._id) {
          throw new Error(
            "The upload succeeded but the server did not return a file ID.",
          );
        }

        attachmentData = {
          id: uploadedFile._id,
          name:
            uploadedFile.originalName ||
            uploadedFile.filename ||
            selectedAttachment.name,
          type:
            uploadedFile.mimeType ||
            uploadedFile.contentType ||
            selectedAttachment.type,
          size: uploadedFile.size ?? selectedAttachment.size,
        };
      }

      // MongoDB/Mongoose Date fields should receive null, not an empty string.
      const taskData = {
        title: form.title.trim(),
        description: form.description.trim(),
        assignedTo: form.assignedTo,
        createdBy: editingTask?.createdById || currentUser._id,
        priority: form.priority,
        status: form.status,
        dueDate: form.dueDate || null,
        attachment: attachmentData,
      };

      const url = editingTask
        ? `${API_BASE_URL}/api/tasks/${editingTask.id}`
        : `${API_BASE_URL}/api/tasks`;

      const response = await apiFetch(url, {
        method: editingTask ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(taskData),
      });

      await readApiResponse(response, "Could not save task.");

      await loadDashboardData();

      showToast(
        editingTask
          ? "Task updated successfully!"
          : "New task created successfully!",
      );

      setShowModal(false);
      setEditingTask(null);
      setForm(emptyForm);
      setSelectedAttachment(null);
    } catch (error) {
      console.error("Task submission error:", error);
      showToast(error.message || "Could not save the task.");
    } finally {
      setIsSavingTask(false);
    }
  };

  // --------------------------------------------------
  // DELETE TASK FROM MONGODB
  // --------------------------------------------------

  const deleteTask = async (id) => {
    if (!window.confirm("Are you sure you want to delete this task?")) {
      return;
    }

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/tasks/${id}`, {
        method: "DELETE",
      });

      await readApiResponse(response, "Could not delete task.");

      await loadDashboardData();
      showToast("Task deleted successfully.");
    } catch (error) {
      console.error("Delete task error:", error);
      showToast(error.message || "Could not delete task.");
    }
  };

  // --------------------------------------------------
  // UPDATE TASK STATUS IN MONGODB
  // --------------------------------------------------

  const updateStatus = async (id, status) => {
    try {
      const response = await apiFetch(`${API_BASE_URL}/api/tasks/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });

      await readApiResponse(response, "Could not update status.");

      await loadDashboardData();
      showToast("Task status updated.");
    } catch (error) {
      console.error("Status update error:", error);
      showToast(error.message || "Could not update status.");
    }
  };

  // --------------------------------------------------
  // LOGOUT
  // --------------------------------------------------

  const logout = async () => {
    try { await api("users/logout","POST"); } catch(e) { alert(e.message); return; }
    sessionStorage.removeItem("pulseworkLoggedIn");
    sessionStorage.removeItem("pulseworkUser");
    sessionStorage.removeItem("pulseworkRole");
    window.location.href = "/login";
  };

  // --------------------------------------------------
  // DATE AND STYLE HELPERS
  // --------------------------------------------------

  const formatDate = (date) => {
    if (!date) return "No deadline";

    return new Date(date + "T00:00:00").toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  const statusStyle = (status) => {
    if (status === "Completed") return "status-completed";
    if (status === "In Progress") return "status-progress";
    return "status-pending";
  };

  const priorityStyle = (priority) => {
    if (priority === "High") return "priority-high";
    if (priority === "Medium") return "priority-medium";
    return "priority-low";
  };

  // --------------------------------------------------
  // CALENDAR STATES
  // Calendar events remain in localStorage for now.
  // --------------------------------------------------

  const [calendarMonth, setCalendarMonth] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );

  const [calendarSelectedDate, setCalendarSelectedDate] = useState(() =>
    new Date().toLocaleDateString("en-CA"),
  );

  const [calendarEvents, setCalendarEvents] = useState(() => {
    return JSON.parse(localStorage.getItem("pulseworkCalendarEvents:" + userEmail) || "[]");
  });

  const [showCalendarForm, setShowCalendarForm] = useState(false);
  const [editingCalendarEvent, setEditingCalendarEvent] = useState(null);

  const [calendarForm, setCalendarForm] = useState({
    title: "",
    description: "",
    color: "olive",
  });

  const getCalendarDateKey = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const changeCalendarMonth = (amount) => {
    setCalendarMonth(
      (previous) =>
        new Date(previous.getFullYear(), previous.getMonth() + amount, 1),
    );
  };

  const saveCalendarEvents = (updatedEvents) => {
    setCalendarEvents(updatedEvents);

    localStorage.setItem(
      "pulseworkCalendarEvents:" + userEmail,
      JSON.stringify(updatedEvents),
    );
  };

  const openCalendarForm = (event = null) => {
    setEditingCalendarEvent(event);

    setCalendarForm({
      title: event?.title || "",
      description: event?.description || "",
      color: event?.color || "olive",
    });

    setShowCalendarForm(true);
  };

  const handleCalendarEventSave = (event) => {
    event.preventDefault();

    if (!calendarForm.title.trim()) return;

    let updatedEvents;

    if (editingCalendarEvent) {
      updatedEvents = calendarEvents.map((item) =>
        item.id === editingCalendarEvent.id
          ? { ...item, ...calendarForm }
          : item,
      );
    } else {
      updatedEvents = [
        ...calendarEvents,
        {
          id: Date.now(),
          date: calendarSelectedDate,
          ...calendarForm,
        },
      ];
    }

    saveCalendarEvents(updatedEvents);
    setShowCalendarForm(false);
    setEditingCalendarEvent(null);
  };

  const deleteCalendarEvent = (eventId) => {
    const updatedEvents = calendarEvents.filter(
      (event) => event.id !== eventId,
    );

    saveCalendarEvents(updatedEvents);
  };

  const firstDayOfMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth(),
    1,
  ).getDay();

  const daysInMonth = new Date(
    calendarMonth.getFullYear(),
    calendarMonth.getMonth() + 1,
    0,
  ).getDate();

  const calendarDays = [
    ...Array(firstDayOfMonth).fill(null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];

  const selectedDateTasks = tasks.filter(
    (task) => task.dueDate === calendarSelectedDate,
  );

  const selectedDateEvents = calendarEvents.filter(
    (event) => event.date === calendarSelectedDate,
  );

  const isToday = (dateKey) => dateKey === getCalendarDateKey(new Date());

  // --------------------------------------------------
  // LOADING STATE
  // --------------------------------------------------

  if (isLoadingTasks) {
    return (
      <div className="dashboard-shell">
        <main className="dashboard-main">
          <div className="dashboard-content">
            <h2>Loading PulseWork AI...</h2>
            <p>Connecting to your workspace.</p>
          </div>
        </main>
      </div>
    );
  }

  // --------------------------------------------------
  // DASHBOARD UI
  // --------------------------------------------------

  return (
    <div className="dashboard-shell">
      {/* SIDEBAR */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? "sidebar-open" : ""}`}
      >
        <div className="sidebar-brand">
          <div>
            <h2>PulseWork AI</h2>
            <p>INTELLIGENCE IN MOTION</p>
          </div>

          <button
            className="mobile-close"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <div className="sidebar-workspace">
          <div className="workspace-avatar">P</div>

          <div>
            <h4>PulseWork Workspace</h4>
            <p>
              {currentUser?.role === "manager"
                ? "Manager Account"
                : "Employee Account"}
            </p>
          </div>

          <ChevronDown size={15} />
        </div>

        <p className="sidebar-label">WORKSPACE</p>

        <nav className="sidebar-navigation">
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                onClick={() => {
                  setActivePage(item.name);
                  setSidebarOpen(false);
                }}
                className={`sidebar-link ${
                  activePage === item.name ? "sidebar-link-active" : ""
                }`}
              >
                <Icon size={19} />
                <span>{item.name}</span>

                {item.name === "My Tasks" && (
                  <span className="sidebar-count">{tasks.length}</span>
                )}
              </button>
            );
          })}
        </nav>

        <p className="sidebar-label sidebar-tools-label">PREFERENCES</p>

        <button
          className="sidebar-link"
          onClick={() => setActivePage("Settings")}
        >
          <Settings size={19} />
          <span>Settings</span>
        </button>

        <div className="sidebar-bottom">
          <div className="sidebar-help">
            <div className="help-icon">
              <Zap size={18} />
            </div>

            <h4>Need assistance?</h4>
            <p>Manage your workspace with PulseWork AI.</p>

            <button onClick={() => showToast("Help center coming soon!")}>
              Explore Help <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="sidebar-profile">
            <div className="profile-avatar">
              {employeeName.charAt(0) || "M"}
            </div>

            <div className="profile-info">
              <h4>{employeeName}</h4>
              <p>
                {currentUser?.role === "manager"
                  ? "Manager Workspace"
                  : "Employee Workspace"}
              </p>
            </div>

            <button onClick={logout} title="Logout">
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* MAIN CONTENT */}
      <main className="dashboard-main">
        {/* TOPBAR */}
        <header className="dashboard-topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={22} />
            </button>

            <div>
              <p className="breadcrumb">Workspace / {activePage}</p>
              <h2>{activePage}</h2>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="topbar-search">
              <Search size={17} />

              <input
                placeholder="Search tasks or employees..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />

              <kbd>⌘ K</kbd>
            </div>

            <div className="notification-wrapper">
              <button
                className="notification-button"
                onClick={() => setShowNotifications(!showNotifications)}
              >
                <Bell size={19} />
                <span />
              </button>

              {showNotifications && (
                <div className="notification-panel">
                  <div className="flex justify-between items-center">
                    <h3>Notifications</h3>

                    <button onClick={() => setShowNotifications(false)}>
                      <X size={16} />
                    </button>
                  </div>

                  <div className="notification-item">
                    <CheckCircle2 size={18} />

                    <div>
                      <b>{stats.completed} tasks completed</b>
                      <p>Your workspace's completed work.</p>
                    </div>
                  </div>

                  <div className="notification-item">
                    <CircleAlert size={18} />

                    <div>
                      <b>{stats.overdue} overdue tasks</b>
                      <p>Review tasks past their deadlines.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="topbar-user">
              <div className="profile-avatar">
                {employeeName.charAt(0) || "M"}
              </div>

              <div>
                <h4>{employeeName}</h4>
                <p>{currentUser?.role || "Employee"}</p>
              </div>

              <ChevronDown size={15} />
            </div>
          </div>
        </header>

        {/* PAGE BODY */}
        <div className="dashboard-content">
          {/* WELCOME */}
          <section className="welcome-section">
            <div>
              <div className="welcome-tag">
                <Activity size={14} /> WORKSPACE OVERVIEW
              </div>

              <h1>
                Good morning, {employeeName.split(" ")[0]} <span>✦</span>
              </h1>

              <p>Here's what's happening with your workspace today.</p>
            </div>

            {currentUser?.role === "manager" && (
              <button className="create-task-button" onClick={openCreateModal}>
                <Plus size={19} /> Create New Task
              </button>
            )}
          </section>

          {/* STATS */}
          <section className="stats-grid">
            <div className="stat-card">
              <div className="stat-top">
                <span>Total Tasks</span>
                <div className="stat-icon olive">
                  <ClipboardList size={20} />
                </div>
              </div>

              <h2>{stats.total}</h2>

              <p>
                <TrendingUp size={14} /> All assigned tasks
              </p>

              <div className="stat-decoration"></div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Completed</span>
                <div className="stat-icon green">
                  <CheckCircle2 size={20} />
                </div>
              </div>

              <h2>{stats.completed}</h2>

              <p>
                <Check size={14} /> Successfully finished
              </p>

              <div className="stat-decoration"></div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>In Progress</span>
                <div className="stat-icon blue">
                  <Clock size={20} />
                </div>
              </div>

              <h2>{stats.progress}</h2>

              <p>
                <Activity size={14} /> Currently being worked on
              </p>

              <div className="stat-decoration"></div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Overdue Tasks</span>
                <div className="stat-icon red">
                  <CircleAlert size={20} />
                </div>
              </div>

              <h2>{stats.overdue}</h2>

              <p>
                <CircleDot size={14} /> Requires attention
              </p>

              <div className="stat-decoration"></div>
            </div>
          </section>

          {/* TASK MANAGEMENT */}
          {["Projects","Profile"].includes(activePage) ? <WorkspaceAdmin mode={activePage} manager={false}/> : activePage === "Overview" || activePage === "My Tasks" ? (
            <div className="dashboard-grid">
              <section className="dashboard-panel tasks-panel">
                <div className="panel-heading">
                  <div>
                    <h3>Task Management</h3>
                    <p>Monitor and manage your workspace assignments.</p>
                  </div>

                  {currentUser?.role === "manager" && (
                    <button
                      className="panel-create-button"
                      onClick={openCreateModal}
                    >
                      <Plus size={16} /> New Task
                    </button>
                  )}
                </div>

                <div className="task-toolbar">
                  <div className="task-filters">
                    {["All", "Pending", "In Progress", "Completed"].map(
                      (item) => (
                        <button
                          key={item}
                          onClick={() => setFilter(item)}
                          className={filter === item ? "filter-active" : ""}
                        >
                          {item}
                        </button>
                      ),
                    )}
                  </div>

                  <button
                    className="filter-icon-button"
                    onClick={() => {
                      setFilter("All");
                      setSearch("");
                    }}
                    title="Clear filters"
                  >
                    <Filter size={16} />
                  </button>
                </div>

                <div className="task-list">
                  {filteredTasks.length > 0 ? (
                    filteredTasks.map((task) => (
                      <article className="task-row" key={task.id}>
                        <div className="task-main">
                          <div className="task-title-line">
                            <h4>{task.title}</h4>

                            <span
                              className={`priority-badge ${priorityStyle(
                                task.priority,
                              )}`}
                            >
                              {task.priority}
                            </span>
                          </div>

                          <p>{task.description}</p>

                          {task.attachment?.id && (
                            <p className="task-attachment">
                              <Download size={14} />

                              <a
                                href={`${API_BASE_URL}/api/uploads/${task.attachment.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                {task.attachment.name}
                              </a>
                            </p>
                          )}

                          {task.attachment?.dataUrl && (
                            <p className="task-attachment">
                              <Download size={14} />

                              <a
                                href={task.attachment.dataUrl}
                                download={task.attachment.name}
                              >
                                {task.attachment.name}
                              </a>
                            </p>
                          )}

                          <div className="task-meta">
                            <span>
                              <UserRound size={14} /> {task.assignedTo}
                            </span>

                            <span>
                              <CalendarDays size={14} />{" "}
                              {formatDate(task.dueDate)}
                            </span>
                          </div>
                        </div>

                        <div className="task-row-actions">
                          <select
                            value={task.status}
                            onChange={(event) =>
                              updateStatus(task.id, event.target.value)
                            }
                            className={`task-status-select ${statusStyle(
                              task.status,
                            )}`}
                          >
                            <option>Pending</option>
                            <option>In Progress</option>
                            <option>Completed</option>
                          </select>

                          {currentUser?.role === "manager" && (
                            <>
                              <button
                                onClick={() => openEditModal(task)}
                                title="Edit"
                              >
                                <Pencil size={16} />
                              </button>

                              <button
                                onClick={() => deleteTask(task.id)}
                                title="Delete"
                              >
                                <Trash2 size={16} />
                              </button>
                            </>
                          )}
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="empty-tasks">
                      <ClipboardList size={38} />
                      <h4>No tasks found</h4>
                      <p>Try another filter or check back later.</p>
                    </div>
                  )}
                </div>

                <div className="task-list-footer">
                  Showing {filteredTasks.length} of {tasks.length} tasks
                </div>
              </section>

              {/* RIGHT COLUMN */}
              <div className="dashboard-right-column">
                <section className="dashboard-panel productivity-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Productivity</h3>
                      <p>Task completion overview</p>
                    </div>

                    <ChartNoAxesCombined size={20} />
                  </div>

                  <div className="productivity-circle">
                    <div className="circle-inner">
                      <h2>{stats.rate}%</h2>
                      <p>Completed</p>
                    </div>
                  </div>

                  <div className="productivity-legend">
                    <div>
                      <span className="legend-dot completed-dot"></span>{" "}
                      Completed <b>{stats.completed}</b>
                    </div>

                    <div>
                      <span className="legend-dot progress-dot"></span> In
                      Progress <b>{stats.progress}</b>
                    </div>

                    <div>
                      <span className="legend-dot pending-dot"></span> Pending{" "}
                      <b>{stats.pending}</b>
                    </div>
                  </div>
                </section>

                <section className="dashboard-panel team-panel">
                  <div className="panel-heading">
                    <div>
                      <h3>Team Members</h3>
                      <p>Assignment overview</p>
                    </div>

                    <button onClick={() => setActivePage("Team Members")}>
                      View all <ArrowUpRight size={15} />
                    </button>
                  </div>

                  {employees.slice(0, 4).map((employee, index) => {
                    const assigned = tasks.filter(
                      (task) => task.assignedToId === employee._id,
                    );

                    const finished = assigned.filter(
                      (task) => task.status === "Completed",
                    ).length;

                    return (
                      <div className="team-member" key={employee._id}>
                        <div
                          className={`team-avatar avatar-${(index % 6) + 1}`}
                        >
                          {employee.name
                            .split(" ")
                            .map((name) => name[0])
                            .join("")}
                        </div>

                        <div className="team-member-info">
                          <h4>{employee.name}</h4>
                          <p>{assigned.length} assigned tasks</p>
                        </div>

                        <span>
                          {assigned.length
                            ? Math.round((finished / assigned.length) * 100)
                            : 0}
                          %
                        </span>
                      </div>
                    );
                  })}
                </section>
              </div>
            </div>
          ) : activePage === "Team Members" ? (
            <section className="dashboard-panel alternate-panel">
              <div className="panel-heading">
                <div>
                  <h3>Team Directory</h3>
                  <p>Employees in your workspace</p>
                </div>
              </div>

              <div className="employee-grid">
                {employees.map((employee, index) => {
                  const assigned = tasks.filter(
                    (task) => task.assignedToId === employee._id,
                  );

                  return (
                    <div className="employee-card" key={employee._id}>
                      <div className={`team-avatar avatar-${(index % 6) + 1}`}>
                        {employee.name
                          .split(" ")
                          .map((name) => name[0])
                          .join("")}
                      </div>

                      <h3>{employee.name}</h3>
                      <p>Team Member</p>
                      <div>{assigned.length} assigned tasks</div>

                      <button
                        onClick={() => {
                          setSearch(employee.name);
                          setActivePage("My Tasks");
                        }}
                      >
                        View Tasks <ArrowUpRight size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : activePage === "Calendar" ? (
            <section className="dashboard-panel attractive-calendar">
              <div className="calendar-main-heading">
                <div>
                  <h3>My Calendar</h3>
                  <p>Plan your schedule and manage important events</p>
                </div>

                <button
                  className="calendar-add-button"
                  onClick={() => openCalendarForm()}
                >
                  + Add Event
                </button>
              </div>

              <div className="calendar-layout">
                <div className="calendar-month-card">
                  <div className="calendar-month-header">
                    <button onClick={() => changeCalendarMonth(-1)}>‹</button>

                    <h2>
                      {calendarMonth.toLocaleDateString("en-US", {
                        month: "long",
                        year: "numeric",
                      })}
                    </h2>

                    <button onClick={() => changeCalendarMonth(1)}>›</button>
                  </div>

                  <div className="calendar-weekdays">
                    {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                      (day) => (
                        <div key={day}>{day}</div>
                      ),
                    )}
                  </div>

                  <div className="calendar-grid">
                    {calendarDays.map((day, index) => {
                      if (!day) {
                        return (
                          <div
                            className="calendar-empty-day"
                            key={`empty-${index}`}
                          />
                        );
                      }

                      const currentDate = new Date(
                        calendarMonth.getFullYear(),
                        calendarMonth.getMonth(),
                        day,
                      );

                      const dateKey = getCalendarDateKey(currentDate);

                      const hasTask = tasks.some(
                        (task) => task.dueDate === dateKey,
                      );

                      const dayEvents = calendarEvents.filter(
                        (event) => event.date === dateKey,
                      );

                      const isSelected = calendarSelectedDate === dateKey;

                      return (
                        <button
                          key={dateKey}
                          className={`calendar-day
                            ${isToday(dateKey) ? "today" : ""}
                            ${isSelected ? "selected" : ""}
                          `}
                          onClick={() => setCalendarSelectedDate(dateKey)}
                        >
                          <span>{day}</span>

                          <div className="calendar-day-dots">
                            {hasTask && (
                              <span className="calendar-dot task-dot" />
                            )}

                            {dayEvents.slice(0, 3).map((event) => (
                              <span
                                key={event.id}
                                className={`calendar-dot ${event.color}-dot`}
                              />
                            ))}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="calendar-legend">
                    <span>
                      <i className="task-dot" /> Task deadline
                    </span>

                    <span>
                      <i className="olive-dot" /> Event
                    </span>

                    <span>
                      <i className="blue-dot" /> Important
                    </span>

                    <span>
                      <i className="pink-dot" /> Personal
                    </span>
                  </div>
                </div>

                <div className="calendar-details-card">
                  <div className="calendar-details-heading">
                    <div>
                      <span className="calendar-small-label">
                        SELECTED DATE
                      </span>

                      <h3>
                        {new Date(
                          calendarSelectedDate + "T00:00:00",
                        ).toLocaleDateString("en-US", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </h3>
                    </div>

                    <CalendarDays size={25} />
                  </div>

                  <button
                    className="calendar-detail-add"
                    onClick={() => openCalendarForm()}
                  >
                    + Create event for this date
                  </button>

                  <div className="calendar-events-list">
                    <h4>Events</h4>

                    {selectedDateEvents.length === 0 ? (
                      <p className="calendar-no-events">
                        No events scheduled for this date.
                      </p>
                    ) : (
                      selectedDateEvents.map((event) => (
                        <div className="calendar-event-item" key={event.id}>
                          <div className={`event-color-line ${event.color}`} />

                          <div className="calendar-event-content">
                            <h5>{event.title}</h5>

                            {event.description && <p>{event.description}</p>}

                            <span>Personal event</span>
                          </div>

                          <div className="calendar-event-actions">
                            <button
                              onClick={() => openCalendarForm(event)}
                              title="Edit event"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => deleteCalendarEvent(event.id)}
                              title="Delete event"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      ))
                    )}

                    <h4 className="calendar-task-heading">Task Deadlines</h4>

                    {selectedDateTasks.length === 0 ? (
                      <p className="calendar-no-events">
                        No task deadlines for this date.
                      </p>
                    ) : (
                      selectedDateTasks.map((task) => (
                        <div className="calendar-event-item" key={task.id}>
                          <div className="event-color-line task-line" />

                          <div className="calendar-event-content">
                            <h5>{task.title}</h5>
                            <p>Assigned to {task.assignedTo}</p>

                            <span
                              className={`priority-badge ${priorityStyle(
                                task.priority,
                              )}`}
                            >
                              {task.priority}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {showCalendarForm && (
                <div className="calendar-modal-overlay">
                  <form
                    className="calendar-event-modal"
                    onSubmit={handleCalendarEventSave}
                  >
                    <div className="calendar-modal-heading">
                      <div>
                        <h3>
                          {editingCalendarEvent ? "Edit Event" : "Create Event"}
                        </h3>

                        <p>
                          {editingCalendarEvent
                            ? "Update your event details"
                            : "Add something important to your calendar"}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowCalendarForm(false)}
                      >
                        ×
                      </button>
                    </div>

                    <label>Event Name</label>

                    <input
                      type="text"
                      placeholder="Enter event name"
                      value={calendarForm.title}
                      onChange={(event) =>
                        setCalendarForm({
                          ...calendarForm,
                          title: event.target.value,
                        })
                      }
                      required
                    />

                    <label>Description</label>

                    <textarea
                      placeholder="Add event details..."
                      value={calendarForm.description}
                      onChange={(event) =>
                        setCalendarForm({
                          ...calendarForm,
                          description: event.target.value,
                        })
                      }
                    />

                    <label>Event Category</label>

                    <select
                      value={calendarForm.color}
                      onChange={(event) =>
                        setCalendarForm({
                          ...calendarForm,
                          color: event.target.value,
                        })
                      }
                    >
                      <option value="olive">General</option>
                      <option value="blue">Important</option>
                      <option value="pink">Personal</option>
                    </select>

                    <div className="calendar-modal-actions">
                      <button
                        type="button"
                        className="calendar-cancel-button"
                        onClick={() => setShowCalendarForm(false)}
                      >
                        Cancel
                      </button>

                      <button type="submit" className="calendar-save-button">
                        {editingCalendarEvent ? "Update Event" : "Save Event"}
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </section>
          ) : activePage === "Analytics" ? (
            <section className="analytics-grid">
              <div className="dashboard-panel analytics-card">
                <ChartNoAxesCombined size={26} />
                <h3>{stats.rate}%</h3>
                <p>Overall completion rate</p>
              </div>

              <div className="dashboard-panel analytics-card">
                <Target size={26} />
                <h3>{stats.completed}</h3>
                <p>Completed tasks</p>
              </div>

              <div className="dashboard-panel analytics-card">
                <Clock size={26} />
                <h3>{stats.progress}</h3>
                <p>Active tasks</p>
              </div>

              <div className="dashboard-panel analytics-card">
                <CircleAlert size={26} />
                <h3>{stats.overdue}</h3>
                <p>Overdue tasks</p>
              </div>
            </section>
          ) : (
            <section className="dashboard-panel alternate-panel">
              <h3>Workspace Settings</h3>
              <p>Settings and preferences will be available here.</p>

              <button className="create-task-button mt-5" onClick={logout}>
                <LogOut size={17} /> Logout
              </button>
            </section>
          )}

          <footer className="dashboard-footer">
            <span>© 2026 PulseWork AI</span>

            <span>
              <ShieldCheck size={14} /> Secure Workspace
            </span>

            <span>Intelligence in Motion</span>
          </footer>
        </div>
      </main>

      {/* CREATE / EDIT TASK MODAL */}
      {showModal && (
        <div
          className="modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowModal(false);
            }
          }}
        >
          <div className="task-modal">
            <div className="modal-heading">
              <div>
                <span>TASK MANAGEMENT</span>

                <h2>{editingTask ? "Edit Task" : "Create New Task"}</h2>

                <p>Assign work and keep your team moving.</p>
              </div>

              <button type="button" onClick={() => setShowModal(false)}>
                <X size={21} />
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <label>
                Task Title <span>*</span>
              </label>

              <input
                value={form.title}
                onChange={(event) =>
                  setForm({
                    ...form,
                    title: event.target.value,
                  })
                }
                placeholder="Enter task title"
                required
              />

              <label>Description</label>

              <textarea
                value={form.description}
                onChange={(event) =>
                  setForm({
                    ...form,
                    description: event.target.value,
                  })
                }
                placeholder="Describe the task and expected outcome..."
                rows={4}
              />

              {/* ATTACHMENT */}
              <label>Attachment (optional)</label>

              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.txt,.csv"
                onChange={handleAttachmentChange}
              />

              <p className="attachment-help">
                Upload PDF, Word, Excel, image, TXT or CSV files (maximum 10
                MB).
              </p>

              {selectedAttachment && (
                <div className="selected-attachment">
                  <span>Selected: {selectedAttachment.name}</span>

                  <button
                    type="button"
                    onClick={() => setSelectedAttachment(null)}
                  >
                    Remove
                  </button>
                </div>
              )}

              <div className="modal-form-grid">
                <div>
                  <label>
                    Assign Employee <span>*</span>
                  </label>

                  <select
                    value={form.assignedTo}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        assignedTo: event.target.value,
                      })
                    }
                    required
                  >
                    <option value="">Select employee</option>

                    {employees.map((employee) => (
                      <option key={employee._id} value={employee._id}>
                        {employee.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label>Priority</label>

                  <select
                    value={form.priority}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        priority: event.target.value,
                      })
                    }
                  >
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>
                </div>

                <div>
                  <label>Status</label>

                  <select
                    value={form.status}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        status: event.target.value,
                      })
                    }
                  >
                    <option>Pending</option>
                    <option>In Progress</option>
                    <option>Completed</option>
                  </select>
                </div>

                <div>
                  <label>
                    Due Date <span>*</span>
                  </label>

                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        dueDate: event.target.value,
                      })
                    }
                    required
                  />
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={isSavingTask}
                >
                  Cancel
                </button>

                <button type="submit" disabled={isSavingTask}>
                  {isSavingTask ? (
                    "Saving..."
                  ) : (
                    <>
                      {editingTask ? <Check size={17} /> : <Plus size={17} />}

                      {editingTask ? "Save Changes" : "Create Task"}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GeminiAssistant />

      {/* TOAST */}
      {toast && (
        <div className="dashboard-toast">
          <CheckCircle2 size={19} />
          {toast}
        </div>
      )}
    </div>
  );
}
