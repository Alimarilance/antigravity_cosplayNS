import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';

type PureProvider = 'ollama' | 'openai_compat' | 'gemini';
type PureThinkingEffort = 'auto' | 'off' | 'low' | 'medium' | 'high';

interface ToolCallItem {
  name: string;
  args: unknown;
}

interface InjectedPromptTag {
  tag: string;
  content: string;
}

interface ThinkingStep {
  stepIndex: number;
  createdAt: string;
  model: string;
  thinking: string;
  toolCalls: ToolCallItem[];
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    cacheReadTokens?: number;
  };
}

interface TurnGroup {
  turnIndex: number;
  userStepIndex: number;
  createdAt: string;
  userRequest: string;
  injectedTags: InjectedPromptTag[];
  thinkingSteps: ThinkingStep[];
}

interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  thinkingCount: number;
  toolCallCount: number;
  turnCount: number;
  lastModel: string;
  sourceFile: string;
}

interface ActiveRuleFile {
  scope: 'global' | 'plugin' | 'workspace';
  label: string;
  path: string;
  content: string;
}

interface LoadedSkill {
  name: string;
  path: string;
  stepIndex: number;
}

interface ConversationDetails {
  summary: ConversationSummary;
  turns: TurnGroup[];
  activeRules: ActiveRuleFile[];
  loadedSkills: LoadedSkill[];
  thinkingLanguage: 'zh' | 'en';
  hostPromptNote: string;
}

interface GlobalRuleInfo {
  fileName: string;
  baseName: string;
  ext: '.md' | '.txt' | '.md.disabled';
  enabled: boolean;
  sizeBytes: number;
  overLimit: boolean;
  updatedAt: string;
  path: string;
  content: string;
}

interface RoleplayOverrideState {
  enabled: boolean;
  ruleFileName: string;
}

interface PureModeConfig {
  provider: PureProvider;
  ruleFileName: string;
  customSystemPrompt: string;
  includeEnabledMdRules: boolean;
  strictRoleLock: boolean;
  proxyUrl: string;
  ollamaUrl: string;
  ollamaModel: string;
  openaiBaseUrl: string;
  openaiModel: string;
  openaiApiKey: string;
  geminiModel: string;
  geminiApiKey: string;
  temperature: number;
  thinkingEffort: PureThinkingEffort;
  thinkingBudget: number | null;
}

interface PureChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  thinking?: string;
  model?: string;
  createdAt: string;
}

interface PureTopicMeta {
  id: string;
  title: string;
  ruleFileName: string;
  pinned: boolean;
  unread: boolean;
  archived: boolean;
  parentTopicId?: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  lastPreview: string;
}

interface PureModeSnapshot {
  config: PureModeConfig;
  topics: PureTopicMeta[];
  activeTopicId: string | null;
  messages: PureChatMessage[];
  detectedProxy?: string | null;
  systemPromptPreview: string;
}

interface ViewerPayload {
  conversations?: ConversationSummary[];
  selectedConversationId?: string | null;
  details?: ConversationDetails | null;
  thinkingLanguage?: 'zh' | 'en';
  globalRules?: GlobalRuleInfo[];
  roleplayOverride?: RoleplayOverrideState;
  pureMode?: PureModeSnapshot;
}

const el = {
  tabViewerBtn: document.getElementById('tab-viewer-btn') as HTMLButtonElement,
  tabPureBtn: document.getElementById('tab-pure-btn') as HTMLButtonElement,
  statusPill: document.getElementById('status-pill') as HTMLElement,
  viewerTopActions: document.getElementById('viewer-top-actions') as HTMLElement,
  viewerControlsWrap: document.getElementById('viewer-controls-wrap') as HTMLElement,
  viewerPane: document.getElementById('viewer-pane') as HTMLElement,
  purePane: document.getElementById('pure-pane') as HTMLElement,
  alertBanner: document.getElementById('alert-banner') as HTMLElement,
  langZhBtn: document.getElementById('lang-zh-btn') as HTMLButtonElement,
  langEnBtn: document.getElementById('lang-en-btn') as HTMLButtonElement,
  autoRefreshChk: document.getElementById('auto-refresh-chk') as HTMLInputElement,
  refreshBtn: document.getElementById('refresh-btn') as HTMLButtonElement,
  copyMdBtn: document.getElementById('copy-md-btn') as HTMLButtonElement,
  convSearchInput: document.getElementById('conv-search-input') as HTMLInputElement,
  convSelect: document.getElementById('conv-select') as HTMLSelectElement,
  thoughtSearchInput: document.getElementById('thought-search-input') as HTMLInputElement,
  activeRulesBadge: document.getElementById('active-rules-badge') as HTMLElement,
  quickRuleSelect: document.getElementById('quick-rule-select') as HTMLSelectElement,
  quickSwitchBtn: document.getElementById('quick-switch-btn') as HTMLButtonElement,
  manageRulesBtn: document.getElementById('manage-rules-btn') as HTMLButtonElement,
  roleplayLockChk: document.getElementById('roleplay-lock-chk') as HTMLInputElement,
  roleplayLockPill: document.getElementById('roleplay-lock-pill') as HTMLElement,
  roleplayRuleSelect: document.getElementById('roleplay-rule-select') as HTMLSelectElement,
  rulesDrawer: document.getElementById('rules-drawer') as HTMLElement,
  rulesCloseBtn: document.getElementById('rules-close-btn') as HTMLButtonElement,
  newRuleToggleBtn: document.getElementById('new-rule-toggle-btn') as HTMLButtonElement,
  newRuleForm: document.getElementById('new-rule-form') as HTMLElement,
  newRuleName: document.getElementById('new-rule-name') as HTMLInputElement,
  newRuleContent: document.getElementById('new-rule-content') as HTMLTextAreaElement,
  newRuleSaveBtn: document.getElementById('new-rule-save-btn') as HTMLButtonElement,
  rulesList: document.getElementById('rules-list') as HTMLElement,
  summaryBar: document.getElementById('summary-bar') as HTMLElement,
  promptsDrawer: document.getElementById('prompts-drawer') as HTMLElement,
  promptsToggleBtn: document.getElementById('prompts-toggle-btn') as HTMLButtonElement,
  promptsCount: document.getElementById('prompts-count') as HTMLElement,
  promptsChevron: document.getElementById('prompts-chevron') as HTMLElement,
  promptsBody: document.getElementById('prompts-body') as HTMLElement,
  timeline: document.getElementById('timeline') as HTMLElement,
  pureSidebar: document.getElementById('pure-sidebar') as HTMLElement,
  pureSidebarCloseBtn: document.getElementById('pure-sidebar-close-btn') as HTMLButtonElement,
  pureSidebarOpenBtn: document.getElementById('pure-sidebar-open-btn') as HTMLButtonElement,
  pureNewTopicBtn: document.getElementById('pure-new-topic-btn') as HTMLButtonElement,
  pureTopicSearch: document.getElementById('pure-topic-search') as HTMLInputElement,
  pureShowArchivedChk: document.getElementById('pure-show-archived-chk') as HTMLInputElement,
  pureTopicList: document.getElementById('pure-topic-list') as HTMLElement,
  pureActiveTopicTitle: document.getElementById('pure-active-topic-title') as HTMLElement,
  pureRuleSelect: document.getElementById('pure-rule-select') as HTMLSelectElement,
  pureCfgToggleBtn: document.getElementById('pure-cfg-toggle-btn') as HTMLButtonElement,
  purePreviewToggleBtn: document.getElementById('pure-preview-toggle-btn') as HTMLButtonElement,
  pureClearBtn: document.getElementById('pure-clear-btn') as HTMLButtonElement,
  pureCfgDrawer: document.getElementById('pure-cfg-drawer') as HTMLElement,
  pureProviderSelect: document.getElementById('pure-provider-select') as HTMLSelectElement,
  pureIncludeMdChk: document.getElementById('pure-include-md-chk') as HTMLInputElement,
  pureStrictLockChk: document.getElementById('pure-strict-lock-chk') as HTMLInputElement,
  pureProxyInput: document.getElementById('pure-proxy-input') as HTMLInputElement,
  pureProxyHint: document.getElementById('pure-proxy-hint') as HTMLElement,
  pureTempInput: document.getElementById('pure-temp-input') as HTMLInputElement,
  pureThinkingEffort: document.getElementById('pure-thinking-effort') as HTMLSelectElement,
  pureThinkingBudget: document.getElementById('pure-thinking-budget') as HTMLInputElement,
  pureOllamaFields: document.getElementById('pure-ollama-fields') as HTMLElement,
  pureOllamaUrl: document.getElementById('pure-ollama-url') as HTMLInputElement,
  pureOllamaModel: document.getElementById('pure-ollama-model') as HTMLInputElement,
  pureOpenaiFields: document.getElementById('pure-openai-fields') as HTMLElement,
  pureOpenaiUrl: document.getElementById('pure-openai-url') as HTMLInputElement,
  pureOpenaiModel: document.getElementById('pure-openai-model') as HTMLInputElement,
  pureOpenaiKey: document.getElementById('pure-openai-key') as HTMLInputElement,
  pureGeminiFields: document.getElementById('pure-gemini-fields') as HTMLElement,
  pureGeminiModel: document.getElementById('pure-gemini-model') as HTMLInputElement,
  pureGeminiKey: document.getElementById('pure-gemini-key') as HTMLInputElement,
  pureModelsDatalist: document.getElementById('pure-models-datalist') as HTMLDataListElement,
  pureFetchedModelsWrap: document.getElementById('pure-fetched-models-wrap') as HTMLElement,
  pureFetchedModelsSelect: document.getElementById('pure-fetched-models-select') as HTMLSelectElement,
  pureCustomPromptWrap: document.getElementById('pure-custom-prompt-wrap') as HTMLElement,
  pureCustomPrompt: document.getElementById('pure-custom-prompt') as HTMLTextAreaElement,
  pureFetchModelsBtn: document.getElementById('pure-fetch-models-btn') as HTMLButtonElement,
  pureSaveCfgBtn: document.getElementById('pure-save-cfg-btn') as HTMLButtonElement,
  purePromptPreview: document.getElementById('pure-prompt-preview') as HTMLElement,
  purePromptPreviewPre: document.getElementById('pure-prompt-preview-pre') as HTMLElement,
  pureMessages: document.getElementById('pure-messages') as HTMLElement,
  pureInput: document.getElementById('pure-input') as HTMLTextAreaElement,
  pureSendBtn: document.getElementById('pure-send-btn') as HTMLButtonElement,
  pureSplitCol: document.getElementById('pure-split-col') as HTMLElement,
  pureSplitTitle: document.getElementById('pure-split-title') as HTMLElement,
  pureSplitRulePill: document.getElementById('pure-split-rule-pill') as HTMLElement,
  pureSplitCloseBtn: document.getElementById('pure-split-close-btn') as HTMLButtonElement,
  pureSplitMessages: document.getElementById('pure-split-messages') as HTMLElement,
  pureSplitInput: document.getElementById('pure-split-input') as HTMLTextAreaElement,
  pureSplitSendBtn: document.getElementById('pure-split-send-btn') as HTMLButtonElement,
  pureTopicMenu: document.getElementById('pure-topic-menu') as HTMLElement,
};

