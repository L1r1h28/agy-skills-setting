import { LOCALE_LABELS, type MessageCatalog, SUPPORTED_LOCALES } from '../../shared/i18n.ts';
import type { LanguageOption, UserSkillTranslation } from '../../shared/user-translations.ts';
import {
  SKILL_CARD_CLIENT_SCRIPT,
  SKILL_TRANSLATIONS,
} from './skill-card/skill-card.tsx';
import { UI_CATALOGS } from './ui.i18n.ts';
import { UI_STYLES } from './ui.styles.ts';

export interface AppLocaleData {
  languages: LanguageOption[];
  uiCatalogs: Record<string, MessageCatalog>;
  userSkillTranslations: Record<string, Record<string, UserSkillTranslation>>;
}

const DEFAULT_LANGUAGES: LanguageOption[] = SUPPORTED_LOCALES.map((locale) => ({
  locale,
  label: LOCALE_LABELS[locale],
  builtIn: true,
}));

/**
 * Generates the single self-contained HTML document served via `ui://`.
 * Source strings are written in English directly in code; built-in locales
 * (`zh-TW`, `zh-CN`, `ja`) and optional user packs under `translations/` are embedded.
 */
export function buildAppHtml(localeData?: AppLocaleData): string {
  const languages = localeData?.languages ?? DEFAULT_LANGUAGES;
  const catalogs = localeData?.uiCatalogs ?? UI_CATALOGS;
  const userSkills = localeData?.userSkillTranslations ?? {};

  const languagesJson = JSON.stringify(languages).replace(/</g, '\\u003c');
  const catalogsJson = JSON.stringify(catalogs).replace(/</g, '\\u003c');
  const skillTranslationsJson = JSON.stringify(SKILL_TRANSLATIONS).replace(/</g, '\\u003c');
  const userSkillTranslationsJson = JSON.stringify(userSkills).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Built-in Skills Manager</title>
  <style>${UI_STYLES}</style>
</head>
<body>
  <div class="page">
    <header class="header">
      <div class="title-group">
        <h1 id="heading-title">Built-in Skills</h1>
        <p class="subtitle" id="heading-subtitle">Manage Antigravity built-in skills. Disabled skills move to this plugin's disabled-skills/ folder and apply to new conversations.</p>
      </div>
      <div class="header-side" id="settings-wrap">
        <button
          id="settings-btn"
          class="gear-btn"
          type="button"
          aria-label="Settings"
          aria-haspopup="menu"
          aria-expanded="false"
          aria-controls="settings-menu"
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.14 7.14 0 0 0-1.63-.94l-.36-2.54a.5.5 0 0 0-.49-.42h-3.84a.5.5 0 0 0-.49.42l-.36 2.54c-.59.23-1.13.55-1.63.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.61.22l2.39-.96c.5.39 1.04.71 1.63.94l.36 2.54c.05.24.25.42.49.42h3.84c.24 0 .44-.18.49-.42l.36-2.54c.59-.23 1.13-.55 1.63-.94l2.39.96c.22.09.48 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z" />
          </svg>
        </button>
        <div id="settings-menu" class="settings-menu" role="menu" aria-label="Settings">
          <div class="menu-section-label" id="menu-lang-label">Language</div>
          <div id="menu-lang-list"></div>
          <button class="menu-item" type="button" role="menuitem" id="btn-add-language-pack">
            <span id="label-add-language-pack">Add Language Pack</span>
          </button>
          <div class="menu-divider" role="separator"></div>
          <div class="menu-section-label" id="menu-fontsize-label">Font Size</div>
          <button class="menu-item" type="button" role="menuitemradio" data-font-size="sm" aria-checked="false">
            <span id="font-label-sm">Small</span><span class="menu-check" aria-hidden="true">✓</span>
          </button>
          <button class="menu-item" type="button" role="menuitemradio" data-font-size="md" aria-checked="true">
            <span id="font-label-md">Medium</span><span class="menu-check" aria-hidden="true">✓</span>
          </button>
          <button class="menu-item" type="button" role="menuitemradio" data-font-size="lg" aria-checked="false">
            <span id="font-label-lg">Large</span><span class="menu-check" aria-hidden="true">✓</span>
          </button>
        </div>
      </div>
    </header>

    <div class="toolbar">
      <div class="search-wrap">
        <input
          id="search"
          class="search-input"
          type="search"
          placeholder="Search skill name or description..."
          autocomplete="off"
        />
      </div>
      <div class="controls">
        <div class="tabs" id="filter-tabs" role="tablist" aria-label="Filter skills by status">
          <button class="tab active" data-filter="all" type="button"><span id="tab-label-all">All</span><span class="tab-count" id="count-all">-</span></button>
          <button class="tab" data-filter="enabled" type="button"><span id="tab-label-enabled">Enabled</span><span class="tab-count" id="count-enabled">-</span></button>
          <button class="tab" data-filter="disabled" type="button"><span id="tab-label-disabled">Disabled</span><span class="tab-count" id="count-disabled">-</span></button>
        </div>
        <button class="btn" id="btn-enable-visible" type="button">Enable Visible</button>
        <button class="btn" id="btn-disable-visible" type="button">Disable Visible</button>
        <button class="btn" id="btn-refresh" type="button">Refresh</button>
      </div>
    </div>

    <main class="skill-list" id="skill-list">
      <div class="empty-state">Loading...</div>
    </main>

    <footer class="footer">
      <div><span id="label-path-builtin">Built-in directory:</span> <code id="path-builtin">-</code></div>
      <div><span id="label-path-disabled">Disabled storage:</span> <code id="path-disabled">-</code> <span id="label-path-note">(outside skills/, never loaded by Antigravity)</span></div>
    </footer>
  </div>

  <div class="toast-container" id="toast-container" aria-live="polite"></div>

  <script>
    (function () {
      const LANGUAGES = ${languagesJson};
      const CATALOGS = ${catalogsJson};
      const SKILL_TRANSLATIONS = ${skillTranslationsJson};
      const USER_SKILL_TRANSLATIONS = ${userSkillTranslationsJson};

      function normalizeLocale(input) {
        if (!input || typeof input !== 'string') return 'en';
        const tag = input.trim().toLowerCase().replace(/_/g, '-');
        const exactCustom = LANGUAGES.find((item) => item.locale.toLowerCase() === tag);
        if (exactCustom) return exactCustom.locale;
        if (tag === 'zh-tw' || tag === 'zh-hk' || tag === 'zh-mo' || tag.startsWith('zh-hant')) {
          return 'zh-TW';
        }
        if (tag === 'zh' || tag === 'zh-cn' || tag === 'zh-sg' || tag.startsWith('zh-hans')) {
          return 'zh-CN';
        }
        if (tag === 'ja' || tag.startsWith('ja-')) {
          return 'ja';
        }
        const prefixCustom = LANGUAGES.find(
          (item) => !item.builtIn && tag.startsWith(item.locale.toLowerCase() + '-'),
        );
        if (prefixCustom) return prefixCustom.locale;
        return 'en';
      }

      function renderLanguageMenu() {
        const list = document.getElementById('menu-lang-list');
        if (!list) return;
        list.innerHTML = LANGUAGES.map((item) => {
          const checked = item.locale === state.locale ? 'true' : 'false';
          return (
            '<button class="menu-item" type="button" role="menuitemradio" data-locale="' +
            escapeHtml(item.locale) +
            '" aria-checked="' +
            checked +
            '">' +
            '<span>' +
            escapeHtml(item.label) +
            '</span><span class="menu-check" aria-hidden="true">✓</span>' +
            '</button>'
          );
        }).join('');
      }

      const state = {
        data: null,
        filter: 'all',
        query: '',
        busy: false,
        locale: normalizeLocale(navigator.language),
        hasSavedLocale: false,
        fontSize: 'md',
        expandedDirName: null,
      };

      function normalizeFontSize(value) {
        return value === 'sm' || value === 'md' || value === 'lg' ? value : 'md';
      }

      function applyFontSize(size) {
        state.fontSize = normalizeFontSize(size);
        document.documentElement.setAttribute('data-font-size', state.fontSize);
        document.querySelectorAll('[data-font-size]').forEach((item) => {
          item.setAttribute('aria-checked', item.getAttribute('data-font-size') === state.fontSize ? 'true' : 'false');
        });
      }

      function t(source, params) {
        const catalog = state.locale === 'en' ? null : CATALOGS[state.locale];
        let text = (catalog && catalog[source]) || source;
        if (params) {
          text = text.replace(/\\{([A-Za-z0-9_]+)\\}/g, function (match, key) {
            return params[key] === undefined ? match : String(params[key]);
          });
        }
        return text;
      }

      function applyStaticLocale() {
        document.documentElement.lang = state.locale;
        document.getElementById('settings-btn').setAttribute('aria-label', t('Settings'));
        document.getElementById('settings-menu').setAttribute('aria-label', t('Settings'));
        document.getElementById('menu-lang-label').textContent = t('Language');
        document.getElementById('label-add-language-pack').textContent = t('Add Language Pack');
        document.getElementById('menu-fontsize-label').textContent = t('Font Size');
        document.getElementById('font-label-sm').textContent = t('Small');
        document.getElementById('font-label-md').textContent = t('Medium');
        document.getElementById('font-label-lg').textContent = t('Large');
        renderLanguageMenu();
        document.getElementById('heading-title').textContent = t('Built-in Skills');
        document.getElementById('heading-subtitle').textContent = t(
          "Manage Antigravity built-in skills. Disabled skills move to this plugin's disabled-skills/ folder and apply to new conversations."
        );
        document.getElementById('search').placeholder = t('Search skill name or description...');
        document.getElementById('filter-tabs').setAttribute('aria-label', t('Filter skills by status'));
        document.getElementById('tab-label-all').textContent = t('All');
        document.getElementById('tab-label-enabled').textContent = t('Enabled');
        document.getElementById('tab-label-disabled').textContent = t('Disabled');
        document.getElementById('btn-enable-visible').textContent = t('Enable Visible');
        document.getElementById('btn-disable-visible').textContent = t('Disable Visible');
        document.getElementById('btn-refresh').textContent = t('Refresh');
        document.getElementById('label-path-builtin').textContent = t('Built-in directory:');
        document.getElementById('label-path-disabled').textContent = t('Disabled storage:');
        document.getElementById('label-path-note').textContent = t('(outside skills/, never loaded by Antigravity)');
      }

      let nextId = 1;
      const pending = new Map();

      function showToast(message, isError) {
        const container = document.getElementById('toast-container');
        const item = document.createElement('div');
        item.className = 'toast-item' + (isError ? ' error' : '');

        const textSpan = document.createElement('span');
        textSpan.textContent = message;

        const closeBtn = document.createElement('button');
        closeBtn.className = 'toast-close';
        closeBtn.type = 'button';
        closeBtn.setAttribute('aria-label', 'Dismiss');
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', function () {
          item.remove();
        });

        item.appendChild(textSpan);
        item.appendChild(closeBtn);
        container.appendChild(item);

        const timeoutMs = isError ? 8000 : 6000;
        window.setTimeout(function () {
          item.remove();
        }, timeoutMs);
      }

      function applyHostContext(ctx) {
        if (!ctx || typeof ctx !== 'object') return;
        if (ctx.theme === 'dark' || ctx.theme === 'light') {
          document.documentElement.setAttribute('data-theme', ctx.theme);
        }
        if (typeof ctx.locale === 'string' && ctx.locale && !state.hasSavedLocale) {
          state.locale = normalizeLocale(ctx.locale);
          applyStaticLocale();
        }
        const vars = ctx.styles && ctx.styles.variables;
        if (vars && typeof vars === 'object') {
          const rootStyle = document.documentElement.style;
          for (const [key, value] of Object.entries(vars)) {
            if (typeof key === 'string' && key.startsWith('--') && typeof value === 'string') {
              rootStyle.setProperty(key, value);
            }
          }
        }
      }

      function sendNotification(method, params) {
        window.parent.postMessage({ jsonrpc: '2.0', method, params: params || {} }, '*');
      }

      function sendRequest(method, params) {
        const id = nextId++;
        return new Promise((resolve, reject) => {
          pending.set(id, { resolve, reject });
          window.parent.postMessage({ jsonrpc: '2.0', id, method, params: params || {} }, '*');
        });
      }

      async function callServerTool(name, args) {
        const res = await sendRequest('tools/call', { name, arguments: args || {} });
        if (res && res.isError) {
          const text = (res.content && res.content[0] && res.content[0].text) || t('Action failed');
          throw new Error(text);
        }
        return res;
      }

      function getFilteredSkills() {
        if (!state.data || !Array.isArray(state.data.skills)) return [];
        const q = state.query.trim().toLowerCase();
        return state.data.skills.filter((skill) => {
          if (state.filter === 'enabled' && !skill.enabled) return false;
          if (state.filter === 'disabled' && skill.enabled) return false;
          if (!q) return true;
          const display = resolveLocalizedSkill(skill, state.locale);
          return (
            (skill.name || '').toLowerCase().includes(q) ||
            (skill.dirName || '').toLowerCase().includes(q) ||
            (skill.description || '').toLowerCase().includes(q) ||
            (display.name || '').toLowerCase().includes(q) ||
            (display.description || '').toLowerCase().includes(q)
          );
        });
      }

      function escapeHtml(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      }

${SKILL_CARD_CLIENT_SCRIPT}
      function render() {
        const data = state.data;
        if (!data) {
          document.getElementById('skill-list').innerHTML =
            '<div class="empty-state">' + escapeHtml(t('Loading...')) + '</div>';
          return;
        }

        document.getElementById('count-all').textContent = String(data.total);
        document.getElementById('count-enabled').textContent = String(data.enabledCount);
        document.getElementById('count-disabled').textContent = String(data.disabledCount);
        document.getElementById('path-builtin').textContent = data.builtinSkillsDir || '-';
        document.getElementById('path-disabled').textContent = data.disabledSkillsDir || '-';

        const listEl = document.getElementById('skill-list');
        const items = getFilteredSkills();

        if (items.length === 0) {
          listEl.innerHTML =
            '<div class="empty-state">' + escapeHtml(t('No matching built-in skills found.')) + '</div>';
          return;
        }

        listEl.innerHTML = items
          .map((skill) =>
            renderSkillCard(skill, {
              locale: state.locale,
              busy: state.busy,
              expandedDirName: state.expandedDirName,
              t,
            }),
          )
          .join('');
      }

      function applyState(nextState) {
        if (!nextState) return;
        state.data = nextState;
        if (nextState.fontSize) {
          applyFontSize(nextState.fontSize);
        }
        if (typeof nextState.locale === 'string' && nextState.locale) {
          state.hasSavedLocale = true;
          state.locale = normalizeLocale(nextState.locale);
          applyStaticLocale();
        }
        render();
      }

      async function runAction(fn) {
        if (state.busy) return;
        state.busy = true;
        render();
        try {
          await fn();
        } catch (error) {
          showToast(error instanceof Error ? error.message : String(error), true);
        } finally {
          state.busy = false;
          render();
        }
      }

      async function refresh() {
        await runAction(async () => {
          const res = await callServerTool('list_skills', { locale: state.locale });
          const sc = res && res.structuredContent;
          if (sc) {
            applyState(sc);
            // Notify only when this open automatically moved updated skills back to disabled.
            if (Array.isArray(sc.autoDisabled) && sc.autoDisabled.length > 0) {
              const msg =
                (res.content && res.content[0] && res.content[0].text) ||
                t('Auto-moved {count} updated skill(s) back to disabled based on your settings: {names}', {
                  count: sc.autoDisabled.length,
                  names: sc.autoDisabled.join(', '),
                });
              showToast(msg, false);
            }
          }
        });
      }

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;

        if (msg.id !== undefined && pending.has(msg.id)) {
          const { resolve, reject } = pending.get(msg.id);
          pending.delete(msg.id);
          if (msg.error) {
            reject(new Error(msg.error.message || 'JSON-RPC error'));
          } else {
            resolve(msg.result);
          }
          return;
        }

        if (msg.method === 'ui/notifications/host-context-changed') {
          applyHostContext(msg.params);
          render();
        } else if (msg.method === 'ui/notifications/tool-result') {
          const sc = msg.params && msg.params.structuredContent;
          if (sc && Array.isArray(sc.skills)) {
            applyState(sc);
          }
        }
      });

      const settingsBtn = document.getElementById('settings-btn');
      const settingsMenu = document.getElementById('settings-menu');
      const settingsWrap = document.getElementById('settings-wrap');

      function setSettingsOpen(open) {
        settingsMenu.classList.toggle('open', open);
        settingsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }

      settingsBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        setSettingsOpen(!settingsMenu.classList.contains('open'));
      });

      settingsMenu.addEventListener('click', (e) => {
        const target = e.target;
        if (!(target instanceof HTMLElement)) return;
        const localeItem = target.closest('[data-locale]');
        if (localeItem) {
          const nextLocale = normalizeLocale(localeItem.getAttribute('data-locale'));
          state.hasSavedLocale = true;
          state.locale = nextLocale;
          applyStaticLocale();
          render();
          setSettingsOpen(false);
          void callServerTool('set_locale', { locale: nextLocale }).catch((error) => {
            showToast(error instanceof Error ? error.message : String(error), true);
          });
          return;
        }
        const fontItem = target.closest('[data-font-size]');
        if (fontItem) {
          const nextSize = normalizeFontSize(fontItem.getAttribute('data-font-size'));
          applyFontSize(nextSize);
          setSettingsOpen(false);
          void callServerTool('set_font_size', { fontSize: nextSize }).catch((error) => {
            showToast(error instanceof Error ? error.message : String(error), true);
          });
          return;
        }
        if (target.closest('#btn-add-language-pack')) {
          setSettingsOpen(false);
          void callServerTool('open_translations_folder', {}).catch((error) => {
            showToast(error instanceof Error ? error.message : String(error), true);
          });
        }
      });

      document.addEventListener('click', (e) => {
        if (!settingsWrap.contains(e.target)) {
          setSettingsOpen(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          setSettingsOpen(false);
        }
      });

      document.getElementById('search').addEventListener('input', (e) => {
        state.query = e.target.value || '';
        render();
      });

      document.querySelectorAll('.tab').forEach((tab) => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
          tab.classList.add('active');
          state.filter = tab.getAttribute('data-filter') || 'all';
          render();
        });
      });

      const skillListEl = document.getElementById('skill-list');
      bindSkillCardInteractions(skillListEl, state, render);

      skillListEl.addEventListener('change', (e) => {
        const input = e.target;
        if (!(input instanceof HTMLInputElement)) return;
        const dirName = input.getAttribute('data-toggle');
        if (!dirName) return;
        const enabled = input.checked;
        void runAction(async () => {
          const res = await callServerTool('toggle_skill', {
            dirName,
            enabled,
            locale: state.locale,
          });
          const sc = res && res.structuredContent;
          if (sc && sc.state) applyState(sc.state);
        });
      });

      document.getElementById('btn-enable-visible').addEventListener('click', () => {
        const targets = getFilteredSkills()
          .filter((s) => !s.enabled)
          .map((s) => s.dirName);
        if (targets.length === 0) return;
        void runAction(async () => {
          const res = await callServerTool('bulk_toggle_skills', {
            dirNames: targets,
            enabled: true,
            locale: state.locale,
          });
          const sc = res && res.structuredContent;
          if (sc && sc.state) applyState(sc.state);
        });
      });

      document.getElementById('btn-disable-visible').addEventListener('click', () => {
        const targets = getFilteredSkills()
          .filter((s) => s.enabled)
          .map((s) => s.dirName);
        if (targets.length === 0) return;
        void runAction(async () => {
          const res = await callServerTool('bulk_toggle_skills', {
            dirNames: targets,
            enabled: false,
            locale: state.locale,
          });
          const sc = res && res.structuredContent;
          if (sc && sc.state) applyState(sc.state);
        });
      });

      document.getElementById('btn-refresh').addEventListener('click', () => {
        void refresh();
      });

      async function boot() {
        applyStaticLocale();
        applyFontSize(state.fontSize);
        try {
          const initResult = await sendRequest('ui/initialize', {
            appInfo: { name: 'agy-skills-setting', version: '0.1.0' },
            appCapabilities: {},
            protocolVersion: '2026-01-26',
          });
          if (initResult && initResult.hostContext) {
            applyHostContext(initResult.hostContext);
          }
          sendNotification('ui/notifications/initialized', {});
        } catch (error) {
          console.warn('MCP App init failed:', error);
        }
        await refresh();
      }

      void boot();
    })();
  </script>
</body>
</html>`;
}
