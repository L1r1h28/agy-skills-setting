import skillCardCss from './skill-card/skill-card.css' with { type: 'text' };
import componentsCss from './styles/components.css' with { type: 'text' };
import layoutCss from './styles/layout.css' with { type: 'text' };
import tokensCss from './styles/tokens.css' with { type: 'text' };

/**
 * Concatenated CSS embedded into the single-file MCP App HTML document.
 * Source styles are split into co-located `.css` files under `./styles/` and component folders.
 */
export const UI_STYLES = `${tokensCss}\n${layoutCss}\n${componentsCss}\n${skillCardCss}`;