let conversations: ConversationSummary[] = [];
let selectedConversationId: string | null = null;
let currentDetails: ConversationDetails | null = null;
let globalRules: GlobalRuleInfo[] = [];
let roleplayOverride: RoleplayOverrideState = { enabled: false, ruleFileName: '' };
let pureMode: PureModeSnapshot = {
  config: {
    provider: 'ollama',
    ruleFileName: '',
    customSystemPrompt: '',
    includeEnabledMdRules: true,
    strictRoleLock: true,
    proxyUrl: 'auto',
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'qwen2.5:14b',
    openaiBaseUrl: 'https://api.openai.com/v1',
    openaiModel: 'gpt-4o-mini',
    openaiApiKey: '',
    geminiModel: 'gemini-2.5-flash',
    geminiApiKey: '',
    temperature: 0.9,
    thinkingEffort: 'auto',
    thinkingBudget: null,
  },
  topics: [],
  activeTopicId: null,
  messages: [],
  detectedProxy: null,
  systemPromptPreview: '',
};
let splitTopicId: string | null = null;
let splitMessages: PureChatMessage[] = [];
let renamingTopicId: string | null = null;
let menuTopicId: string | null = null;
let confirmDeleteTopicId: string | null = null;
let autoRefreshTimer: number | null = null;
let promptsDrawerOpen = false;
let pureSending = false;
let splitSending = false;
const expandedEditors = new Set<string>();

const app = new App({ name: 'Thinking Viewer', version: '1.3.0' }, {});

function setStatus(text: string): void {
  el.statusPill.textContent = text;
}

