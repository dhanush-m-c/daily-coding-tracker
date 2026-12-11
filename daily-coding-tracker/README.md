# Daily Coding Tracker

A modern, lightweight **Daily Coding Tracker** web application designed to help students and developers plan daily coding goals, organize practice across core engineering domains, monitor completion progress, and build lasting daily coding streaks.

Built with pure **HTML5**, **CSS3**, and **Vanilla JavaScript** with **LocalStorage** persistence — zero frameworks, zero build step, and zero external runtime dependencies.

---

## Features

### Dashboard & Productivity Metrics
- **Time-Aware Welcome Header** with dynamic greeting (`Good morning`, `Good afternoon`, `Good evening`, `Late-night coding`).
- **Live Date & Real-Time Clock** (`tabular-nums`) with automatic midnight date-rollover detection.
- **KPI Summary Cards** displaying **Total Tasks**, **Completed**, **Pending**, and **Current Streak**.
- **Animated Daily Progress Bar** with live completion percentage and status indicator (`Ready`, `In Progress`, `On Track`, `Goal Achieved`).

### Task Management
- **Add Coding Tasks** across 7 predefined technical categories.
- **Edit Existing Tasks** (title and category) via an accessible modal dialog.
- **Delete Individual Tasks** with an instant **Undo** toast action.
- **Mark Tasks Completed** with emerald green accents, strikethrough styling, and completion badges.
- **Validation & Safety**:
  - Blocks empty / whitespace-only task submissions.
  - Prevents duplicate tasks (case- and whitespace-normalized) within the same category when a pending or same-day duplicate already exists.
  - Displays creation dates (`Today` or formatted date) on every task card.
- **Starter Coding Plan** button inside the initial empty state to test the workflow in one click.

### Daily Streak & Historical Activity System
- **Consecutive Day Tracking** using local calendar dates (`YYYY-MM-DD`) and DST-safe day arithmetic.
- **Current Streak & Longest Streak** calculation alongside **Active Days** and **All-Time Completed** counters.
- **Same-Day Deduplication**: Completing multiple tasks on the same calendar day counts once toward streak days.
- **Missed-Day Handling**: Automatically resets the active streak to `0` after a missed day while preserving your longest streak record.
- **28-Day Activity History Grid**: Interactive heatmap strip allowing you to inspect completed task counts and practiced categories for any day in the past 4 weeks.

### Predefined Coding Categories
- `Data Structures & Algorithms`
- `Java Programming`
- `Python Programming`
- `SQL Practice`
- `AI & Machine Learning`
- `Projects`
- `Web Development`

### Search, Filtering & Controls
- **Status Filter Tabs**: `All`, `Pending`, and `Completed` with live counters.
- **Real-Time Search** across task descriptions and categories (shortcut: `/`).
- **Category Filter Dropdown** and clickable **Category Focus** breakdown bars.
- **Clear Completed Tasks** and **Reset Daily Tasks** with custom confirmation dialogs (preserving streak history).
- **Dark / Light Theme Toggle** persisted automatically in LocalStorage.
- **Toast Notifications** for success, info, warning, and error feedback.
- **Keyboard Shortcuts**: `/` (Search), `N` (New Task), `Esc` (Close Modals / Clear focused search).

### Data Persistence & Recovery
- Automatic saving to browser `localStorage` (`dailyCodingTracker_state_v1`).
- Preserves tasks, completed statuses, theme preference, and activity history across refreshes.
- Safely handles missing or corrupted LocalStorage payloads by backing up raw corrupted data (`dailyCodingTracker_corrupted_backup_v1`), avoiding silent overwrites, and providing a dismissible **Storage Recovery Notice** with JSON backup download.

---

## Technologies Used

- **HTML5** — Semantic structure, accessible landmarks, ARIA attributes, and modal dialogs.
- **CSS3** — CSS custom properties, glassmorphism surfaces, subtle gradient mesh backgrounds, responsive Grid/Flexbox layouts, dark & light themes, and reduced-motion support.
- **Vanilla JavaScript (ES6+)** — Modular IIFE architecture, DST-safe calendar helpers, safe DOM node rendering (`textContent`), event delegation, and LocalStorage persistence/recovery.
- **Browser LocalStorage** — Client-side state persistence with zero backend required.

---

## Folder Structure

```text
daily-coding-tracker/
│
├── index.html      # Semantic HTML5 layout and modals
├── style.css       # Design system, dark/light themes, responsive CSS
├── script.js       # Task management, streak engine, LocalStorage & UI logic
└── README.md       # Project documentation
```

---

## Installation Instructions

No package installation or build tools are required.

1. Clone or download the repository:
   ```bash
   git clone https://github.com/<your-username>/daily-coding-tracker.git
   ```
2. Navigate to the project folder:
   ```bash
   cd daily-coding-tracker
   ```

---

## How to Run the Project

### Option 1: Open Directly in a Browser
Double-click `index.html` (or open it from your browser via **File → Open File**) — the app uses standard `<script defer>` and works directly over `file://` or `http://`.

### Option 2: Run with a Local Development Server (Recommended)
Using Python:
```bash
python -m http.server 8080
```
Then open `http://localhost:8080` in your browser.

Or using Node.js (`npx serve`):
```bash
npx serve .
```
Or using the **VS Code Live Server** extension by right-clicking `index.html` and selecting **Open with Live Server**.

---

## Screenshots

> Add screenshots of the application here before publishing to GitHub.

| Dark Mode Dashboard | Light Mode Dashboard |
| :---: | :---: |
| `![Dark Mode Dashboard](./screenshots/dashboard-dark.png)` | `![Light Mode Dashboard](./screenshots/dashboard-light.png)` |

| 28-Day Streak & Activity History | Mobile Responsive View |
| :---: | :---: |
| `![Streak and Activity History](./screenshots/streak-history.png)` | `![Mobile View](./screenshots/mobile-view.png)` |

---

## Future Improvements

- **Export / Import Data**: One-click JSON or CSV export/import for backing up tasks and streak history across devices.
- **Pomodoro / Coding Focus Timer**: Built-in session timer linked to individual coding tasks.
- **Custom Categories & Tags**: Allow users to create custom coding topics and difficulty tags (`Easy`, `Medium`, `Hard`).
- **Weekly & Monthly Analytics Charts**: Visual trend charts comparing daily volume across categories over time.
- **Optional Cloud Sync / PWA Offline Support**: Service worker caching and optional authenticated cloud backup.
