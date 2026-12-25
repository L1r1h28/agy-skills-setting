/** @jsx h */
import type { SkillMode, SkillRecord } from '../../skills/skill.types.ts';

export {
  type LocalizedSkillText,
  resolveLocalizedSkill,
  SKILL_CARD_CATALOGS,
  SKILL_TRANSLATIONS,
  type SkillTextTranslation,
  type SkillTranslationEntry,
  type SkillTranslationMap,
} from './skill-card.i18n.ts';

interface SafeHtml {
  __html: string;
}

type HtmlChild = SafeHtml | string | number | boolean | null | undefined | HtmlChild[];
type HtmlProps = Record<string, string | number | boolean | null | undefined>;

const VOID_TAGS = new Set(['input']);

function isSafeHtml(value: unknown): value is SafeHtml {
  return typeof value === 'object' && value !== null && '__html' in value;
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderChild(child: HtmlChild): string {
  if (child === null || child === undefined || typeof child === 'boolean') return '';
  if (Array.isArray(child)) return child.map(renderChild).join('');
  if (isSafeHtml(child)) return child.__html;
  return escapeAttr(String(child));
}

function h(
  tag: string | ((props: HtmlProps) => SafeHtml),
  props: HtmlProps | null,
  ...children: HtmlChild[]
): SafeHtml {
  if (typeof tag === 'function') {
    return tag(props ?? {});
  }

  let attrs = '';
  if (props) {
    for (const [key, value] of Object.entries(props)) {
      if (value === null || value === undefined || value === false) continue;
      if (value === true) {
        attrs += ` ${key}`;
      } else {
        attrs += ` ${key}="${escapeAttr(String(value))}"`;
      }
    }
  }

  if (VOID_TAGS.has(tag)) {
    return { __html: `<${tag}${attrs} />` };
  }
  return { __html: `<${tag}${attrs}>${children.map(renderChild).join('')}</${tag}>` };
}

declare global {
  namespace JSX {
    type Element = SafeHtml;
    interface IntrinsicElements {
      article: HtmlProps;
      div: HtmlProps;
      span: HtmlProps;
      p: HtmlProps;
      button: HtmlProps;
    }
  }
}

export interface SkillModeLabels {
  auto: string;
  slash: string;
  disable: string;
  autoTitle: string;
  slashTitle: string;
  disableTitle: string;
  groupLabel: string;
}

export interface SkillCardProps {
  skill: SkillRecord;
  displayName: string;
  displayDescription: string;
  emptyDescriptionLabel: string;
  modeLabels: SkillModeLabels;
  expanded?: boolean;
  busy?: boolean;
}

const MODE_OPTIONS: readonly SkillMode[] = ['auto', 'slash', 'disable'];

export function SkillCard({
  skill,
  displayName,
  displayDescription,
  emptyDescriptionLabel,
  modeLabels,
  expanded = false,
  busy = false,
}: SkillCardProps): string {
  const showDir = skill.dirName !== displayName;
  const className = [
    'skill-card',
    skill.mode === 'disable' ? 'disabled' : '',
    expanded ? 'expanded' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const titleByMode: Record<SkillMode, string> = {
    auto: modeLabels.autoTitle,
    slash: modeLabels.slashTitle,
    disable: modeLabels.disableTitle,
  };

  const labelByMode: Record<SkillMode, string> = {
    auto: modeLabels.auto,
    slash: modeLabels.slash,
    disable: modeLabels.disable,
  };

  const node = (
    <article
      class={className}
      data-skill-card={skill.dirName}
      aria-expanded={expanded ? 'true' : 'false'}
    >
      <div class="skill-body">
        <div class="skill-title-row">
          <span class="skill-name">{displayName}</span>
          {showDir ? <span class="skill-dir">{skill.dirName}</span> : null}
        </div>
        <p class="skill-desc">{displayDescription || emptyDescriptionLabel}</p>
      </div>
      <div class="skill-actions">
        <div class="mode-segmented" role="radiogroup" aria-label={modeLabels.groupLabel}>
          {MODE_OPTIONS.map((mode) => {
            const active = skill.mode === mode;
            return (
              <button
                type="button"
                role="radio"
                class={active ? 'mode-btn active' : 'mode-btn'}
                aria-checked={active ? 'true' : 'false'}
                data-skill-dir={skill.dirName}
                data-mode={mode}
                title={titleByMode[mode]}
                disabled={busy}
              >
                {labelByMode[mode]}
              </button>
            );
          })}
        </div>
      </div>
    </article>
  );
  return node.__html;
}

/**
 * Embedded client-side helpers for the single-file MCP App HTML document.
 * Keeps SkillCard markup, translation fallback, and expand/collapse behavior
 * co-located with the server-side `.tsx` component.
 */
export const SKILL_CARD_CLIENT_SCRIPT = `
      function resolveLocalizedSkill(skill, locale) {
        if (!skill || locale === 'en') {
          return {
            name: skill ? skill.name : '',
            description: skill ? skill.description : '',
            translated: false,
          };
        }
        const userEntry =
          USER_SKILL_TRANSLATIONS[locale] && USER_SKILL_TRANSLATIONS[locale][skill.dirName];
        if (
          userEntry &&
          userEntry.sourceName === skill.name &&
          userEntry.sourceDescription === skill.description &&
          (userEntry.name || userEntry.description)
        ) {
          return {
            name: userEntry.name || skill.name,
            description: userEntry.description || skill.description,
            translated: true,
          };
        }
        const entry = SKILL_TRANSLATIONS[skill.dirName];
        if (
          !entry ||
          entry.sourceName !== skill.name ||
          entry.sourceDescription !== skill.description
        ) {
          return { name: skill.name, description: skill.description, translated: false };
        }
        const localized = entry.translations && entry.translations[locale];
        if (!localized) {
          return { name: skill.name, description: skill.description, translated: false };
        }
        return {
          name: localized.name || skill.name,
          description: localized.description || skill.description,
          translated: true,
        };
      }

      function renderSkillCard(skill, opts) {
        const display = resolveLocalizedSkill(skill, opts.locale);
        const showDir = skill.dirName !== display.name;
        const expanded = opts.expandedDirName === skill.dirName;
        const descText = display.description || opts.t('(No description)');
        const modes = [
          {
            value: 'auto',
            label: opts.t('Auto'),
            title: opts.t('Auto: model can trigger automatically (normal skill)'),
          },
          {
            value: 'slash',
            label: opts.t('Slash'),
            title: opts.t('Slash only: disable-model-invocation (saves context)'),
          },
          {
            value: 'disable',
            label: opts.t('Disable'),
            title: opts.t('Disable: turn off both auto-trigger and slash command'),
          },
        ];

        const buttonsHtml = modes
          .map((item) => {
            const active = skill.mode === item.value;
            return (
              '<button type="button" role="radio" class="mode-btn' +
              (active ? ' active' : '') +
              '" aria-checked="' +
              (active ? 'true' : 'false') +
              '" data-skill-dir="' +
              escapeHtml(skill.dirName) +
              '" data-mode="' +
              item.value +
              '" title="' +
              escapeHtml(item.title) +
              '"' +
              (opts.busy ? ' disabled' : '') +
              '>' +
              escapeHtml(item.label) +
              '</button>'
            );
          })
          .join('');

        return (
          '<article class="skill-card' +
          (skill.mode === 'disable' ? ' disabled' : '') +
          (expanded ? ' expanded' : '') +
          '" data-skill-card="' +
          escapeHtml(skill.dirName) +
          '" aria-expanded="' +
          (expanded ? 'true' : 'false') +
          '">' +
          '<div class="skill-body">' +
          '<div class="skill-title-row">' +
          '<span class="skill-name">' +
          escapeHtml(display.name) +
          '</span>' +
          (showDir ? '<span class="skill-dir">' + escapeHtml(skill.dirName) + '</span>' : '') +
          '</div>' +
          '<p class="skill-desc">' +
          escapeHtml(descText) +
          '</p>' +
          '</div>' +
          '<div class="skill-actions">' +
          '<div class="mode-segmented" role="radiogroup" aria-label="' +
          escapeHtml(opts.t('Skill mode')) +
          '">' +
          buttonsHtml +
          '</div>' +
          '</div>' +
          '</article>'
        );
      }

      function bindSkillCardInteractions(listEl, state, onChange) {
        listEl.addEventListener('click', (e) => {
          const target = e.target;
          if (!(target instanceof HTMLElement)) return;
          if (target.closest('.skill-actions')) return;
          const card = target.closest('[data-skill-card]');
          if (!card) return;
          const dirName = card.getAttribute('data-skill-card');
          if (!dirName) return;
          state.expandedDirName = state.expandedDirName === dirName ? null : dirName;
          onChange();
        });

        document.addEventListener('click', (e) => {
          if (!state.expandedDirName) return;
          const target = e.target;
          if (target instanceof HTMLElement && target.closest('[data-skill-card]')) return;
          state.expandedDirName = null;
          onChange();
        });

        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && state.expandedDirName) {
            state.expandedDirName = null;
            onChange();
          }
        });
      }
`;