function showAlert(msg: string | null): void {
  if (!msg) {
    el.alertBanner.classList.add('hidden');
    el.alertBanner.textContent = '';
    return;
  }
  el.alertBanner.textContent = msg;
  el.alertBanner.classList.remove('hidden');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

function formatRelativeTime(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.floor(diffHr / 24)}d`;
}

function formatBytes(bytes: number): string {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

function formatArgsPreview(args: unknown): string {
  try {
    const str = JSON.stringify(args);
    return str.length > 80 ? `${str.slice(0, 80)}...` : str;
  } catch {
    return String(args);
  }
}

function getToolErrorText(res: { content?: Array<{ type: string; text?: string }> }): string {
  return res.content?.map((c) => c.text ?? '').filter(Boolean).join('\n') || '操作失败';
}

function switchTab(tab: 'viewer' | 'pure'): void {
  const isViewer = tab === 'viewer';
  el.tabViewerBtn.classList.toggle('active', isViewer);
  el.tabPureBtn.classList.toggle('active', !isViewer);
  el.viewerTopActions.classList.toggle('hidden', !isViewer);
  el.viewerControlsWrap.classList.toggle('hidden', !isViewer);
  el.viewerPane.classList.toggle('hidden', !isViewer);
  el.purePane.classList.toggle('hidden', isViewer);
  closeTopicMenu();
}

function updateLanguageButtons(lang: 'zh' | 'en'): void {
  el.langZhBtn.classList.toggle('active', lang === 'zh');
  el.langEnBtn.classList.toggle('active', lang === 'en');
}

function renderRoleplayOverrideUI(): void {
  el.roleplayLockChk.checked = roleplayOverride.enabled;
  el.roleplayLockPill.textContent = roleplayOverride.enabled
    ? `已锁定: ${roleplayOverride.ruleFileName || '未选文件'}`
    : '未开启';
  el.roleplayLockPill.className = roleplayOverride.enabled ? 'pill pill-success' : 'pill';

  el.roleplayRuleSelect.innerHTML = '';
  if (globalRules.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '无规则文件';
    el.roleplayRuleSelect.appendChild(opt);
    return;
  }

  for (const rule of globalRules) {
    const opt = document.createElement('option');
    opt.value = rule.fileName;
    opt.textContent = `${rule.fileName} (${formatBytes(rule.sizeBytes)})`;
    el.roleplayRuleSelect.appendChild(opt);
  }
  if (
    roleplayOverride.ruleFileName &&
    globalRules.some((r) => r.fileName === roleplayOverride.ruleFileName)
  ) {
    el.roleplayRuleSelect.value = roleplayOverride.ruleFileName;
  } else if (globalRules[0]) {
    el.roleplayRuleSelect.value = globalRules[0].fileName;
  }
}

function renderGlobalRulesUI(): void {
  const active = globalRules.filter((r) => r.enabled);
  el.activeRulesBadge.textContent =
    active.length > 0 ? active.map((r) => r.fileName).join(', ') : '未启用任何全局规则';

  el.quickRuleSelect.innerHTML = '';
  if (globalRules.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = 'rules 目录暂无文件';
    el.quickRuleSelect.appendChild(opt);
  } else {
    for (const rule of globalRules) {
      const opt = document.createElement('option');
      opt.value = rule.fileName;
      opt.textContent = `${rule.enabled ? '● ' : '○ '}${rule.fileName} (${formatBytes(rule.sizeBytes)})`;
      el.quickRuleSelect.appendChild(opt);
    }
    const firstInactive = globalRules.find((r) => !r.enabled);
    if (firstInactive) {
      el.quickRuleSelect.value = firstInactive.fileName;
    }
  }

  renderRoleplayOverrideUI();
  renderPureRuleSelect();

  el.rulesList.innerHTML = '';
  if (globalRules.length === 0) {
    el.rulesList.innerHTML =
      '<div class="empty-state">~/.gemini/config/rules/ 目录下暂无 .md 或 .txt 规则文件。</div>';
    return;
  }

  for (const rule of globalRules) {
    const card = document.createElement('div');
    card.className = 'rule-card';

    const statusClass = rule.enabled ? 'pill-success' : 'pill';
    const statusLabel = rule.enabled ? '已启用 (.md)' : `未启用 (${rule.ext})`;
    const sizePill = rule.overLimit
      ? `<span class="pill pill-danger">${formatBytes(rule.sizeBytes)} / 超出 24KB 上限</span>`
      : `<span class="pill">${formatBytes(rule.sizeBytes)} / 24KB</span>`;
    const isExpanded = expandedEditors.has(rule.fileName);

    card.innerHTML = `
      <div class="rule-card-head">
        <div class="rule-card-info">
          <span class="rule-filename">${escapeHtml(rule.fileName)}</span>
          <span class="pill ${statusClass}">${escapeHtml(statusLabel)}</span>
          ${sizePill}
        </div>
        <div class="rule-card-actions">
          <button class="btn js-exclusive-btn" type="button">设为唯一启用</button>
          <button class="btn js-toggle-btn" type="button">${rule.enabled ? '停用 (.txt)' : '启用 (.md)'}</button>
          <button class="btn js-edit-btn" type="button">${isExpanded ? '收起编辑' : '查看 / 编辑'}</button>
        </div>
      </div>
      <div class="rule-editor ${isExpanded ? '' : 'hidden'}">
        <textarea class="textarea js-rule-textarea" rows="8">${escapeHtml(rule.content)}</textarea>
        <div class="rule-editor-footer">
          <button class="btn js-clean-rule-btn" type="button">清理转义符并保存</button>
          <button class="btn btn-primary js-save-rule-btn" type="button">保存内容</button>
        </div>
      </div>
    `;

    card.querySelector('.js-exclusive-btn')?.addEventListener('click', () => {
      void runExclusiveSwitch(rule.fileName);
    });
    card.querySelector('.js-toggle-btn')?.addEventListener('click', () => {
      void runToggleRule(rule.fileName, !rule.enabled);
    });
    card.querySelector('.js-edit-btn')?.addEventListener('click', () => {
      if (expandedEditors.has(rule.fileName)) expandedEditors.delete(rule.fileName);
      else expandedEditors.add(rule.fileName);
      renderGlobalRulesUI();
    });
    card.querySelector('.js-clean-rule-btn')?.addEventListener('click', () => {
      const ta = card.querySelector('.js-rule-textarea') as HTMLTextAreaElement | null;
      if (ta) void runSaveRule(rule.fileName, ta.value, true);
    });
    card.querySelector('.js-save-rule-btn')?.addEventListener('click', () => {
      const ta = card.querySelector('.js-rule-textarea') as HTMLTextAreaElement | null;
      if (ta) void runSaveRule(rule.fileName, ta.value, false);
    });

    el.rulesList.appendChild(card);
  }
}

function getActiveTopic(): PureTopicMeta | null {
  return pureMode.topics.find((t) => t.id === pureMode.activeTopicId) ?? null;
}

function renderPureRuleSelect(): void {
  el.pureRuleSelect.innerHTML = '';
  for (const rule of globalRules) {
    const opt = document.createElement('option');
    opt.value = rule.fileName;
    opt.textContent = `${rule.fileName} (${formatBytes(rule.sizeBytes)})`;
    el.pureRuleSelect.appendChild(opt);
  }
  const customOpt = document.createElement('option');
  customOpt.value = '__custom__';
  customOpt.textContent = '自定义 System Prompt';
  el.pureRuleSelect.appendChild(customOpt);

  const topic = getActiveTopic();
  const desired = topic?.ruleFileName || pureMode.config.ruleFileName;
  if (
    desired &&
    (desired === '__custom__' || globalRules.some((r) => r.fileName === desired))
  ) {
    el.pureRuleSelect.value = desired;
  } else if (globalRules[0]) {
    el.pureRuleSelect.value = globalRules[0].fileName;
  } else {
    el.pureRuleSelect.value = '__custom__';
  }
  el.pureCustomPromptWrap.classList.toggle('hidden', el.pureRuleSelect.value !== '__custom__');
}

function syncPureConfigForm(): void {
  const cfg = pureMode.config;
  el.pureProviderSelect.value = cfg.provider;
  el.pureIncludeMdChk.checked = cfg.includeEnabledMdRules !== false;
  el.pureStrictLockChk.checked = cfg.strictRoleLock !== false;
  el.pureProxyInput.value = cfg.proxyUrl || 'auto';
  el.pureProxyHint.textContent = pureMode.detectedProxy
    ? `检测到系统代理：${pureMode.detectedProxy}（保持 auto 即可自动走该代理）`
    : '未检测到系统代理（如需梯子请在上方填写如 http://127.0.0.1:7890）';
  el.pureTempInput.value = String(cfg.temperature ?? 0.9);
  el.pureThinkingEffort.value = cfg.thinkingEffort || 'auto';
  el.pureThinkingBudget.value =
    typeof cfg.thinkingBudget === 'number' && cfg.thinkingBudget > 0 ? String(cfg.thinkingBudget) : '';
  el.pureOllamaUrl.value = cfg.ollamaUrl;
  el.pureOllamaModel.value = cfg.ollamaModel;
  el.pureOpenaiUrl.value = cfg.openaiBaseUrl;
  el.pureOpenaiModel.value = cfg.openaiModel;
  el.pureOpenaiKey.value = cfg.openaiApiKey;
  el.pureGeminiModel.value = cfg.geminiModel;
  el.pureGeminiKey.value = cfg.geminiApiKey;
  el.pureCustomPrompt.value = cfg.customSystemPrompt;
  el.purePromptPreviewPre.textContent = pureMode.systemPromptPreview || '(空)';
  updatePureProviderVisibility(cfg.provider);
  renderPureRuleSelect();
}

function updatePureProviderVisibility(provider: PureProvider): void {
  el.pureOllamaFields.classList.toggle('hidden', provider !== 'ollama');
  el.pureOpenaiFields.classList.toggle('hidden', provider !== 'openai_compat');
  el.pureGeminiFields.classList.toggle('hidden', provider !== 'gemini');
}

function renderPureTopicsSidebar(): void {
  const activeTopic = getActiveTopic();
  el.pureActiveTopicTitle.textContent = activeTopic ? activeTopic.title : '新话题';

  const q = el.pureTopicSearch.value.trim().toLowerCase();
  const filtered = q
    ? pureMode.topics.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.ruleFileName.toLowerCase().includes(q) ||
          t.lastPreview.toLowerCase().includes(q),
      )
    : pureMode.topics;

  el.pureTopicList.innerHTML = '';
  if (filtered.length === 0) {
    el.pureTopicList.innerHTML =
      '<div class="empty-state">暂无话题，点击上方「+ 新话题」开始。</div>';
    return;
  }

  for (const topic of filtered) {
    const item = document.createElement('div');
    item.className = `topic-item ${topic.id === pureMode.activeTopicId ? 'active' : ''}`;

    const mainDiv = document.createElement('div');
    mainDiv.className = 'topic-item-main';

    if (renamingTopicId === topic.id) {
      const renameInput = document.createElement('input');
      renameInput.type = 'text';
      renameInput.className = 'input topic-rename-input';
      renameInput.value = topic.title;
      renameInput.addEventListener('click', (e) => e.stopPropagation());
      renameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          void finishRenameTopic(topic.id, renameInput.value);
        } else if (e.key === 'Escape') {
          renamingTopicId = null;
          renderPureTopicsSidebar();
        }
      });
      renameInput.addEventListener('blur', () => {
        if (renamingTopicId === topic.id) {
          void finishRenameTopic(topic.id, renameInput.value);
        }
      });
      mainDiv.appendChild(renameInput);
      window.setTimeout(() => {
        renameInput.focus();
        renameInput.select();
      }, 0);
    } else {
      const pinPrefix = topic.pinned ? '📌 ' : '';
      const dotHtml = topic.unread ? '<span class="topic-unread-dot" title="未读"></span>' : '';
      const archivedBadge = topic.archived ? '<span class="pill">归档</span>' : '';
      mainDiv.innerHTML = `
        <div class="topic-title-row">
          ${dotHtml}
          <span class="topic-title-text" title="${escapeHtml(topic.title)}">${pinPrefix}${escapeHtml(topic.title)}</span>
          ${archivedBadge}
        </div>
        <div class="topic-meta-row">
          <span>${escapeHtml(topic.ruleFileName || '默认')}</span>
          <span>· ${topic.messageCount}条</span>
          <span>· ${escapeHtml(formatRelativeTime(topic.updatedAt))}</span>
        </div>
      `;
    }

    const menuBtn = document.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'topic-menu-btn';
    menuBtn.title = '话题操作';
    menuBtn.textContent = '⋯';
    menuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openTopicMenu(topic.id, menuBtn);
    });

    item.appendChild(mainDiv);
    item.appendChild(menuBtn);
    item.addEventListener('click', () => {
      if (renamingTopicId === topic.id) return;
      void selectPureTopic(topic.id);
    });
    item.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openTopicMenu(topic.id, menuBtn, e.clientX, e.clientY);
    });

    el.pureTopicList.appendChild(item);
  }
}

function closeTopicMenu(): void {
  menuTopicId = null;
  confirmDeleteTopicId = null;
  el.pureTopicMenu.classList.add('hidden');
  el.pureTopicMenu.innerHTML = '';
}

function openTopicMenu(topicId: string, anchor: HTMLElement, x?: number, y?: number): void {
  const topic = pureMode.topics.find((t) => t.id === topicId);
  if (!topic) return;

  menuTopicId = topicId;
  confirmDeleteTopicId = null;

  const renderMenu = () => {
    const isConfirming = confirmDeleteTopicId === topic.id;
    el.pureTopicMenu.innerHTML = `
      <button class="context-menu-item" data-act="rename" type="button">✏️ Rename (重命名)</button>
      <button class="context-menu-item" data-act="pin" type="button">📌 ${topic.pinned ? 'Unpin (取消置顶)' : 'Pin (置顶)'}</button>
      <button class="context-menu-item" data-act="unread" type="button">🔵 ${topic.unread ? 'Mark Read (标为已读)' : 'Mark Unread (标为未读)'}</button>
      <div class="context-menu-sep"></div>
      <button class="context-menu-item" data-act="copy-md" type="button">📋 Copy Markdown</button>
      <button class="context-menu-item" data-act="copy-txt" type="button">📄 Copy Text</button>
      <button class="context-menu-item" data-act="fork" type="button">⑂ Fork (分叉新话题)</button>
      <button class="context-menu-item" data-act="split" type="button">▥ Split (右侧分屏)</button>
      <div class="context-menu-sep"></div>
      <button class="context-menu-item" data-act="archive" type="button">📦 ${topic.archived ? 'Unarchive (取消归档)' : 'Archive (归档)'}</button>
      <button class="context-menu-item danger" data-act="delete" type="button">🗑 ${isConfirming ? '确认永久删除？(再点一次)' : 'Delete (删除)'}</button>
    `;

    el.pureTopicMenu.querySelectorAll('button[data-act]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const act = (btn as HTMLElement).dataset.act;
        if (act === 'delete' && confirmDeleteTopicId !== topic.id) {
          confirmDeleteTopicId = topic.id;
          renderMenu();
          return;
        }
        void handleTopicMenuAction(topic, act || '');
      });
    });
  };

  renderMenu();
  el.pureTopicMenu.classList.remove('hidden');

  const rect = anchor.getBoundingClientRect();
  const posX = x ?? Math.min(rect.right + 4, window.innerWidth - 195);
  const posY = y ?? Math.min(rect.top, window.innerHeight - 310);
  el.pureTopicMenu.style.left = `${Math.max(8, posX)}px`;
  el.pureTopicMenu.style.top = `${Math.max(8, posY)}px`;
}

async function handleTopicMenuAction(topic: PureTopicMeta, act: string): Promise<void> {
  closeTopicMenu();
  const includeArchived = el.pureShowArchivedChk.checked;

  switch (act) {
    case 'rename':
      renamingTopicId = topic.id;
      renderPureTopicsSidebar();
      break;
    case 'pin':
      await updateTopicAction(topic.id, { pinned: !topic.pinned, includeArchived });
      break;
    case 'unread':
      await updateTopicAction(topic.id, { unread: !topic.unread, includeArchived });
      break;
    case 'archive':
      await updateTopicAction(topic.id, { archived: !topic.archived, includeArchived });
      break;
    case 'copy-md':
    case 'copy-txt': {
      const fmt = act === 'copy-md' ? 'markdown' : 'text';
      const res = await app.callServerTool({
        name: 'export_pure_topic',
        arguments: { topicId: topic.id, format: fmt },
      });
      const sc = res.structuredContent as { exported?: string } | undefined;
      if (sc?.exported) {
        await navigator.clipboard.writeText(sc.exported).catch(() => undefined);
        setStatus(`已复制 ${fmt.toUpperCase()}`);
      }
      break;
    }
    case 'fork':
      await forkTopicAction(topic.id);
      break;
    case 'split':
      await openSplitTopic(topic.id);
      break;
    case 'delete': {
      const res = await app.callServerTool({
        name: 'delete_pure_topic',
        arguments: { topicId: topic.id, includeArchived },
      });
      const sc = res.structuredContent as { topics?: PureTopicMeta[] } | undefined;
      if (sc?.topics) {
        pureMode.topics = sc.topics;
        if (splitTopicId === topic.id) {
          splitTopicId = null;
          el.pureSplitCol.classList.add('hidden');
        }
        if (pureMode.activeTopicId === topic.id) {
          const nextId = sc.topics[0]?.id ?? null;
          if (nextId) await selectPureTopic(nextId);
          else {
            pureMode.activeTopicId = null;
            pureMode.messages = [];
            renderPureTopicsSidebar();
            renderPureMessages();
          }
        } else {
          renderPureTopicsSidebar();
        }
        setStatus('已删除话题');
      }
      break;
    }
  }
}

function renderMessageList(
  container: HTMLElement,
  messages: PureChatMessage[],
  target: 'main' | 'split',
  topicId: string | null,
  emptyText: string,
): void {
  if (messages.length === 0) {
    container.innerHTML = `<div class="empty-state">${escapeHtml(emptyText)}</div>`;
    return;
  }

  container.innerHTML = '';
  for (const msg of messages) {
    const bubble = document.createElement('div');
    bubble.className = msg.role === 'user' ? 'pure-msg pure-msg-user' : 'pure-msg pure-msg-assistant';

    const meta =
      msg.role === 'user'
        ? `你 · ${formatTime(msg.createdAt)}`
        : `${escapeHtml(msg.model || '角色')} · ${formatTime(msg.createdAt)}`;
    const thinkingHtml = msg.thinking
      ? `<details class="pure-thinking-details"><summary>模型思考过程</summary><pre>${escapeHtml(msg.thinking)}</pre></details>`
      : '';

    bubble.innerHTML = `
      <div class="pure-msg-meta">${meta}</div>
      ${thinkingHtml}
      <div>${escapeHtml(msg.content)}</div>
    `;

    if (topicId) {
      const foot = document.createElement('div');
      foot.className = 'pure-msg-foot';

      const rollbackBtn = document.createElement('button');
      rollbackBtn.type = 'button';
      rollbackBtn.className = 'btn btn-xs';
      rollbackBtn.title = '去除此条（含触发它的提问）及后文全部内容，并把提问放回输入框';
      rollbackBtn.textContent = '↩ 回撤';
      rollbackBtn.addEventListener('click', () => {
        void rollbackTopicAction(target, topicId, msg.id);
      });
      foot.appendChild(rollbackBtn);

      if (target === 'main' && msg.role === 'assistant') {
        const forkBtn = document.createElement('button');
        forkBtn.type = 'button';
        forkBtn.className = 'btn btn-xs';
        forkBtn.textContent = '⑂ 从此处分叉';
        forkBtn.addEventListener('click', () => {
          void forkTopicAction(topicId, msg.id);
        });
        foot.appendChild(forkBtn);
      }

      bubble.appendChild(foot);
    }

    container.appendChild(bubble);
  }
  container.scrollTop = container.scrollHeight;
}

function renderPureMessages(): void {
  renderMessageList(
    el.pureMessages,
    pureMode.messages,
    'main',
    pureMode.activeTopicId,
    '已进入纯净模式：请在左侧新建或选择话题，直接开始零底座对话。',
  );
}

function renderSplitMessages(): void {
  const splitTopic = pureMode.topics.find((t) => t.id === splitTopicId);
  if (!splitTopic) {
    el.pureSplitCol.classList.add('hidden');
    return;
  }
  el.pureSplitCol.classList.remove('hidden');
  el.pureSplitTitle.textContent = splitTopic.title;
  el.pureSplitRulePill.textContent = splitTopic.ruleFileName || '默认';
  renderMessageList(el.pureSplitMessages, splitMessages, 'split', splitTopic.id, '该分屏话题暂无消息。');
}

function renderConversationSelect(): void {
  const filter = el.convSearchInput.value.trim().toLowerCase();
  const filtered = filter
    ? conversations.filter(
        (c) => c.title.toLowerCase().includes(filter) || c.id.toLowerCase().includes(filter),
      )
    : conversations;

  el.convSelect.innerHTML = '';
  if (filtered.length === 0) {
    const opt = document.createElement('option');
    opt.value = '';
    opt.textContent = '无匹配会话';
    el.convSelect.appendChild(opt);
    return;
  }

  for (const conv of filtered) {
    const opt = document.createElement('option');
    opt.value = conv.id;
    opt.textContent = `[思考 ${conv.thinkingCount}] ${conv.title} (${formatTime(conv.updatedAt)})`;
    if (conv.id === selectedConversationId) opt.selected = true;
    el.convSelect.appendChild(opt);
  }
}

function renderPromptsDrawer(details: ConversationDetails): void {
  const turnInjectionsCount = details.turns.reduce((acc, t) => acc + t.injectedTags.length, 0);
  const totalCount =
    turnInjectionsCount + details.activeRules.length + details.loadedSkills.length;

  el.promptsDrawer.classList.remove('hidden');
  el.promptsCount.textContent = String(totalCount);

  const chunks: string[] = [];
  chunks.push(`<div class="prompt-note">${escapeHtml(details.hostPromptNote)}</div>`);

  if (details.activeRules.length > 0) {
    chunks.push(`<div class="sub-section-title">本会话对应本地规则（Rules）</div>`);
    for (const rule of details.activeRules) {
      chunks.push(`
        <details class="prompt-card">
          <summary><span>${escapeHtml(rule.label)}</span><span class="pill">${escapeHtml(rule.scope)}</span></summary>
          <pre>${escapeHtml(rule.content)}</pre>
        </details>
      `);
    }
  }

  if (details.loadedSkills.length > 0) {
    chunks.push(`<div class="sub-section-title">本会话通过 read_file 加载的 Skill</div>`);
    for (const skill of details.loadedSkills) {
      chunks.push(`
        <details class="prompt-card">
          <summary><span>Skill: ${escapeHtml(skill.name)}</span><span class="pill">Step ${skill.stepIndex}</span></summary>
          <pre>${escapeHtml(skill.path)}</pre>
        </details>
      `);
    }
  }

  const turnsWithInjections = details.turns.filter((t) => t.injectedTags.length > 0);
  if (turnsWithInjections.length > 0) {
    chunks.push(`<div class="sub-section-title">每轮由宿主注入到 USER_INPUT 的系统标签</div>`);
    for (const turn of turnsWithInjections) {
      for (const tag of turn.injectedTags) {
        chunks.push(`
          <details class="prompt-card">
            <summary><span>Turn #${turn.turnIndex} · &lt;${escapeHtml(tag.tag)}&gt;</span><span class="pill">${tag.content.length} 字符</span></summary>
            <pre>${escapeHtml(tag.content)}</pre>
          </details>
        `);
      }
    }
  }

  el.promptsBody.innerHTML = chunks.join('');
}

function renderDetails(): void {
  if (!currentDetails) {
    el.summaryBar.classList.add('hidden');
    el.promptsDrawer.classList.add('hidden');
    el.timeline.innerHTML = '<div class="empty-state">未找到可显示的会话日志。</div>';
    return;
  }

  const { summary, turns } = currentDetails;
  el.summaryBar.classList.remove('hidden');
  el.summaryBar.innerHTML = `
    <span>会话 ID: <strong>${escapeHtml(summary.id.slice(0, 8))}…</strong></span>
    <span>真实思考步数: <strong>${summary.thinkingCount}</strong></span>
    <span>工具调用: <strong>${summary.toolCallCount}</strong></span>
    <span>最近模型: <strong>${escapeHtml(summary.lastModel || '未知')}</strong></span>
    <span>数据源: <strong>${escapeHtml(summary.sourceFile)}</strong></span>
  `;

  renderPromptsDrawer(currentDetails);

  const query = el.thoughtSearchInput.value.trim().toLowerCase();
  const blocks: string[] = [];

  for (const turn of turns) {
    const matchedSteps = turn.thinkingSteps.filter((step) => {
      if (!query) return true;
      if (step.thinking.toLowerCase().includes(query)) return true;
      return step.toolCalls.some(
        (tc) =>
          tc.name.toLowerCase().includes(query) ||
          JSON.stringify(tc.args).toLowerCase().includes(query),
      );
    });

    if (matchedSteps.length === 0) continue;

    const stepCards = matchedSteps
      .map((step) => {
        const usageText = step.usage
          ? `in ${step.usage.inputTokens ?? '-'} · cache ${step.usage.cacheReadTokens ?? 0} · out ${step.usage.outputTokens ?? '-'}`
          : '';
        const toolsHtml =
          step.toolCalls.length > 0
            ? `
            <div class="tool-calls-box">
              <div class="tool-calls-label">调用工具 (${step.toolCalls.length})</div>
              ${step.toolCalls
                .map(
                  (tc) => `
                <details class="tool-call-item">
                  <summary><span class="tool-name">${escapeHtml(tc.name)}</span><span class="tool-preview">${escapeHtml(formatArgsPreview(tc.args))}</span></summary>
                  <pre>${escapeHtml(JSON.stringify(tc.args, null, 2))}</pre>
                </details>
              `,
                )
                .join('')}
            </div>
          `
            : '';

        return `
          <article class="thinking-card">
            <div class="thinking-card-head">
              <div class="thinking-card-head-left">
                <span class="pill pill-accent">Step ${step.stepIndex}</span>
                <span>${escapeHtml(formatTime(step.createdAt))}</span>
                ${step.model ? `<span class="pill">${escapeHtml(step.model)}</span>` : ''}
              </div>
              ${usageText ? `<span>${escapeHtml(usageText)}</span>` : ''}
            </div>
            <div class="thinking-body">${escapeHtml(step.thinking)}</div>
            ${toolsHtml}
          </article>
        `;
      })
      .join('');

    blocks.push(`
      <section class="turn-block">
        <div class="turn-header" title="${escapeHtml(turn.userRequest)}">
          <span class="turn-badge">提问 #${turn.turnIndex}</span>
          <span class="turn-prompt">${escapeHtml(turn.userRequest)}</span>
        </div>
        ${stepCards}
      </section>
    `);
  }

  el.timeline.innerHTML =
    blocks.length > 0
      ? blocks.join('')
      : '<div class="empty-state">当前会话没有匹配的思考片段（仅展示模型含 thinking 的思考步）。</div>';
}

async function fetchConversationDetails(conversationId: string): Promise<void> {
  setStatus('加载中…');
  try {
    const res = await app.callServerTool({
      name: 'get_conversation_details',
      arguments: { conversationId },
    });
    const sc = res.structuredContent as { details?: ConversationDetails } | undefined;
    if (sc?.details) {
      currentDetails = sc.details;
      selectedConversationId = sc.details.summary.id;
      updateLanguageButtons(sc.details.thinkingLanguage);
      renderConversationSelect();
      renderDetails();
      setStatus(`已更新 ${formatTime(new Date().toISOString())}`);
    } else {
      setStatus('加载失败');
    }
  } catch (err) {
    setStatus('加载出错');
    el.timeline.innerHTML = `<div class="empty-state">加载会话失败：${escapeHtml(String(err))}</div>`;
  }
}

async function refreshAll(): Promise<void> {
  showAlert(null);
  setStatus('刷新中…');
  try {
    const listRes = await app.callServerTool({
      name: 'list_conversations',
      arguments: {},
    });
    const sc = listRes.structuredContent as ViewerPayload | undefined;
    if (sc?.globalRules) {
      globalRules = sc.globalRules;
      renderGlobalRulesUI();
    }
    if (sc?.roleplayOverride) {
      roleplayOverride = sc.roleplayOverride;
      renderRoleplayOverrideUI();
    }
    if (sc?.pureMode) {
      pureMode = sc.pureMode;
      syncPureConfigForm();
      renderPureTopicsSidebar();
      renderPureMessages();
    }
    if (sc?.conversations) {
      conversations = sc.conversations;
      if (sc.thinkingLanguage) updateLanguageButtons(sc.thinkingLanguage);
      if (!selectedConversationId || !conversations.some((c) => c.id === selectedConversationId)) {
        selectedConversationId = conversations[0]?.id ?? null;
      }
      renderConversationSelect();
    }
    if (selectedConversationId) {
      await fetchConversationDetails(selectedConversationId);
    } else {
      currentDetails = null;
      renderDetails();
      setStatus('无会话');
    }
  } catch {
    setStatus('刷新失败');
  }
}

async function reloadPureState(): Promise<void> {
  const res = await app.callServerTool({
    name: 'get_pure_mode_state',
    arguments: {
      topicId: pureMode.activeTopicId ?? undefined,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  const sc = res.structuredContent as { pureMode?: PureModeSnapshot } | undefined;
  if (sc?.pureMode) {
    pureMode = sc.pureMode;
    syncPureConfigForm();
    renderPureTopicsSidebar();
    renderPureMessages();
  }
}

async function selectPureTopic(topicId: string): Promise<void> {
  const res = await app.callServerTool({
    name: 'select_pure_topic',
    arguments: {
      topicId,
      clearUnread: true,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  const sc = res.structuredContent as
    | {
        topics?: PureTopicMeta[];
        messages?: PureChatMessage[];
        systemPromptPreview?: string;
      }
    | undefined;
  if (sc) {
    pureMode.activeTopicId = topicId;
    if (sc.topics) pureMode.topics = sc.topics;
    if (sc.messages) pureMode.messages = sc.messages;
    if (sc.systemPromptPreview !== undefined) {
      pureMode.systemPromptPreview = sc.systemPromptPreview;
    }
    syncPureConfigForm();
    renderPureTopicsSidebar();
    renderPureMessages();
  }
}

async function openSplitTopic(topicId: string): Promise<void> {
  const res = await app.callServerTool({
    name: 'select_pure_topic',
    arguments: {
      topicId,
      clearUnread: false,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  const sc = res.structuredContent as { messages?: PureChatMessage[] } | undefined;
  if (sc?.messages) {
    splitTopicId = topicId;
    splitMessages = sc.messages;
    renderSplitMessages();
    setStatus('已开启右侧分屏');
  }
}

async function createNewPureTopic(): Promise<void> {
  showAlert(null);
  const res = await app.callServerTool({
    name: 'create_pure_topic',
    arguments: {
      ruleFileName: el.pureRuleSelect.value || pureMode.config.ruleFileName,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  const sc = res.structuredContent as { pureMode?: PureModeSnapshot } | undefined;
  if (sc?.pureMode) {
    pureMode = sc.pureMode;
    syncPureConfigForm();
    renderPureTopicsSidebar();
    renderPureMessages();
    el.pureInput.focus();
    setStatus('已新建话题');
  }
}

async function finishRenameTopic(topicId: string, nextTitle: string): Promise<void> {
  renamingTopicId = null;
  if (nextTitle.trim()) {
    await updateTopicAction(topicId, {
      title: nextTitle.trim(),
      includeArchived: el.pureShowArchivedChk.checked,
    });
  } else {
    renderPureTopicsSidebar();
  }
}

async function updateTopicAction(
  topicId: string,
  patch: {
    title?: string;
    pinned?: boolean;
    unread?: boolean;
    archived?: boolean;
    ruleFileName?: string;
    includeArchived?: boolean;
  },
): Promise<void> {
  const res = await app.callServerTool({
    name: 'update_pure_topic',
    arguments: { topicId, ...patch },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    return;
  }
  const sc = res.structuredContent as
    | { topics?: PureTopicMeta[]; systemPromptPreview?: string }
    | undefined;
  if (sc?.topics) {
    pureMode.topics = sc.topics;
    if (topicId === pureMode.activeTopicId && sc.systemPromptPreview !== undefined) {
      pureMode.systemPromptPreview = sc.systemPromptPreview;
      el.purePromptPreviewPre.textContent = pureMode.systemPromptPreview;
    }
    renderPureTopicsSidebar();
    if (splitTopicId) renderSplitMessages();
  }
}

async function forkTopicAction(sourceTopicId: string, upToMessageId?: string): Promise<void> {
  const res = await app.callServerTool({
    name: 'fork_pure_topic',
    arguments: {
      topicId: sourceTopicId,
      upToMessageId,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    return;
  }
  const sc = res.structuredContent as
    | { topic?: PureTopicMeta; topics?: PureTopicMeta[]; messages?: PureChatMessage[] }
    | undefined;
  if (sc?.topic && sc.topics && sc.messages) {
    pureMode.topics = sc.topics;
    pureMode.activeTopicId = sc.topic.id;
    pureMode.messages = sc.messages;
    syncPureConfigForm();
    renderPureTopicsSidebar();
    renderPureMessages();
    setStatus(`已创建分支：${sc.topic.title}`);
  }
}

async function rollbackTopicAction(
  target: 'main' | 'split',
  topicId: string,
  messageId: string,
): Promise<void> {
  showAlert(null);
  const res = await app.callServerTool({
    name: 'rollback_pure_topic',
    arguments: {
      topicId,
      messageId,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    return;
  }
  const sc = res.structuredContent as
    | {
        topic?: PureTopicMeta;
        topics?: PureTopicMeta[];
        messages?: PureChatMessage[];
        restoredInput?: string;
      }
    | undefined;
  if (!sc?.topics || !sc.messages) return;

  pureMode.topics = sc.topics;
  if (pureMode.activeTopicId === topicId) {
    pureMode.messages = sc.messages;
    renderPureMessages();
  }
  if (splitTopicId === topicId) {
    splitMessages = sc.messages;
    renderSplitMessages();
  }
  renderPureTopicsSidebar();

  const inputEl = target === 'main' ? el.pureInput : el.pureSplitInput;
  if (sc.restoredInput) {
    inputEl.value = sc.restoredInput;
  }
  inputEl.focus();
  inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
  setStatus(sc.restoredInput ? '已回撤并恢复输入内容' : '已回撤至该消息之前');
}

async function runExclusiveSwitch(fileName: string): Promise<void> {
  if (!fileName) return;
  showAlert(null);
  setStatus('切换全局规则…');
  const res = await app.callServerTool({
    name: 'switch_exclusive_global_rule',
    arguments: { fileName },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    setStatus('切换失败');
    return;
  }
  const sc = res.structuredContent as { rules?: GlobalRuleInfo[]; activeFileName?: string } | undefined;
  if (sc?.rules) {
    globalRules = sc.rules;
    renderGlobalRulesUI();
  }
  setStatus(`已切换为 ${sc?.activeFileName ?? fileName}`);
}

async function runToggleRule(fileName: string, enabled: boolean): Promise<void> {
  showAlert(null);
  setStatus(enabled ? '启用规则…' : '停用规则…');
  const res = await app.callServerTool({
    name: 'toggle_global_rule',
    arguments: { fileName, enabled },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    setStatus('操作失败');
    return;
  }
  const sc = res.structuredContent as { rules?: GlobalRuleInfo[]; changedTo?: string } | undefined;
  if (sc?.rules) {
    globalRules = sc.rules;
    renderGlobalRulesUI();
  }
  setStatus(`已变更：${sc?.changedTo ?? fileName}`);
}

async function runSaveRule(fileName: string, content: string, sanitize: boolean): Promise<void> {
  showAlert(null);
  setStatus(sanitize ? '清理并保存…' : '保存规则…');
  const res = await app.callServerTool({
    name: 'save_global_rule',
    arguments: { fileName, content, sanitize },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    setStatus('保存失败');
    return;
  }
  const sc = res.structuredContent as { rules?: GlobalRuleInfo[]; savedFileName?: string } | undefined;
  if (sc?.rules) {
    globalRules = sc.rules;
    renderGlobalRulesUI();
  }
  setStatus(`已保存 ${sc?.savedFileName ?? fileName}`);
}

async function updateRoleplayOverride(patch: Partial<RoleplayOverrideState>): Promise<void> {
  showAlert(null);
  const res = await app.callServerTool({
    name: 'set_roleplay_override',
    arguments: patch,
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    return;
  }
  const sc = res.structuredContent as { roleplayOverride?: RoleplayOverrideState } | undefined;
  if (sc?.roleplayOverride) {
    roleplayOverride = sc.roleplayOverride;
    renderRoleplayOverrideUI();
    setStatus(
      roleplayOverride.enabled
        ? `角色锁已开启 (${roleplayOverride.ruleFileName})`
        : '角色锁已关闭',
    );
  }
}

async function savePureConfig(patch?: Partial<PureModeConfig>): Promise<void> {
  showAlert(null);
  const payload = patch ?? {
    provider: el.pureProviderSelect.value as PureProvider,
    ruleFileName: el.pureRuleSelect.value,
    customSystemPrompt: el.pureCustomPrompt.value,
    includeEnabledMdRules: el.pureIncludeMdChk.checked,
    strictRoleLock: el.pureStrictLockChk.checked,
    proxyUrl: el.pureProxyInput.value.trim() || 'auto',
    ollamaUrl: el.pureOllamaUrl.value.trim() || 'http://localhost:11434',
    ollamaModel: el.pureOllamaModel.value.trim() || 'qwen2.5:14b',
    openaiBaseUrl: el.pureOpenaiUrl.value.trim() || 'https://api.openai.com/v1',
    openaiModel: el.pureOpenaiModel.value.trim() || 'gpt-4o-mini',
    openaiApiKey: el.pureOpenaiKey.value.trim(),
    geminiModel: el.pureGeminiModel.value.trim() || 'gemini-2.5-flash',
    geminiApiKey: el.pureGeminiKey.value.trim(),
    temperature: Number(el.pureTempInput.value) || 0.9,
    thinkingEffort: (el.pureThinkingEffort.value as PureThinkingEffort) || 'auto',
    thinkingBudget: (() => {
      const raw = el.pureThinkingBudget.value.trim();
      if (!raw) return null;
      const n = Number(raw);
      return Number.isFinite(n) && n > 0 ? Math.min(65536, Math.round(n)) : null;
    })(),
  };
  const res = await app.callServerTool({
    name: 'save_pure_mode_config',
    arguments: {
      ...payload,
      activeTopicId: pureMode.activeTopicId ?? undefined,
      includeArchived: el.pureShowArchivedChk.checked,
    },
  });
  if (res.isError) {
    showAlert(getToolErrorText(res));
    return;
  }
  const sc = res.structuredContent as { pureMode?: PureModeSnapshot } | undefined;
  if (sc?.pureMode) {
    pureMode = sc.pureMode;
    syncPureConfigForm();
    renderPureTopicsSidebar();
    setStatus('纯净模式配置已保存');
  }
}

async function sendPureMessageTo(target: 'main' | 'split'): Promise<void> {
  const inputEl = target === 'main' ? el.pureInput : el.pureSplitInput;
  const btnEl = target === 'main' ? el.pureSendBtn : el.pureSplitSendBtn;
  const targetTopicId = target === 'main' ? pureMode.activeTopicId : splitTopicId;

  const text = inputEl.value.trim();
  if (!text) return;
  if (target === 'main' && pureSending) return;
  if (target === 'split' && (splitSending || !targetTopicId)) return;

  showAlert(null);
  if (target === 'main') pureSending = true;
  else splitSending = true;
  btnEl.disabled = true;
  setStatus('纯净模式生成中…');

  try {
    const res = await app.callServerTool({
      name: 'send_pure_chat_message',
      arguments: {
        topicId: targetTopicId ?? undefined,
        text,
        includeArchived: el.pureShowArchivedChk.checked,
      },
    });
    if (res.isError) {
      showAlert(getToolErrorText(res));
      setStatus('发送失败');
      return;
    }
    const sc = res.structuredContent as
      | { topic?: PureTopicMeta; topics?: PureTopicMeta[]; messages?: PureChatMessage[] }
      | undefined;
    if (sc?.topics) pureMode.topics = sc.topics;
    if (sc?.topic && sc.messages) {
      if (target === 'main') {
        pureMode.activeTopicId = sc.topic.id;
        pureMode.messages = sc.messages;
        renderPureMessages();
      } else {
        splitMessages = sc.messages;
        renderSplitMessages();
      }
      if (splitTopicId === sc.topic.id && target === 'main') {
        splitMessages = sc.messages;
        renderSplitMessages();
      }
      if (pureMode.activeTopicId === sc.topic.id && target === 'split') {
        pureMode.messages = sc.messages;
        renderPureMessages();
      }
      renderPureTopicsSidebar();
      inputEl.value = '';
      setStatus('就绪');
    }
  } catch (err) {
    showAlert(`纯净模式请求失败：${String(err)}`);
    setStatus('发送失败');
  } finally {
    if (target === 'main') pureSending = false;
    else splitSending = false;
    btnEl.disabled = false;
  }
}

async function switchThinkingLanguage(lang: 'zh' | 'en'): Promise<void> {
  showAlert(null);
  setStatus('更新生成规则…');
  try {
    const res = await app.callServerTool({
      name: 'set_thinking_language',
      arguments: { language: lang },
    });
    if (!res.isError) {
      updateLanguageButtons(lang);
      setStatus(lang === 'zh' ? '生成规则已设为中文' : 'Rule set to English');
      if (selectedConversationId) await fetchConversationDetails(selectedConversationId);
    }
  } catch {
    setStatus('切换失败');
  }
}

function buildMarkdownExport(details: ConversationDetails): string {
  const lines: string[] = [];
  lines.push(`# 思考链记录：${details.summary.title}`);
  lines.push(`- 会话 ID: \`${details.summary.id}\``);
  lines.push(`- 模型: \`${details.summary.lastModel}\``);
  lines.push(`- 思考步数: ${details.summary.thinkingCount} | 工具调用: ${details.summary.toolCallCount}`);
  lines.push('');

  for (const turn of details.turns) {
    if (turn.thinkingSteps.length === 0) continue;
    lines.push(`## 提问 #${turn.turnIndex}: ${turn.userRequest}`);
    lines.push('');
    for (const step of turn.thinkingSteps) {
      lines.push(`### Step ${step.stepIndex} (${step.createdAt})`);
      lines.push('');
      lines.push(step.thinking);
      lines.push('');
      if (step.toolCalls.length > 0) {
        lines.push('**调用工具：**');
        for (const tc of step.toolCalls) {
          lines.push(`- \`${tc.name}\`: \`${JSON.stringify(tc.args)}\``);
        }
        lines.push('');
      }
    }
  }
  return lines.join('\n');
}

