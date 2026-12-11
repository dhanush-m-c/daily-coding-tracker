/**
 * Daily Coding Tracker — Application Logic
 *
 * Modular, dependency-free Vanilla JavaScript architecture:
 *  1. Constants & Category Definitions
 *  2. Calendar Date & Time Utilities (DST-safe & Local-timezone accurate)
 *  3. Pure Domain Logic (Validation, Duplicate Checks, Progress, Streak Engine)
 *  4. Safe LocalStorage Persistence & Corruption Recovery
 *  5. DOM Rendering, Accessible Modals, Toasts & Event Handling
 */
(function (root) {
  "use strict";

  /* ========================================================================
     1. Constants & Configuration
     ======================================================================== */
  const STORAGE_KEY = "dailyCodingTracker_state_v1";
  const BACKUP_KEY = "dailyCodingTracker_corrupted_backup_v1";
  const MAX_TITLE_LENGTH = 160;
  const ACTIVITY_DAYS_WINDOW = 28;

  const CATEGORIES = [
    { name: "Data Structures & Algorithms", className: "cat--dsa", color: "#818cf8" },
    { name: "Java Programming", className: "cat--java", color: "#fb923c" },
    { name: "Python Programming", className: "cat--python", color: "#38bdf8" },
    { name: "SQL Practice", className: "cat--sql", color: "#c084fc" },
    { name: "AI & Machine Learning", className: "cat--ai", color: "#f472b6" },
    { name: "Projects", className: "cat--projects", color: "#34d399" },
    { name: "Web Development", className: "cat--web", color: "#fbbf24" }
  ];

  const CATEGORY_MAP = new Map(CATEGORIES.map((cat) => [cat.name, cat]));

  const SAMPLE_TASKS = [
    { title: "Solve 2 Binary Search tree problems", category: "Data Structures & Algorithms" },
    { title: "Write SQL window function queries (RANK & LAG)", category: "SQL Practice" },
    { title: "Build responsive dashboard cards in CSS Grid", category: "Web Development" },
    { title: "Practice Python list comprehensions and generators", category: "Python Programming" }
  ];

  /* ========================================================================
     2. Date & Time Utilities
     ======================================================================== */
  function pad2(num) {
    return String(num).padStart(2, "0");
  }

  /**
   * Returns local calendar date in YYYY-MM-DD format (avoids UTC shift issues).
   */
  function getLocalDateKey(date = new Date()) {
    const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  /**
   * Validates a YYYY-MM-DD string as a real Gregorian calendar date.
   */
  function isValidDateKey(dateKey) {
    if (typeof dateKey !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return false;
    }
    const [year, month, day] = dateKey.split("-").map(Number);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const utcDate = new Date(Date.UTC(year, month - 1, day));
    return (
      utcDate.getUTCFullYear() === year &&
      utcDate.getUTCMonth() === month - 1 &&
      utcDate.getUTCDate() === day
    );
  }

  /**
   * Converts YYYY-MM-DD to an integer UTC day index for DST-safe calendar arithmetic.
   */
  function dateKeyToDayIndex(dateKey) {
    const [year, month, day] = dateKey.split("-").map(Number);
    return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
  }

  /**
   * Adds/subtracts integer calendar days from a YYYY-MM-DD key.
   */
  function addDaysToDateKey(dateKey, deltaDays) {
    const [year, month, day] = dateKey.split("-").map(Number);
    const utcDate = new Date(Date.UTC(year, month - 1, day + deltaDays));
    return `${utcDate.getUTCFullYear()}-${pad2(utcDate.getUTCMonth() + 1)}-${pad2(utcDate.getUTCDate())}`;
  }

  function formatShortDateKey(dateKey) {
    if (!isValidDateKey(dateKey)) return "Unknown date";
    const [year, month, day] = dateKey.split("-").map(Number);
    const localDate = new Date(year, month - 1, day);
    return localDate.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function formatFullDate(date = new Date()) {
    return date.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function formatLiveTime(date = new Date()) {
    return date.toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  }

  function getTimeGreeting(date = new Date()) {
    const hour = date.getHours();
    if (hour >= 5 && hour < 12) return "Good morning, Developer";
    if (hour >= 12 && hour < 17) return "Good afternoon, Developer";
    if (hour >= 17 && hour < 23) return "Good evening, Developer";
    return "Late-night coding, Developer";
  }

  /* ========================================================================
     3. Pure Domain Logic
     ======================================================================== */
  function generateId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
  }

  function normalizeTaskTitle(rawTitle) {
    if (typeof rawTitle !== "string") return "";
    return rawTitle.trim().replace(/\s+/g, " ");
  }

  function isValidCategory(category) {
    return CATEGORY_MAP.has(category);
  }

  /**
   * Prevents duplicate tasks with the same normalized title & category
   * when either an identical pending task exists OR an identical task
   * was already created on the current day.
   */
  function isDuplicateTask(tasks, title, category, todayKey, excludeId = null) {
    const normalizedLower = normalizeTaskTitle(title).toLowerCase();
    if (!normalizedLower) return false;

    return tasks.some((task) => {
      if (excludeId && task.id === excludeId) return false;
      if (task.category !== category) return false;
      if (normalizeTaskTitle(task.title).toLowerCase() !== normalizedLower) return false;
      return !task.completed || task.createdDate === todayKey;
    });
  }

  function calculateProgress(tasks) {
    const total = Array.isArray(tasks) ? tasks.length : 0;
    const completed = total === 0 ? 0 : tasks.filter((t) => Boolean(t.completed)).length;
    const pending = total - completed;
    const percentage = total === 0 ? 0 : Math.min(100, Math.max(0, Math.round((completed / total) * 100)));

    return { total, completed, pending, percentage };
  }

  function recordCompletionInHistory(activityHistory, dateKey, category) {
    const nextHistory = { ...activityHistory };
    const existing = nextHistory[dateKey] || { count: 0, categories: {} };
    const nextCategories = { ...(existing.categories || {}) };

    if (isValidCategory(category)) {
      nextCategories[category] = (Number(nextCategories[category]) || 0) + 1;
    }

    nextHistory[dateKey] = {
      count: (Number(existing.count) || 0) + 1,
      categories: nextCategories
    };
    return nextHistory;
  }

  function removeCompletionFromHistory(activityHistory, dateKey, category) {
    if (!dateKey || !activityHistory || !activityHistory[dateKey]) {
      return activityHistory;
    }

    const nextHistory = { ...activityHistory };
    const existing = nextHistory[dateKey];
    const nextCount = (Number(existing.count) || 0) - 1;

    if (nextCount <= 0) {
      delete nextHistory[dateKey];
      return nextHistory;
    }

    const nextCategories = { ...(existing.categories || {}) };
    if (isValidCategory(category) && nextCategories[category]) {
      const updatedCatCount = Number(nextCategories[category]) - 1;
      if (updatedCatCount <= 0) {
        delete nextCategories[category];
      } else {
        nextCategories[category] = updatedCatCount;
      }
    }

    nextHistory[dateKey] = {
      count: nextCount,
      categories: nextCategories
    };
    return nextHistory;
  }

  /**
   * Computes streak metrics from historical activity keyed by YYYY-MM-DD.
   * Multiple completions on the same day count as a single streak day.
   */
  function calculateStreakStats(activityHistory, todayKey) {
    const activeEntries = Object.entries(activityHistory || {})
      .filter(([dateKey, entry]) => {
        return (
          isValidDateKey(dateKey) &&
          dateKey <= todayKey &&
          entry &&
          Number(entry.count) > 0
        );
      })
      .sort(([a], [b]) => a.localeCompare(b));

    const totalActiveDays = activeEntries.length;
    const allTimeCompleted = activeEntries.reduce(
      (sum, [, entry]) => sum + Math.floor(Number(entry.count) || 0),
      0
    );

    if (activeEntries.length === 0) {
      return {
        currentStreak: 0,
        longestStreak: 0,
        totalActiveDays: 0,
        allTimeCompleted: 0,
        activeToday: false,
        streakState: "inactive"
      };
    }

    // Calculate longest consecutive run across all active dates
    let longestStreak = 0;
    let runningStreak = 0;
    let previousIndex = null;

    for (const [dateKey] of activeEntries) {
      const idx = dateKeyToDayIndex(dateKey);
      if (previousIndex !== null && idx === previousIndex + 1) {
        runningStreak += 1;
      } else {
        runningStreak = 1;
      }
      if (runningStreak > longestStreak) {
        longestStreak = runningStreak;
      }
      previousIndex = idx;
    }

    const activeDateSet = new Set(activeEntries.map(([dateKey]) => dateKey));
    const yesterdayKey = addDaysToDateKey(todayKey, -1);
    const activeToday = activeDateSet.has(todayKey);

    let currentStreak = 0;
    let streakState = "inactive";

    if (activeToday) {
      streakState = "active-today";
      let cursor = todayKey;
      while (activeDateSet.has(cursor)) {
        currentStreak += 1;
        cursor = addDaysToDateKey(cursor, -1);
      }
    } else if (activeDateSet.has(yesterdayKey)) {
      streakState = "pending-today";
      let cursor = yesterdayKey;
      while (activeDateSet.has(cursor)) {
        currentStreak += 1;
        cursor = addDaysToDateKey(cursor, -1);
      }
    }

    return {
      currentStreak,
      longestStreak,
      totalActiveDays,
      allTimeCompleted,
      activeToday,
      streakState
    };
  }

  /* ========================================================================
     4. Safe LocalStorage Persistence & Recovery
     ======================================================================== */
  function createDefaultState() {
    return {
      version: 1,
      tasks: [],
      activityHistory: {},
      theme: "dark",
      updatedAt: null
    };
  }

  function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  function sanitizeTask(rawTask, fallbackDateKey) {
    if (!isPlainObject(rawTask)) return null;

    const title = normalizeTaskTitle(rawTask.title).slice(0, MAX_TITLE_LENGTH);
    if (!title) return null;

    const category = isValidCategory(rawTask.category) ? rawTask.category : "Projects";
    const completed = Boolean(rawTask.completed);

    let createdDate = isValidDateKey(rawTask.createdDate) ? rawTask.createdDate : null;
    if (!createdDate && typeof rawTask.createdAt === "string") {
      const parsedCreated = new Date(rawTask.createdAt);
      if (!Number.isNaN(parsedCreated.getTime())) {
        createdDate = getLocalDateKey(parsedCreated);
      }
    }
    if (!createdDate) {
      createdDate = fallbackDateKey;
    }

    const createdAt =
      typeof rawTask.createdAt === "string" && !Number.isNaN(Date.parse(rawTask.createdAt))
        ? rawTask.createdAt
        : new Date().toISOString();

    let completedDate = null;
    let completedAt = null;
    if (completed) {
      completedDate = isValidDateKey(rawTask.completedDate) ? rawTask.completedDate : createdDate;
      completedAt =
        typeof rawTask.completedAt === "string" && !Number.isNaN(Date.parse(rawTask.completedAt))
          ? rawTask.completedAt
          : createdAt;
    }

    const id =
      typeof rawTask.id === "string" && rawTask.id.trim().length > 0
        ? rawTask.id.trim()
        : generateId();

    return {
      id,
      title,
      category,
      completed,
      createdAt,
      createdDate,
      completedAt,
      completedDate
    };
  }

  function sanitizeActivityHistory(rawHistory) {
    if (!isPlainObject(rawHistory)) {
      return { history: {}, hadIssues: rawHistory !== undefined };
    }

    const sanitized = {};
    let hadIssues = false;

    for (const [dateKey, entry] of Object.entries(rawHistory)) {
      if (!isValidDateKey(dateKey) || !isPlainObject(entry)) {
        hadIssues = true;
        continue;
      }

      const rawCount = Number(entry.count);
      if (!Number.isFinite(rawCount) || rawCount <= 0) {
        hadIssues = true;
        continue;
      }

      const cleanCategories = {};
      if (isPlainObject(entry.categories)) {
        for (const [catName, catCount] of Object.entries(entry.categories)) {
          const n = Math.floor(Number(catCount));
          if (isValidCategory(catName) && Number.isFinite(n) && n > 0) {
            cleanCategories[catName] = n;
          }
        }
      }

      sanitized[dateKey] = {
        count: Math.floor(rawCount),
        categories: cleanCategories
      };
    }

    return { history: sanitized, hadIssues };
  }

  function backupCorruptedPayload(storage, rawPayload, reason) {
    if (!storage || typeof storage.setItem !== "function") return;
    try {
      const backupEnvelope = JSON.stringify({
        backedUpAt: new Date().toISOString(),
        reason,
        rawPayload
      });
      storage.setItem(BACKUP_KEY, backupEnvelope);
    } catch (_) {
      // Ignore secondary storage errors (e.g., quota exceeded)
    }
  }

  function loadStateFromStorage(storage, todayKey) {
    if (!storage || typeof storage.getItem !== "function") {
      return { state: createDefaultState(), recoveryInfo: null };
    }

    let raw = null;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch (error) {
      return {
        state: createDefaultState(),
        recoveryInfo: {
          type: "storage-access",
          message: "Browser storage could not be accessed. Changes will remain in memory for this session.",
          rawPayload: null
        }
      };
    }

    if (raw === null || raw === "") {
      return { state: createDefaultState(), recoveryInfo: null };
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      backupCorruptedPayload(storage, raw, "invalid-json");
      return {
        state: createDefaultState(),
        recoveryInfo: {
          type: "corrupt-json",
          message:
            "Saved LocalStorage data was corrupted and could not be parsed. A raw backup was saved safely before starting cleanly.",
          rawPayload: raw
        }
      };
    }

    if (!isPlainObject(parsed)) {
      backupCorruptedPayload(storage, raw, "invalid-root-structure");
      return {
        state: createDefaultState(),
        recoveryInfo: {
          type: "invalid-structure",
          message:
            "Saved LocalStorage format was invalid. Your existing raw data was backed up before starting safely.",
          rawPayload: raw
        }
      };
    }

    let hadCorruption = false;
    const seenIds = new Set();
    const cleanTasks = [];

    if (Array.isArray(parsed.tasks)) {
      for (const item of parsed.tasks) {
        const sanitized = sanitizeTask(item, todayKey);
        if (!sanitized) {
          hadCorruption = true;
          continue;
        }
        if (seenIds.has(sanitized.id)) {
          sanitized.id = generateId();
        }
        seenIds.add(sanitized.id);
        cleanTasks.push(sanitized);
      }
    } else if (parsed.tasks !== undefined) {
      hadCorruption = true;
    }

    const historyResult = sanitizeActivityHistory(parsed.activityHistory);
    let cleanHistory = historyResult.history;
    if (historyResult.hadIssues) {
      hadCorruption = true;
    }

    // If activityHistory was missing/corrupted while completed tasks exist, reconstruct history safely
    if (!isPlainObject(parsed.activityHistory) && cleanTasks.some((t) => t.completed)) {
      for (const task of cleanTasks) {
        if (task.completed) {
          cleanHistory = recordCompletionInHistory(
            cleanHistory,
            task.completedDate || task.createdDate,
            task.category
          );
        }
      }
    }

    const theme = parsed.theme === "light" ? "light" : "dark";
    const recoveredState = {
      version: 1,
      tasks: cleanTasks,
      activityHistory: cleanHistory,
      theme,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : null
    };

    if (hadCorruption) {
      backupCorruptedPayload(storage, raw, "partial-corruption");
      return {
        state: recoveredState,
        recoveryInfo: {
          type: "partial-recovery",
          message:
            "Some malformed fields in LocalStorage were repaired while preserving your valid tasks and streak history. A raw backup was saved.",
          rawPayload: raw
        }
      };
    }

    return { state: recoveredState, recoveryInfo: null };
  }

  function saveStateToStorage(storage, state) {
    if (!storage || typeof storage.setItem !== "function") {
      return { ok: false, error: "LocalStorage is unavailable." };
    }

    try {
      const payload = {
        version: 1,
        tasks: state.tasks,
        activityHistory: state.activityHistory,
        theme: state.theme,
        updatedAt: new Date().toISOString()
      };
      storage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error && error.message ? error.message : "Failed to persist data to LocalStorage."
      };
    }
  }

  /* ========================================================================
     5. Browser Application Controller
     ======================================================================== */
  function createSvgIcon(pathsMarkup, viewBox = "0 0 24 24") {
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", viewBox);
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = pathsMarkup;
    return svg;
  }

  function initApp() {
    if (typeof document === "undefined") return;

    const todayKey = getLocalDateKey(new Date());
    const storage = (() => {
      try {
        return window.localStorage;
      } catch (_) {
        return null;
      }
    })();

    const loaded = loadStateFromStorage(storage, todayKey);

    const appState = {
      ...loaded.state,
      activeDateKey: todayKey,
      statusFilter: "all",
      categoryFilter: "all",
      searchQuery: "",
      selectedHistoryDate: todayKey,
      editingTaskId: null,
      confirmAction: null,
      recoveryInfo: loaded.recoveryInfo
    };

    // DOM References
    const dom = {
      rootEl: document.documentElement,
      currentDate: document.getElementById("current-date"),
      liveClock: document.getElementById("live-clock"),
      themeToggle: document.getElementById("theme-toggle"),
      themeToggleLabel: document.getElementById("theme-toggle-label"),

      recoveryBanner: document.getElementById("recovery-banner"),
      recoveryMessage: document.getElementById("recovery-banner-message"),
      downloadBackupBtn: document.getElementById("download-backup-btn"),
      dismissRecoveryBtn: document.getElementById("dismiss-recovery-btn"),

      welcomeHeading: document.getElementById("welcome-heading"),
      welcomeSubtitle: document.getElementById("welcome-subtitle"),
      progressCaption: document.getElementById("progress-caption"),
      completionBadge: document.getElementById("completion-badge"),
      completionPercentage: document.getElementById("completion-percentage"),
      progressTrack: document.getElementById("daily-progress-bar-track"),
      progressFill: document.getElementById("daily-progress-fill"),

      statTotal: document.getElementById("stat-total"),
      statCompleted: document.getElementById("stat-completed"),
      statPending: document.getElementById("stat-pending"),
      statStreak: document.getElementById("stat-streak"),
      statStreakMeta: document.getElementById("stat-streak-meta"),

      taskForm: document.getElementById("task-form"),
      taskInput: document.getElementById("task-input"),
      categorySelect: document.getElementById("category-select"),
      taskFormError: document.getElementById("task-form-error"),

      filterTabs: Array.from(document.querySelectorAll(".filter-tab")),
      filterCountAll: document.getElementById("filter-count-all"),
      filterCountPending: document.getElementById("filter-count-pending"),
      filterCountCompleted: document.getElementById("filter-count-completed"),
      searchInput: document.getElementById("search-input"),
      clearSearchBtn: document.getElementById("clear-search-btn"),
      categoryFilter: document.getElementById("category-filter"),

      clearCompletedBtn: document.getElementById("clear-completed-btn"),
      resetTasksBtn: document.getElementById("reset-tasks-btn"),

      taskList: document.getElementById("task-list"),
      emptyState: document.getElementById("empty-state"),
      emptyStateTitle: document.getElementById("empty-state-title"),
      emptyStateSubtitle: document.getElementById("empty-state-subtitle"),
      loadSampleBtn: document.getElementById("load-sample-btn"),
      resetFiltersBtn: document.getElementById("reset-filters-btn"),

      streakStatusPill: document.getElementById("streak-status-pill"),
      streakFlameBadge: document.getElementById("streak-flame-badge"),
      streakCurrentNumber: document.getElementById("streak-current-number"),
      streakCurrentUnit: document.getElementById("streak-current-unit"),
      streakHelperText: document.getElementById("streak-helper-text"),
      longestStreakValue: document.getElementById("longest-streak-value"),
      activeDaysValue: document.getElementById("active-days-value"),
      allTimeCompletedValue: document.getElementById("all-time-completed-value"),

      activityGrid: document.getElementById("activity-grid"),
      activityDetailDate: document.getElementById("activity-detail-date"),
      activityDetailSummary: document.getElementById("activity-detail-summary"),
      categoryBreakdownList: document.getElementById("category-breakdown-list"),

      editModalBackdrop: document.getElementById("edit-modal-backdrop"),
      editModalClose: document.getElementById("edit-modal-close"),
      editTaskForm: document.getElementById("edit-task-form"),
      editTaskInput: document.getElementById("edit-task-input"),
      editCategorySelect: document.getElementById("edit-category-select"),
      editFormError: document.getElementById("edit-form-error"),
      editCancelBtn: document.getElementById("edit-cancel-btn"),

      confirmModalBackdrop: document.getElementById("confirm-modal-backdrop"),
      confirmModalTitle: document.getElementById("confirm-modal-title"),
      confirmModalMessage: document.getElementById("confirm-modal-message"),
      confirmModalClose: document.getElementById("confirm-modal-close"),
      confirmCancelBtn: document.getElementById("confirm-cancel-btn"),
      confirmAcceptBtn: document.getElementById("confirm-accept-btn"),

      toastContainer: document.getElementById("toast-container")
    };

    /* --------------------------------------------------------------------
       Persistence Helper
       -------------------------------------------------------------------- */
    function persistState() {
      const result = saveStateToStorage(storage, appState);
      if (!result.ok) {
        showToast(`Could not save changes: ${result.error}`, "error");
      }
      return result.ok;
    }

    function commitAndNotify(message, type = "success", toastOptions = {}) {
      renderAll();
      if (persistState() && message) {
        showToast(message, type, toastOptions);
      }
    }

    /* --------------------------------------------------------------------
       Toast Notification System
       -------------------------------------------------------------------- */
    function showToast(message, type = "info", options = {}) {
      if (!dom.toastContainer) return;

      const { duration = 3800, actionLabel = null, onAction = null } = options;

      // Limit visible stack to avoid clutter
      while (dom.toastContainer.children.length >= 4) {
        dom.toastContainer.firstElementChild.remove();
      }

      const toast = document.createElement("div");
      toast.className = `toast toast--${type}`;
      toast.setAttribute("role", type === "error" ? "alert" : "status");

      const left = document.createElement("div");
      left.className = "toast__left";

      const iconWrap = document.createElement("span");
      iconWrap.className = "toast__icon";
      const iconPaths = {
        success: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>',
        error: '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>',
        warning: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"></path><path d="M12 9v4"></path><path d="M12 17h.01"></path>',
        info: '<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>'
      };
      iconWrap.appendChild(createSvgIcon(iconPaths[type] || iconPaths.info));

      const msgEl = document.createElement("span");
      msgEl.className = "toast__message";
      msgEl.textContent = message;

      left.append(iconWrap, msgEl);

      const actions = document.createElement("div");
      actions.className = "toast__actions";

      let dismissed = false;
      let timerId = null;

      function dismiss() {
        if (dismissed) return;
        dismissed = true;
        if (timerId) clearTimeout(timerId);
        toast.remove();
      }

      if (actionLabel && typeof onAction === "function") {
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "toast__undo";
        undoBtn.textContent = actionLabel;
        undoBtn.addEventListener("click", () => {
          onAction();
          dismiss();
        });
        actions.appendChild(undoBtn);
      }

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "toast__close";
      closeBtn.setAttribute("aria-label", "Dismiss notification");
      closeBtn.appendChild(createSvgIcon('<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>'));
      closeBtn.addEventListener("click", dismiss);
      actions.appendChild(closeBtn);

      toast.append(left, actions);
      dom.toastContainer.appendChild(toast);

      if (duration > 0) {
        timerId = setTimeout(dismiss, duration);
        toast.addEventListener("mouseenter", () => {
          if (timerId) clearTimeout(timerId);
        });
        toast.addEventListener("mouseleave", () => {
          if (!dismissed) timerId = setTimeout(dismiss, 1800);
        });
      }
    }

    /* --------------------------------------------------------------------
       Theme Management
       -------------------------------------------------------------------- */
    function applyTheme(theme) {
      const normalized = theme === "light" ? "light" : "dark";
      appState.theme = normalized;
      dom.rootEl.dataset.theme = normalized;

      const isLight = normalized === "light";
      dom.themeToggle.setAttribute("aria-pressed", String(isLight));
      dom.themeToggle.setAttribute(
        "aria-label",
        isLight ? "Switch to dark mode" : "Switch to light mode"
      );
      dom.themeToggleLabel.textContent = isLight ? "Dark" : "Light";
    }

    function toggleTheme() {
      applyTheme(appState.theme === "dark" ? "light" : "dark");
      persistState();
    }

    /* --------------------------------------------------------------------
       Clock & Midnight Date Rollover
       -------------------------------------------------------------------- */
    function updateClockAndDate() {
      const now = new Date();
      const latestDateKey = getLocalDateKey(now);

      dom.currentDate.textContent = formatFullDate(now);
      dom.liveClock.textContent = formatLiveTime(now);
      dom.welcomeHeading.textContent = getTimeGreeting(now);

      if (latestDateKey !== appState.activeDateKey) {
        const previousToday = appState.activeDateKey;
        appState.activeDateKey = latestDateKey;
        if (appState.selectedHistoryDate === previousToday) {
          appState.selectedHistoryDate = latestDateKey;
        }
        renderAll();
        showToast("New day detected — dashboard date and streak status updated.", "info");
      }
    }

    /* --------------------------------------------------------------------
       Validation Helpers
       -------------------------------------------------------------------- */
    function setInlineError(inputEl, errorEl, message) {
      if (!message) {
        inputEl.classList.remove("is-invalid");
        errorEl.textContent = "";
        errorEl.classList.add("hidden");
        return;
      }
      inputEl.classList.add("is-invalid");
      errorEl.textContent = message;
      errorEl.classList.remove("hidden");
    }

    /* --------------------------------------------------------------------
       Task Operations
       -------------------------------------------------------------------- */
    function handleAddTask(rawTitle, category) {
      const title = normalizeTaskTitle(rawTitle);

      if (!title) {
        setInlineError(dom.taskInput, dom.taskFormError, "Please enter a coding task description.");
        showToast("Task description cannot be empty.", "error");
        dom.taskInput.focus();
        return false;
      }

      if (title.length > MAX_TITLE_LENGTH) {
        setInlineError(
          dom.taskInput,
          dom.taskFormError,
          `Task must be ${MAX_TITLE_LENGTH} characters or fewer.`
        );
        showToast(`Task exceeds ${MAX_TITLE_LENGTH} characters.`, "error");
        dom.taskInput.focus();
        return false;
      }

      const safeCategory = isValidCategory(category) ? category : CATEGORIES[0].name;

      if (isDuplicateTask(appState.tasks, title, safeCategory, appState.activeDateKey)) {
        const msg = `Duplicate task: "${title}" already exists in ${safeCategory}.`;
        setInlineError(dom.taskInput, dom.taskFormError, msg);
        showToast(`This task already exists in ${safeCategory}.`, "error");
        dom.taskInput.focus();
        return false;
      }

      const now = new Date();
      const newTask = {
        id: generateId(),
        title,
        category: safeCategory,
        completed: false,
        createdAt: now.toISOString(),
        createdDate: getLocalDateKey(now),
        completedAt: null,
        completedDate: null
      };

      appState.tasks.unshift(newTask);
      setInlineError(dom.taskInput, dom.taskFormError, "");
      dom.taskInput.value = "";

      // Ensure user sees newly created task if currently viewing Completed-only filter
      if (appState.statusFilter === "completed") {
        appState.statusFilter = "all";
      }
      if (appState.categoryFilter !== "all" && appState.categoryFilter !== safeCategory) {
        appState.categoryFilter = "all";
      }

      commitAndNotify(`Added "${title}" to ${safeCategory}.`, "success");
      return true;
    }

    function toggleTaskCompletion(taskId) {
      const task = appState.tasks.find((t) => t.id === taskId);
      if (!task) return;

      const beforeStats = calculateStreakStats(appState.activityHistory, appState.activeDateKey);

      if (!task.completed) {
        const now = new Date();
        const completedKey = getLocalDateKey(now);
        task.completed = true;
        task.completedAt = now.toISOString();
        task.completedDate = completedKey;
        appState.activityHistory = recordCompletionInHistory(
          appState.activityHistory,
          completedKey,
          task.category
        );

        const afterStats = calculateStreakStats(appState.activityHistory, appState.activeDateKey);
        if (!beforeStats.activeToday && afterStats.activeToday) {
          const unit = afterStats.currentStreak === 1 ? "day" : "days";
          commitAndNotify(`Task completed! Current streak: ${afterStats.currentStreak} ${unit}.`, "success");
        } else {
          commitAndNotify(`Completed "${task.title}".`, "success");
        }
      } else {
        const previousDate = task.completedDate || appState.activeDateKey;
        task.completed = false;
        task.completedAt = null;
        task.completedDate = null;
        appState.activityHistory = removeCompletionFromHistory(
          appState.activityHistory,
          previousDate,
          task.category
        );

        commitAndNotify(`Moved "${task.title}" back to pending.`, "info");
      }
    }

    function deleteTask(taskId) {
      const index = appState.tasks.findIndex((t) => t.id === taskId);
      if (index === -1) return;

      const [removed] = appState.tasks.splice(index, 1);
      commitAndNotify(`Deleted "${removed.title}".`, "info", {
        duration: 5000,
        actionLabel: "Undo",
        onAction: () => {
          const insertIndex = Math.min(index, appState.tasks.length);
          appState.tasks.splice(insertIndex, 0, removed);
          commitAndNotify(`Restored "${removed.title}".`, "success");
        }
      });
    }

    function openEditModal(taskId) {
      const task = appState.tasks.find((t) => t.id === taskId);
      if (!task) return;

      appState.editingTaskId = taskId;
      dom.editTaskInput.value = task.title;
      dom.editCategorySelect.value = task.category;
      setInlineError(dom.editTaskInput, dom.editFormError, "");

      dom.editModalBackdrop.classList.remove("hidden");
      dom.editTaskInput.focus();
      dom.editTaskInput.select();
    }

    function closeEditModal() {
      appState.editingTaskId = null;
      setInlineError(dom.editTaskInput, dom.editFormError, "");
      dom.editModalBackdrop.classList.add("hidden");
    }

    function handleSaveEdit() {
      if (!appState.editingTaskId) return;
      const task = appState.tasks.find((t) => t.id === appState.editingTaskId);
      if (!task) {
        closeEditModal();
        return;
      }

      const newTitle = normalizeTaskTitle(dom.editTaskInput.value);
      const newCategory = dom.editCategorySelect.value;

      if (!newTitle) {
        setInlineError(dom.editTaskInput, dom.editFormError, "Task description cannot be empty.");
        showToast("Task description cannot be empty.", "error");
        dom.editTaskInput.focus();
        return;
      }

      if (newTitle.length > MAX_TITLE_LENGTH) {
        setInlineError(
          dom.editTaskInput,
          dom.editFormError,
          `Task must be ${MAX_TITLE_LENGTH} characters or fewer.`
        );
        showToast(`Task exceeds ${MAX_TITLE_LENGTH} characters.`, "error");
        dom.editTaskInput.focus();
        return;
      }

      const safeCategory = isValidCategory(newCategory) ? newCategory : task.category;

      if (isDuplicateTask(appState.tasks, newTitle, safeCategory, appState.activeDateKey, task.id)) {
        const msg = `Another task named "${newTitle}" already exists in ${safeCategory}.`;
        setInlineError(dom.editTaskInput, dom.editFormError, msg);
        showToast("Duplicate task in the selected category.", "error");
        dom.editTaskInput.focus();
        return;
      }

      const previousCategory = task.category;
      task.title = newTitle;
      task.category = safeCategory;
      task.updatedAt = new Date().toISOString();

      // Keep category breakdown inside activityHistory synchronized if task was already completed
      if (task.completed && previousCategory !== safeCategory) {
        const dateKey = task.completedDate || task.createdDate;
        appState.activityHistory = removeCompletionFromHistory(
          appState.activityHistory,
          dateKey,
          previousCategory
        );
        appState.activityHistory = recordCompletionInHistory(
          appState.activityHistory,
          dateKey,
          safeCategory
        );
      }

      closeEditModal();
      commitAndNotify("Task updated successfully.", "success");
    }

    /* --------------------------------------------------------------------
       Confirmation Modal (Clear Completed / Reset Daily)
       -------------------------------------------------------------------- */
    function openConfirmModal(title, message, confirmLabel, onConfirm) {
      appState.confirmAction = onConfirm;
      dom.confirmModalTitle.textContent = title;
      dom.confirmModalMessage.textContent = message;
      dom.confirmAcceptBtn.textContent = confirmLabel;
      dom.confirmModalBackdrop.classList.remove("hidden");
      dom.confirmAcceptBtn.focus();
    }

    function closeConfirmModal() {
      appState.confirmAction = null;
      dom.confirmModalBackdrop.classList.add("hidden");
    }

    function requestClearCompleted() {
      const completedCount = appState.tasks.filter((t) => t.completed).length;
      if (completedCount === 0) {
        showToast("No completed tasks to clear.", "info");
        return;
      }

      const label = completedCount === 1 ? "1 completed task" : `${completedCount} completed tasks`;
      openConfirmModal(
        "Clear Completed Tasks",
        `Remove ${label} from your current list? Your daily streak and historical activity log will remain preserved.`,
        "Clear Completed",
        () => {
          appState.tasks = appState.tasks.filter((t) => !t.completed);
          commitAndNotify(`Cleared ${label}.`, "success");
        }
      );
    }

    function requestResetDailyTasks() {
      if (appState.tasks.length === 0) {
        showToast("Task list is already empty.", "info");
        return;
      }

      const totalCount = appState.tasks.length;
      const label = totalCount === 1 ? "1 task" : `${totalCount} tasks`;
      openConfirmModal(
        "Reset Daily Tasks",
        `Reset your task list by removing all ${label} (pending and completed)? Your streak and historical coding activity will stay intact.`,
        "Reset Tasks",
        () => {
          appState.tasks = [];
          appState.statusFilter = "all";
          appState.categoryFilter = "all";
          appState.searchQuery = "";
          dom.searchInput.value = "";
          commitAndNotify("Daily task list reset successfully.", "success");
        }
      );
    }

    function loadStarterPlan() {
      let added = 0;
      const now = new Date();
      const dateKey = getLocalDateKey(now);

      for (const sample of [...SAMPLE_TASKS].reverse()) {
        if (!isDuplicateTask(appState.tasks, sample.title, sample.category, dateKey)) {
          appState.tasks.unshift({
            id: generateId(),
            title: sample.title,
            category: sample.category,
            completed: false,
            createdAt: now.toISOString(),
            createdDate: dateKey,
            completedAt: null,
            completedDate: null
          });
          added += 1;
        }
      }

      if (added > 0) {
        commitAndNotify(`Loaded ${added} starter coding tasks.`, "success");
      }
    }

    /* --------------------------------------------------------------------
       Filtering & Rendering
       -------------------------------------------------------------------- */
    function getFilteredTasks() {
      const query = appState.searchQuery.trim().toLowerCase();

      return appState.tasks.filter((task) => {
        if (appState.statusFilter === "completed" && !task.completed) return false;
        if (appState.statusFilter === "pending" && task.completed) return false;
        if (appState.categoryFilter !== "all" && task.category !== appState.categoryFilter) {
          return false;
        }
        if (query) {
          const titleMatch = task.title.toLowerCase().includes(query);
          const categoryMatch = task.category.toLowerCase().includes(query);
          if (!titleMatch && !categoryMatch) return false;
        }
        return true;
      });
    }

    function renderRecoveryBanner() {
      if (!appState.recoveryInfo) {
        dom.recoveryBanner.classList.add("hidden");
        return;
      }
      dom.recoveryMessage.textContent = appState.recoveryInfo.message;
      dom.recoveryBanner.classList.remove("hidden");
    }

    function renderDashboardMetrics() {
      const progress = calculateProgress(appState.tasks);
      const streakStats = calculateStreakStats(appState.activityHistory, appState.activeDateKey);

      dom.statTotal.textContent = String(progress.total);
      dom.statCompleted.textContent = String(progress.completed);
      dom.statPending.textContent = String(progress.pending);

      const streakUnit = streakStats.currentStreak === 1 ? "day" : "days";
      dom.statStreak.textContent = `${streakStats.currentStreak} ${streakUnit}`;

      if (streakStats.streakState === "active-today") {
        dom.statStreakMeta.textContent = "Active today — great momentum";
      } else if (streakStats.streakState === "pending-today") {
        dom.statStreakMeta.textContent = "Complete 1 task today to extend";
      } else {
        dom.statStreakMeta.textContent = "Complete 1 task to start";
      }

      // Progress bar & subtitle
      dom.progressCaption.textContent = `${progress.completed} of ${progress.total} ${
        progress.total === 1 ? "task" : "tasks"
      } completed`;
      dom.completionPercentage.textContent = `${progress.percentage}%`;
      dom.progressTrack.setAttribute("aria-valuenow", String(progress.percentage));
      dom.progressFill.style.width = `${progress.percentage}%`;
      dom.progressFill.classList.toggle("is-active", progress.percentage > 0);

      dom.completionBadge.classList.toggle("is-complete", progress.total > 0 && progress.percentage === 100);
      if (progress.total === 0) {
        dom.completionBadge.textContent = "Ready";
        dom.welcomeSubtitle.textContent =
          "Plan your coding tasks, track category focus, and build unstoppable daily momentum.";
      } else if (progress.percentage === 100) {
        dom.completionBadge.textContent = "Goal Achieved";
        dom.welcomeSubtitle.textContent =
          "Every task checked off! Your coding consistency is paying off.";
      } else if (progress.percentage >= 50) {
        dom.completionBadge.textContent = "On Track";
        dom.welcomeSubtitle.textContent = `Strong progress — ${progress.pending} remaining ${
          progress.pending === 1 ? "task" : "tasks"
        } to wrap up today.`;
      } else {
        dom.completionBadge.textContent = "In Progress";
        dom.welcomeSubtitle.textContent = `You have ${progress.pending} pending ${
          progress.pending === 1 ? "task" : "tasks"
        } lined up for your coding session.`;
      }

      // Toolbar counts & action button states
      dom.filterCountAll.textContent = String(progress.total);
      dom.filterCountPending.textContent = String(progress.pending);
      dom.filterCountCompleted.textContent = String(progress.completed);

      dom.clearCompletedBtn.disabled = progress.completed === 0;
      dom.resetTasksBtn.disabled = progress.total === 0;

      // Filter tabs active styling
      dom.filterTabs.forEach((tab) => {
        const isActive = tab.dataset.filter === appState.statusFilter;
        tab.classList.toggle("is-active", isActive);
        tab.setAttribute("aria-selected", String(isActive));
      });

      dom.categoryFilter.value = appState.categoryFilter;
      dom.clearSearchBtn.classList.toggle("hidden", appState.searchQuery.length === 0);
    }

    function renderTaskList() {
      const filteredTasks = getFilteredTasks();
      dom.taskList.replaceChildren();

      if (filteredTasks.length === 0) {
        dom.emptyState.classList.remove("hidden");
        const hasAnyTasks = appState.tasks.length > 0;

        if (!hasAnyTasks) {
          dom.emptyStateTitle.textContent = "No coding tasks yet";
          dom.emptyStateSubtitle.textContent =
            "Add your first task above to plan today’s engineering practice and start your streak.";
          dom.loadSampleBtn.classList.remove("hidden");
          dom.resetFiltersBtn.classList.add("hidden");
        } else {
          dom.emptyStateTitle.textContent = "No matching tasks found";
          dom.emptyStateSubtitle.textContent =
            "Try clearing your search term or switching status and category filters.";
          dom.loadSampleBtn.classList.add("hidden");
          dom.resetFiltersBtn.classList.remove("hidden");
        }
        return;
      }

      dom.emptyState.classList.add("hidden");
      const fragment = document.createDocumentFragment();

      for (const task of filteredTasks) {
        const li = document.createElement("li");
        li.className = `task-item${task.completed ? " is-completed" : ""}`;
        li.dataset.taskId = task.id;

        const main = document.createElement("div");
        main.className = "task-item__main";

        // Accessible checkbox
        const checkLabel = document.createElement("label");
        checkLabel.className = "task-check-label";

        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.className = "task-checkbox";
        checkbox.checked = task.completed;
        checkbox.dataset.action = "toggle";
        checkbox.setAttribute(
          "aria-label",
          `Mark "${task.title}" as ${task.completed ? "pending" : "completed"}`
        );

        const checkboxBox = document.createElement("span");
        checkboxBox.className = "task-checkbox-box";
        checkboxBox.setAttribute("aria-hidden", "true");
        checkboxBox.appendChild(createSvgIcon('<polyline points="20 6 9 17 4 12"></polyline>'));

        checkLabel.append(checkbox, checkboxBox);

        // Content block
        const content = document.createElement("div");
        content.className = "task-content";

        const titleEl = document.createElement("p");
        titleEl.className = "task-title";
        titleEl.textContent = task.title;

        const meta = document.createElement("div");
        meta.className = "task-meta";

        const catInfo = CATEGORY_MAP.get(task.category) || CATEGORIES[5];
        const catBadge = document.createElement("span");
        catBadge.className = `category-badge ${catInfo.className}`;

        const catDot = document.createElement("span");
        catDot.className = "category-badge__dot";
        catDot.setAttribute("aria-hidden", "true");

        const catText = document.createElement("span");
        catText.textContent = task.category;
        catBadge.append(catDot, catText);

        const dateBadge = document.createElement("span");
        dateBadge.className = "task-date-badge";
        dateBadge.appendChild(
          createSvgIcon(
            '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line>'
          )
        );
        const dateText = document.createElement("span");
        const createdLabel =
          task.createdDate === appState.activeDateKey
            ? `Today • ${formatShortDateKey(task.createdDate)}`
            : `Created ${formatShortDateKey(task.createdDate)}`;
        dateText.textContent = createdLabel;
        dateBadge.appendChild(dateText);

        meta.append(catBadge, dateBadge);

        if (task.completed) {
          const doneBadge = document.createElement("span");
          doneBadge.className = "task-done-badge";
          doneBadge.appendChild(createSvgIcon('<polyline points="20 6 9 17 4 12"></polyline>'));
          const doneText = document.createElement("span");
          doneText.textContent =
            task.completedDate === appState.activeDateKey
              ? "Done today"
              : `Done ${formatShortDateKey(task.completedDate || task.createdDate)}`;
          doneBadge.appendChild(doneText);
          meta.appendChild(doneBadge);
        }

        content.append(titleEl, meta);
        main.append(checkLabel, content);

        // Actions
        const actions = document.createElement("div");
        actions.className = "task-actions";

        const editBtn = document.createElement("button");
        editBtn.type = "button";
        editBtn.className = "icon-btn";
        editBtn.dataset.action = "edit";
        editBtn.title = "Edit task";
        editBtn.setAttribute("aria-label", `Edit "${task.title}"`);
        editBtn.appendChild(
          createSvgIcon(
            '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"></path><path d="m15 5 4 4"></path>'
          )
        );

        const deleteBtn = document.createElement("button");
        deleteBtn.type = "button";
        deleteBtn.className = "icon-btn icon-btn--danger";
        deleteBtn.dataset.action = "delete";
        deleteBtn.title = "Delete task";
        deleteBtn.setAttribute("aria-label", `Delete "${task.title}"`);
        deleteBtn.appendChild(
          createSvgIcon(
            '<path d="M3 6h18"></path><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"></path><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>'
          )
        );

        actions.append(editBtn, deleteBtn);
        li.append(main, actions);
        fragment.appendChild(li);
      }

      dom.taskList.appendChild(fragment);
    }

    function renderStreakAndHistory() {
      const stats = calculateStreakStats(appState.activityHistory, appState.activeDateKey);

      dom.streakCurrentNumber.textContent = String(stats.currentStreak);
      dom.streakCurrentUnit.textContent = stats.currentStreak === 1 ? "day" : "days";

      dom.streakFlameBadge.classList.toggle("is-lit", stats.currentStreak > 0);
      dom.streakStatusPill.classList.remove("is-active-today", "is-pending-today");

      if (stats.streakState === "active-today") {
        dom.streakStatusPill.textContent = "Active today";
        dom.streakStatusPill.classList.add("is-active-today");
        dom.streakHelperText.textContent =
          "Awesome! Today’s coding activity is locked in for your streak.";
      } else if (stats.streakState === "pending-today") {
        dom.streakStatusPill.textContent = "Pending today";
        dom.streakStatusPill.classList.add("is-pending-today");
        dom.streakHelperText.textContent = `Complete 1 task today to extend your streak to ${
          stats.currentStreak + 1
        } days.`;
      } else {
        dom.streakStatusPill.textContent = "Start today";
        dom.streakHelperText.textContent =
          "Complete at least 1 coding task today to ignite your streak.";
      }

      dom.longestStreakValue.textContent = `${stats.longestStreak} ${
        stats.longestStreak === 1 ? "day" : "days"
      }`;
      dom.activeDaysValue.textContent = `${stats.totalActiveDays} ${
        stats.totalActiveDays === 1 ? "day" : "days"
      }`;
      dom.allTimeCompletedValue.textContent = `${stats.allTimeCompleted} ${
        stats.allTimeCompleted === 1 ? "task" : "tasks"
      }`;

      // Render 28-day activity grid (oldest -> today)
      dom.activityGrid.replaceChildren();
      const gridFragment = document.createDocumentFragment();

      for (let offset = -(ACTIVITY_DAYS_WINDOW - 1); offset <= 0; offset += 1) {
        const dayKey = addDaysToDateKey(appState.activeDateKey, offset);
        const entry = appState.activityHistory[dayKey];
        const count = entry ? Math.floor(Number(entry.count) || 0) : 0;

        let levelClass = "";
        if (count >= 4) levelClass = "level-3";
        else if (count >= 2) levelClass = "level-2";
        else if (count >= 1) levelClass = "level-1";

        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = `activity-cell ${levelClass}${
          dayKey === appState.activeDateKey ? " is-today" : ""
        }${dayKey === appState.selectedHistoryDate ? " is-selected" : ""}`.trim();
        cell.dataset.dateKey = dayKey;
        cell.textContent = String(Number(dayKey.slice(-2)));
        cell.setAttribute(
          "aria-label",
          `${formatShortDateKey(dayKey)}: ${count} completed ${count === 1 ? "task" : "tasks"}`
        );
        cell.title = `${formatShortDateKey(dayKey)} — ${count} completed ${
          count === 1 ? "task" : "tasks"
        }`;
        gridFragment.appendChild(cell);
      }

      dom.activityGrid.appendChild(gridFragment);
      renderSelectedHistoryDetail();
    }

    function renderSelectedHistoryDetail() {
      const key = isValidDateKey(appState.selectedHistoryDate)
        ? appState.selectedHistoryDate
        : appState.activeDateKey;
      const entry = appState.activityHistory[key];
      const count = entry ? Math.floor(Number(entry.count) || 0) : 0;

      dom.activityDetailDate.textContent =
        key === appState.activeDateKey ? `Today (${formatShortDateKey(key)})` : formatShortDateKey(key);

      if (count === 0) {
        dom.activityDetailSummary.textContent = "No completed tasks recorded";
        return;
      }

      const categories = entry && isPlainObject(entry.categories) ? Object.keys(entry.categories) : [];
      const catSummary = categories.length > 0 ? ` • ${categories.slice(0, 2).join(", ")}${
        categories.length > 2 ? ` +${categories.length - 2}` : ""
      }` : "";
      dom.activityDetailSummary.textContent = `${count} completed ${
        count === 1 ? "task" : "tasks"
      }${catSummary}`;
    }

    function renderCategoryBreakdown() {
      dom.categoryBreakdownList.replaceChildren();
      const fragment = document.createDocumentFragment();

      for (const cat of CATEGORIES) {
        const catTasks = appState.tasks.filter((t) => t.category === cat.name);
        const total = catTasks.length;
        const done = catTasks.filter((t) => t.completed).length;
        const pct = total === 0 ? 0 : Math.round((done / total) * 100);

        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `category-row-btn${
          appState.categoryFilter === cat.name ? " is-active-filter" : ""
        }`;
        btn.dataset.category = cat.name;
        btn.setAttribute(
          "aria-pressed",
          String(appState.categoryFilter === cat.name)
        );

        const top = document.createElement("div");
        top.className = "category-row__top";

        const nameWrap = document.createElement("span");
        nameWrap.className = "category-row__name";

        const dot = document.createElement("span");
        dot.className = "category-row__dot";
        dot.style.backgroundColor = cat.color;

        const nameText = document.createElement("span");
        nameText.textContent = cat.name;

        nameWrap.append(dot, nameText);

        const counts = document.createElement("span");
        counts.className = "category-row__counts";
        counts.textContent = `${done}/${total}`;

        top.append(nameWrap, counts);

        const bar = document.createElement("div");
        bar.className = "category-row__bar";
        const barFill = document.createElement("div");
        barFill.className = "category-row__bar-fill";
        barFill.style.width = `${pct}%`;
        barFill.style.backgroundColor = cat.color;
        bar.appendChild(barFill);

        btn.append(top, bar);
        li.appendChild(btn);
        fragment.appendChild(li);
      }

      dom.categoryBreakdownList.appendChild(fragment);
    }

    function renderAll() {
      renderRecoveryBanner();
      renderDashboardMetrics();
      renderTaskList();
      renderStreakAndHistory();
      renderCategoryBreakdown();
    }

    /* --------------------------------------------------------------------
       Event Listeners
       -------------------------------------------------------------------- */
    dom.themeToggle.addEventListener("click", toggleTheme);

    dom.taskForm.addEventListener("submit", (event) => {
      event.preventDefault();
      handleAddTask(dom.taskInput.value, dom.categorySelect.value);
    });

    dom.taskInput.addEventListener("input", () => {
      if (!dom.taskFormError.classList.contains("hidden")) {
        setInlineError(dom.taskInput, dom.taskFormError, "");
      }
    });

    dom.categorySelect.addEventListener("change", () => {
      if (!dom.taskFormError.classList.contains("hidden")) {
        setInlineError(dom.taskInput, dom.taskFormError, "");
      }
    });

    // Event delegation for task list interactions
    dom.taskList.addEventListener("change", (event) => {
      const target = event.target;
      if (target && target.matches('input[data-action="toggle"]')) {
        const item = target.closest(".task-item");
        if (item && item.dataset.taskId) {
          toggleTaskCompletion(item.dataset.taskId);
        }
      }
    });

    dom.taskList.addEventListener("click", (event) => {
      const actionBtn = event.target.closest("button[data-action]");
      if (!actionBtn) return;
      const item = actionBtn.closest(".task-item");
      if (!item || !item.dataset.taskId) return;

      const action = actionBtn.dataset.action;
      if (action === "edit") {
        openEditModal(item.dataset.taskId);
      } else if (action === "delete") {
        deleteTask(item.dataset.taskId);
      }
    });

    // Filters & Search
    dom.filterTabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        appState.statusFilter = tab.dataset.filter || "all";
        renderDashboardMetrics();
        renderTaskList();
      });
    });

    dom.searchInput.addEventListener("input", (event) => {
      appState.searchQuery = event.target.value;
      renderDashboardMetrics();
      renderTaskList();
    });

    dom.clearSearchBtn.addEventListener("click", () => {
      appState.searchQuery = "";
      dom.searchInput.value = "";
      renderDashboardMetrics();
      renderTaskList();
      dom.searchInput.focus();
    });

    dom.categoryFilter.addEventListener("change", (event) => {
      appState.categoryFilter = event.target.value;
      renderDashboardMetrics();
      renderTaskList();
      renderCategoryBreakdown();
    });

    dom.categoryBreakdownList.addEventListener("click", (event) => {
      const btn = event.target.closest(".category-row-btn");
      if (!btn || !btn.dataset.category) return;
      const chosen = btn.dataset.category;
      appState.categoryFilter = appState.categoryFilter === chosen ? "all" : chosen;
      renderDashboardMetrics();
      renderTaskList();
      renderCategoryBreakdown();
    });

    dom.resetFiltersBtn.addEventListener("click", () => {
      appState.statusFilter = "all";
      appState.categoryFilter = "all";
      appState.searchQuery = "";
      dom.searchInput.value = "";
      renderDashboardMetrics();
      renderTaskList();
      renderCategoryBreakdown();
    });

    dom.loadSampleBtn.addEventListener("click", loadStarterPlan);
    dom.clearCompletedBtn.addEventListener("click", requestClearCompleted);
    dom.resetTasksBtn.addEventListener("click", requestResetDailyTasks);

    // Activity grid day inspection
    dom.activityGrid.addEventListener("click", (event) => {
      const cell = event.target.closest(".activity-cell");
      if (!cell || !cell.dataset.dateKey) return;
      appState.selectedHistoryDate = cell.dataset.dateKey;
      renderStreakAndHistory();
    });

    // Edit Modal Listeners
    dom.editTaskForm.addEventListener("submit", (event) => {
      event.preventDefault();
      handleSaveEdit();
    });

    dom.editTaskInput.addEventListener("input", () => {
      if (!dom.editFormError.classList.contains("hidden")) {
        setInlineError(dom.editTaskInput, dom.editFormError, "");
      }
    });

    dom.editModalClose.addEventListener("click", closeEditModal);
    dom.editCancelBtn.addEventListener("click", closeEditModal);
    dom.editModalBackdrop.addEventListener("click", (event) => {
      if (event.target === dom.editModalBackdrop) closeEditModal();
    });

    // Confirmation Modal Listeners
    dom.confirmModalClose.addEventListener("click", closeConfirmModal);
    dom.confirmCancelBtn.addEventListener("click", closeConfirmModal);
    dom.confirmAcceptBtn.addEventListener("click", () => {
      const fn = appState.confirmAction;
      closeConfirmModal();
      if (typeof fn === "function") fn();
    });
    dom.confirmModalBackdrop.addEventListener("click", (event) => {
      if (event.target === dom.confirmModalBackdrop) closeConfirmModal();
    });

    // Recovery Banner Listeners
    dom.dismissRecoveryBtn.addEventListener("click", () => {
      appState.recoveryInfo = null;
      renderRecoveryBanner();
    });

    dom.downloadBackupBtn.addEventListener("click", () => {
      let backupContent = null;
      if (storage) {
        try {
          backupContent = storage.getItem(BACKUP_KEY);
        } catch (_) {
          backupContent = null;
        }
      }
      if (!backupContent && appState.recoveryInfo && appState.recoveryInfo.rawPayload) {
        backupContent = JSON.stringify({
          backedUpAt: new Date().toISOString(),
          rawPayload: appState.recoveryInfo.rawPayload
        });
      }
      if (!backupContent) {
        showToast("No raw backup data available to download.", "info");
        return;
      }

      const blob = new Blob([backupContent], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `daily-coding-tracker-backup-${appState.activeDateKey}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      showToast("Backup downloaded.", "success");
    });

    // Global Keyboard Shortcuts
    document.addEventListener("keydown", (event) => {
      const editOpen = !dom.editModalBackdrop.classList.contains("hidden");
      const confirmOpen = !dom.confirmModalBackdrop.classList.contains("hidden");

      if (event.key === "Escape") {
        if (editOpen) {
          closeEditModal();
          return;
        }
        if (confirmOpen) {
          closeConfirmModal();
          return;
        }
        if (document.activeElement === dom.searchInput && appState.searchQuery) {
          appState.searchQuery = "";
          dom.searchInput.value = "";
          renderDashboardMetrics();
          renderTaskList();
        }
        return;
      }

      if (editOpen || confirmOpen) return;

      const activeTag = document.activeElement ? document.activeElement.tagName : "";
      const isTyping =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        (document.activeElement && document.activeElement.isContentEditable);

      if (isTyping || event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key === "/") {
        event.preventDefault();
        dom.searchInput.focus();
      } else if (event.key === "n" || event.key === "N") {
        event.preventDefault();
        dom.taskInput.focus();
      }
    });

    // Initialize UI
    applyTheme(appState.theme);
    updateClockAndDate();
    renderAll();

    if (appState.recoveryInfo) {
      showToast("Recovered safely from invalid LocalStorage data.", "warning", { duration: 5500 });
    }

    setInterval(updateClockAndDate, 1000);
  }

  // Boot automatically in browser
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initApp);
    } else {
      initApp();
    }
  }

  // Export pure domain functions for Node.js QA verification
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      STORAGE_KEY,
      BACKUP_KEY,
      CATEGORIES,
      getLocalDateKey,
      isValidDateKey,
      dateKeyToDayIndex,
      addDaysToDateKey,
      normalizeTaskTitle,
      isValidCategory,
      isDuplicateTask,
      calculateProgress,
      recordCompletionInHistory,
      removeCompletionFromHistory,
      calculateStreakStats,
      sanitizeTask,
      sanitizeActivityHistory,
      loadStateFromStorage,
      saveStateToStorage
    };
  }
})(typeof window !== "undefined" ? window : globalThis);
