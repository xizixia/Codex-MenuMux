(() => {
  const helperBase = window.__CODEX_MATE_HELPER__ || "http://127.0.0.1:57321";
  const buttonClass = "codex-delete-button";
  const exportButtonClass = "codex-export-button";
  const projectMoveButtonClass = "codex-project-move-button";
  const projectMoveOverlayClass = "codex-project-move-overlay";
  const actionButtonClass = "codex-session-action-button";
  const actionGroupClass = "codex-session-actions";
  const actionTooltipClass = "codex-session-action-tooltip";
  const styleId = "codex-delete-style";
  const codexDeleteStyleVersion = "25";
  const codexMateMenuId = "codex-mate-menu";
  const codexDeleteVersion = "6";
  const codexExportVersion = "1";
  const codexProjectMoveVersion = "1";
  const codexActionGroupVersion = "2";
  const codexArchiveDeleteAllVersion = "2";
  const projectMoveProjectionKey = "codexMateProjectMoveProjection";
  const deletedSessionTombstoneKey = "codexMateDeletedSessions";
  const projectMoveProjectionTtlMs = 7 * 24 * 60 * 60 * 1000;
  const deletedSessionTombstoneTtlMs = 5 * 60 * 1000;
  const projectMoveProjectionSettleMs = 2500;
  const projectMoveRefreshDelaysMs = [80, 250, 700, 1500, 3000];
  const chatsSortRefreshIntervalMs = 5000;
  const chatsSortDbRefreshIntervalMs = 20000;
  const sidebarTimeRepairRefreshIntervalMs = 60000;
  const sidebarTimeRepairDbRefreshIntervalMs = 30000;
  const codexMateVersion = window.__CODEX_MATE_VERSION__ || "dev";
  const codexMateModelRouterEnabled = window.__CODEX_MATE_MODEL_ROUTER__ === true;
  const codexMateSettingsKey = "codexMateSettings";
  const codexMateMenuVersion = "28";
  const codexMateTriggerInstalled = "28";
  const codexThreadScrollVersion = "1";
  const codexThreadScrollKey = "codexMateThreadScroll";
  const codexThreadScrollMaxEntries = 120;
  const codexThreadScrollSaveThrottleMs = 120;
  const codexThreadScrollRestoreDelaysMs = [0, 80, 220, 500, 1000, 1800];
  const codexThreadScrollUserIntentWindowMs = 1200;
  const codexThreadScrollListenerVersion = "1";
  const codexThreadScrollRouteHooksVersion = "1";
  const codexThreadScrollUserIntentVersion = "1";
  const codexProjectMoveRuntimeId = `${Date.now()}-${Math.random()}`;
  const codexMateThreadListPatchVersion = "1";
  const codexMateModulePromises = window.__codexMateModulePromises || new Map();

  window.__codexMateModulePromises = codexMateModulePromises;
  window.__codexProjectMoveRuntimeId = codexProjectMoveRuntimeId;
  clearTimeout(window.__codexProjectMoveProjectionTimer);
  window.__codexProjectMoveProjectionTimer = null;
  clearTimeout(window.__codexProjectMoveChatsSortTimer);
  window.__codexProjectMoveChatsSortTimer = null;
  clearTimeout(window.__codexMateSidebarTimeRepairTimer);
  window.__codexMateSidebarTimeRepairTimer = null;
  let chatsSortInFlight = false;
  let chatsSortSignature = "";
  let chatsSortLastFetchAt = 0;
  let sidebarTimeRepairInFlight = false;
  let sidebarTimeRepairSignature = "";
  let sidebarTimeRepairLastFetchAt = 0;
  clearTimeout(window.__codexMateThreadScrollSaveTimer);
  window.__codexMateThreadScrollSaveTimer = null;
  (window.__codexMateThreadScrollRestoreTimers || []).forEach((timer) => clearTimeout(timer));
  window.__codexMateThreadScrollRestoreTimers = [];

  function removeLegacyConversationTimeline() {
    clearTimeout(window.__codexConversationTimelineRefreshTimer);
    window.__codexConversationTimelineRefreshTimer = null;
    (window.__codexConversationTimelineRetryTimers || []).forEach((timer) => clearTimeout(timer));
    window.__codexConversationTimelineRetryTimers = [];
    document.querySelectorAll(".codex-conversation-timeline, .codex-conversation-timeline-tooltip").forEach((node) => node.remove());
  }

  function closestElement(target, selector) {
    const element = target?.nodeType === 1 ? target : target?.parentElement;
    return element?.closest?.(selector) || null;
  }

  function installStyle() {
    const existingStyle = document.getElementById(styleId);
    if (existingStyle?.dataset.codexDeleteStyleVersion === codexDeleteStyleVersion) return;
    existingStyle?.remove();
    const style = document.createElement("style");
    style.id = styleId;
    style.dataset.codexDeleteStyleVersion = codexDeleteStyleVersion;
    style.textContent = `
      :root {
        --codex-mate-action-color: hsl(240 3.8% 46.1%);
        --codex-mate-action-hover-color: hsl(240 10% 3.9%);
        --codex-mate-action-hover-bg: hsl(240 4.8% 95.9%);
        --codex-mate-popover-bg: hsl(0 0% 100%);
        --codex-mate-popover-fg: hsl(240 10% 3.9%);
        --codex-mate-popover-muted: hsl(240 3.8% 46.1%);
        --codex-mate-popover-border: hsl(240 5.9% 88%);
        --codex-mate-popover-shadow: hsl(240 10% 3.9% / .16);
        --codex-mate-overlay-bg: hsl(240 10% 3.9% / .24);
        --codex-mate-card-bg: hsl(240 4.8% 96.8%);
        --codex-mate-control-bg: hsl(240 4.8% 95.9%);
        --codex-mate-control-hover-bg: hsl(240 5.9% 90%);
        --codex-mate-input-bg: hsl(0 0% 100%);
        --codex-mate-input-fg: hsl(240 10% 3.9%);
        --codex-mate-input-border: hsl(240 5.9% 82%);
        --codex-mate-toggle-bg: hsl(240 5.9% 84%);
        --codex-mate-success: hsl(166 72% 36%);
        --codex-mate-success-soft: hsl(166 72% 36% / .12);
        --codex-mate-success-border: hsl(166 72% 36% / .55);
        --codex-mate-status-ok: hsl(166 72% 36%);
        --codex-mate-status-failed: hsl(0 72% 50%);
        --codex-mate-status-checking: hsl(38 92% 42%);
      }
      @media (prefers-color-scheme: dark) {
        :root {
          --codex-mate-action-color: hsl(240 5% 64.9%);
          --codex-mate-action-hover-color: hsl(0 0% 98%);
          --codex-mate-action-hover-bg: hsl(240 3.7% 15.9%);
          --codex-mate-popover-bg: hsl(240 10% 3.9%);
          --codex-mate-popover-fg: hsl(0 0% 98%);
          --codex-mate-popover-muted: hsl(240 5% 64.9%);
          --codex-mate-popover-border: hsl(240 3.7% 18%);
          --codex-mate-popover-shadow: hsl(0 0% 0% / .45);
          --codex-mate-overlay-bg: hsl(0 0% 0% / .45);
          --codex-mate-card-bg: hsl(240 3.7% 13%);
          --codex-mate-control-bg: hsl(240 3.7% 15.9%);
          --codex-mate-control-hover-bg: hsl(240 3.7% 20%);
          --codex-mate-input-bg: hsl(240 3.7% 15.9%);
          --codex-mate-input-fg: hsl(0 0% 98%);
          --codex-mate-input-border: hsl(240 3.7% 23%);
          --codex-mate-toggle-bg: hsl(240 3.7% 24%);
          --codex-mate-success: hsl(158 64% 52%);
          --codex-mate-success-soft: hsl(158 64% 52% / .16);
          --codex-mate-success-border: hsl(158 64% 52% / .55);
          --codex-mate-status-ok: hsl(158 64% 52%);
          --codex-mate-status-failed: hsl(0 91% 71%);
          --codex-mate-status-checking: hsl(43 96% 56%);
        }
      }
      :where(html.electron-light, body.electron-light, html.light, body.light, html[data-theme="light"], body[data-theme="light"], html[data-color-mode="light"], body[data-color-mode="light"]) {
        --codex-mate-action-color: hsl(240 3.8% 46.1%);
        --codex-mate-action-hover-color: hsl(240 10% 3.9%);
        --codex-mate-action-hover-bg: hsl(240 4.8% 95.9%);
        --codex-mate-popover-bg: hsl(0 0% 100%);
        --codex-mate-popover-fg: hsl(240 10% 3.9%);
        --codex-mate-popover-muted: hsl(240 3.8% 46.1%);
        --codex-mate-popover-border: hsl(240 5.9% 88%);
        --codex-mate-popover-shadow: hsl(240 10% 3.9% / .16);
        --codex-mate-overlay-bg: hsl(240 10% 3.9% / .24);
        --codex-mate-card-bg: hsl(240 4.8% 96.8%);
        --codex-mate-control-bg: hsl(240 4.8% 95.9%);
        --codex-mate-control-hover-bg: hsl(240 5.9% 90%);
        --codex-mate-input-bg: hsl(0 0% 100%);
        --codex-mate-input-fg: hsl(240 10% 3.9%);
        --codex-mate-input-border: hsl(240 5.9% 82%);
        --codex-mate-toggle-bg: hsl(240 5.9% 84%);
        --codex-mate-success: hsl(166 72% 36%);
        --codex-mate-success-soft: hsl(166 72% 36% / .12);
        --codex-mate-success-border: hsl(166 72% 36% / .55);
        --codex-mate-status-ok: hsl(166 72% 36%);
        --codex-mate-status-failed: hsl(0 72% 50%);
        --codex-mate-status-checking: hsl(38 92% 42%);
      }
      :where(html.electron-dark, body.electron-dark, html.dark, body.dark, html[data-theme="dark"], body[data-theme="dark"], html[data-color-mode="dark"], body[data-color-mode="dark"]) {
        --codex-mate-action-color: hsl(240 5% 64.9%);
        --codex-mate-action-hover-color: hsl(0 0% 98%);
        --codex-mate-action-hover-bg: hsl(240 3.7% 15.9%);
        --codex-mate-popover-bg: hsl(240 10% 3.9%);
        --codex-mate-popover-fg: hsl(0 0% 98%);
        --codex-mate-popover-muted: hsl(240 5% 64.9%);
        --codex-mate-popover-border: hsl(240 3.7% 18%);
        --codex-mate-popover-shadow: hsl(0 0% 0% / .45);
        --codex-mate-overlay-bg: hsl(0 0% 0% / .45);
        --codex-mate-card-bg: hsl(240 3.7% 13%);
        --codex-mate-control-bg: hsl(240 3.7% 15.9%);
        --codex-mate-control-hover-bg: hsl(240 3.7% 20%);
        --codex-mate-input-bg: hsl(240 3.7% 15.9%);
        --codex-mate-input-fg: hsl(0 0% 98%);
        --codex-mate-input-border: hsl(240 3.7% 23%);
        --codex-mate-toggle-bg: hsl(240 3.7% 24%);
        --codex-mate-success: hsl(158 64% 52%);
        --codex-mate-success-soft: hsl(158 64% 52% / .16);
        --codex-mate-success-border: hsl(158 64% 52% / .55);
        --codex-mate-status-ok: hsl(158 64% 52%);
        --codex-mate-status-failed: hsl(0 91% 71%);
        --codex-mate-status-checking: hsl(43 96% 56%);
      }
      .${actionGroupClass} {
        position: absolute;
        right: var(--codex-session-actions-right, 28px);
        top: 50%;
        transform: translateY(-50%);
        z-index: 20;
        opacity: 0;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: transparent;
        transition: opacity .12s ease;
        -webkit-app-region: no-drag;
      }
      .${actionButtonClass} {
        width: 26px;
        height: 26px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 6px;
        background: transparent;
        color: var(--codex-mate-action-color);
        font: 14px/1 system-ui, sans-serif;
        letter-spacing: 0;
        padding: 0;
        cursor: default;
        text-align: center;
        pointer-events: auto;
        -webkit-app-region: no-drag;
      }
      .${actionButtonClass} svg {
        display: block;
        width: 16px;
        height: 16px;
      }
      .${actionButtonClass}:hover,
      .${actionButtonClass}:focus-visible {
        background: var(--codex-mate-action-hover-bg);
        color: var(--codex-mate-action-hover-color);
        outline: none;
      }
      [data-codex-delete-row="true"]:hover .${actionGroupClass} { opacity: 1; }
      [data-codex-delete-row="true"]:hover [data-thread-title] {
        -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - var(--codex-session-title-mask, 86px)), transparent calc(100% - max(0px, var(--codex-session-title-mask, 86px) - 6px)));
        mask-image: linear-gradient(90deg, #000 calc(100% - var(--codex-session-title-mask, 86px)), transparent calc(100% - max(0px, var(--codex-session-title-mask, 86px) - 6px)));
      }
      [data-codex-delete-row="true"].codex-archive-confirm-visible .${actionGroupClass} {
        right: max(66px, var(--codex-session-actions-right, 28px));
      }
      .${actionTooltipClass} {
        position: fixed;
        z-index: 2147483201;
        max-width: min(220px, calc(100vw - 32px));
        border: 1px solid var(--codex-mate-popover-border);
        border-radius: 12px;
        background: var(--codex-mate-popover-bg);
        color: var(--codex-mate-popover-fg);
        font: 14px/20px system-ui, sans-serif;
        padding: 9px 12px;
        box-shadow: 0 14px 40px var(--codex-mate-popover-shadow);
        pointer-events: none;
        white-space: nowrap;
      }
      .${projectMoveOverlayClass} {
        position: fixed;
        inset: 0;
        z-index: 2147483200;
        background: transparent;
        pointer-events: auto;
        -webkit-app-region: no-drag;
      }
      .codex-project-move-panel {
        position: fixed;
        min-width: 260px;
        max-width: min(360px, calc(100vw - 24px));
        max-height: min(420px, calc(100vh - 24px));
        overflow: auto;
        border: 1px solid var(--codex-mate-popover-border);
        border-radius: 10px;
        background: var(--codex-mate-popover-bg);
        color: var(--codex-mate-popover-fg);
        box-shadow: 0 20px 50px var(--codex-mate-popover-shadow);
        padding: 8px;
        font: 13px/18px system-ui, sans-serif;
        letter-spacing: 0;
      }
      .codex-project-move-title {
        padding: 8px 9px 7px;
        color: var(--codex-mate-popover-fg);
        font-weight: 600;
      }
      .codex-project-move-item {
        width: 100%;
        min-height: 42px;
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        gap: 10px;
        border: 0;
        border-radius: 7px;
        background: transparent;
        color: inherit;
        padding: 8px 9px;
        text-align: left;
        cursor: default;
        letter-spacing: 0;
      }
      .codex-project-move-item:hover,
      .codex-project-move-item:focus-visible {
        background: var(--codex-mate-action-hover-bg);
        outline: none;
      }
      .codex-project-move-label {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .codex-project-move-path {
        grid-column: 1 / -1;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--codex-mate-popover-muted);
        font-size: 12px;
      }
      .codex-project-move-current {
        color: var(--codex-mate-success);
        font-size: 12px;
      }
      .codex-project-move-empty {
        padding: 8px 9px;
        color: var(--codex-mate-popover-muted);
      }
      .codex-project-move-hidden {
        display: none !important;
      }
      .codex-archive-delete-all {
        border: 1px solid #ef4444;
        border-radius: 7px;
        background: #fee2e2;
        color: #991b1b;
        font: 12px system-ui, sans-serif;
        line-height: 16px;
        padding: 3px 8px;
        cursor: pointer;
      }
      .codex-archive-export {
        border-color: #93c5fd;
        background: #dbeafe;
        color: #1d4ed8;
        margin-left: 6px;
      }
      .codex-archive-action-bar {
        position: fixed;
        right: 28px;
        top: 86px;
        z-index: 2147482999;
        box-shadow: 0 8px 24px rgba(0,0,0,.18);
      }
      .codex-delete-toast {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 2147483000;
        padding: 10px 12px;
        border-radius: 8px;
        background: #111827;
        color: white;
        font: 13px system-ui, sans-serif;
        box-shadow: 0 8px 30px rgba(0,0,0,.25);
        pointer-events: none;
      }
      .codex-delete-toast button { margin-left: 10px; pointer-events: auto; }
      .codex-delete-confirm-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483200;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(15,23,42,.28);
      }
      .codex-delete-confirm-content {
        width: min(420px, calc(100vw - 48px));
        border: 1px solid rgba(15,23,42,.12);
        border-radius: 12px;
        background: #ffffff;
        color: #111827;
        font: 14px system-ui, sans-serif;
        box-shadow: 0 24px 80px rgba(15,23,42,.22);
        padding: 18px;
      }
      .codex-delete-confirm-title { font-size: 16px; font-weight: 650; }
      .codex-delete-confirm-message { margin-top: 8px; color: #4b5563; line-height: 1.45; }
      .codex-delete-confirm-actions {
        display: flex;
        justify-content: flex-end;
        gap: 10px;
        margin-top: 18px;
      }
      .codex-delete-confirm-actions button {
        border: 1px solid #d1d5db;
        border-radius: 7px;
        padding: 6px 12px;
        background: #ffffff;
        color: #111827;
        font: 13px system-ui, sans-serif;
      }
      .codex-delete-confirm-actions [data-codex-delete-confirm="true"] {
        border-color: #ef4444;
        background: #dc2626;
      }
      #${codexMateMenuId}.codex-mate-menu-floating {
        position: fixed;
        top: 8px;
        right: 196px;
        left: auto;
        z-index: 2147483645;
        height: 30px;
        color: var(--codex-mate-action-color);
        font: 13px system-ui, sans-serif;
        text-align: right;
        pointer-events: auto;
        -webkit-app-region: no-drag;
      }
      #${codexMateMenuId} {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        height: 100%;
        flex: 0 0 auto;
        pointer-events: auto;
        position: relative;
        z-index: 2147483645;
        isolation: isolate;
        -webkit-app-region: no-drag;
      }
      .codex-mate-toolbar-button {
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        font: inherit;
        width: 28px;
        min-width: 28px;
        height: 28px;
        padding: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        border-radius: 8px;
        letter-spacing: 0;
        box-shadow: none;
        cursor: pointer;
        pointer-events: auto;
        position: relative;
        z-index: 1;
        -webkit-app-region: no-drag;
      }
      .codex-mate-toolbar-button:hover,
      .codex-mate-toolbar-button:focus-visible {
        background: var(--codex-mate-action-hover-bg);
        border-color: var(--codex-mate-popover-border);
      }
      .codex-mate-toolbar-button:focus-visible {
        outline: none;
      }
      .codex-mate-trigger {
        width: auto;
        min-width: 72px;
        padding: 0 10px;
        font-size: 12px;
        font-weight: 650;
        line-height: 1;
        white-space: nowrap;
      }
      .codex-mate-trigger[data-codex-mate-compact="true"] {
        letter-spacing: 0;
      }
      .codex-mate-modal-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483646;
        display: flex;
        align-items: center;
        justify-content: center;
        background: var(--codex-mate-overlay-bg);
      }
              .codex-mate-modal-content {
                width: min(520px, calc(100vw - 48px));
                max-height: min(760px, calc(100vh - 32px));
                display: flex;
                flex-direction: column;
                overflow: hidden;
                border: 1px solid var(--codex-mate-popover-border);
                border-radius: 18px;
                background: var(--codex-mate-popover-bg);
                color: var(--codex-mate-popover-fg);
                color-scheme: light;
                font: 14px system-ui, sans-serif;
                box-shadow: 0 24px 80px var(--codex-mate-popover-shadow);
              }
      .codex-mate-modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 18px 20px 10px;
      }
      .codex-mate-modal-title { font-size: 18px; font-weight: 650; }
      .codex-mate-modal-close {
        border: 0;
        background: transparent;
        color: var(--codex-mate-popover-muted);
        font-size: 20px;
        cursor: pointer;
        -webkit-app-region: no-drag;
      }
      .codex-mate-modal-close:hover,
      .codex-mate-modal-close:focus-visible {
        color: var(--codex-mate-popover-fg);
        outline: none;
      }
      .codex-mate-modal-body {
        padding: 8px 20px 20px;
        overflow-y: auto;
      }
      .codex-mate-tabs {
        position: relative;
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        margin: 0 0 14px;
        padding: 4px;
        border: 1px solid var(--codex-mate-input-border);
        border-radius: 13px;
        background: var(--codex-mate-control-bg);
        box-shadow: inset 0 1px 0 rgba(255,255,255,.06);
      }
      .codex-mate-tabs::before {
        content: "";
        position: absolute;
        top: 4px;
        bottom: 4px;
        left: 4px;
        width: calc((100% - 20px) / 3);
        border: 1px solid var(--codex-mate-success-border);
        border-radius: 10px;
        background: var(--codex-mate-popover-bg);
        box-shadow: 0 8px 18px rgba(15,23,42,.12);
        transition: transform .16s ease, border-color .16s ease, background .16s ease;
        pointer-events: none;
      }
      .codex-mate-tabs[data-active-tab="connect"]::before {
        transform: translateX(0);
      }
      .codex-mate-tabs[data-active-tab="features"]::before {
        transform: translateX(calc(100% + 6px));
      }
      .codex-mate-tabs[data-active-tab="system"]::before {
        transform: translateX(calc((100% + 6px) * 2));
      }
      .codex-mate-tab {
        min-height: 38px;
        position: relative;
        z-index: 1;
        border: 0;
        border-radius: 10px;
        background: transparent;
        color: var(--codex-mate-popover-muted);
        font: 13px/18px system-ui, sans-serif;
        cursor: pointer;
        letter-spacing: 0;
        transition: color .12s ease, transform .12s ease;
      }
      .codex-mate-tab:hover,
      .codex-mate-tab:focus-visible {
        color: var(--codex-mate-popover-fg);
        outline: none;
      }
      .codex-mate-tab:active {
        transform: translateY(1px);
      }
      .codex-mate-tab[data-active="true"] {
        color: var(--codex-mate-popover-fg);
        font-weight: 650;
      }
      .codex-mate-tab-panel[hidden] {
        display: none;
      }
      .codex-mate-mode-row {
        display: grid;
        grid-template-columns: 1fr;
        gap: 10px;
        padding: 0 0 14px;
      }
      .codex-mate-mode-header {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 12px;
      }
      .codex-mate-mode-title { font-weight: 650; }
              .codex-mate-mode-description { color: var(--codex-mate-popover-muted); font-size: 12px; line-height: 1.45; }
              .codex-mate-mode-status { color: var(--codex-mate-popover-muted); font-size: 12px; line-height: 1.45; }
      .codex-mate-mode-status[data-status="ok"] { color: var(--codex-mate-status-ok); }
      .codex-mate-mode-status[data-status="failed"] { color: var(--codex-mate-status-failed); }
      .codex-mate-mode-status[data-status="checking"],
      .codex-mate-mode-status[data-status="saving"] { color: var(--codex-mate-status-checking); }
      .codex-mate-router-provider-card {
        display: grid;
        gap: 10px;
        border: 1px solid var(--codex-mate-popover-border);
        border-radius: 10px;
        background: var(--codex-mate-card-bg);
        padding: 11px 12px;
      }
      .codex-mate-router-provider-header,
      .codex-mate-router-provider-actions {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .codex-mate-router-provider-actions {
        justify-content: flex-end;
        flex-wrap: wrap;
        gap: 6px;
      }
      .codex-mate-router-provider-title {
        color: var(--codex-mate-popover-fg);
        font-size: 13px;
        font-weight: 650;
        line-height: 18px;
      }
      .codex-mate-router-provider-description,
      .codex-mate-router-provider-status,
      .codex-mate-router-provider-meta,
      .codex-mate-router-provider-note {
        color: var(--codex-mate-popover-muted);
        font-size: 12px;
        line-height: 1.45;
      }
      .codex-mate-router-provider-status[data-status="ok"] { color: var(--codex-mate-status-ok); }
      .codex-mate-router-provider-status[data-status="failed"] { color: var(--codex-mate-status-failed); }
      .codex-mate-router-provider-status[data-status="checking"],
      .codex-mate-router-provider-status[data-status="saving"] { color: var(--codex-mate-status-checking); }
      .codex-mate-router-provider-list {
        display: grid;
        gap: 8px;
        max-height: 190px;
        overflow-y: auto;
        padding-right: 2px;
      }
      .codex-mate-router-provider-empty {
        border: 1px dashed var(--codex-mate-popover-border);
        border-radius: 8px;
        color: var(--codex-mate-popover-muted);
        padding: 10px;
        font-size: 12px;
        line-height: 1.45;
      }
      .codex-mate-router-provider-item {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: center;
        gap: 10px;
        border: 1px solid var(--codex-mate-popover-border);
        border-radius: 8px;
        background: var(--codex-mate-popover-bg);
        padding: 9px 10px;
      }
      .codex-mate-router-provider-name {
        color: var(--codex-mate-popover-fg);
        font-size: 13px;
        font-weight: 600;
        line-height: 18px;
        word-break: break-word;
      }
      .codex-mate-router-provider-badge {
        display: inline-flex;
        align-items: center;
        min-height: 20px;
        border: 1px solid var(--codex-mate-success-border);
        border-radius: 999px;
        background: var(--codex-mate-success-soft);
        color: var(--codex-mate-status-ok);
        padding: 0 7px;
        font-size: 11px;
        line-height: 18px;
        margin-left: 6px;
      }
      .codex-mate-router-provider-editor {
        display: grid;
        gap: 10px;
        border-top: 1px solid var(--codex-mate-popover-border);
        padding-top: 10px;
      }
      .codex-mate-router-provider-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .codex-mate-router-provider-field {
        display: grid;
        gap: 5px;
      }
      .codex-mate-router-provider-field[data-wide="true"] {
        grid-column: 1 / -1;
      }
      .codex-mate-router-provider-field span {
        color: var(--codex-mate-popover-muted);
        font-size: 12px;
      }
      .codex-mate-router-provider-field input,
      .codex-mate-router-provider-field textarea {
        width: 100%;
        min-height: 34px;
        border: 1px solid var(--codex-mate-input-border);
        border-radius: 7px;
        background: var(--codex-mate-input-bg);
        color: var(--codex-mate-input-fg);
        color-scheme: light;
        padding: 6px 8px;
        font: 13px/18px system-ui, sans-serif;
        letter-spacing: 0;
      }
      .codex-mate-router-provider-field textarea {
        min-height: 76px;
        resize: vertical;
      }
      .codex-mate-router-provider-field input:disabled {
        opacity: .6;
      }
      @media (max-width: 560px) {
        .codex-mate-router-provider-item,
        .codex-mate-router-provider-grid {
          grid-template-columns: 1fr;
        }
        .codex-mate-router-provider-field[data-wide="true"] {
          grid-column: auto;
        }
      }
              .codex-mate-row {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
                padding: 12px 0;
                border-top: 1px solid var(--codex-mate-popover-border);
              }
              .codex-mate-row:first-child { border-top: 0; }
              .codex-mate-row-title { font-weight: 550; }
              .codex-mate-row-description { margin-top: 3px; color: var(--codex-mate-popover-muted); font-size: 12px; }
              .codex-mate-toggle {
                width: 42px;
                height: 24px;
                border: 0;
                border-radius: 999px;
                background: var(--codex-mate-toggle-bg);
                padding: 2px;
              }
      .codex-mate-toggle span {
        display: block;
        width: 20px;
        height: 20px;
        border-radius: 999px;
        background: white;
        transition: transform .12s ease;
      }
      .codex-mate-toggle[data-enabled="true"] { background: var(--codex-mate-success); }
      .codex-mate-toggle[data-enabled="true"] span { transform: translateX(18px); }
              .codex-mate-about { color: var(--codex-mate-popover-muted); line-height: 1.5; }
      .codex-mate-actions {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        flex: 0 0 auto;
      }
      .codex-mate-row-controls {
        display: inline-flex;
        align-items: center;
        gap: 10px;
        flex: 0 0 auto;
      }
      .codex-mate-number-input {
        width: 76px;
        min-height: 30px;
        border: 1px solid var(--codex-mate-input-border);
        border-radius: 7px;
        background: var(--codex-mate-input-bg);
        color: var(--codex-mate-input-fg);
        color-scheme: light;
        padding: 4px 8px;
        font: 13px/18px system-ui, sans-serif;
        letter-spacing: 0;
      }
      .codex-mate-action-button {
                border: 1px solid var(--codex-mate-popover-border);
                border-radius: 7px;
                background: var(--codex-mate-control-bg);
                color: var(--codex-mate-popover-fg);
        font: 13px system-ui, sans-serif;
        line-height: 18px;
        padding: 6px 10px;
        cursor: pointer;
        white-space: nowrap;
      }
      .codex-mate-action-button:hover,
      .codex-mate-action-button:focus-visible {
        border-color: var(--codex-mate-success-border);
        background: var(--codex-mate-success-soft);
      }
      .codex-mate-action-button:disabled {
        opacity: .5;
        cursor: default;
      }
      .codex-mate-backend-indicator {
        width: 9px;
        height: 9px;
        border-radius: 999px;
        background: #a1a1aa;
        display: inline-block;
        margin-right: 8px;
      }
      .codex-mate-backend-indicator[data-status="ok"] {
        background: var(--codex-mate-status-ok);
        box-shadow: 0 0 8px rgba(52,211,153,.75);
      }
      .codex-mate-backend-indicator[data-status="failed"] {
        background: var(--codex-mate-status-failed);
        box-shadow: 0 0 8px rgba(239,68,68,.75);
      }
      .codex-mate-backend-indicator[data-status="checking"] { background: var(--codex-mate-status-checking); }
              .codex-mate-backend-label { color: var(--codex-mate-popover-muted); font-size: 12px; }
      .codex-mate-backend-label[data-status="ok"] { color: var(--codex-mate-status-ok); }
      .codex-mate-backend-label[data-status="failed"] { color: var(--codex-mate-status-failed); }
      :where(html.electron-dark, body.electron-dark, html.dark, body.dark, html[data-theme="dark"], body[data-theme="dark"], html[data-color-mode="dark"], body[data-color-mode="dark"]) .codex-mate-modal-content,
      :where(html.electron-dark, body.electron-dark, html.dark, body.dark, html[data-theme="dark"], body[data-theme="dark"], html[data-color-mode="dark"], body[data-color-mode="dark"]) .codex-mate-number-input {
        color-scheme: dark;
      }
    `;
    document.documentElement.appendChild(style);
  }

  function defaultCodexMateSettings() {
    return {
      sessionDelete: true,
      markdownExport: true,
      projectMove: true,
      threadScrollRestore: true,
      nativeMenuPlacement: true,
    };
  }

  function normalizeCodexMateSettings(settings) {
    const defaults = defaultCodexMateSettings();
    return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [
      key,
      typeof settings?.[key] === "boolean" ? settings[key] : fallback,
    ]));
  }

  function codexMateSettings() {
    try {
      return normalizeCodexMateSettings(JSON.parse(localStorage.getItem(codexMateSettingsKey) || "{}"));
    } catch {
      return defaultCodexMateSettings();
    }
  }

  function setCodexMateSetting(key, value) {
    const next = normalizeCodexMateSettings({ ...codexMateSettings(), [key]: value });
    localStorage.setItem(codexMateSettingsKey, JSON.stringify(next));
    if (key === "threadScrollRestore" && !value) {
      clearTimeout(window.__codexMateThreadScrollSaveTimer);
      window.__codexMateThreadScrollSaveTimer = null;
      (window.__codexMateThreadScrollRestoreTimers || []).forEach((timer) => clearTimeout(timer));
      window.__codexMateThreadScrollRestoreTimers = [];
      window.__codexMateThreadScrollRuntime = null;
    }
    renderCodexMateMenu();
    scan();
  }

  let codexMateRouterProviderStatus = { status: "checking", message: "正在读取第三方模型供应商…" };
  let codexMateRouterProviderPayload = null;
  let codexMateRouterProviderEditingId = "";

  function routerProviderFieldValue(field) {
    const input = document.querySelector(`[data-codex-mate-router-provider-field="${field}"]`);
    return input?.value?.trim?.() || "";
  }

  function setRouterProviderFieldValue(field, value) {
    const input = document.querySelector(`[data-codex-mate-router-provider-field="${field}"]`);
    if (input) input.value = value || "";
  }

  function routerProviderById(providerId) {
    const providers = Array.isArray(codexMateRouterProviderPayload?.providers) ? codexMateRouterProviderPayload.providers : [];
    return providers.find((provider) => String(provider?.id || "") === providerId) || null;
  }

  function fillRouterProviderForm(provider) {
    const current = provider || {};
    codexMateRouterProviderEditingId = String(current.id || "");
    setRouterProviderFieldValue("id", current.id || "");
    setRouterProviderFieldValue("name", current.name || current.id || "");
    setRouterProviderFieldValue("base_url", current.base_url || "");
    setRouterProviderFieldValue("api_key", "");
    setRouterProviderFieldValue("models", Array.isArray(current.models) ? current.models.join("\n") : "");
    const keyInput = document.querySelector('[data-codex-mate-router-provider-field="api_key"]');
    if (keyInput) {
      keyInput.placeholder = current.api_key_present ? "已保存，留空继续使用" : "粘贴 API Key";
    }
    renderRouterProviders();
  }

  function newRouterProviderForm() {
    fillRouterProviderForm(null);
    const idInput = document.querySelector('[data-codex-mate-router-provider-field="id"]');
    idInput?.focus?.({ preventScroll: true });
  }

  function routerProviderMeta(provider) {
    const models = Array.isArray(provider?.models) ? provider.models : [];
    const parts = [
      provider?.base_url || "未填写 Base URL",
      `${models.length} 个模型`,
      provider?.api_key_present ? "已保存 API Key" : "无 API Key",
    ];
    if (provider?.models_source === "catalog") parts.push("模型来自当前目录");
    return parts.join(" · ");
  }

  function renderRouterProviders() {
    const status = codexMateRouterProviderStatus.status || "ok";
    const waiting = status === "checking" || status === "saving";
    const providers = Array.isArray(codexMateRouterProviderPayload?.providers) ? codexMateRouterProviderPayload.providers : [];
    document.querySelectorAll("[data-codex-mate-router-provider-status]").forEach((node) => {
      node.dataset.status = status;
      node.textContent = codexMateRouterProviderStatus.message || "第三方模型供应商已同步";
    });
    document.querySelectorAll("[data-codex-mate-router-provider-refresh]").forEach((button) => {
      button.disabled = waiting;
      button.textContent = status === "checking" ? "读取中…" : "刷新";
    });
    document.querySelectorAll("[data-codex-mate-router-provider-new]").forEach((button) => {
      button.disabled = waiting;
    });
    document.querySelectorAll("[data-codex-mate-router-provider-undo]").forEach((button) => {
      button.disabled = waiting || codexMateRouterProviderPayload?.can_undo !== true;
    });
    document.querySelectorAll("[data-codex-mate-router-provider-save]").forEach((button) => {
      button.disabled = waiting;
      button.textContent = status === "saving" ? "保存中…" : codexMateRouterProviderEditingId ? "保存修改" : "新增供应商";
    });
    const idInput = document.querySelector('[data-codex-mate-router-provider-field="id"]');
    if (idInput) idInput.disabled = waiting || Boolean(codexMateRouterProviderEditingId);
    document.querySelectorAll('[data-codex-mate-router-provider-field]:not([data-codex-mate-router-provider-field="id"])').forEach((input) => {
      input.disabled = waiting;
    });
    document.querySelectorAll("[data-codex-mate-router-provider-list]").forEach((list) => {
      if (status === "checking" && !providers.length) {
        list.innerHTML = '<div class="codex-mate-router-provider-empty">正在读取 config.toml 和合并模型目录…</div>';
        return;
      }
      if (!providers.length) {
        list.innerHTML = '<div class="codex-mate-router-provider-empty">还没有第三方模型供应商。可在下方直接新增。</div>';
        return;
      }
      list.innerHTML = providers.map((provider) => {
        const providerId = String(provider?.id || "");
        const badge = provider?.selected === true ? '<span class="codex-mate-router-provider-badge">当前模型</span>' : "";
        return `
          <div class="codex-mate-router-provider-item">
            <div>
              <div class="codex-mate-router-provider-name">${escapeHtml(provider?.name || providerId || "未命名供应商")}${badge}</div>
              <div class="codex-mate-router-provider-meta">${escapeHtml(routerProviderMeta(provider))}</div>
            </div>
            <div class="codex-mate-router-provider-actions">
              <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-edit="${escapeHtml(providerId)}"${waiting ? " disabled" : ""}>编辑</button>
              <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-discover="${escapeHtml(providerId)}"${waiting ? " disabled" : ""}>刷新模型</button>
              <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-delete="${escapeHtml(providerId)}"${waiting ? " disabled" : ""}>删除</button>
            </div>
          </div>
        `;
      }).join("");
    });
  }

  function readRouterProviderForm() {
    return {
      id: routerProviderFieldValue("id"),
      original_id: codexMateRouterProviderEditingId,
      name: routerProviderFieldValue("name"),
      base_url: routerProviderFieldValue("base_url"),
      api_key: routerProviderFieldValue("api_key"),
      wire_api: "responses",
      models: routerProviderFieldValue("models"),
    };
  }

  async function checkCodexMateRouterProviders() {
    codexMateRouterProviderStatus = { status: "checking", message: "正在读取第三方模型供应商…" };
    renderRouterProviders();
    try {
      const result = await withTimeout(postJson("/model-router/providers", {}), 3500, "供应商读取超时");
      if (result?.status === "failed") throw new Error(result.message || "供应商读取失败");
      codexMateRouterProviderPayload = result || null;
      codexMateRouterProviderStatus = {
        status: "ok",
        message: result?.enabled === false
          ? "本地模型路由尚未启用。"
          : `已读取 ${Array.isArray(result?.providers) ? result.providers.length : 0} 个第三方模型供应商。`,
      };
      if (codexMateRouterProviderEditingId) {
        const current = routerProviderById(codexMateRouterProviderEditingId);
        if (current) fillRouterProviderForm(current);
      }
    } catch (error) {
      codexMateRouterProviderStatus = { status: "failed", message: bridgeErrorMessage(error, "供应商读取失败") };
    }
    renderRouterProviders();
  }

  async function saveCodexMateRouterProvider() {
    const provider = readRouterProviderForm();
    codexMateRouterProviderStatus = { status: "saving", message: "正在保存第三方模型供应商…" };
    renderRouterProviders();
    try {
      const result = await withTimeout(
        postJson("/model-router/provider/save", { provider }),
        bridgeFallbackTimeoutMs("/model-router/provider/save"),
        "供应商保存超时"
      );
      if (result?.status === "failed") throw new Error(result?.message || "供应商保存失败");
      codexMateRouterProviderEditingId = provider.id;
      await checkCodexMateRouterProviders();
      const current = routerProviderById(provider.id) || result?.provider;
      if (current) fillRouterProviderForm(current);
      codexMateRouterProviderStatus = { status: "ok", message: result?.message || "供应商已保存。" };
      showToast(result?.message || "供应商已保存。", null);
    } catch (error) {
      codexMateRouterProviderStatus = { status: "failed", message: bridgeErrorMessage(error, "供应商保存失败") };
      showToast(codexMateRouterProviderStatus.message, null);
    }
    renderRouterProviders();
  }

  async function discoverCodexMateRouterProvider(providerId) {
    if (!providerId) return;
    codexMateRouterProviderStatus = { status: "saving", message: `正在读取 ${providerId} 的模型列表…` };
    renderRouterProviders();
    try {
      const result = await withTimeout(
        postJson("/model-router/provider/discover", { provider_id: providerId }),
        bridgeFallbackTimeoutMs("/model-router/provider/discover"),
        "模型列表读取超时"
      );
      if (result?.status === "failed") throw new Error(result?.message || "模型列表读取失败");
      await checkCodexMateRouterProviders();
      codexMateRouterProviderEditingId = providerId;
      const current = routerProviderById(providerId);
      if (current) fillRouterProviderForm(current);
      codexMateRouterProviderStatus = { status: "ok", message: result?.message || "模型列表已更新。" };
      showToast(result?.message || "模型列表已更新。", null);
    } catch (error) {
      codexMateRouterProviderStatus = { status: "failed", message: bridgeErrorMessage(error, "模型列表读取失败") };
      showToast(codexMateRouterProviderStatus.message, null);
    }
    renderRouterProviders();
  }

  async function deleteCodexMateRouterProvider(providerId) {
    if (!providerId || !(await confirmDelete(providerId, "第三方模型供应商", "config.toml 会先自动备份。"))) return;
    codexMateRouterProviderStatus = { status: "saving", message: `正在删除 ${providerId}…` };
    renderRouterProviders();
    try {
      const result = await withTimeout(
        postJson("/model-router/provider/delete", { provider_id: providerId }),
        bridgeFallbackTimeoutMs("/model-router/provider/delete"),
        "供应商删除超时"
      );
      if (result?.status === "failed") throw new Error(result?.message || "供应商删除失败");
      if (codexMateRouterProviderEditingId === providerId) newRouterProviderForm();
      await checkCodexMateRouterProviders();
      codexMateRouterProviderStatus = { status: "ok", message: result?.message || "供应商已删除。" };
      showToast(result?.message || "供应商已删除。", null);
    } catch (error) {
      codexMateRouterProviderStatus = { status: "failed", message: bridgeErrorMessage(error, "供应商删除失败") };
      showToast(codexMateRouterProviderStatus.message, null);
    }
    renderRouterProviders();
  }

  async function undoCodexMateRouterProvider() {
    codexMateRouterProviderStatus = { status: "saving", message: "正在恢复上一次 provider 配置…" };
    renderRouterProviders();
    try {
      const result = await withTimeout(
        postJson("/model-router/provider/undo", {}),
        bridgeFallbackTimeoutMs("/model-router/provider/undo"),
        "配置恢复超时"
      );
      if (result?.status === "failed") throw new Error(result?.message || "配置恢复失败");
      codexMateRouterProviderEditingId = "";
      await checkCodexMateRouterProviders();
      newRouterProviderForm();
      codexMateRouterProviderStatus = { status: "ok", message: result?.message || "上一次 provider 配置已恢复。" };
      showToast(result?.message || "上一次 provider 配置已恢复。", null);
    } catch (error) {
      codexMateRouterProviderStatus = { status: "failed", message: bridgeErrorMessage(error, "配置恢复失败") };
      showToast(codexMateRouterProviderStatus.message, null);
    }
    renderRouterProviders();
  }

  let codexMateBackendStatus = { status: "checking", message: "正在检查后端…" };

  function renderBackendStatus() {
    const status = codexMateBackendStatus.status || "failed";
    document.querySelectorAll("[data-codex-mate-backend-status]").forEach((node) => {
      node.dataset.status = status;
      node.textContent = codexMateBackendStatus.message || (status === "ok" ? "后端已连接" : "未连接");
    });
    document.querySelectorAll("[data-codex-mate-backend-indicator]").forEach((node) => {
      node.dataset.status = status;
      node.setAttribute("title", status === "ok" ? "后端已连接" : status === "checking" ? "正在检查后端" : "未连接");
    });
  }

  async function checkBackendStatus() {
    codexMateBackendStatus = { status: "checking", message: "正在检查后端…" };
    renderBackendStatus();
    try {
      const result = await withTimeout(postJson("/backend/status", {}), 2500, "后端检查超时");
      codexMateBackendStatus = result?.status === "ok"
        ? { status: "ok", message: result.message || "后端已连接" }
        : { status: "failed", message: result?.message || "未连接" };
    } catch (error) {
      codexMateBackendStatus = { status: "failed", message: bridgeErrorMessage(error, "未连接") };
    }
    renderBackendStatus();
  }

  function updateStatusText(payload, fallback) {
    const message = payload?.message || fallback;
    const latest = payload?.latest_version && payload.latest_version !== codexMateVersion ? `（${payload.latest_version}）` : "";
    return `${message || ""}${latest}`.trim();
  }

  function renderUpdateState(payload) {
    const status = document.querySelector("[data-codex-mate-update-status]");
    const updateButton = document.querySelector("[data-codex-mate-run-update]");
    if (!status || !updateButton) return;
    const canUpdate = !!payload?.can_update;
    status.textContent = updateStatusText(payload, "点击检查更新。");
    updateButton.hidden = !canUpdate;
    updateButton.disabled = false;
  }

  function bridgeErrorMessage(error, fallback) {
    const message = error?.message || String(error || "");
    if (/Codex Mate bridge timeout|Codex MenuMux bridge timeout|bridge timeout/i.test(message)) {
      return "Codex MenuMux 桥接超时，请重新打开 Codex，或重新运行 Codex MenuMux 安装程序。";
    }
    if (/bridge binding unavailable/i.test(message)) {
      return "Codex MenuMux 桥接未连接，请重新打开 Codex，或重新运行 Codex MenuMux 安装程序。";
    }
    return message || fallback;
  }

  function withTimeout(promise, timeoutMs, timeoutMessage) {
    let timeoutId = null;
    const timeout = new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
  }

  function bridgeFallbackTimeoutMs(path) {
    if (path === "/backend/status") return 700;
    if (path === "/model-router/providers") return 1200;
    if (path === "/model-router/provider/discover") return 30000;
    if (path.startsWith("/model-router/provider/")) return 10000;
    return 2500;
  }

  function retryableUpdateResult(result) {
    if (result?.status === "failed" && !("can_update" in result)) {
      return { ...result, can_update: true };
    }
    return result;
  }

  async function checkCodexMateUpdate(button) {
    button.disabled = true;
    renderUpdateState({ message: "正在检查更新...", can_update: false });
    try {
      const result = await withTimeout(postJson("/check-update", {}), 15000, "检查更新超时，请稍后重试。");
      renderUpdateState(result);
    } catch (error) {
      renderUpdateState({ status: "failed", message: bridgeErrorMessage(error, "检查更新失败，请稍后重试。"), can_update: false });
    } finally {
      button.disabled = false;
    }
  }

  async function runCodexMateUpdate(button) {
    button.disabled = true;
    renderUpdateState({ message: "正在更新，请稍候...", can_update: true });
    try {
      const result = await withTimeout(postJson("/update", {}), 180000, "更新超时，请稍后重试。");
      renderUpdateState(retryableUpdateResult(result));
      showToast(result.message || (result.status === "updated" ? "更新完成" : "更新失败"), null);
    } catch (error) {
      const message = bridgeErrorMessage(error, "更新失败，请稍后重试。");
      renderUpdateState({ status: "failed", message, can_update: true });
      showToast(message, null);
    } finally {
      button.disabled = false;
    }
  }

  function renderCodexMateMenu() {
    const settings = codexMateSettings();
    document.querySelectorAll(".codex-mate-toggle[data-codex-mate-setting]").forEach((button) => {
      const key = button.getAttribute("data-codex-mate-setting");
      button.dataset.enabled = String(!!settings[key]);
    });
  }

  function setCodexMateActiveTab(tab) {
    const nextTab = tab === "features" || tab === "system" ? tab : "connect";
    document.querySelectorAll(".codex-mate-tabs").forEach((node) => {
      node.dataset.activeTab = nextTab;
    });
    document.querySelectorAll("[data-codex-mate-tab]").forEach((button) => {
      const active = button.getAttribute("data-codex-mate-tab") === nextTab;
      button.dataset.active = String(active);
      button.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll("[data-codex-mate-tab-panel]").forEach((panel) => {
      panel.hidden = panel.getAttribute("data-codex-mate-tab-panel") !== nextTab;
    });
  }

  function openCodexMateModal() {
    document.querySelectorAll(".codex-mate-modal-overlay").forEach((node) => node.remove());
    document.querySelectorAll('[data-codex-mate-dialog="true"]').forEach((node) => node.remove());
    const settings = codexMateSettings();
    const overlay = document.createElement("div");
    overlay.className = "codex-mate-modal-overlay";
    overlay.innerHTML = `
      <div class="codex-mate-modal-content" role="dialog" aria-modal="true" aria-label="Codex MenuMux">
        <div class="codex-mate-modal-header">
          <div class="codex-mate-modal-title"><span class="codex-mate-backend-indicator" data-codex-mate-backend-indicator="true" data-status="checking"></span>Codex MenuMux ${codexMateVersion}</div>
          <button type="button" class="codex-mate-modal-close" aria-label="关闭">×</button>
        </div>
        <div class="codex-mate-modal-body">
          <div class="codex-mate-tabs" role="tablist" aria-label="Codex MenuMux 分区" data-active-tab="connect">
            <button type="button" class="codex-mate-tab" data-codex-mate-tab="connect" data-active="true" aria-selected="true">连接设置</button>
            <button type="button" class="codex-mate-tab" data-codex-mate-tab="features" data-active="false" aria-selected="false">会话功能</button>
            <button type="button" class="codex-mate-tab" data-codex-mate-tab="system" data-active="false" aria-selected="false">系统工具</button>
          </div>
          <div class="codex-mate-tab-panel" data-codex-mate-tab-panel="connect">
            <div class="codex-mate-mode-row">
              <div class="codex-mate-mode-header">
                <div class="codex-mate-mode-title">第三方模型供应商</div>
                <div class="codex-mate-mode-description">直接在 Codex MenuMux 中新增、修改或删除；不依赖外部切换工具。</div>
              </div>
              <div class="codex-mate-router-provider-card">
                <div class="codex-mate-router-provider-header">
                  <div>
                    <div class="codex-mate-router-provider-title">原生模型菜单供应商</div>
                    <div class="codex-mate-router-provider-description">地址和 API Key 保存后立即生效；供应商或模型列表变化需重启 Codex 才会更新菜单。</div>
                  </div>
                  <div class="codex-mate-router-provider-actions">
                    <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-new="true">新建</button>
                    <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-refresh="true">刷新</button>
                    <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-undo="true">撤销上次修改</button>
                  </div>
                </div>
                <div class="codex-mate-router-provider-status" data-codex-mate-router-provider-status="true" data-status="checking">正在读取第三方模型供应商…</div>
                <div class="codex-mate-router-provider-list" data-codex-mate-router-provider-list="true"></div>
                <div class="codex-mate-router-provider-editor">
                  <div class="codex-mate-router-provider-grid">
                    <label class="codex-mate-router-provider-field"><span>Provider ID</span><input data-codex-mate-router-provider-field="id" autocomplete="off" spellcheck="false" placeholder="例如 my-relay"></label>
                    <label class="codex-mate-router-provider-field"><span>显示名称</span><input data-codex-mate-router-provider-field="name" autocomplete="off" spellcheck="false" placeholder="例如 我的中转站"></label>
                    <label class="codex-mate-router-provider-field" data-wide="true"><span>Base URL</span><input data-codex-mate-router-provider-field="base_url" autocomplete="off" spellcheck="false" placeholder="https://example.com/v1"></label>
                    <label class="codex-mate-router-provider-field" data-wide="true"><span>API Key</span><input data-codex-mate-router-provider-field="api_key" type="password" autocomplete="off" spellcheck="false" placeholder="粘贴 API Key"></label>
                    <label class="codex-mate-router-provider-field" data-wide="true"><span>模型列表（每行一个，也可用逗号分隔）</span><textarea data-codex-mate-router-provider-field="models" spellcheck="false" placeholder="gpt-5.5&#10;claude-sonnet-4-5"></textarea></label>
                  </div>
                  <div class="codex-mate-router-provider-note">编辑时 Provider ID 不可改名；如需改名，请新建后再删除旧项。Wire API 固定为 Responses。</div>
                  <div class="codex-mate-router-provider-actions">
                    <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-cancel="true">清空表单</button>
                    <button type="button" class="codex-mate-action-button" data-codex-mate-router-provider-save="true">新增供应商</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div class="codex-mate-tab-panel" data-codex-mate-tab-panel="features" hidden>
            <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">会话删除</div><div class="codex-mate-row-description">在会话列表悬停显示删除按钮，并支持撤销。</div></div>
            <button type="button" class="codex-mate-toggle" data-codex-mate-setting="sessionDelete"><span></span></button>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">Markdown 导出</div><div class="codex-mate-row-description">在会话列表悬停显示导出按钮，把本地 rollout 导出为 Markdown。</div></div>
            <button type="button" class="codex-mate-toggle" data-codex-mate-setting="markdownExport"><span></span></button>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">会话移动</div><div class="codex-mate-row-description">在会话列表悬停显示移动按钮，可移到普通对话或其他项目。</div></div>
            <button type="button" class="codex-mate-toggle" data-codex-mate-setting="projectMove"><span></span></button>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">滚动位置恢复</div><div class="codex-mate-row-description">切换会话时记住上次阅读位置。</div></div>
            <button type="button" class="codex-mate-toggle" data-codex-mate-setting="threadScrollRestore"><span></span></button>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">原生菜单栏位置</div><div class="codex-mate-row-description">把 Codex MenuMux 菜单插入顶部原生菜单栏；默认关闭以避免页面重渲染冲突。</div></div>
            <button type="button" class="codex-mate-toggle" data-codex-mate-setting="nativeMenuPlacement"><span></span></button>
          </div>
          </div>
          <div class="codex-mate-tab-panel" data-codex-mate-tab-panel="system" hidden>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">后端连接</div><div class="codex-mate-backend-label" data-codex-mate-backend-status="true" data-status="checking">正在检查后端…</div></div>
            <button type="button" class="codex-mate-action-button" data-codex-mate-check-backend="true">刷新</button>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">软件更新</div><div class="codex-mate-row-description" data-codex-mate-update-status="true">从本项目的 GitHub Releases 检查新版本。下载和安装前会再次提示，更新后可能需要重启桌面应用。</div></div>
            <div class="codex-mate-actions">
              <button type="button" class="codex-mate-action-button" data-codex-mate-check-update="true">检查更新</button>
              <button type="button" class="codex-mate-action-button" data-codex-mate-run-update="true" hidden>一键更新</button>
            </div>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">关于 Codex MenuMux</div><div class="codex-mate-about">Codex MenuMux 是面向 Codex 桌面应用的非官方社区工具，通过外部启动器和本地 Responses 路由器工作，不修改应用程序包。项目基于 MIT 许可的 Codex Mate 修改，与 OpenAI 及原项目维护者均无隶属或背书关系。<br>GitHub: <a href="https://github.com/xizixia/Codex-MenuMux" target="_blank" rel="noreferrer">https://github.com/xizixia/Codex-MenuMux</a></div></div>
          </div>
          <div class="codex-mate-row">
            <div><div class="codex-mate-row-title">反馈问题</div><div class="codex-mate-row-description">打开 Codex MenuMux 的 GitHub Issues。提交前请先导出脱敏诊断包，并确认其中不含 API Key 或个人对话。</div></div>
            <button type="button" class="codex-mate-issue-button" data-codex-mate-issue="true">打开 Issues</button>
          </div>
          </div>
        </div>
      </div>
    `;
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay || closestElement(event.target, ".codex-mate-modal-close")) {
        overlay.remove();
        return;
      }
      const issueButton = closestElement(event.target, "[data-codex-mate-issue]");
      if (issueButton) {
        const issueUrl = "https://github.com/xizixia/Codex-MenuMux/issues/new/choose";
        window.open(issueUrl, "_blank");
        return;
      }
      const checkUpdateButton = closestElement(event.target, "[data-codex-mate-check-update]");
      if (checkUpdateButton) {
        checkCodexMateUpdate(checkUpdateButton);
        return;
      }
      const runUpdateButton = closestElement(event.target, "[data-codex-mate-run-update]");
      if (runUpdateButton) {
        runCodexMateUpdate(runUpdateButton);
        return;
      }
      const checkBackendButton = closestElement(event.target, "[data-codex-mate-check-backend]");
      if (checkBackendButton) {
        void checkBackendStatus();
        return;
      }
      const tabButton = closestElement(event.target, "[data-codex-mate-tab]");
      if (tabButton) {
        setCodexMateActiveTab(tabButton.getAttribute("data-codex-mate-tab"));
        return;
      }
      const routerProviderRefreshButton = closestElement(event.target, "[data-codex-mate-router-provider-refresh]");
      if (routerProviderRefreshButton) {
        void checkCodexMateRouterProviders();
        return;
      }
      const routerProviderNewButton = closestElement(event.target, "[data-codex-mate-router-provider-new], [data-codex-mate-router-provider-cancel]");
      if (routerProviderNewButton) {
        newRouterProviderForm();
        return;
      }
      const routerProviderUndoButton = closestElement(event.target, "[data-codex-mate-router-provider-undo]");
      if (routerProviderUndoButton) {
        void undoCodexMateRouterProvider();
        return;
      }
      const routerProviderSaveButton = closestElement(event.target, "[data-codex-mate-router-provider-save]");
      if (routerProviderSaveButton) {
        void saveCodexMateRouterProvider();
        return;
      }
      const routerProviderEditButton = closestElement(event.target, "[data-codex-mate-router-provider-edit]");
      if (routerProviderEditButton) {
        const provider = routerProviderById(routerProviderEditButton.getAttribute("data-codex-mate-router-provider-edit") || "");
        if (provider) fillRouterProviderForm(provider);
        return;
      }
      const routerProviderDiscoverButton = closestElement(event.target, "[data-codex-mate-router-provider-discover]");
      if (routerProviderDiscoverButton) {
        void discoverCodexMateRouterProvider(routerProviderDiscoverButton.getAttribute("data-codex-mate-router-provider-discover") || "");
        return;
      }
      const routerProviderDeleteButton = closestElement(event.target, "[data-codex-mate-router-provider-delete]");
      if (routerProviderDeleteButton) {
        void deleteCodexMateRouterProvider(routerProviderDeleteButton.getAttribute("data-codex-mate-router-provider-delete") || "");
        return;
      }
      const toggle = closestElement(event.target, "[data-codex-mate-setting]");
      if (!toggle) return;
      const key = toggle.getAttribute("data-codex-mate-setting");
      setCodexMateSetting(key, !codexMateSettings()[key]);
    }, true);
    overlay.querySelector(".codex-mate-modal-close")?.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      overlay.remove();
    }, true);
    overlay.addEventListener("keydown", (event) => {
      if (event.key === "Escape") overlay.remove();
    }, true);
    document.body.appendChild(overlay);
    overlay.querySelector(".codex-mate-modal-close")?.focus?.({ preventScroll: true });
    setCodexMateActiveTab("connect");
    renderCodexMateMenu();
    newRouterProviderForm();
    renderRouterProviders();
    renderBackendStatus();
    void checkCodexMateRouterProviders();
    void checkBackendStatus();
  }

  function findNativeMenuInsertionPoint() {
    if (!codexMateSettings().nativeMenuPlacement) return null;
    const header = document.querySelector(".app-header-tint");
    const directGroup = header?.querySelector(".ms-auto.flex.shrink-0.items-center.gap-1\\.5");
    if (directGroup?.querySelectorAll("button").length >= 2) {
      const buttons = Array.from(directGroup.querySelectorAll("button")).filter((button) => !button.closest(`#${codexMateMenuId}`));
      return { parent: directGroup, before: buttons[0] || null, nativeButtonClass: buttons[buttons.length - 1]?.className || "" };
    }
    const rightGroups = Array.from(header?.querySelectorAll("div") || []).filter((group) => {
      const className = group.className?.toString() || "";
      if (!/\bms-auto\b/.test(className) || !/\bflex\b/.test(className) || !/\bitems-center\b/.test(className)) return false;
      const rect = group.getBoundingClientRect?.();
      if (!rect || rect.width <= 0 || rect.height <= 0 || rect.top < 4 || rect.top > 18 || rect.left < window.innerWidth * 0.55 || rect.right > window.innerWidth - 24) return false;
      const style = window.getComputedStyle?.(group);
      if (style?.visibility === "hidden" || style?.display === "none") return false;
      return group.querySelectorAll("button").length >= 2;
    });
    const menuBar = rightGroups.sort((left, right) => right.getBoundingClientRect().left - left.getBoundingClientRect().left)[0];
    if (!menuBar) return null;
    const buttons = Array.from(menuBar.querySelectorAll("button")).filter((button) => !button.closest(`#${codexMateMenuId}`));
    return { parent: menuBar, before: buttons[0] || null, nativeButtonClass: buttons[buttons.length - 1]?.className || "" };
  }

  function removeDuplicateCodexMateMenus(keep) {
    document.querySelectorAll(`#${codexMateMenuId}, [data-codex-mate-menu="true"]`).forEach((node) => {
      if (node !== keep) node.remove();
    });
    Array.from(document.querySelectorAll("button")).forEach((button) => {
      const label = (button.textContent || "").trim();
      if ((label.startsWith("Codex MenuMux") || label === "MenuMux" || label.startsWith("Codex Mate")) && !button.closest(`#${codexMateMenuId}`)) {
        button.remove();
      }
    });
  }

  function configureCodexMateTrigger(menu, trigger, nativeButtonClass) {
    if (!trigger) return;
    trigger.className = "codex-mate-toolbar-button codex-mate-trigger";
    trigger.textContent = "MenuMux";
    trigger.dataset.codexMateCompact = "false";
    trigger.setAttribute("aria-label", `Codex MenuMux ${codexMateVersion}`);
    trigger.setAttribute("title", `Codex MenuMux ${codexMateVersion}`);
    if (trigger.dataset.codexMateTriggerInstalled === codexMateTriggerInstalled) return;
    trigger.dataset.codexMateTriggerInstalled = codexMateTriggerInstalled;
    ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach((eventName) => {
      trigger.addEventListener(eventName, (event) => {
        event.stopPropagation();
        event.stopImmediatePropagation?.();
      }, true);
    });
    trigger.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      openCodexMateModal();
    }, true);
  }

  function visibleElements(selector) {
    return Array.from(document.querySelectorAll(selector)).filter((element) => {
      const rect = element.getBoundingClientRect?.();
      if (!rect || rect.width <= 0 || rect.height <= 0) return false;
      if (rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) return false;
      const style = window.getComputedStyle?.(element);
      return style?.visibility !== "hidden" && style?.display !== "none";
    });
  }

  function visibleRightPanelLeft() {
    const panels = visibleElements("[role='tabpanel'], .absolute.top-0.bottom-0.left-0").filter((panel) => {
      const rect = panel.getBoundingClientRect?.();
      return rect
        && rect.left > window.innerWidth * 0.35
        && rect.top <= 90
        && rect.height > 160
        && rect.width > 180;
    });
    const rects = panels.map((panel) => panel.getBoundingClientRect());
    if (!rects.length) return null;
    return Math.min(...rects.map((rect) => rect.left));
  }

  function floatingMenuLeft(menu, panelLeft) {
    const menuWidth = Math.max(58, Math.ceil(menu.getBoundingClientRect?.().width || 58));
    const margin = 8;
    const lowerBound = Math.max(8, Math.round(panelLeft) + margin);
    const upperBound = Math.max(lowerBound + menuWidth, Math.round(window.innerWidth) - margin);
    const occupied = visibleElements("button, [role='button']")
      .filter((button) => !button.closest(`#${codexMateMenuId}`))
      .map((button) => button.getBoundingClientRect())
      .filter((rect) => rect.top < 44 && rect.bottom > 0 && rect.right > lowerBound && rect.left < upperBound)
      .map((rect) => ({
        left: Math.max(lowerBound, Math.floor(rect.left) - 4),
        right: Math.min(upperBound, Math.ceil(rect.right) + 4),
      }))
      .sort((left, right) => right.left - left.left);
    let cursor = upperBound;
    for (const rect of occupied) {
      if (cursor - rect.right >= menuWidth) return cursor - menuWidth;
      cursor = Math.min(cursor, rect.left - margin);
    }
    if (cursor - lowerBound >= menuWidth) return cursor - menuWidth;
    return lowerBound;
  }

  function placeCodexMateMenu(menu, insertionPoint) {
    const panelLeft = visibleRightPanelLeft();
    if (panelLeft !== null) {
      menu.className = "codex-mate-menu-floating";
      menu.style.left = `${floatingMenuLeft(menu, panelLeft)}px`;
      menu.style.right = "auto";
      if (menu.parentElement !== document.documentElement) document.documentElement.appendChild(menu);
      return;
    }
    menu.style.left = "";
    menu.style.right = "";
    if (insertionPoint) {
      menu.className = "";
      const safeBefore = insertionPoint.before?.parentElement === insertionPoint.parent ? insertionPoint.before : null;
      if (menu.parentElement !== insertionPoint.parent) {
        insertionPoint.parent.insertBefore(menu, safeBefore);
      }
    } else {
      menu.className = "codex-mate-menu-floating";
      if (menu.parentElement !== document.documentElement) document.documentElement.appendChild(menu);
    }
  }

  function installCodexMateMenu() {
    const existing = document.getElementById(codexMateMenuId);
    removeDuplicateCodexMateMenus(existing);
    let insertionPoint = findNativeMenuInsertionPoint();
    if (existing && existing.dataset.codexMateMenuVersion !== codexMateMenuVersion) {
      existing.remove();
      insertionPoint = findNativeMenuInsertionPoint();
    } else if (existing && existing.isConnected) {
      configureCodexMateTrigger(existing, existing.querySelector("button"), insertionPoint?.nativeButtonClass || "");
      placeCodexMateMenu(existing, insertionPoint);
      removeDuplicateCodexMateMenus(existing);
      return;
    }
    const menu = document.createElement("div");
    menu.id = codexMateMenuId;
    menu.dataset.codexMateMenu = "true";
    menu.dataset.codexMateMenuVersion = codexMateMenuVersion;
    ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach((eventName) => {
      menu.addEventListener(eventName, (event) => {
        event.stopPropagation();
      }, true);
    });
    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.textContent = "MenuMux";
    const nativeButtonClass = insertionPoint?.nativeButtonClass || "codex-mate-trigger";
    configureCodexMateTrigger(menu, trigger, nativeButtonClass);
    menu.appendChild(trigger);
    placeCodexMateMenu(menu, insertionPoint);
    removeDuplicateCodexMateMenus(menu);
  }

  function codexAppAssetUrl(namePart) {
    const urls = [
      ...Array.from(document.scripts || []).map((script) => script.src),
      ...Array.from(document.querySelectorAll("link[href]") || []).map((link) => link.href),
      ...performance.getEntriesByType("resource").map((entry) => entry.name),
    ].filter(Boolean);
    return urls.find((url) => url.includes("/assets/") && url.includes(namePart) && url.split("?")[0].endsWith(".js")) || "";
  }

  async function loadCodexAppModule(namePart) {
    if (!codexMateModulePromises.has(namePart)) {
      const promise = Promise.resolve().then(async () => {
        const url = codexAppAssetUrl(namePart);
        if (!url) throw new Error(`Codex asset not found: ${namePart}`);
        return await import(url);
      }).catch((error) => {
        codexMateModulePromises.delete(namePart);
        throw error;
      });
      codexMateModulePromises.set(namePart, promise);
    }
    return await codexMateModulePromises.get(namePart);
  }

  function appServerRequestMethod(method, params) {
    if (method === "send-cli-request-for-host" && params?.method) return String(params.method || "");
    return String(method || "");
  }

  function isThreadListRequest(method, params) {
    return appServerRequestMethod(method, params) === "thread/list";
  }

  function patchThreadListRequestParams(method, params) {
    if (!codexMateModelRouterEnabled || !isThreadListRequest(method, params)) return params;
    if (method === "send-cli-request-for-host") {
      const nestedParams = params?.params;
      const nextNestedParams = nestedParams && typeof nestedParams === "object" && !Array.isArray(nestedParams)
        ? { ...nestedParams, modelProviders: [] }
        : { modelProviders: [] };
      return { ...(params || {}), params: nextNestedParams };
    }
    return { ...(params || {}), modelProviders: [] };
  }

  function patchAppServerThreadListClient(client) {
    if (!client || typeof client.sendRequest !== "function") return false;
    if (client.__codexMateThreadListPatch === codexMateThreadListPatchVersion) return true;
    const originalSendRequest = client.__codexMateThreadListOriginalSendRequest || client.sendRequest.bind(client);
    client.__codexMateThreadListOriginalSendRequest = originalSendRequest;
    client.sendRequest = async function codexMateThreadListPatchedSendRequest(method, params, options) {
      return await originalSendRequest(method, patchThreadListRequestParams(method, params), options);
    };
    client.__codexMateThreadListPatch = codexMateThreadListPatchVersion;
    return true;
  }

  function installThreadListRequestPatch() {
    if (!codexMateModelRouterEnabled) return;
    if (window.__codexMateThreadListRequestPatch === codexMateThreadListPatchVersion) return;
    const patch = async () => {
      try {
        const module = await loadCodexAppModule("app-server-manager-signals-");
        const candidates = Object.values(module).filter((value) => value && typeof value === "object");
        let patchedCount = 0;
        for (const candidate of candidates) {
          if (patchAppServerThreadListClient(candidate)) patchedCount += 1;
          if (typeof candidate.sendRequest !== "function" && typeof candidate.get === "function") {
            try {
              if (patchAppServerThreadListClient(candidate.get())) patchedCount += 1;
            } catch {
            }
          }
        }
        if (patchedCount > 0) {
          window.__codexMateThreadListRequestPatch = codexMateThreadListPatchVersion;
        }
      } catch (error) {
        window.__codexMateThreadListPatchFailures = window.__codexMateThreadListPatchFailures || [];
        window.__codexMateThreadListPatchFailures.push(String(error?.stack || error));
      }
    };
    void patch();
  }

  let cachedSessionRows = [];
  let cachedSessionRowsAt = 0;

  function sessionRows(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && now - cachedSessionRowsAt < 150) {
      cachedSessionRows = cachedSessionRows.filter((row) => row.isConnected);
      if (cachedSessionRows.length > 0) return cachedSessionRows;
    }

    cachedSessionRows = Array.from(document.querySelectorAll('[data-app-action-sidebar-thread-id]'));
    cachedSessionRowsAt = now;
    return cachedSessionRows;
  }

  function archivePageHintVisible() {
    if (window.location.href.includes("archive")) return true;
    if (document.querySelector('[data-codex-archive-page-row="true"], [data-codex-archive-delete-all]')) return true;
    const archiveNav = document.querySelector('button[aria-label="已归档对话"], button[aria-label="Archived conversations"]');
    if (archiveNav?.className?.includes?.("bg-token-list-hover-background")) return true;
    return !!Array.from(document.querySelectorAll("h1, h2, h3")).find((element) => (element.textContent || "").trim() === "已归档对话");
  }

  function archivedPageRows() {
    if (!archivePageHintVisible()) return [];
    const rows = Array.from(document.querySelectorAll("button")).filter((button) => (button.textContent || "").trim() === "取消归档").map((button) => button.closest(".flex.w-full.items-center.justify-between") || button.parentElement).filter(Boolean);
    rows.forEach((row) => {
      row.dataset.codexArchivePageRow = "true";
      row.setAttribute("data-codex-archive-page-row", "true");
    });
    return rows;
  }

  function archivedSessionRows() {
    if (!archivePageHintVisible()) return [];
    return sessionRows().filter((row) => row.querySelector('button[aria-label="取消归档对话"]') || row.outerHTML.includes("取消归档") || row.outerHTML.includes("unarchive"));
  }

  function archivedRows() {
    if (!archivePageHintVisible()) return [];
    return [...archivedSessionRows(), ...archivedPageRows()];
  }

  function archivedPageVisible() {
    return archivePageHintVisible() && archivedRows().length > 0;
  }

  function sessionRefFromRow(row) {
    const href = row.getAttribute("href") || row.querySelector("a")?.getAttribute("href") || "";
    const idMatch = href.match(/(?:session|conversation|thread)[=/:-]([A-Za-z0-9_.-]+)/i) || href.match(/([A-Za-z0-9_-]{8,})$/);
    const codexThreadId = row.getAttribute("data-app-action-sidebar-thread-id") || "";
    const fallbackId = row.getAttribute("data-session-id") || row.getAttribute("data-testid") || "";
    const sessionId = codexThreadId || (idMatch && idMatch[1]) || fallbackId;
    const titleNode = row.querySelector('[data-thread-title]');
    const title = ((titleNode || row).textContent || "Untitled session").replace("删除", "").trim().slice(0, 160);
    return { session_id: sessionId, title };
  }

  async function httpPostJson(path, payload) {
    try {
      const response = await fetch(`${helperBase}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload || {}),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        return { status: "failed", message: result?.message || result?.error || "请求失败" };
      }
      return result;
    } catch (_) {
      return { status: "failed", message: path === "/backend/status" ? "未连接" : "Codex MenuMux 后端未连接，请重新打开 Codex" };
    }
  }

  function helperHttpFallbackAllowed() {
    return !/^app:/i.test(String(window.location?.protocol || ""));
  }

  function bridgeUnavailableResult() {
    return { status: "failed", message: "bridge binding unavailable" };
  }

  async function postJson(path, payload) {
    if (helperHttpFallbackAllowed() && Date.now() < Number(window.__codexMateBridgeDisabledUntil || 0)) {
      return await httpPostJson(path, payload);
    }
    if (!window.__codexMateBridge) {
      if (!helperHttpFallbackAllowed()) return bridgeUnavailableResult();
      return await httpPostJson(path, payload);
    }
    let bridgeFailure = null;
    try {
      const result = await withTimeout(window.__codexMateBridge(path, payload), bridgeFallbackTimeoutMs(path), "Codex MenuMux bridge timeout");
      if (result?.status !== "failed" || !/Unknown bridge path|bridge timeout|bridge binding unavailable|后端未连接/i.test(String(result?.message || ""))) {
        return result;
      }
      bridgeFailure = result;
    } catch (error) {
      bridgeFailure = { status: "failed", message: error?.message || "Codex MenuMux bridge timeout" };
      if (helperHttpFallbackAllowed()) window.__codexMateBridgeDisabledUntil = Date.now() + 10000;
      // Fall through to the HTTP helper when the in-page bridge is stale or wedged.
    }
    if (!helperHttpFallbackAllowed()) return bridgeFailure || bridgeUnavailableResult();
    const httpResult = await httpPostJson(path, payload);
    if (
      bridgeFailure
      && httpResult?.status === "failed"
      && /Codex Mate 后端未连接|Codex MenuMux 后端未连接|未连接/i.test(String(httpResult?.message || ""))
    ) {
      return bridgeFailure;
    }
    return httpResult;
  }

  function downloadMarkdown(filename, markdown) {
    if (!filename || typeof markdown !== "string") throw new Error("导出结果不完整");
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportMarkdown(ref) {
    try {
      const result = await postJson("/export-markdown", ref);
      if (result.status === "exported" && result.filename && typeof result.markdown === "string") {
        downloadMarkdown(result.filename, result.markdown);
        showToast(result.message || "导出成功", null);
        return;
      }
      showToast(result.message || "导出失败", null);
    } catch (error) {
      showToast(`导出失败：${error?.message || error}`, null);
    }
  }

  function numericTimestamp(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric > 0 ? numeric : 0;
  }

  function timestampValueToMs(value) {
    const timestamp = numericTimestamp(value);
    if (!timestamp) return 0;
    return timestamp < 1000000000000 ? timestamp * 1000 : timestamp;
  }

  function timestampMsFromPayload(payload) {
    return numericTimestamp(payload?.updated_at_ms) || timestampValueToMs(payload?.updated_at) || numericTimestamp(payload?.created_at_ms);
  }

  function sidebarRelativeTimeLabel(timestampMs, nowMs = Date.now()) {
    const timestamp = numericTimestamp(timestampMs);
    if (!timestamp) return "";
    const diff = Math.max(0, nowMs - timestamp);
    const minute = 60 * 1000;
    const hour = 60 * minute;
    const day = 24 * hour;
    const month = 30 * day;
    const year = 365 * day;
    if (diff < minute) return "刚刚";
    if (diff < hour) return `${Math.max(1, Math.floor(diff / minute))} 分`;
    if (diff < day) return `${Math.floor(diff / hour)} 小时`;
    if (diff < month) return `${Math.floor(diff / day)} 天`;
    if (diff < year) return `${Math.floor(diff / month)} 月`;
    return `${Math.floor(diff / year)} 年`;
  }

  function sidebarTimeNode(row) {
    const nodes = Array.from(row?.querySelectorAll?.(".tabular-nums") || []);
    return nodes.find((node) => /^(?:刚刚|\d+\s*(?:分|小时|天|月|年))$/.test(String(node.textContent || "").trim()))
      || nodes.find((node) => String(node.textContent || "").trim())
      || null;
  }

  function sortKeyMapFromResult(result) {
    const byId = new Map();
    if (result?.status !== "ok" || !Array.isArray(result?.sort_keys)) return byId;
    result.sort_keys.forEach((item) => {
      const key = projectMoveSessionKey(String(item?.session_id || ""));
      if (key) byId.set(key, item);
    });
    return byId;
  }

  function projectMoveSessionKey(sessionId) {
    const variants = threadIdVariants(sessionId);
    const bareId = variants.find((id) => !id.startsWith("local:"));
    return bareId || variants[0] || "";
  }

  function uuidV7TimestampMs(sessionId) {
    const id = projectMoveSessionKey(sessionId).replaceAll("-", "");
    if (!/^[0-9a-fA-F]{12}/.test(id)) return 0;
    const timestamp = Number.parseInt(id.slice(0, 12), 16);
    return Number.isFinite(timestamp) ? timestamp : 0;
  }

  function sortMsForSession(sessionId, preferredValue) {
    return numericTimestamp(preferredValue) || uuidV7TimestampMs(sessionId);
  }

  function normalizeWorkspacePath(path) {
    const normalized = String(path || "").trim().replace(/\\/g, "/").replace(/\/+$/, "");
    return normalized || String(path || "").trim();
  }

  function sameWorkspacePath(left, right) {
    const leftPath = normalizeWorkspacePath(left);
    const rightPath = normalizeWorkspacePath(right);
    return !!leftPath && !!rightPath && leftPath === rightPath;
  }

  function displayProjectName(path) {
    const trimmed = String(path || "").replace(/\/+$/, "");
    return trimmed.split(/[\\/]+/).filter(Boolean).pop() || trimmed || "未命名项目";
  }

  function projectsSection() {
    return document.querySelector('[data-app-action-sidebar-section-heading="Projects"]');
  }

  function chatsSection() {
    return document.querySelector('[data-app-action-sidebar-section-heading="Chats"]');
  }

  function projectRowListItem(projectRow) {
    return projectRow.closest?.('[role="listitem"][aria-label]') || projectRow.closest?.('[role="listitem"]') || projectRow;
  }

  function nativeProjectTargets() {
    const section = projectsSection();
    const seen = new Set();
    const targets = [];
    Array.from(document.querySelectorAll("[data-app-action-sidebar-project-row]")).forEach((row) => {
      if (section && !section.contains(row)) return;
      const path = row.getAttribute("data-app-action-sidebar-project-id") || "";
      const normalizedPath = normalizeWorkspacePath(path);
      if (!normalizedPath || seen.has(normalizedPath)) return;
      const label = row.getAttribute("data-app-action-sidebar-project-label") || row.getAttribute("aria-label") || displayProjectName(path);
      seen.add(normalizedPath);
      targets.push({ kind: "project", label: String(label || displayProjectName(path)), description: path, path, normalizedPath, row, listItem: projectRowListItem(row) });
    });
    return targets;
  }

  function projectMoveTargets() {
    return [
      { kind: "projectless", label: "普通对话", description: "不属于任何项目", path: "", normalizedPath: "" },
      ...nativeProjectTargets().map((target) => ({
        kind: "project",
        label: target.label,
        description: target.description,
        path: target.path,
        normalizedPath: target.normalizedPath,
      })),
    ];
  }

  function readProjectMoveProjection() {
    try {
      const parsed = JSON.parse(localStorage.getItem(projectMoveProjectionKey) || "{}");
      const raw = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      const now = Date.now();
      const projection = {};
      Object.entries(raw).forEach(([key, value]) => {
        if (!value || typeof value !== "object") return;
        const sessionId = projectMoveSessionKey(value.sessionId || key);
        if (!sessionId) return;
        if (typeof value.at === "number" && now - value.at > projectMoveProjectionTtlMs) return;
        const kind = value.kind === "projectless" || value.targetKind === "projectless" ? "projectless" : "project";
        const path = String(value.path || value.targetCwd || "");
        if (kind === "project" && !path) return;
        projection[sessionId] = {
          sessionId,
          kind,
          label: String(value.label || value.targetLabel || (kind === "projectless" ? "普通对话" : displayProjectName(path))),
          description: String(value.description || path || "不属于任何项目"),
          path,
          normalizedPath: normalizeWorkspacePath(path),
          sortMs: sortMsForSession(sessionId, value.sortMs || value.updatedAtMs || value.updated_at_ms),
          sortMsTrusted: value.sortMsTrusted === true,
          at: typeof value.at === "number" ? value.at : now,
        };
      });
      return projection;
    } catch {
      return {};
    }
  }

  function writeProjectMoveProjection(projection) {
    try {
      localStorage.setItem(projectMoveProjectionKey, JSON.stringify(projection || {}));
    } catch (error) {
      window.__codexProjectMoveProjectionFailures = window.__codexProjectMoveProjectionFailures || [];
      window.__codexProjectMoveProjectionFailures.push(String(error?.stack || error));
    }
  }

  function saveProjectMoveProjection(ref, target, sortMs) {
    const sessionId = projectMoveSessionKey(ref.session_id);
    if (!sessionId || !target) return;
    const projection = readProjectMoveProjection();
    projection[sessionId] = {
      sessionId,
      kind: target.kind === "projectless" ? "projectless" : "project",
      label: target.label || (target.kind === "projectless" ? "普通对话" : displayProjectName(target.path)),
      description: target.description || target.path || "不属于任何项目",
      path: target.path || "",
      normalizedPath: normalizeWorkspacePath(target.path || ""),
      sortMs: sortMsForSession(ref.session_id, sortMs || target.sortMs),
      sortMsTrusted: target.sortMsTrusted === true,
      at: Date.now(),
    };
    writeProjectMoveProjection(projection);
  }

  function clearProjectMoveProjection(ref) {
    const projection = readProjectMoveProjection();
    const keys = threadIdVariants(ref.session_id).map(projectMoveSessionKey).filter(Boolean);
    let changed = false;
    keys.forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(projection, key)) {
        delete projection[key];
        changed = true;
      }
    });
    if (changed) writeProjectMoveProjection(projection);
  }

  function deletedSessionTombstoneSessionKey(sessionId) {
    const key = projectMoveSessionKey(sessionId);
    if (!key || key === "__proto__" || key === "prototype" || key === "constructor") return "";
    return key;
  }

  function readDeletedSessionTombstones() {
    try {
      const parsed = JSON.parse(localStorage.getItem(deletedSessionTombstoneKey) || "{}");
      const raw = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      const now = Date.now();
      const tombstones = {};
      Object.entries(raw).forEach(([key, value]) => {
        const sessionId = deletedSessionTombstoneSessionKey(key);
        if (!sessionId) return;
        const at = typeof value === "number" ? value : Number(value?.at || 0);
        if (!Number.isFinite(at) || now - at > deletedSessionTombstoneTtlMs) return;
        tombstones[sessionId] = { at };
      });
      if (Object.keys(tombstones).length !== Object.keys(raw).length) {
        writeDeletedSessionTombstones(tombstones);
      }
      return tombstones;
    } catch {
      return {};
    }
  }

  function writeDeletedSessionTombstones(tombstones) {
    try {
      localStorage.setItem(deletedSessionTombstoneKey, JSON.stringify(tombstones || {}));
    } catch (error) {
      window.__codexDeletedSessionTombstoneFailures = window.__codexDeletedSessionTombstoneFailures || [];
      window.__codexDeletedSessionTombstoneFailures.push(String(error?.stack || error));
    }
  }

  function saveDeletedSessionTombstone(ref) {
    const sessionId = deletedSessionTombstoneSessionKey(ref?.session_id || "");
    if (!sessionId) return;
    const tombstones = readDeletedSessionTombstones();
    tombstones[sessionId] = { at: Date.now() };
    writeDeletedSessionTombstones(tombstones);
  }

  function clearDeletedSessionTombstone(ref) {
    const tombstones = readDeletedSessionTombstones();
    let changed = false;
    threadIdVariants(ref?.session_id || "").map(deletedSessionTombstoneSessionKey).filter(Boolean).forEach((key) => {
      if (Object.prototype.hasOwnProperty.call(tombstones, key)) {
        delete tombstones[key];
        changed = true;
      }
    });
    if (changed) writeDeletedSessionTombstones(tombstones);
  }

  function isDeletedSessionRef(ref) {
    if (!ref?.session_id) return false;
    const tombstones = readDeletedSessionTombstones();
    return threadIdVariants(ref.session_id).map(deletedSessionTombstoneSessionKey).filter(Boolean)
      .some((key) => Object.prototype.hasOwnProperty.call(tombstones, key));
  }

  function removeDeletedRowsFromDom() {
    const tombstones = readDeletedSessionTombstones();
    if (Object.keys(tombstones).length === 0) return;
    sessionRows(true).forEach((row) => {
      const ref = sessionRefFromRow(row);
      if (!isDeletedSessionRef(ref)) return;
      row.remove();
    });
    cachedSessionRows = cachedSessionRows.filter((row) => row.isConnected);
  }

  function projectionForSessionId(sessionId, projection = readProjectMoveProjection()) {
    const key = projectMoveSessionKey(sessionId);
    return key ? projection[key] || null : null;
  }

  function rowListItem(row) {
    return row.closest?.('[role="listitem"]') || row;
  }

  function threadRowFromListItem(item) {
    if (!item) return null;
    if (item.matches?.("[data-app-action-sidebar-thread-id]")) return item;
    return item.querySelector?.("[data-app-action-sidebar-thread-id]") || null;
  }

  function rowIsInChats(row) {
    return !!row.closest?.('[data-app-action-sidebar-section-heading="Chats"]');
  }

  function chatsThreadList() {
    return chatsSection()?.querySelector?.('[role="list"][aria-label="对话"], [role="list"]') || null;
  }

  function projectRowFromListItem(item) {
    if (!item) return null;
    if (item.matches?.("[data-app-action-sidebar-project-row]")) return item;
    return item.querySelector?.("[data-app-action-sidebar-project-row]") || null;
  }

  function projectItemMatchesTarget(projectItem, target) {
    const projectRow = projectRowFromListItem(projectItem);
    const projectPath = projectRow?.getAttribute?.("data-app-action-sidebar-project-id") || "";
    if (projectPath && sameWorkspacePath(projectPath, target.path)) return true;
    const label = projectRow?.getAttribute?.("data-app-action-sidebar-project-label") || projectItem?.getAttribute?.("aria-label") || "";
    return String(label).replace(/\s+/g, " ").trim() === String(target.label || displayProjectName(target.path)).replace(/\s+/g, " ").trim();
  }

  function findProjectListItem(target) {
    const nativeTarget = nativeProjectTargets().find((project) => sameWorkspacePath(project.path, target.path));
    if (nativeTarget?.listItem) return nativeTarget.listItem;
    const section = projectsSection();
    if (!section) return null;
    return Array.from(section.querySelectorAll('[role="listitem"][aria-label]')).find((item) => projectItemMatchesTarget(item, target)) || null;
  }

  function closestProjectListItem(row) {
    let current = row?.parentElement || null;
    while (current) {
      if (current.matches?.('[role="listitem"][aria-label], [role="listitem"]') && projectRowFromListItem(current)) return current;
      current = current.parentElement;
    }
    return null;
  }

  function rowIsUnderTargetProject(row, target) {
    const item = closestProjectListItem(row);
    return !!item && projectItemMatchesTarget(item, target);
  }

  function rowIsUnderTarget(row, target) {
    return target?.kind === "projectless" ? rowIsInChats(row) : rowIsUnderTargetProject(row, target);
  }

  function projectMoveInjectedList(projectItem) {
    let list = projectItem.querySelector('[data-codex-project-move-injected-list="true"]');
    if (!list) {
      const body = Array.from(projectItem.children).find((child) => child.classList?.contains("overflow-hidden")) || projectItem;
      list = document.createElement("div");
      list.setAttribute("role", "list");
      list.setAttribute("data-codex-project-move-injected-list", "true");
      list.className = "flex flex-col";
      body.appendChild(list);
    }
    return list;
  }

  function projectThreadList(projectItem, target) {
    const projectLists = Array.from(projectItem.querySelectorAll("[data-app-action-sidebar-project-list-id]"));
    return projectLists.find((list) => sameWorkspacePath(list.getAttribute("data-app-action-sidebar-project-list-id"), target.path))
      || projectLists[0]
      || projectMoveInjectedList(projectItem);
  }

  function projectEmptyStateNodes(projectItem) {
    const emptyLabels = new Set(["暂无对话", "No conversations"]);
    return Array.from(projectItem?.querySelectorAll?.("div, span") || []).filter((node) => {
      if (node.closest?.("[data-app-action-sidebar-thread-id], [data-codex-project-move-injected-list='true']")) return false;
      return emptyLabels.has(String(node.textContent || "").replace(/\s+/g, " ").trim());
    });
  }

  function setProjectEmptyStateHidden(projectItem, hidden) {
    projectEmptyStateNodes(projectItem).forEach((node) => {
      if (hidden) {
        node.dataset.codexProjectMoveEmptyHidden = "true";
        node.classList.add("codex-project-move-hidden");
      } else if (node.dataset.codexProjectMoveEmptyHidden === "true") {
        delete node.dataset.codexProjectMoveEmptyHidden;
        node.classList.remove("codex-project-move-hidden");
      }
    });
  }

  function updateProjectMoveEmptyStates() {
    document.querySelectorAll('[data-codex-project-move-injected-list="true"]').forEach((list) => {
      const projectItem = list.closest('[role="listitem"][aria-label], [role="listitem"]');
      const hasRows = Array.from(list.children).some((child) => !!threadRowFromListItem(child));
      if (!hasRows) list.remove();
      if (projectItem) setProjectEmptyStateHidden(projectItem, hasRows || !!projectItem.querySelector("[data-app-action-sidebar-thread-id]"));
    });
    document.querySelectorAll('[data-codex-project-move-empty-hidden="true"]').forEach((node) => {
      const projectItem = node.closest('[role="listitem"][aria-label], [role="listitem"]');
      if (!projectItem || !projectItem.querySelector("[data-app-action-sidebar-thread-id]")) {
        delete node.dataset.codexProjectMoveEmptyHidden;
        node.classList.remove("codex-project-move-hidden");
      }
    });
  }

  function rowSortMs(row, ref = sessionRefFromRow(row), target = null) {
    return sortMsForSession(ref.session_id, target?.sortMs || row?.dataset?.codexProjectMoveSortMs || rowListItem(row)?.dataset?.codexProjectMoveSortMs);
  }

  function rowPinned(row) {
    return row?.getAttribute?.("data-app-action-sidebar-thread-pinned") === "true"
      || rowListItem(row)?.getAttribute?.("data-app-action-sidebar-thread-pinned") === "true";
  }

  function insertRowItemByTime(list, item, row, target) {
    const ref = sessionRefFromRow(row);
    const sortMs = rowSortMs(row, ref, target);
    item.dataset.codexProjectMoveSortMs = String(sortMs || 0);
    row.dataset.codexProjectMoveSortMs = String(sortMs || 0);
    const pinned = rowPinned(row);
    const sessionKey = projectMoveSessionKey(ref.session_id);
    const existingItems = Array.from(list.children).filter((child) => child !== item);
    let firstNonThreadItem = null;
    for (const child of existingItems) {
      const childRow = threadRowFromListItem(child);
      if (!childRow) {
        firstNonThreadItem = firstNonThreadItem || child;
        continue;
      }
      const childPinned = rowPinned(childRow);
      if (childPinned && !pinned) continue;
      if (!childPinned && pinned) {
        list.insertBefore(item, child);
        return;
      }
      const childSortMs = rowSortMs(childRow);
      const childKey = projectMoveSessionKey(sessionRefFromRow(childRow).session_id);
      if (sortMs > childSortMs || (sortMs === childSortMs && sessionKey > childKey)) {
        list.insertBefore(item, child);
        return;
      }
    }
    if (firstNonThreadItem) {
      list.insertBefore(item, firstNonThreadItem);
      return;
    }
    list.appendChild(item);
  }

  function moveRowToProjectList(row, target) {
    const projectItem = findProjectListItem(target);
    if (!projectItem) return false;
    const list = projectThreadList(projectItem, target);
    if (!list) return false;
    const item = rowListItem(row);
    insertRowItemByTime(list, item, row, target);
    cachedSessionRowsAt = 0;
    item.dataset.codexProjectMoveTargetKind = "project";
    item.dataset.codexProjectMoveTargetCwd = target.path;
    row.dataset.codexProjectMoveTargetKind = "project";
    row.dataset.codexProjectMoveTargetCwd = target.path;
    setProjectEmptyStateHidden(projectItem, true);
    return true;
  }

  function moveRowToChats(row, target = null) {
    const list = chatsThreadList();
    if (!list) return false;
    const item = rowListItem(row);
    insertRowItemByTime(list, item, row, target);
    cachedSessionRowsAt = 0;
    item.dataset.codexProjectMoveTargetKind = "projectless";
    row.dataset.codexProjectMoveTargetKind = "projectless";
    delete item.dataset.codexProjectMoveTargetCwd;
    delete row.dataset.codexProjectMoveTargetCwd;
    updateProjectMoveEmptyStates();
    return true;
  }

  function rowProjectionKind(row) {
    return row?.dataset?.codexProjectMoveTargetKind || rowListItem(row)?.dataset?.codexProjectMoveTargetKind || "";
  }

  function clearRowProjectionMarkers(row) {
    const item = rowListItem(row);
    delete row.dataset.codexProjectMoveTargetKind;
    delete row.dataset.codexProjectMoveTargetCwd;
    delete item.dataset.codexProjectMoveTargetKind;
    delete item.dataset.codexProjectMoveTargetCwd;
  }

  function applyProjectMoveProjection() {
    if (!codexMateSettings().projectMove) return;
    const projection = readProjectMoveProjection();
    const rows = sessionRows(true);
    const targetRowsById = new Map();
    const settledRefs = [];
    const now = Date.now();
    rows.forEach((row) => {
      const ref = sessionRefFromRow(row);
      const target = projectionForSessionId(ref.session_id, projection);
      if (!target) {
        clearRowProjectionMarkers(row);
        return;
      }
      const rowId = projectMoveSessionKey(ref.session_id);
      if (rowIsUnderTarget(row, target)) {
        const existingRow = targetRowsById.get(rowId);
        if (existingRow && existingRow !== row) {
          const rowToRemove = rowProjectionKind(existingRow) && !rowProjectionKind(row) ? existingRow : row;
          rowListItem(rowToRemove).remove();
          if (rowToRemove === existingRow) targetRowsById.set(rowId, row);
          return;
        }
        targetRowsById.set(rowId, row);
        if (!rowProjectionKind(row) && typeof target.at === "number" && now - target.at > projectMoveProjectionSettleMs) settledRefs.push(ref);
      }
    });
    rows.forEach((row) => {
      if (!row.isConnected) return;
      const ref = sessionRefFromRow(row);
      const target = projectionForSessionId(ref.session_id, projection);
      if (!target || rowIsUnderTarget(row, target)) return;
      const rowId = projectMoveSessionKey(ref.session_id);
      if (targetRowsById.has(rowId)) {
        rowListItem(row).remove();
        return;
      }
      const moved = target.kind === "projectless" ? moveRowToChats(row, target) : moveRowToProjectList(row, target);
      if (moved) targetRowsById.set(rowId, row);
    });
    settledRefs.forEach(clearProjectMoveProjection);
    updateProjectMoveEmptyStates();
  }

  function scheduleProjectMoveProjection() {
    if (!codexMateSettings().projectMove || window.__codexProjectMoveProjectionTimer) return;
    window.__codexProjectMoveProjectionTimer = setTimeout(() => {
      if (window.__codexProjectMoveRuntimeId !== codexProjectMoveRuntimeId) return;
      window.__codexProjectMoveProjectionTimer = null;
      applyProjectMoveProjection();
    }, 80);
  }

  function visibleChatsRows() {
    const list = chatsThreadList();
    if (!list) return [];
    return Array.from(list.children).map(threadRowFromListItem).filter(Boolean).filter((row) => rowIsInChats(row));
  }

  function chatsSortNeedsCorrection(rows) {
    let previousPinned = true;
    let previousSortMs = Infinity;
    let previousKey = "\uffff";
    for (const row of rows) {
      const pinned = rowPinned(row);
      const ref = sessionRefFromRow(row);
      const sortMs = rowSortMs(row, ref);
      const key = projectMoveSessionKey(ref.session_id);
      if (previousPinned && !pinned) {
        previousPinned = false;
        previousSortMs = sortMs;
        previousKey = key;
        continue;
      }
      if (!previousPinned && pinned) return true;
      if (sortMs > previousSortMs || (sortMs === previousSortMs && key > previousKey)) return true;
      previousSortMs = sortMs;
      previousKey = key;
    }
    return false;
  }

  function reorderChatsRows(rows) {
    const list = chatsThreadList();
    if (!list || rows.length < 2) return;
    const rowItems = new Set(rows.map(rowListItem));
    const firstNonThreadItem = Array.from(list.children).find((child) => !rowItems.has(child) && !threadRowFromListItem(child));
    const orderedRows = [...rows].sort((left, right) => {
      const leftPinned = rowPinned(left);
      const rightPinned = rowPinned(right);
      if (leftPinned !== rightPinned) return leftPinned ? -1 : 1;
      const leftRef = sessionRefFromRow(left);
      const rightRef = sessionRefFromRow(right);
      const leftSortMs = rowSortMs(left, leftRef);
      const rightSortMs = rowSortMs(right, rightRef);
      if (leftSortMs !== rightSortMs) return rightSortMs - leftSortMs;
      return projectMoveSessionKey(rightRef.session_id).localeCompare(projectMoveSessionKey(leftRef.session_id));
    });
    orderedRows.forEach((row) => list.insertBefore(rowListItem(row), firstNonThreadItem || null));
    cachedSessionRowsAt = 0;
  }

  async function applyChatsSortCorrection() {
    if (!codexMateSettings().projectMove || chatsSortInFlight) return;
    const rows = visibleChatsRows();
    if (rows.length < 2) return;
    const refs = rows.map(sessionRefFromRow).filter((ref) => ref.session_id);
    const signature = refs.map((ref) => projectMoveSessionKey(ref.session_id)).join("|");
    const allRowsHaveSortMs = rows.every((row) => numericTimestamp(row.dataset.codexProjectMoveSortMs || rowListItem(row).dataset.codexProjectMoveSortMs));
    const shouldRefreshSortKeys = signature !== chatsSortSignature || !allRowsHaveSortMs || Date.now() - chatsSortLastFetchAt > chatsSortDbRefreshIntervalMs;
    if (!shouldRefreshSortKeys && !chatsSortNeedsCorrection(rows)) return;
    chatsSortInFlight = true;
    try {
      if (shouldRefreshSortKeys) {
        const result = await postJson("/thread-sort-keys", { sessions: refs }).catch(() => ({ status: "failed", sort_keys: [] }));
        chatsSortLastFetchAt = Date.now();
        const byId = sortKeyMapFromResult(result);
        rows.forEach((row) => {
          const ref = sessionRefFromRow(row);
          const payload = byId.get(projectMoveSessionKey(ref.session_id));
          const sortMs = timestampMsFromPayload(payload) || rowSortMs(row, ref);
          row.dataset.codexProjectMoveSortMs = String(sortMs || 0);
          rowListItem(row).dataset.codexProjectMoveSortMs = String(sortMs || 0);
        });
      }
      if (chatsSortNeedsCorrection(rows)) reorderChatsRows(rows);
      chatsSortSignature = visibleChatsRows().map((row) => projectMoveSessionKey(sessionRefFromRow(row).session_id)).join("|");
    } finally {
      chatsSortInFlight = false;
    }
  }

  async function applySidebarTimeRepair() {
    if (sidebarTimeRepairInFlight) return;
    const rows = sessionRows().filter((row) => row.isConnected && sidebarTimeNode(row));
    if (!rows.length) return;
    const refs = rows.map(sessionRefFromRow).filter((ref) => ref.session_id);
    const signature = refs.map((ref) => projectMoveSessionKey(ref.session_id)).join("|");
    const rowsHaveRepairMs = rows.every((row) => numericTimestamp(row.dataset.codexMateSidebarTimeRepairMs));
    const shouldRefresh = signature !== sidebarTimeRepairSignature || !rowsHaveRepairMs || Date.now() - sidebarTimeRepairLastFetchAt > sidebarTimeRepairDbRefreshIntervalMs;
    if (!shouldRefresh) return;
    sidebarTimeRepairInFlight = true;
    try {
      const result = await postJson("/thread-sort-keys", { sessions: refs }).catch(() => ({ status: "failed", sort_keys: [] }));
      sidebarTimeRepairLastFetchAt = Date.now();
      const byId = sortKeyMapFromResult(result);
      rows.forEach((row) => {
        const ref = sessionRefFromRow(row);
        const payload = byId.get(projectMoveSessionKey(ref.session_id));
        const timestampMs = timestampMsFromPayload(payload);
        const label = sidebarRelativeTimeLabel(timestampMs);
        const node = sidebarTimeNode(row);
        if (!timestampMs || !label || !node) return;
        node.textContent = label;
        try {
          node.title = new Date(timestampMs).toLocaleString();
        } catch (_) {
          node.title = "";
        }
        row.dataset.codexMateSidebarTimeRepairMs = String(timestampMs);
      });
      sidebarTimeRepairSignature = signature;
    } finally {
      sidebarTimeRepairInFlight = false;
    }
  }

  function scheduleChatsSortCorrection(delay = chatsSortRefreshIntervalMs) {
    if (!codexMateSettings().projectMove) return;
    if (window.__codexProjectMoveChatsSortTimer) {
      if (delay !== 0) return;
      clearTimeout(window.__codexProjectMoveChatsSortTimer);
      window.__codexProjectMoveChatsSortTimer = null;
    }
    window.__codexProjectMoveChatsSortTimer = setTimeout(() => {
      if (window.__codexProjectMoveRuntimeId !== codexProjectMoveRuntimeId) return;
      window.__codexProjectMoveChatsSortTimer = null;
      applyChatsSortCorrection().catch((error) => {
        window.__codexProjectMoveSortFailures = window.__codexProjectMoveSortFailures || [];
        window.__codexProjectMoveSortFailures.push(String(error?.stack || error));
      }).finally(() => {
        if (codexMateSettings().projectMove) scheduleChatsSortCorrection();
      });
    }, delay);
  }

  function scheduleSidebarTimeRepair(delay = sidebarTimeRepairRefreshIntervalMs) {
    if (window.__codexMateSidebarTimeRepairTimer) {
      if (delay !== 0) return;
      clearTimeout(window.__codexMateSidebarTimeRepairTimer);
      window.__codexMateSidebarTimeRepairTimer = null;
    }
    window.__codexMateSidebarTimeRepairTimer = setTimeout(() => {
      if (window.__codexProjectMoveRuntimeId !== codexProjectMoveRuntimeId) return;
      window.__codexMateSidebarTimeRepairTimer = null;
      applySidebarTimeRepair().catch((error) => {
        window.__codexMateSidebarTimeRepairFailures = window.__codexMateSidebarTimeRepairFailures || [];
        window.__codexMateSidebarTimeRepairFailures.push(String(error?.stack || error));
      }).finally(() => scheduleSidebarTimeRepair());
    }, delay);
  }

  function refreshAfterProjectMove() {
    const refreshVisibleSidebar = () => {
      if (window.__codexProjectMoveRuntimeId !== codexProjectMoveRuntimeId) return;
      applyProjectMoveProjection();
      scheduleChatsSortCorrection(0);
      scheduleSidebarTimeRepair(0);
      syncActionGroupsLayout();
    };
    refreshVisibleSidebar();
    projectMoveRefreshDelaysMs.forEach((delay) => setTimeout(refreshVisibleSidebar, delay));
  }

  async function moveSessionToProject(ref, target) {
    if (!ref.session_id) throw new Error("未找到会话 ID");
    if (!target?.path) throw new Error("目标项目路径为空");
    const result = await postJson("/move-thread-workspace", { ...ref, target_cwd: target.path });
    if (result.status !== "moved") throw new Error(result.message || "移动会话失败");
    return result;
  }

  async function moveSessionToProjectless(ref) {
    if (!ref.session_id) throw new Error("未找到会话 ID");
    const result = await postJson("/move-thread-projectless", ref);
    if (result.status !== "moved") throw new Error(result.message || "移动会话失败");
    const sortKey = await postJson("/thread-sort-key", ref).catch(() => ({}));
    return {
      ...sortKey,
      ...result,
      updated_at: result.updated_at ?? sortKey.updated_at,
      updated_at_ms: result.updated_at_ms ?? sortKey.updated_at_ms,
      created_at_ms: result.created_at_ms ?? sortKey.created_at_ms,
    };
  }

  function closeProjectMoveMenus() {
    document.querySelectorAll(`.${projectMoveOverlayClass}`).forEach((node) => node.remove());
    hideActionButtonTooltip();
  }

  function positionProjectMovePanel(panel, button) {
    const rect = button.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const left = Math.min(window.innerWidth - panelRect.width - 8, Math.max(8, rect.right - panelRect.width));
    const top = Math.min(window.innerHeight - panelRect.height - 8, Math.max(8, rect.bottom + 8));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
  }

  async function applyProjectMove(row, ref, target) {
    try {
      const result = target.kind === "projectless" ? await moveSessionToProjectless(ref) : await moveSessionToProject(ref, target);
      const movedTarget = { ...target, sortMs: timestampMsFromPayload(result), sortMsTrusted: true };
      saveProjectMoveProjection(ref, movedTarget, movedTarget.sortMs);
      const moved = target.kind === "projectless" ? moveRowToChats(row, movedTarget) : moveRowToProjectList(row, movedTarget);
      refreshAfterProjectMove();
      const targetLabel = target.kind === "projectless" ? "普通对话" : target.label || displayProjectName(target.path);
      showToast(moved ? `已移动到${targetLabel}` : `已移动到${targetLabel}，刷新侧边栏后显示`, null);
    } catch (error) {
      showToast(`移动失败：${error?.message || error}`, null);
    } finally {
      closeProjectMoveMenus();
    }
  }

  function openProjectMoveMenuForRow(row, button, ref, event) {
    stopActionButtonEvent(row, button, event);
    closeProjectMoveMenus();
    const overlay = document.createElement("div");
    overlay.className = projectMoveOverlayClass;
    const targets = projectMoveTargets();
    const panel = document.createElement("div");
    panel.className = "codex-project-move-panel";
    panel.setAttribute("role", "menu");
    panel.innerHTML = `<div class="codex-project-move-title">移动会话</div>`;
    if (targets.length === 0) {
      const empty = document.createElement("div");
      empty.className = "codex-project-move-empty";
      empty.textContent = "没有可移动的目标";
      panel.appendChild(empty);
    }
    targets.forEach((target) => {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "codex-project-move-item";
      item.setAttribute("role", "menuitem");
      const current = rowIsUnderTarget(row, target);
      item.innerHTML = `
        <span class="codex-project-move-label">${escapeHtml(target.label)}</span>
        ${current ? '<span class="codex-project-move-current">当前</span>' : "<span></span>"}
        <span class="codex-project-move-path">${escapeHtml(target.description || target.path || "")}</span>
      `;
      item.addEventListener("click", (clickEvent) => {
        clickEvent.preventDefault();
        clickEvent.stopPropagation();
        clickEvent.stopImmediatePropagation?.();
        if (current) {
          showToast("这个会话已经在这里", null);
          closeProjectMoveMenus();
          return;
        }
        item.disabled = true;
        void applyProjectMove(row, ref, target);
      }, true);
      panel.appendChild(item);
    });
    overlay.appendChild(panel);
    overlay.addEventListener("click", (clickEvent) => {
      if (clickEvent.target === overlay) closeProjectMoveMenus();
    }, true);
    overlay.addEventListener("keydown", (keyEvent) => {
      if (keyEvent.key === "Escape") closeProjectMoveMenus();
    }, true);
    document.body.appendChild(overlay);
    positionProjectMovePanel(panel, button);
    panel.querySelector("button")?.focus();
  }

  function showToast(message, undoToken, onUndo) {
    document.querySelectorAll(".codex-delete-toast").forEach((node) => node.remove());
    const toast = document.createElement("div");
    toast.className = "codex-delete-toast";
    toast.textContent = message;
    if (undoToken) {
      const undo = document.createElement("button");
      undo.textContent = "撤销";
      undo.addEventListener("click", async () => {
        const result = await postJson("/undo", { undo_token: undoToken });
        toast.textContent = result.message || "撤销完成";
        if (result.status === "undone") onUndo?.(result);
        setTimeout(() => toast.remove(), 5000);
      });
      toast.appendChild(undo);
    }
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 10000);
  }

  function escapeHtml(value) {
    return String(value)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function confirmDelete(title, subject = "会话", detail = "") {
    document.querySelectorAll(".codex-delete-confirm-overlay").forEach((node) => node.remove());
    return new Promise((resolve) => {
      const overlay = document.createElement("div");
      overlay.className = "codex-delete-confirm-overlay";
      overlay.innerHTML = `
        <div class="codex-delete-confirm-content" role="dialog" aria-modal="true" aria-label="删除${escapeHtml(subject)}">
          <div class="codex-delete-confirm-title">删除${escapeHtml(subject)}</div>
          <div class="codex-delete-confirm-message">删除“${escapeHtml(title)}”？${detail ? `<br>${escapeHtml(detail)}` : ""}</div>
          <div class="codex-delete-confirm-actions">
            <button type="button" data-codex-delete-cancel="true">取消</button>
            <button type="button" data-codex-delete-confirm="true">删除</button>
          </div>
        </div>
      `;
      const finish = (value, event) => {
        event?.preventDefault();
        event?.stopPropagation();
        event?.target?.blur?.();
        overlay.remove();
        resolve(value);
      };
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay || closestElement(event.target, "[data-codex-delete-cancel]")) {
          finish(false, event);
          return;
        }
        if (closestElement(event.target, "[data-codex-delete-confirm]")) {
          finish(true, event);
        }
      }, true);
      overlay.addEventListener("keydown", (event) => {
        if (event.key === "Escape") finish(false, event);
      }, true);
      document.body.appendChild(overlay);
      overlay.querySelector("[data-codex-delete-cancel]")?.focus();
    });
  }

  function rowHref(row) {
    return row.getAttribute("href") || row.querySelector("a")?.getAttribute("href") || "";
  }

  function isCurrentSessionRow(row, ref) {
    if (row.getAttribute("aria-current") === "page" || row.getAttribute("aria-current") === "true") return true;
    const href = rowHref(row);
    if (href) {
      try {
        const url = new URL(href, window.location.href);
        if (url.href === window.location.href || url.pathname === window.location.pathname) return true;
      } catch {
        if (window.location.href.includes(href)) return true;
      }
    }
    return !!ref.session_id && window.location.href.includes(ref.session_id);
  }

  function releaseDeleteFocus(row, button) {
    button.blur();
    if (row.contains(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function removeDeletedRow(row, button, ref) {
    releaseDeleteFocus(row, button);
    const shouldReload = isCurrentSessionRow(row, ref);
    clearProjectMoveProjection(ref);
    saveDeletedSessionTombstone(ref);
    removeDeletedRowsFromDom();
    row.remove();
    if (shouldReload) {
      window.location.reload();
    }
  }

  function deleteResultShouldRemoveRow(result) {
    if (result?.status === "server_deleted" || result?.status === "local_deleted") return true;
    return !!result?.undo_token && String(result?.message || "").startsWith("本地数据库已删除");
  }

  function updateDeleteButtonOffsets() {
    sessionRows().forEach((row) => {
      const hasArchiveConfirm = Array.from(row.querySelectorAll("button")).some((button) => {
        const rect = button.getBoundingClientRect();
        const label = button.getAttribute("aria-label") || "";
        const text = (button.textContent || "").trim();
        if (button.closest(`.${actionGroupClass}`) || label === "归档对话" || label === "置顶对话") return false;
        return text === "确认" || (text.length > 0 && rect.width > 0 && rect.width <= 36 && rect.x > row.getBoundingClientRect().right - 50);
      });
      row.classList.toggle("codex-archive-confirm-visible", hasArchiveConfirm);
    });
  }

  function openDeleteConfirmForRow(row, button, ref, event) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    releaseDeleteFocus(row, button);
    confirmDelete(ref.title).then(async (confirmed) => {
      if (!confirmed) return;
      releaseDeleteFocus(row, button);
      const result = await postJson("/delete", ref);
      if (deleteResultShouldRemoveRow(result)) {
        removeDeletedRow(row, button, ref);
        showToast(result.message || "删除成功", result.undo_token, () => {
          clearDeletedSessionTombstone(ref);
          scan();
        });
      } else {
        showToast(result.message || "删除失败", null);
      }
    });
  }

  function installDeleteButtonEventDelegation() {
    document.removeEventListener("pointerup", window.__codexMateDocumentDeleteHandler, true);
    document.removeEventListener("click", window.__codexMateDocumentDeleteHandler, true);
    const handler = (event) => {
      const button = event.target?.closest?.(`.${buttonClass}`);
      const row = button?.closest?.("[data-app-action-sidebar-thread-id]");
      if (!button || !row) return;
      const ref = sessionRefFromRow(row);
      if (!ref.session_id) return;
      openDeleteConfirmForRow(row, button, ref, event);
    };
    window.__codexMateDocumentDeleteHandler = handler;
    document.addEventListener("pointerup", handler, true);
    document.addEventListener("click", handler, true);
  }

  function actionGroupFromRow(row) {
    return row.querySelector(`.${actionGroupClass}`);
  }

  function nativeActionButtonsFromRow(row) {
    return [...row.querySelectorAll('button,[role="button"],a')]
      .filter((node) => !node.closest(`.${actionGroupClass}`))
      .filter((node) => {
        const rect = node.getBoundingClientRect();
        if (rect.width < 12 || rect.height < 12) return false;
        const label = [
          node.getAttribute("aria-label"),
          node.getAttribute("title"),
          node.dataset?.state,
          node.textContent,
        ].filter(Boolean).join(" ");
        if (/(pin|archive|置顶|归档)/i.test(label)) return true;
        const rowRect = row.getBoundingClientRect();
        return rect.left > rowRect.left + rowRect.width * 0.68;
      });
  }

  function syncActionGroupLayout(row, group) {
    if (!row || !group) return;
    const rowRect = row.getBoundingClientRect();
    const leftmostNative = nativeActionButtonsFromRow(row)
      .map((button) => button.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .sort((left, right) => left.left - right.left)[0];
    const gap = 8;
    const fallbackRight = 28;
    const right = leftmostNative ? Math.max(fallbackRight, Math.round(rowRect.right - leftmostNative.left + gap)) : fallbackRight;
    const groupWidth = Math.ceil(group.getBoundingClientRect().width || 58);
    group.style.setProperty("--codex-session-actions-right", `${right}px`);
    row.style.setProperty("--codex-session-title-mask", `${right + groupWidth + 12}px`);
  }

  function syncActionGroupsLayout() {
    sessionRows().forEach((row) => {
      const group = actionGroupFromRow(row);
      if (group) syncActionGroupLayout(row, group);
    });
  }

  function removeActionGroups(row) {
    row.querySelectorAll(`.${actionGroupClass}`).forEach((group) => group.remove());
  }

  function stopActionButtonEvent(row, button, event) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
    releaseDeleteFocus(row, button);
  }

  function hideActionButtonTooltip() {
    document.querySelectorAll(`.${actionTooltipClass}`).forEach((node) => node.remove());
  }

  function showActionButtonTooltip(button) {
    const label = button.dataset.codexActionLabel || button.getAttribute("aria-label") || "";
    if (!label) return;
    hideActionButtonTooltip();
    const tooltip = document.createElement("div");
    tooltip.className = actionTooltipClass;
    tooltip.textContent = label;
    document.body.appendChild(tooltip);
    const buttonRect = button.getBoundingClientRect();
    const tooltipRect = tooltip.getBoundingClientRect();
    const left = Math.min(
      window.innerWidth - tooltipRect.width - 8,
      Math.max(8, buttonRect.left + buttonRect.width / 2 - tooltipRect.width / 2),
    );
    const top = Math.min(window.innerHeight - tooltipRect.height - 8, buttonRect.bottom + 8);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${Math.max(8, top)}px`;
  }

  function installActionButtonEvents(row, button, onActivate) {
    ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach((eventName) => {
      button.addEventListener(eventName, (event) => stopActionButtonEvent(row, button, event), true);
    });
    button.addEventListener("pointerenter", () => showActionButtonTooltip(button));
    button.addEventListener("pointerleave", hideActionButtonTooltip);
    button.addEventListener("focus", () => showActionButtonTooltip(button));
    button.addEventListener("blur", hideActionButtonTooltip);
    button.addEventListener("pointerup", onActivate, true);
    button.addEventListener("click", (event) => {
      hideActionButtonTooltip();
      onActivate(event);
    }, true);
  }

  function refreshActionButton(originalButton, row, onActivate) {
    if (!originalButton.isConnected) return;
    const replacement = originalButton.cloneNode(true);
    installActionButtonEvents(row, replacement, onActivate);
    originalButton.replaceWith(replacement);
  }

  function configureActionButton(button, label, icon) {
    button.setAttribute("aria-label", label);
    button.dataset.codexActionLabel = label;
    button.removeAttribute("title");
    button.textContent = icon;
  }

  function trashIconSvg() {
    return `
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 6h18"></path>
        <path d="M8 6V4h8v2"></path>
        <path d="M19 6l-1 14H6L5 6"></path>
        <path d="M10 11v5"></path>
        <path d="M14 11v5"></path>
      </svg>
    `;
  }

  function configureSvgActionButton(button, label, svg) {
    button.setAttribute("aria-label", label);
    button.dataset.codexActionLabel = label;
    button.removeAttribute("title");
    button.innerHTML = svg;
  }

  function attachButton(row) {
    const settings = codexMateSettings();
    if (!settings.sessionDelete && !settings.markdownExport && !settings.projectMove) {
      removeActionGroups(row);
      row.dataset.codexDeleteRow = "false";
      return;
    }
    const existingGroup = actionGroupFromRow(row);
    const existingDeleteButton = existingGroup?.querySelector(`.${buttonClass}`);
    const existingExportButton = existingGroup?.querySelector(`.${exportButtonClass}`);
    const existingMoveButton = existingGroup?.querySelector(`.${projectMoveButtonClass}`);
    const groupReady = existingGroup?.dataset.codexActionGroupVersion === codexActionGroupVersion;
    const deleteReady = !settings.sessionDelete || existingDeleteButton?.dataset.codexDeleteVersion === codexDeleteVersion;
    const exportReady = !settings.markdownExport || existingExportButton?.dataset.codexExportVersion === codexExportVersion;
    const moveReady = !settings.projectMove || existingMoveButton?.dataset.codexProjectMoveVersion === codexProjectMoveVersion;
    const missingDelete = settings.sessionDelete && !existingDeleteButton;
    const missingExport = settings.markdownExport && !existingExportButton;
    const missingMove = settings.projectMove && !existingMoveButton;
    const unexpectedDelete = !settings.sessionDelete && !!existingDeleteButton;
    const unexpectedExport = !settings.markdownExport && !!existingExportButton;
    const unexpectedMove = !settings.projectMove && !!existingMoveButton;
    if (groupReady && deleteReady && exportReady && moveReady && !missingDelete && !missingExport && !missingMove && !unexpectedDelete && !unexpectedExport && !unexpectedMove) {
      syncActionGroupLayout(row, existingGroup);
      return;
    }
    removeActionGroups(row);
    row.dataset.codexDeleteRow = "false";
    const ref = sessionRefFromRow(row);
    if (!ref.session_id) return;
    row.dataset.codexDeleteRow = "true";
    const group = document.createElement("div");
    group.className = actionGroupClass;
    group.dataset.codexActionGroupVersion = codexActionGroupVersion;
    if (settings.projectMove) {
      const moveButton = document.createElement("button");
      moveButton.type = "button";
      moveButton.className = `${actionButtonClass} ${projectMoveButtonClass}`;
      moveButton.dataset.codexProjectMoveVersion = codexProjectMoveVersion;
      configureActionButton(moveButton, "移动会话", "↗");
      const openMoveMenu = (event) => openProjectMoveMenuForRow(row, moveButton, ref, event);
      installActionButtonEvents(row, moveButton, openMoveMenu);
      group.appendChild(moveButton);
      setTimeout(() => refreshActionButton(moveButton, row, openMoveMenu), 0);
    }
    if (settings.markdownExport) {
      const exportButton = document.createElement("button");
      exportButton.type = "button";
      exportButton.className = `${actionButtonClass} ${exportButtonClass}`;
      exportButton.dataset.codexExportVersion = codexExportVersion;
      configureActionButton(exportButton, "导出 Markdown", "⇩");
      const openExport = (event) => {
        stopActionButtonEvent(row, exportButton, event);
        void exportMarkdown(ref);
      };
      installActionButtonEvents(row, exportButton, openExport);
      group.appendChild(exportButton);
      setTimeout(() => refreshActionButton(exportButton, row, openExport), 0);
    }
    if (settings.sessionDelete) {
      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = `${actionButtonClass} ${buttonClass}`;
      deleteButton.dataset.codexDeleteVersion = codexDeleteVersion;
      configureSvgActionButton(deleteButton, "删除", trashIconSvg());
      const openDeleteConfirm = (event) => openDeleteConfirmForRow(row, deleteButton, ref, event);
      installActionButtonEvents(row, deleteButton, openDeleteConfirm);
      group.appendChild(deleteButton);
      setTimeout(() => refreshActionButton(deleteButton, row, openDeleteConfirm), 0);
    }
    row.appendChild(group);
    syncActionGroupLayout(row, group);
  }

  function tryAttachButton(row) {
    try {
      attachButton(row);
    } catch (error) {
      window.__codexMateAttachButtonFailures = window.__codexMateAttachButtonFailures || [];
      window.__codexMateAttachButtonFailures.push(String(error?.stack || error));
    }
  }

  function reactArchivedThreadFromNode(node) {
    const reactKey = Object.keys(node).find((key) => key.startsWith("__reactFiber$") || key.startsWith("__reactInternalInstance$"));
    let fiber = reactKey ? node[reactKey] : null;
    for (let depth = 0; fiber && depth < 20; depth += 1, fiber = fiber.return) {
      const props = fiber.memoizedProps || fiber.pendingProps || {};
      if (props.archivedThread?.id) return props.archivedThread;
      const childThread = props.children?.props?.archivedThread;
      if (childThread?.id) return childThread;
    }
    return null;
  }

  function archivedThreadFromRow(row) {
    for (const node of [row, ...row.querySelectorAll("*")]) {
      const thread = reactArchivedThreadFromNode(node);
      if (thread?.id || thread?.sessionId) return thread;
    }
    return null;
  }

  function archivedRefFromRow(row) {
    const archivedThread = archivedThreadFromRow(row);
    if (archivedThread?.id || archivedThread?.sessionId) {
      return { session_id: archivedThread.id || archivedThread.sessionId, title: archivedThread.title || row.querySelector(".truncate.text-base")?.textContent?.trim() || "Untitled session" };
    }
    const sidebarRef = sessionRefFromRow(row);
    if (sidebarRef.session_id) return sidebarRef;
    const titleNode = row.querySelector(".truncate.text-base, [data-thread-title], a, div");
    const title = ((titleNode || row).textContent || "Untitled session")
      .replace("取消归档", "")
      .replace("删除", "")
      .replace(/\d{4}年\d{1,2}月\d{1,2}日.*$/, "")
      .replace(/\s+·\s+.*$/, "")
      .trim()
      .slice(0, 160);
    return { session_id: "", title };
  }

  async function resolveArchivedThread(row) {
    const ref = archivedRefFromRow(row);
    if (ref.session_id) return ref;
    const resolved = await postJson("/archived-thread", { title: ref.title });
    return resolved?.session_id ? resolved : ref;
  }

  function stopArchivedButtonEvent(event) {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
  }

  function archiveTitleContainer() {
    return Array.from(document.querySelectorAll("h1, h2, h3, div, span"))
      .find((element) => (element.textContent || "").trim() === "已归档对话" && element.getBoundingClientRect().x > 350);
  }

  async function deleteArchivedSessions(rows) {
    let deleted = 0;
    for (const row of rows) {
      const ref = await resolveArchivedThread(row);
      if (!ref.session_id) continue;
      const result = await postJson("/delete", ref);
      if (result.status === "server_deleted" || result.status === "local_deleted") {
        row.remove();
        deleted += 1;
      }
    }
    showToast(`已删除 ${deleted} 个归档会话`, null);
  }

  function attachArchivedPageDeleteButton(row) {
    const settings = codexMateSettings();
    if (!settings.sessionDelete && !settings.markdownExport) return;
    if (row.dataset.codexArchiveDeleteRow === "true") return;
    row.dataset.codexArchiveDeleteRow = "true";
    const unarchiveButton = Array.from(row.querySelectorAll("button")).find((button) => (button.textContent || "").trim() === "取消归档");
    if (!unarchiveButton) return;
    let insertAfter = unarchiveButton;
    if (settings.markdownExport) {
      const exportButton = document.createElement("button");
      exportButton.type = "button";
      exportButton.className = "codex-archive-delete-all codex-archive-export";
      exportButton.textContent = "导出";
      ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach((eventName) => {
        exportButton.addEventListener(eventName, stopArchivedButtonEvent, true);
      });
      exportButton.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        const ref = await resolveArchivedThread(row);
        if (!ref.session_id) {
          showToast("导出失败：未找到归档会话 ID", null);
          return;
        }
        await exportMarkdown(ref);
      }, true);
      insertAfter.insertAdjacentElement("afterend", exportButton);
      insertAfter = exportButton;
    }
    if (settings.sessionDelete) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "codex-archive-delete-all";
      button.textContent = "删除";
      ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach((eventName) => {
        button.addEventListener(eventName, stopArchivedButtonEvent, true);
      });
      button.addEventListener("click", async (event) => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation?.();
        const ref = await resolveArchivedThread(row);
        if (!ref.session_id) {
          showToast("删除失败：未找到归档会话 ID", null);
          return;
        }
        if (!(await confirmDelete(ref.title))) return;
        const result = await postJson("/delete", ref);
        if (result.status === "server_deleted" || result.status === "local_deleted") {
          row.remove();
          showToast(result.message || "删除成功", result.undo_token);
        } else {
          showToast(result.message || "删除失败", null);
        }
      }, true);
      insertAfter.insertAdjacentElement("afterend", button);
    }
  }

  function installArchivedDeleteAllButton() {
    const existingButton = document.querySelector("[data-codex-archive-delete-all]");
    if (!codexMateSettings().sessionDelete || !archivedPageVisible()) {
      existingButton?.remove();
      return;
    }
    const rows = archivedRows();
    if (rows.length === 0) {
      existingButton?.remove();
      return;
    }
    if (existingButton?.dataset.codexArchiveDeleteAllVersion === codexArchiveDeleteAllVersion) return;
    existingButton?.remove();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "codex-archive-delete-all codex-archive-action-bar";
    Object.assign(button.style, {
      position: "static",
      marginLeft: "12px",
      verticalAlign: "middle",
      zIndex: "2147482999",
      cursor: "pointer",
      pointerEvents: "auto",
      maxWidth: "fit-content",
      alignSelf: "flex-start",
    });
    button.dataset.codexArchiveDeleteAll = "true";
    button.dataset.codexArchiveDeleteAllVersion = codexArchiveDeleteAllVersion;
    button.textContent = "删除全部归档";
    ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach((eventName) => {
      button.addEventListener(eventName, stopArchivedButtonEvent, true);
    });
    const openArchivedDeleteAllConfirm = async (event) => {
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation?.();
      const currentRows = archivedRows();
      if (currentRows.length === 0) return;
      if (!(await confirmDelete(`全部 ${currentRows.length} 个归档会话`))) return;
      await deleteArchivedSessions(currentRows);
    };
    button.addEventListener("pointerup", openArchivedDeleteAllConfirm, true);
    button.addEventListener("click", openArchivedDeleteAllConfirm, true);
    const title = archiveTitleContainer();
    if (title) {
      title.insertAdjacentElement("afterend", button);
    } else {
      document.body.appendChild(button);
    }
  }

  function finiteNonNegativeNumber(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) && numeric >= 0 ? numeric : 0;
  }

  function finiteScrollNumber(value) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : 0;
  }

  function locationThreadId() {
    const source = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const match = source.match(/(?:session|conversation|thread)(?:\/|=|:|-)([A-Za-z0-9_.-]+)/i)
      || source.match(/\/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})(?:[/?#]|$)/)
      || source.match(/\/([A-Za-z0-9_-]{24,})(?:[/?#]|$)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  function threadIdVariants(sessionId) {
    if (typeof sessionId !== "string" || !sessionId.trim()) return [];
    const id = sessionId.trim();
    const bareId = id.startsWith("local:") ? id.slice("local:".length) : id;
    return Array.from(new Set([id, bareId, `local:${bareId}`].filter(Boolean)));
  }

  function validThreadScrollSessionKey(sessionId) {
    const variants = threadIdVariants(sessionId);
    const bareId = variants.find((id) => !id.startsWith("local:")) || variants[0] || "";
    if (!bareId || bareId === "__proto__" || bareId === "prototype" || bareId === "constructor") return "";
    return /^[A-Za-z0-9_.-]{8,128}$/.test(bareId) ? bareId : "";
  }

  function currentSessionRef() {
    const rows = sessionRows();
    for (const row of rows) {
      const ref = sessionRefFromRow(row);
      if (ref.session_id && isCurrentSessionRow(row, ref)) return ref;
    }
    return { session_id: locationThreadId(), title: "" };
  }

  function scrollRestoreRoot() {
    return document.querySelector(".thread-scroll-container") || document.querySelector("main") || document.querySelector('[role="main"]');
  }

  function scrollRestoreScrollerViewportTop(scroller) {
    if (scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body) return 0;
    return scroller.getBoundingClientRect().top;
  }

  function scrollRestoreScrollerIsReversed(scroller) {
    if (!scroller || scroller.nodeType !== 1) return false;
    return getComputedStyle(scroller).flexDirection === "column-reverse";
  }

  function isScrollRestoreScrollable(node) {
    if (!node || node.nodeType !== 1) return false;
    const style = getComputedStyle(node);
    return /(auto|scroll|overlay)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1;
  }

  function nearestScrollRestoreScroller(node) {
    for (let current = node?.nodeType === 1 ? node : node?.parentElement; current; current = current.parentElement) {
      const style = getComputedStyle(current);
      if (/(auto|scroll|overlay)/.test(style.overflowY) && current.scrollHeight > current.clientHeight + 1) return current;
    }
    const explicit = document.querySelector(".thread-scroll-container");
    if (isScrollRestoreScrollable(explicit)) return explicit;
    return document.scrollingElement || document.documentElement;
  }

  function readThreadScrollEntries() {
    if (window.__codexMateThreadScrollEntries && typeof window.__codexMateThreadScrollEntries === "object") {
      return { ...window.__codexMateThreadScrollEntries };
    }
    try {
      const parsed = JSON.parse(localStorage.getItem(codexThreadScrollKey) || "{}");
      const rawEntries = parsed?.version === codexThreadScrollVersion && parsed?.entries && typeof parsed.entries === "object"
        ? parsed.entries
        : {};
      const entries = Object.create(null);
      Object.entries(rawEntries).forEach(([key, value]) => {
        const safeKey = validThreadScrollSessionKey(key);
        if (!safeKey || !value || typeof value !== "object") return;
        entries[safeKey] = {
          top: finiteScrollNumber(value.top),
          scrollHeight: finiteNonNegativeNumber(value.scrollHeight),
          clientHeight: finiteNonNegativeNumber(value.clientHeight),
          at: finiteNonNegativeNumber(value.at),
        };
      });
      window.__codexMateThreadScrollEntries = entries;
      return { ...entries };
    } catch {
      window.__codexMateThreadScrollEntries = Object.create(null);
      return {};
    }
  }

  function writeThreadScrollEntries(entries) {
    const pruned = Object.create(null);
    Object.entries(entries || {})
      .sort((left, right) => finiteNonNegativeNumber(right[1]?.at) - finiteNonNegativeNumber(left[1]?.at))
      .slice(0, codexThreadScrollMaxEntries)
      .forEach(([key, value]) => {
        const safeKey = validThreadScrollSessionKey(key);
        if (safeKey) pruned[safeKey] = value;
      });
    window.__codexMateThreadScrollEntries = pruned;
    localStorage.setItem(codexThreadScrollKey, JSON.stringify({ version: codexThreadScrollVersion, entries: pruned }));
  }

  function currentThreadScroller() {
    const explicit = document.querySelector(".thread-scroll-container");
    if (explicit?.isConnected && isScrollRestoreScrollable(explicit)) return explicit;
    const explicitScroller = nearestScrollRestoreScroller(explicit);
    if (explicitScroller && explicitScroller !== document.scrollingElement && explicitScroller !== document.documentElement) return explicitScroller;
    const root = scrollRestoreRoot();
    if (!root?.isConnected) return document.scrollingElement || document.documentElement;
    if (isScrollRestoreScrollable(root)) return root;
    return nearestScrollRestoreScroller(root);
  }

  function threadScrollRuntime() {
    if (!window.__codexMateThreadScrollRuntime || typeof window.__codexMateThreadScrollRuntime !== "object") {
      window.__codexMateThreadScrollRuntime = {
        activeSessionId: "",
        activeScroller: null,
        scrollListener: null,
        scrollListenerUsesWindow: false,
        lastSavedTop: -1,
        lastSavedHeight: -1,
        lastSavedClientHeight: -1,
        applyingRestore: false,
        userScrollIntentUntil: 0,
      };
    }
    return window.__codexMateThreadScrollRuntime;
  }

  function clearThreadScrollRestoreTimers() {
    (window.__codexMateThreadScrollRestoreTimers || []).forEach((timer) => clearTimeout(timer));
    window.__codexMateThreadScrollRestoreTimers = [];
  }

  function userScrollIntentActive() {
    return finiteNonNegativeNumber(threadScrollRuntime().userScrollIntentUntil) > Date.now();
  }

  function threadScrollTargetTop(scroller, targetTop) {
    const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const target = finiteScrollNumber(targetTop);
    if (scrollRestoreScrollerIsReversed(scroller)) return Math.max(-max, Math.min(0, target));
    return Math.max(0, Math.min(max, target));
  }

  function bindThreadScrollListener(scroller) {
    const runtime = threadScrollRuntime();
    const nextUsesWindow = !scroller || scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body;
    if (runtime.scrollListener && runtime.scrollListenerVersion !== codexThreadScrollListenerVersion) {
      const oldTarget = runtime.scrollListenerUsesWindow ? window : runtime.activeScroller;
      oldTarget?.removeEventListener?.("scroll", runtime.scrollListener, true);
      runtime.scrollListener = null;
    }
    runtime.scrollListener = runtime.scrollListener || (() => scheduleThreadScrollSave());
    runtime.scrollListenerVersion = codexThreadScrollListenerVersion;
    if (runtime.activeScroller === scroller && runtime.scrollListenerUsesWindow === nextUsesWindow) return;
    const oldTarget = runtime.scrollListenerUsesWindow ? window : runtime.activeScroller;
    oldTarget?.removeEventListener?.("scroll", runtime.scrollListener, true);
    runtime.activeScroller = scroller;
    runtime.scrollListenerUsesWindow = nextUsesWindow;
    if (!scroller || !codexMateSettings().threadScrollRestore) return;
    const target = nextUsesWindow ? window : scroller;
    target.addEventListener("scroll", runtime.scrollListener, true);
  }

  function saveThreadScrollPositionNow(sessionId = threadScrollRuntime().activeSessionId, scroller = threadScrollRuntime().activeScroller) {
    if (!codexMateSettings().threadScrollRestore) return;
    const runtime = threadScrollRuntime();
    const key = validThreadScrollSessionKey(sessionId);
    if (!key || !scroller || runtime.applyingRestore) return;
    const snapshot = {
      top: finiteScrollNumber(scroller.scrollTop),
      scrollHeight: finiteNonNegativeNumber(scroller.scrollHeight),
      clientHeight: finiteNonNegativeNumber(scroller.clientHeight),
      at: Date.now(),
    };
    if (Math.abs(runtime.lastSavedTop - snapshot.top) < 2 && runtime.lastSavedHeight === snapshot.scrollHeight && runtime.lastSavedClientHeight === snapshot.clientHeight) return;
    const entries = readThreadScrollEntries();
    entries[key] = snapshot;
    writeThreadScrollEntries(entries);
    runtime.lastSavedTop = snapshot.top;
    runtime.lastSavedHeight = snapshot.scrollHeight;
    runtime.lastSavedClientHeight = snapshot.clientHeight;
  }

  function scheduleThreadScrollSave() {
    if (!codexMateSettings().threadScrollRestore || window.__codexMateThreadScrollSaveTimer) return;
    window.__codexMateThreadScrollSaveTimer = setTimeout(() => {
      window.__codexMateThreadScrollSaveTimer = null;
      saveThreadScrollPositionNow();
    }, codexThreadScrollSaveThrottleMs);
  }

  function restoreThreadScrollPosition(sessionId) {
    const runtime = threadScrollRuntime();
    const key = validThreadScrollSessionKey(sessionId);
    if (!codexMateSettings().threadScrollRestore || !key || runtime.activeSessionId !== key || userScrollIntentActive()) return;
    const entry = readThreadScrollEntries()[key];
    if (!entry) return;
    const scroller = currentThreadScroller();
    if (!scroller) return;
    bindThreadScrollListener(scroller);
    const targetTop = threadScrollTargetTop(scroller, entry.top);
    if (Math.abs(scroller.scrollTop - targetTop) <= 1) return;
    runtime.applyingRestore = true;
    try {
      if (typeof scroller.scrollTo === "function") {
        scroller.scrollTo({ top: targetTop, behavior: "auto" });
      } else {
        scroller.scrollTop = targetTop;
      }
    } finally {
      runtime.applyingRestore = false;
    }
    runtime.lastSavedTop = targetTop;
    runtime.lastSavedHeight = finiteNonNegativeNumber(scroller.scrollHeight);
    runtime.lastSavedClientHeight = finiteNonNegativeNumber(scroller.clientHeight);
  }

  function scheduleThreadScrollRestore(sessionId) {
    clearThreadScrollRestoreTimers();
    const key = validThreadScrollSessionKey(sessionId);
    if (!codexMateSettings().threadScrollRestore || !key || userScrollIntentActive() || !readThreadScrollEntries()[key]) return;
    const restoreRevision = (window.__codexMateThreadScrollRestoreRevision || 0) + 1;
    window.__codexMateThreadScrollRestoreRevision = restoreRevision;
    window.__codexMateThreadScrollRestoreTimers = codexThreadScrollRestoreDelaysMs.map((delay) => setTimeout(() => {
      if (window.__codexMateThreadScrollRestoreRevision !== restoreRevision) return;
      restoreThreadScrollPosition(key);
    }, delay));
  }

  function syncThreadScrollState(forceRestore = false) {
    const runtime = threadScrollRuntime();
    const nextSessionId = validThreadScrollSessionKey(currentSessionRef().session_id);
    if (!nextSessionId) return;
    if (!codexMateSettings().threadScrollRestore) {
      bindThreadScrollListener(null);
      clearThreadScrollRestoreTimers();
      runtime.activeSessionId = nextSessionId;
      return;
    }
    const nextScroller = currentThreadScroller();
    bindThreadScrollListener(nextScroller);
    if (runtime.activeSessionId !== nextSessionId) {
      runtime.lastSavedTop = -1;
      runtime.lastSavedHeight = -1;
      runtime.lastSavedClientHeight = -1;
      runtime.activeSessionId = nextSessionId;
      runtime.userScrollIntentUntil = 0;
      scheduleThreadScrollRestore(nextSessionId);
      return;
    }
    if (forceRestore && !userScrollIntentActive()) scheduleThreadScrollRestore(nextSessionId);
  }

  function markThreadScrollUserIntent(event) {
    if (!codexMateSettings().threadScrollRestore) return;
    const scroller = threadScrollRuntime().activeScroller || currentThreadScroller();
    if (!scroller) return;
    const target = event?.target;
    if (target && target !== document && target !== window && !scroller.contains?.(target) && target !== scroller) return;
    threadScrollRuntime().userScrollIntentUntil = Date.now() + codexThreadScrollUserIntentWindowMs;
    clearThreadScrollRestoreTimers();
  }

  function installThreadScrollUserIntentCapture() {
    if (window.__codexMateThreadScrollUserIntentInstalled === codexThreadScrollUserIntentVersion) return;
    document.removeEventListener("wheel", window.__codexMateThreadScrollWheelIntentHandler, true);
    document.removeEventListener("touchmove", window.__codexMateThreadScrollTouchIntentHandler, true);
    document.removeEventListener("keydown", window.__codexMateThreadScrollKeyIntentHandler, true);
    window.__codexMateThreadScrollWheelIntentHandler = (event) => markThreadScrollUserIntent(event);
    window.__codexMateThreadScrollTouchIntentHandler = (event) => markThreadScrollUserIntent(event);
    window.__codexMateThreadScrollKeyIntentHandler = (event) => {
      if (event.target?.closest?.("input, textarea, select, [contenteditable='true'], [contenteditable='']")) return;
      if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " ", "Spacebar"].includes(event.key)) markThreadScrollUserIntent(event);
    };
    document.addEventListener("wheel", window.__codexMateThreadScrollWheelIntentHandler, { capture: true, passive: true });
    document.addEventListener("touchmove", window.__codexMateThreadScrollTouchIntentHandler, { capture: true, passive: true });
    document.addEventListener("keydown", window.__codexMateThreadScrollKeyIntentHandler, true);
    window.__codexMateThreadScrollUserIntentInstalled = codexThreadScrollUserIntentVersion;
  }

  function installThreadScrollNavigationCapture() {
    document.removeEventListener("pointerdown", window.__codexMateThreadScrollNavigationHandler, true);
    document.removeEventListener("click", window.__codexMateThreadScrollClickNavigationHandler, true);
    const handler = (event) => {
      if (!codexMateSettings().threadScrollRestore) return;
      const row = event.target?.closest?.("[data-app-action-sidebar-thread-id]");
      if (!row) return;
      saveThreadScrollPositionNow();
      scheduleThreadScrollRestore(sessionRefFromRow(row).session_id);
    };
    window.__codexMateThreadScrollNavigationHandler = handler;
    window.__codexMateThreadScrollClickNavigationHandler = handler;
    document.addEventListener("pointerdown", handler, true);
    document.addEventListener("click", handler, true);
  }

  function installThreadScrollRouteHooks() {
    if (window.__codexMateThreadScrollRouteHooksInstalled === codexThreadScrollRouteHooksVersion) return;
    window.__codexMateThreadScrollRouteHooksInstalled = codexThreadScrollRouteHooksVersion;
    window.__codexMateThreadScrollOriginals = window.__codexMateThreadScrollOriginals || {};
    const originals = window.__codexMateThreadScrollOriginals;
    ["pushState", "replaceState"].forEach((method) => {
      const original = originals[`history_${method}`] || history[method];
      originals[`history_${method}`] = original;
      if (typeof original !== "function") return;
      history[method] = function codexMateThreadScrollPatchedHistory(...args) {
        saveThreadScrollPositionNow();
        const result = original.apply(this, args);
        setTimeout(() => syncThreadScrollState(true), 0);
        return result;
      };
    });
    window.removeEventListener("popstate", window.__codexMateThreadScrollPopStateHandler, true);
    window.removeEventListener("hashchange", window.__codexMateThreadScrollHashChangeHandler, true);
    document.removeEventListener("visibilitychange", window.__codexMateThreadScrollVisibilityHandler, true);
    window.__codexMateThreadScrollPopStateHandler = () => {
      saveThreadScrollPositionNow();
      setTimeout(() => syncThreadScrollState(true), 0);
    };
    window.__codexMateThreadScrollHashChangeHandler = window.__codexMateThreadScrollPopStateHandler;
    window.__codexMateThreadScrollVisibilityHandler = () => {
      if (document.visibilityState === "hidden") saveThreadScrollPositionNow();
    };
    window.addEventListener("popstate", window.__codexMateThreadScrollPopStateHandler, true);
    window.addEventListener("hashchange", window.__codexMateThreadScrollHashChangeHandler, true);
    document.addEventListener("visibilitychange", window.__codexMateThreadScrollVisibilityHandler, true);
  }

  function scanLightweight() {
    removeLegacyConversationTimeline();
    installStyle();
    installThreadListRequestPatch();
    installCodexMateMenu();
    installDeleteButtonEventDelegation();
    installThreadScrollNavigationCapture();
    installThreadScrollUserIntentCapture();
    installThreadScrollRouteHooks();
  }

  function scanDeferred() {
    removeDeletedRowsFromDom();
    sessionRows().forEach(tryAttachButton);
    applyProjectMoveProjection();
    removeDeletedRowsFromDom();
    scheduleProjectMoveProjection();
    scheduleChatsSortCorrection(0);
    scheduleSidebarTimeRepair(0);
    syncActionGroupsLayout();
    updateDeleteButtonOffsets();
    archivedPageRows().forEach(attachArchivedPageDeleteButton);
    installArchivedDeleteAllButton();
    syncThreadScrollState();
  }

  function runScanStep(step) {
    try {
      step();
    } catch (error) {
      window.__codexMateScanFailures = window.__codexMateScanFailures || [];
      window.__codexMateScanFailures.push(String(error?.stack || error));
    }
  }

  function scan() {
    runScanStep(scanLightweight);
    requestAnimationFrame(() => runScanStep(scanDeferred));
  }

  function isExtensionUiNode(node) {
    return !!node?.closest?.(`.codex-delete-toast, .codex-delete-confirm-overlay, .codex-mate-modal-overlay, .${projectMoveOverlayClass}, .${actionTooltipClass}, #codex-mate-menu`);
  }

  const scanRelevantSelector = '[data-app-action-sidebar-thread-id], [data-app-action-sidebar-project-row], [data-app-action-sidebar-project-list-id], [data-codex-project-move-injected-list], [data-codex-archive-page-row="true"], [data-codex-archive-delete-all], .app-header-tint, button[aria-label="已归档对话"], button[aria-label="Archived conversations"], button:disabled.w-full.justify-center, [role="button"][aria-disabled="true"].cursor-not-allowed';

  function isScanRelevantNode(node) {
    if (node.nodeType !== 1) return false;
    if (isExtensionUiNode(node)) return false;
    return !!node.matches?.(scanRelevantSelector) || !!node.closest?.(scanRelevantSelector) || !!node.querySelector?.(scanRelevantSelector);
  }

  function isChatContentMutation(mutation) {
    const target = mutation.target;
    if (target?.closest?.('[data-local-conversation-user-anchor], [data-content-search-unit-key], [data-message-author-role], [data-testid="conversation-turn"], main .prose')) {
      return !Array.from(mutation.addedNodes).some(isScanRelevantNode) && !Array.from(mutation.removedNodes).some(isScanRelevantNode);
    }
    return false;
  }

  function shouldScheduleScan(mutations) {
    if (!mutations) return true;
    return mutations.some((mutation) => {
      if (isChatContentMutation(mutation)) return false;
      const target = mutation.target;
      if (isExtensionUiNode(target)) return false;
      return Array.from(mutation.addedNodes).some((node) => node.nodeType === 1 && !isExtensionUiNode(node)) || Array.from(mutation.removedNodes).some((node) => node.nodeType === 1);
    });
  }

  function runScheduledScan() {
    window.__codexMateScanPending = false;
    clearTimeout(window.__codexMateScanTimer);
    window.__codexMateScanTimer = null;
    scan();
  }

  function scheduleScan(mutations) {
    if (!shouldScheduleScan(mutations)) return;
    if (window.__codexMateScanPending) return;
    window.__codexMateScanPending = true;
    window.__codexMateScanTimer = setTimeout(runScheduledScan, 200);
  }

  scan();
  window.__codexMateObserver?.disconnect();
  window.__codexMateObserver = new MutationObserver(scheduleScan);
  window.__codexMateObserver.observe(document.body || document.documentElement, { childList: true, subtree: true });
  window.__codexMateScriptCompletedVersion = codexMateMenuVersion;
})();