function applyPayload(payload: ViewerPayload): void {
  if (payload.conversations) conversations = payload.conversations;
  if (payload.selectedConversationId !== undefined) {
    selectedConversationId = payload.selectedConversationId;
  }
  if (payload.thinkingLanguage) updateLanguageButtons(payload.thinkingLanguage);
  if (payload.globalRules) {
    globalRules = payload.globalRules;
    renderGlobalRulesUI();
  }
  if (payload.roleplayOverride) {
    roleplayOverride = payload.roleplayOverride;
    renderRoleplayOverrideUI();
  }
  if (payload.pureMode) {
    pureMode = payload.pureMode;
    syncPureConfigForm();
    renderPureTopicsSidebar();
    renderPureMessages();
  }

  renderConversationSelect();

  if (payload.details) {
    currentDetails = payload.details;
    renderDetails();
    setStatus('已就绪');
  } else if (selectedConversationId) {
    void fetchConversationDetails(selectedConversationId);
  } else {
    currentDetails = null;
    renderDetails();
    setStatus('无会话');
  }
}

document.addEventListener('click', () => {
  if (menuTopicId) closeTopicMenu();
});

el.tabViewerBtn.addEventListener('click', () => switchTab('viewer'));
el.tabPureBtn.addEventListener('click', () => switchTab('pure'));

el.promptsToggleBtn.addEventListener('click', () => {
  promptsDrawerOpen = !promptsDrawerOpen;
  el.promptsToggleBtn.setAttribute('aria-expanded', String(promptsDrawerOpen));
  el.promptsBody.classList.toggle('hidden', !promptsDrawerOpen);
  el.promptsChevron.textContent = promptsDrawerOpen ? '收起 ▴' : '展开 ▾';
});

el.manageRulesBtn.addEventListener('click', () => el.rulesDrawer.classList.toggle('hidden'));
el.rulesCloseBtn.addEventListener('click', () => el.rulesDrawer.classList.add('hidden'));
el.newRuleToggleBtn.addEventListener('click', () => el.newRuleForm.classList.toggle('hidden'));
el.newRuleSaveBtn.addEventListener('click', async () => {
  const fileName = el.newRuleName.value.trim();
  const content = el.newRuleContent.value;
  if (!fileName) {
    showAlert('请输入新规则文件名（需以 .md 或 .txt 结尾）');
    return;
  }
  await runSaveRule(fileName, content, false);
  el.newRuleName.value = '';
  el.newRuleContent.value = '';
  el.newRuleForm.classList.add('hidden');
});
el.quickSwitchBtn.addEventListener('click', () => {
  if (el.quickRuleSelect.value) void runExclusiveSwitch(el.quickRuleSelect.value);
});

el.roleplayLockChk.addEventListener('change', () => {
  void updateRoleplayOverride({
    enabled: el.roleplayLockChk.checked,
    ruleFileName: el.roleplayRuleSelect.value,
  });
});
el.roleplayRuleSelect.addEventListener('change', () => {
  void updateRoleplayOverride({ ruleFileName: el.roleplayRuleSelect.value });
});

el.pureSidebarCloseBtn.addEventListener('click', () => {
  el.pureSidebar.classList.add('hidden');
  el.pureSidebarOpenBtn.classList.remove('hidden');
});
el.pureSidebarOpenBtn.addEventListener('click', () => {
  el.pureSidebar.classList.remove('hidden');
  el.pureSidebarOpenBtn.classList.add('hidden');
});
el.pureNewTopicBtn.addEventListener('click', () => void createNewPureTopic());
el.pureTopicSearch.addEventListener('input', () => renderPureTopicsSidebar());
el.pureShowArchivedChk.addEventListener('change', () => void reloadPureState());

el.pureCfgToggleBtn.addEventListener('click', () => el.pureCfgDrawer.classList.toggle('hidden'));
el.purePreviewToggleBtn.addEventListener('click', () => el.purePromptPreview.classList.toggle('hidden'));
el.pureProviderSelect.addEventListener('change', () => {
  updatePureProviderVisibility(el.pureProviderSelect.value as PureProvider);
});
el.pureIncludeMdChk.addEventListener('change', () => {
  void savePureConfig({ includeEnabledMdRules: el.pureIncludeMdChk.checked });
});
el.pureStrictLockChk.addEventListener('change', () => {
  void savePureConfig({ strictRoleLock: el.pureStrictLockChk.checked });
});
el.pureThinkingEffort.addEventListener('change', () => {
  void savePureConfig({ thinkingEffort: el.pureThinkingEffort.value as PureThinkingEffort });
});
el.pureRuleSelect.addEventListener('change', () => {
  const selected = el.pureRuleSelect.value;
  el.pureCustomPromptWrap.classList.toggle('hidden', selected !== '__custom__');
  if (pureMode.activeTopicId) {
    void updateTopicAction(pureMode.activeTopicId, {
      ruleFileName: selected,
      includeArchived: el.pureShowArchivedChk.checked,
    });
  } else {
    void savePureConfig({ ruleFileName: selected });
  }
});

el.pureFetchModelsBtn.addEventListener('click', async () => {
  await savePureConfig();
  showAlert(null);
  setStatus('查询可用模型…');
  try {
    const res = await app.callServerTool({ name: 'list_pure_models', arguments: {} });
    if (res.isError) {
      showAlert(getToolErrorText(res));
      setStatus('查询模型失败');
      return;
    }
    const sc = res.structuredContent as { models?: string[] } | undefined;
    const models = sc?.models ?? [];
    el.pureModelsDatalist.innerHTML = '';
    el.pureFetchedModelsSelect.innerHTML = '';
    for (const m of models) {
      const dOpt = document.createElement('option');
      dOpt.value = m;
      el.pureModelsDatalist.appendChild(dOpt);
      const sOpt = document.createElement('option');
      sOpt.value = m;
      sOpt.textContent = m;
      el.pureFetchedModelsSelect.appendChild(sOpt);
    }
    el.pureFetchedModelsWrap.classList.toggle('hidden', models.length === 0);
    setStatus(models.length > 0 ? `获取到 ${models.length} 个可用模型` : '未查到模型');
  } catch (err) {
    showAlert(`查询模型失败：${String(err)}`);
    setStatus('查询失败');
  }
});

el.pureFetchedModelsSelect.addEventListener('change', () => {
  const picked = el.pureFetchedModelsSelect.value;
  if (!picked) return;
  const prov = el.pureProviderSelect.value as PureProvider;
  if (prov === 'gemini') el.pureGeminiModel.value = picked;
  else if (prov === 'openai_compat') el.pureOpenaiModel.value = picked;
  else el.pureOllamaModel.value = picked;
});

el.pureSaveCfgBtn.addEventListener('click', async () => {
  await savePureConfig();
  el.pureCfgDrawer.classList.add('hidden');
});

el.pureClearBtn.addEventListener('click', async () => {
  if (!pureMode.activeTopicId) return;
  const res = await app.callServerTool({
    name: 'clear_pure_chat',
    arguments: { topicId: pureMode.activeTopicId },
  });
  const sc = res.structuredContent as { messages?: PureChatMessage[] } | undefined;
  if (sc?.messages) {
    pureMode.messages = sc.messages;
    const active = getActiveTopic();
    if (active) {
      active.messageCount = 0;
      active.lastPreview = '';
    }
    renderPureTopicsSidebar();
    renderPureMessages();
    setStatus('已清空当前话题消息');
  }
});

el.pureSendBtn.addEventListener('click', () => void sendPureMessageTo('main'));
el.pureInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    void sendPureMessageTo('main');
  }
});

el.pureSplitCloseBtn.addEventListener('click', () => {
  splitTopicId = null;
  splitMessages = [];
  el.pureSplitCol.classList.add('hidden');
});
el.pureSplitSendBtn.addEventListener('click', () => void sendPureMessageTo('split'));
el.pureSplitInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    void sendPureMessageTo('split');
  }
});

el.convSearchInput.addEventListener('input', () => renderConversationSelect());
el.thoughtSearchInput.addEventListener('input', () => renderDetails());

el.convSelect.addEventListener('change', () => {
  const nextId = el.convSelect.value;
  if (nextId) {
    selectedConversationId = nextId;
    void fetchConversationDetails(nextId);
  }
});

el.refreshBtn.addEventListener('click', () => void refreshAll());
el.langZhBtn.addEventListener('click', () => void switchThinkingLanguage('zh'));
el.langEnBtn.addEventListener('click', () => void switchThinkingLanguage('en'));

el.autoRefreshChk.addEventListener('change', () => {
  if (autoRefreshTimer !== null) {
    window.clearInterval(autoRefreshTimer);
    autoRefreshTimer = null;
  }
  if (el.autoRefreshChk.checked) {
    autoRefreshTimer = window.setInterval(() => {
      if (selectedConversationId) void fetchConversationDetails(selectedConversationId);
    }, 3000);
  }
});

el.copyMdBtn.addEventListener('click', async () => {
  if (!currentDetails) return;
  try {
    await navigator.clipboard.writeText(buildMarkdownExport(currentDetails));
    setStatus('已复制 Markdown');
  } catch {
    setStatus('复制受限');
  }
});

app.ontoolinput = () => setStatus('加载会话…');

app.ontoolresult = (result) => {
  const sc = result.structuredContent as ViewerPayload | undefined;
  if (sc) applyPayload(sc);
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
};

async function init(): Promise<void> {
  await app.connect();
  const ctx = app.getHostContext();
  if (ctx?.theme) applyDocumentTheme(ctx.theme);
  if (ctx?.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
}

void init();
