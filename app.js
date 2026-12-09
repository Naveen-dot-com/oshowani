/**
 * OSHOWANI - PWA Chatbot App Logic
 */

(function () {
    'use strict';

    // --- DOM Elements ---
    const elements = {
        chatScrollArea: document.getElementById('chat-scroll-area'),
        messageInput: document.getElementById('message-input'),
        sendBtn: document.getElementById('send-btn'),
        settingsBtn: document.getElementById('settings-btn'),
        settingsModal: document.getElementById('settings-modal'),
        closeSettingsBtn: document.getElementById('close-settings-btn'),
        saveSettingsBtn: document.getElementById('save-settings-btn'),
        languageSelect: document.getElementById('language-select'),
        openPrivacyBtn: document.getElementById('open-privacy-btn'),
        privacyModal: document.getElementById('privacy-modal'),
        closePrivacyBtn: document.getElementById('close-privacy-btn'),
        clearDataBtn: document.getElementById('clear-data-btn'),
        confirmModal: document.getElementById('confirm-modal'),
        confirmTitle: document.getElementById('confirm-title'),
        confirmDesc: document.getElementById('confirm-desc'),
        confirmCancelBtn: document.getElementById('confirm-cancel-btn'),
        confirmOkBtn: document.getElementById('confirm-ok-btn'),
        installBanner: document.getElementById('install-banner'),
        installBtn: document.getElementById('install-btn'),
        closeInstallBtn: document.getElementById('close-install-btn'),
        statusText: document.getElementById('status-text'),
        historyBtn: document.getElementById('history-btn'),
        historySidebar: document.getElementById('history-sidebar'),
        closeHistoryBtn: document.getElementById('close-history-btn'),
        historyList: document.getElementById('history-list'),
        newChatBtn: document.getElementById('new-chat-btn'),
        themeToggleBtn: document.getElementById('theme-toggle-btn'),
        themeColorMeta: document.getElementById('theme-color-meta'),
        srAnnouncer: document.getElementById('sr-announcer'),
    };

    const SUPPORTED_LANGUAGES = new Set([
        'Auto', 'English', 'Hindi', 'Hinglish', 'Spanish',
        'French', 'German', 'Portuguese', 'Italian', 'Japanese', 'Chinese'
    ]);

    const STARTER_PROMPTS = [
        'How do I quiet an anxious mind?',
        'What is the difference between love and attachment?',
        'Why do I feel stuck in life?',
        'Teach me a simple meditation for today'
    ];

    const IGNORED_NAME_WORDS = new Set([
        'a', 'an', 'the', 'sure', 'good', 'fine', 'okay', 'ok', 'happy', 'sad',
        'lost', 'stuck', 'tired', 'here', 'back', 'trying', 'feeling', 'asking',
        'wondering', 'grateful', 'anxious', 'angry', 'afraid', 'scared', 'confused',
        'alone', 'new', 'old', 'not', 'just', 'very', 'so', 'really', 'also',
        'from', 'broken', 'human', 'ready', 'sorry', 'seeking', 'looking', 'doing'
    ]);

    // --- State ---
    let languagePref = sanitizeLanguage(localStorage.getItem('oshowani_language') || 'Auto');
    let themePref = localStorage.getItem('oshowani_theme') === 'dark' ? 'dark' : 'light';
    let isGenerating = false;
    let deferredPrompt = null;
    let activeChatId = null;
    let conversationHistory = [];
    let statusResetTimer = null;

    // --- Cloudflare Worker Proxy URL ---
    const PROXY_URL = 'https://oshowani-proxy.n-k-dubey1997.workers.dev';
    const MAX_MESSAGE_CHARS = 2000;

    const INITIAL_HISTORY = [
        { role: 'user', parts: [{ text: 'Who are you?' }] },
        {
            role: 'model',
            parts: [{
                text: "Namaste.\n\nThis is Oshowani — an AI companion inspired by the wisdom of Osho's teachings on meditation, awareness, love, and freedom.\n\nEvery question is a doorway. Step in."
            }]
        }
    ];

    // ===================== Inline SVG Icon Factory =====================

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const ICON_DEFS = {
        'message-circle': [
            ['path', { d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z' }]
        ],
        'trash-2': [
            ['polyline', { points: '3 6 5 6 21 6' }],
            ['path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' }],
            ['line', { x1: '10', y1: '11', x2: '10', y2: '17' }],
            ['line', { x1: '14', y1: '11', x2: '14', y2: '17' }]
        ],
        'sun': [
            ['circle', { cx: '12', cy: '12', r: '5' }],
            ['line', { x1: '12', y1: '1', x2: '12', y2: '3' }],
            ['line', { x1: '12', y1: '21', x2: '12', y2: '23' }],
            ['line', { x1: '4.22', y1: '4.22', x2: '5.64', y2: '5.64' }],
            ['line', { x1: '18.36', y1: '18.36', x2: '19.78', y2: '19.78' }],
            ['line', { x1: '1', y1: '12', x2: '3', y2: '12' }],
            ['line', { x1: '21', y1: '12', x2: '23', y2: '12' }],
            ['line', { x1: '4.22', y1: '19.78', x2: '5.64', y2: '18.36' }],
            ['line', { x1: '18.36', y1: '5.64', x2: '19.78', y2: '4.22' }]
        ],
        'moon': [
            ['path', { d: 'M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z' }]
        ],
        'copy': [
            ['rect', { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' }],
            ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }]
        ],
        'check': [
            ['polyline', { points: '20 6 9 17 4 12' }]
        ],
        'refresh-cw': [
            ['polyline', { points: '23 4 23 10 17 10' }],
            ['polyline', { points: '1 20 1 14 7 14' }],
            ['path', { d: 'M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15' }]
        ]
    };

    function createIcon(name) {
        const svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');

        const shapes = ICON_DEFS[name] || [];
        shapes.forEach(([tag, attrs]) => {
            const node = document.createElementNS(SVG_NS, tag);
            Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
            svg.appendChild(node);
        });
        return svg;
    }

    // ===================== Helpers =====================

    function sanitizeLanguage(lang) {
        return SUPPORTED_LANGUAGES.has(lang) ? lang : 'Auto';
    }

    function stripLegacyLangTag(text) {
        return String(text || '').replace(/^\[RESPOND ONLY IN [^\]]+\]\n\n/i, '');
    }

    function announce(message) {
        if (!elements.srAnnouncer) return;
        elements.srAnnouncer.textContent = '';
        requestAnimationFrame(() => {
            elements.srAnnouncer.textContent = message;
        });
    }

    function setTemporaryStatus(message) {
        clearTimeout(statusResetTimer);
        elements.statusText.textContent = message;
        statusResetTimer = setTimeout(() => {
            elements.statusText.textContent = isGenerating ? 'Reflecting...' : 'Online';
        }, 2000);
    }

    // ===================== Persistent Memory =====================

    function getMemory() {
        try {
            const parsed = JSON.parse(localStorage.getItem('oshowani_memory') || '[]');
            return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
        } catch {
            return [];
        }
    }

    function saveMemory(facts) {
        localStorage.setItem('oshowani_memory', JSON.stringify(facts.slice(-20)));
    }

    function extractAndSaveMemory(userMsg) {
        const cleanInput = String(userMsg || '').replace(/[\r\n]+/g, ' ').trim();
        if (!cleanInput) return;

        const newFacts = [];
        const nameMatch = cleanInput.match(/\b(?:my name is|call me|mera naam(?:\s+hai)?)\s+([A-Za-z\u0900-\u097F]{2,24})\b/i);
        if (nameMatch) {
            const candidate = nameMatch[1].trim();
            if (!IGNORED_NAME_WORDS.has(candidate.toLowerCase())) {
                newFacts.push(`Seeker's name is ${candidate}`);
            }
        }

        const locMatch = cleanInput.match(/\b(?:i live in|i am from|i'm from)\s+([A-Za-z][A-Za-z\s,]{1,28}?)(?=\s+(?:and|but|where|because|so)\b|[.!?,;]|$)/i);
        if (locMatch) {
            const loc = locMatch[1].trim();
            if (loc.length > 1 && loc.length < 30 && !IGNORED_NAME_WORDS.has(loc.toLowerCase())) {
                newFacts.push(`Seeker is from ${loc}`);
            }
        }

        const existing = getMemory();
        const existingLower = existing.join(' ').toLowerCase();
        const lowerInput = cleanInput.toLowerCase();
        const topics = [
            'meditation', 'love', 'anger', 'anxiety', 'relationship',
            'death', 'fear', 'loneliness', 'work', 'family', 'grief',
            'depression', 'purpose', 'god', 'jealousy', 'ego', 'mind'
        ];
        topics.forEach((topic) => {
            const rx = new RegExp(`\\b${topic}\\b`, 'i');
            if (rx.test(lowerInput) && !existingLower.includes(`asked about ${topic}`)) {
                newFacts.push(`Seeker has asked about ${topic}`);
            }
        });

        if (newFacts.length > 0) {
            const merged = [...new Set([...existing, ...newFacts])];
            saveMemory(merged);
        }
    }

    // ===================== Chat Storage =====================

    function getAllChats() {
        try {
            const parsed = JSON.parse(localStorage.getItem('oshowani_chats') || '[]');
            return Array.isArray(parsed) ? parsed : [];
        } catch {
            return [];
        }
    }

    function saveAllChats(chats) {
        localStorage.setItem('oshowani_chats', JSON.stringify(chats));
    }

    function createNewChat() {
        const id = 'chat_' + Date.now();
        const chat = {
            id,
            title: 'New Discourse',
            createdAt: Date.now(),
            messages: JSON.parse(JSON.stringify(INITIAL_HISTORY))
        };
        const chats = getAllChats();
        chats.unshift(chat);
        saveAllChats(chats);
        return chat;
    }

    function updateChatHistory(chatId, messages) {
        const chats = getAllChats();
        const idx = chats.findIndex((c) => c.id === chatId);
        if (idx === -1) return;
        chats[idx].messages = messages;
        const firstUserMsg = messages.find((m, i) => m.role === 'user' && i > 0);
        if (firstUserMsg) {
            const raw = stripLegacyLangTag(firstUserMsg.parts?.[0]?.text || '');
            chats[idx].title = raw.length > 42 ? raw.substring(0, 42) + '...' : raw;
        }
        saveAllChats(chats);
    }

    function deleteChat(chatId) {
        const chats = getAllChats().filter((c) => c.id !== chatId);
        saveAllChats(chats);
        if (activeChatId === chatId) {
            chats.length > 0 ? loadChat(chats[0].id) : startNewChat();
        } else {
            renderHistoryList();
        }
        announce('Discourse deleted');
    }

    function loadChat(chatId) {
        const chat = getAllChats().find((c) => c.id === chatId);
        if (!chat) return;
        activeChatId = chatId;
        conversationHistory = JSON.parse(JSON.stringify(chat.messages));
        renderConversation();
        renderHistoryList();
        closeHistorySidebar();
        scrollToBottom(true);
    }

    function startNewChat() {
        const chat = createNewChat();
        activeChatId = chat.id;
        conversationHistory = JSON.parse(JSON.stringify(chat.messages));
        renderConversation();
        renderHistoryList();
        closeHistorySidebar();
        scrollToBottom(true);
    }

    function renderConversation() {
        elements.chatScrollArea.innerHTML = '';
        if (conversationHistory.length <= 2) {
            addMessageToDOM(INITIAL_HISTORY[1].parts[0].text, false, { showActions: false });
            renderStarterPrompts();
            return;
        }

        const lastIdx = conversationHistory.length - 1;
        conversationHistory.forEach((msg, idx) => {
            if (idx === 0) return;
            const isUser = msg.role === 'user';
            const rawText = msg.parts?.[0]?.text || '';
            const displayText = isUser ? stripLegacyLangTag(rawText) : rawText;
            const isInitialGreeting = idx === 1 && !isUser;
            addMessageToDOM(displayText, isUser, {
                showActions: !isUser && !isInitialGreeting,
                isLatestReply: !isUser && idx === lastIdx
            });
        });
    }

    // ===================== XSS-Safe Formatting & DOM Rendering =====================

    function appendInlineFormatted(parent, lineText) {
        // Tokenize **bold**, __bold__, *italic*, and word-boundary _italic_ without innerHTML
        const tokenRegex = /(\*\*[^*\n]+\*\*|__[^_\n]+__|(?<!\*)\*[^*\n]+\*(?!\*)|(?<!\w)_[^_\n]+_(?!\w))/g;
        let lastIndex = 0;
        let match;

        while ((match = tokenRegex.exec(lineText)) !== null) {
            if (match.index > lastIndex) {
                parent.appendChild(document.createTextNode(lineText.slice(lastIndex, match.index)));
            }
            const token = match[0];
            if (token.startsWith('**') || token.startsWith('__')) {
                const strong = document.createElement('strong');
                strong.textContent = token.slice(2, -2);
                parent.appendChild(strong);
            } else {
                const em = document.createElement('em');
                em.textContent = token.slice(1, -1);
                parent.appendChild(em);
            }
            lastIndex = tokenRegex.lastIndex;
        }

        if (lastIndex < lineText.length) {
            parent.appendChild(document.createTextNode(lineText.slice(lastIndex)));
        }
    }

    function buildMessageContentFragment(text) {
        const frag = document.createDocumentFragment();
        const paragraphs = String(text || '').split(/\n{2,}/);

        paragraphs.forEach((paraText) => {
            const p = document.createElement('p');
            const lines = paraText.split('\n');
            lines.forEach((line, lineIdx) => {
                if (lineIdx > 0) p.appendChild(document.createElement('br'));
                appendInlineFormatted(p, line);
            });
            frag.appendChild(p);
        });
        return frag;
    }

    function clearLatestRegenerateButtons() {
        elements.chatScrollArea.querySelectorAll('.msg-regenerate-btn').forEach((btn) => btn.remove());
    }

    function createMessageActionsBar(rawText, options) {
        const bar = document.createElement('div');
        bar.className = 'message-actions';

        if (!options.isError) {
            const copyBtn = document.createElement('button');
            copyBtn.type = 'button';
            copyBtn.className = 'msg-action-btn';
            copyBtn.setAttribute('aria-label', 'Copy response');
            copyBtn.appendChild(createIcon('copy'));
            const copyLabel = document.createElement('span');
            copyLabel.textContent = 'Copy';
            copyBtn.appendChild(copyLabel);

            copyBtn.addEventListener('click', async () => {
                try {
                    await navigator.clipboard.writeText(rawText);
                    copyBtn.replaceChildren(createIcon('check'), Object.assign(document.createElement('span'), { textContent: 'Copied' }));
                    announce('Response copied');
                    setTimeout(() => {
                        copyBtn.replaceChildren(createIcon('copy'), Object.assign(document.createElement('span'), { textContent: 'Copy' }));
                    }, 1600);
                } catch {
                    announce('Unable to copy response');
                }
            });
            bar.appendChild(copyBtn);
        }

        if (options.isLatestReply && !options.isError) {
            const regenBtn = document.createElement('button');
            regenBtn.type = 'button';
            regenBtn.className = 'msg-action-btn msg-regenerate-btn';
            regenBtn.setAttribute('aria-label', 'Regenerate response');
            regenBtn.appendChild(createIcon('refresh-cw'));
            const regenLabel = document.createElement('span');
            regenLabel.textContent = 'Reflect again';
            regenBtn.appendChild(regenLabel);
            regenBtn.addEventListener('click', () => handleRegenerate(regenBtn));
            bar.appendChild(regenBtn);
        }

        if (options.isError && typeof options.onRetry === 'function') {
            const retryBtn = document.createElement('button');
            retryBtn.type = 'button';
            retryBtn.className = 'msg-action-btn msg-retry-btn';
            retryBtn.appendChild(createIcon('refresh-cw'));
            const retryLabel = document.createElement('span');
            retryLabel.textContent = 'Retry';
            retryBtn.appendChild(retryLabel);
            retryBtn.addEventListener('click', options.onRetry);
            bar.appendChild(retryBtn);
        }

        return bar;
    }

    function addMessageToDOM(text, isUser = false, options = {}) {
        const { showActions = !isUser, isLatestReply = false, isError = false, onRetry = null } = options;

        if (!isUser && isLatestReply) {
            clearLatestRegenerateButtons();
        }

        const msgDiv = document.createElement('div');
        msgDiv.className = `message ${isUser ? 'user-message' : 'osho-message'}${isError ? ' is-error' : ''}`;

        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        contentDiv.appendChild(buildMessageContentFragment(text));
        msgDiv.appendChild(contentDiv);

        if (!isUser && (showActions || isError)) {
            msgDiv.appendChild(createMessageActionsBar(text, { isLatestReply, isError, onRetry }));
        }

        elements.chatScrollArea.appendChild(msgDiv);
        scrollToBottom(isUser);
        return msgDiv;
    }

    function renderStarterPrompts() {
        removeStarterPrompts();
        const wrap = document.createElement('div');
        wrap.className = 'starter-prompts';
        wrap.id = 'starter-prompts';
        wrap.setAttribute('aria-label', 'Suggested questions');

        STARTER_PROMPTS.forEach((prompt) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'starter-chip';
            chip.textContent = prompt;
            chip.addEventListener('click', () => {
                if (isGenerating) return;
                sendMessageText(prompt);
            });
            wrap.appendChild(chip);
        });

        elements.chatScrollArea.appendChild(wrap);
    }

    function removeStarterPrompts() {
        const el = document.getElementById('starter-prompts');
        if (el) el.remove();
    }

    function showTypingIndicator() {
        removeTypingIndicator();
        const wrapper = document.createElement('div');
        wrapper.className = 'message osho-message';
        wrapper.id = 'typing-indicator';

        const content = document.createElement('div');
        content.className = 'message-content';

        const dots = document.createElement('div');
        dots.className = 'typing-dots';
        dots.setAttribute('aria-label', 'Oshowani is reflecting');
        for (let i = 0; i < 3; i++) {
            const dot = document.createElement('span');
            dot.className = 'typing-dot';
            dots.appendChild(dot);
        }

        content.appendChild(dots);
        wrapper.appendChild(content);
        elements.chatScrollArea.appendChild(wrapper);
        scrollToBottom(true);
    }

    function removeTypingIndicator() {
        const el = document.getElementById('typing-indicator');
        if (el) el.remove();
    }

    function scrollToBottom(force = false) {
        const area = elements.chatScrollArea;
        if (!area) return;
        const distanceFromBottom = area.scrollHeight - area.scrollTop - area.clientHeight;
        if (force || distanceFromBottom < 120) {
            area.scrollTop = area.scrollHeight;
        }
    }

    // ===================== History Drawer & Modals =====================

    function renderHistoryList() {
        const chats = getAllChats();
        elements.historyList.innerHTML = '';

        if (chats.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'history-empty';
            empty.textContent = 'No past discourses yet.';
            elements.historyList.appendChild(empty);
            return;
        }

        chats.forEach((chat) => {
            const item = document.createElement('div');
            item.className = 'history-item' + (chat.id === activeChatId ? ' active' : '');

            const openBtn = document.createElement('button');
            openBtn.type = 'button';
            openBtn.className = 'history-item-content';
            if (chat.id === activeChatId) openBtn.setAttribute('aria-current', 'true');

            const iconSpan = document.createElement('span');
            iconSpan.className = 'history-item-icon';
            iconSpan.appendChild(createIcon('message-circle'));

            const titleSpan = document.createElement('span');
            titleSpan.className = 'history-item-title';
            titleSpan.textContent = chat.title || 'New Discourse';

            openBtn.appendChild(iconSpan);
            openBtn.appendChild(titleSpan);
            openBtn.addEventListener('click', () => loadChat(chat.id));

            const deleteBtn = document.createElement('button');
            deleteBtn.type = 'button';
            deleteBtn.className = 'history-item-delete';
            deleteBtn.setAttribute('aria-label', `Delete discourse: ${chat.title || 'New Discourse'}`);
            deleteBtn.title = 'Delete';
            deleteBtn.appendChild(createIcon('trash-2'));
            deleteBtn.addEventListener('click', async () => {
                const confirmed = await openConfirmDialog({
                    title: 'Delete Discourse?',
                    description: `Remove "${chat.title || 'New Discourse'}" from this device?`,
                    confirmLabel: 'Delete'
                });
                if (confirmed) deleteChat(chat.id);
            });

            item.appendChild(openBtn);
            item.appendChild(deleteBtn);
            elements.historyList.appendChild(item);
        });
    }

    function openHistorySidebar() {
        renderHistoryList();
        if (!elements.historySidebar.open) {
            elements.historySidebar.showModal();
        }
        elements.historyBtn.setAttribute('aria-expanded', 'true');
    }

    function closeHistorySidebar() {
        if (elements.historySidebar.open) {
            elements.historySidebar.close();
        }
        elements.historyBtn.setAttribute('aria-expanded', 'false');
    }

    function showSettingsModal() {
        languagePref = sanitizeLanguage(localStorage.getItem('oshowani_language') || 'Auto');
        elements.languageSelect.value = languagePref;
        if (!elements.settingsModal.open) {
            elements.settingsModal.showModal();
        }
    }

    function hideSettingsModal() {
        if (elements.settingsModal.open) {
            elements.settingsModal.close();
        }
    }

    function saveSettings() {
        languagePref = sanitizeLanguage(elements.languageSelect.value);
        localStorage.setItem('oshowani_language', languagePref);
        hideSettingsModal();
        setTemporaryStatus(`Language: ${languagePref}`);
        announce(`Settings saved. Language set to ${languagePref}.`);
    }

    function openPrivacyModal() {
        if (!elements.privacyModal.open) {
            elements.privacyModal.showModal();
        }
    }

    function closePrivacyModal() {
        if (elements.privacyModal.open) {
            elements.privacyModal.close();
        }
    }

    function openConfirmDialog({ title, description, confirmLabel = 'Confirm' }) {
        return new Promise((resolve) => {
            elements.confirmTitle.textContent = title;
            elements.confirmDesc.textContent = description;
            elements.confirmOkBtn.textContent = confirmLabel;

            const cleanup = () => {
                elements.confirmCancelBtn.removeEventListener('click', onCancel);
                elements.confirmOkBtn.removeEventListener('click', onConfirm);
                elements.confirmModal.removeEventListener('close', onDialogClose);
            };
            const onCancel = () => {
                elements.confirmModal.close('cancel');
            };
            const onConfirm = () => {
                elements.confirmModal.close('confirm');
            };
            const onDialogClose = () => {
                const ok = elements.confirmModal.returnValue === 'confirm';
                elements.confirmModal.returnValue = '';
                cleanup();
                resolve(ok);
            };

            elements.confirmCancelBtn.addEventListener('click', onCancel);
            elements.confirmOkBtn.addEventListener('click', onConfirm);
            elements.confirmModal.addEventListener('close', onDialogClose);
            elements.confirmModal.showModal();
        });
    }

    function setupDialogLightDismiss() {
        // Progressive fallback for browsers without <dialog closedby="any"> (e.g., Safari)
        if ('closedBy' in HTMLDialogElement.prototype) return;

        const isOutside = (e, dialog) => {
            const r = dialog.getBoundingClientRect();
            return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        };

        document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
            let pressedOutside = false;
            dialog.addEventListener('pointerdown', (e) => {
                pressedOutside = isOutside(e, dialog);
            });
            dialog.addEventListener('pointerup', (e) => {
                if (pressedOutside && isOutside(e, dialog)) {
                    dialog.close();
                }
                pressedOutside = false;
            });
        });
    }

    function setupDrawerSwipeToClose() {
        let startX = 0;
        let startY = 0;
        elements.historySidebar.addEventListener('touchstart', (e) => {
            const touch = e.touches[0];
            startX = touch.clientX;
            startY = touch.clientY;
        }, { passive: true });

        elements.historySidebar.addEventListener('touchend', (e) => {
            const touch = e.changedTouches[0];
            const dx = touch.clientX - startX;
            const dy = Math.abs(touch.clientY - startY);
            if (dx < -60 && dy < 50) {
                closeHistorySidebar();
            }
        }, { passive: true });
    }

    // ===================== Theme =====================

    function applyTheme(theme) {
        themePref = theme === 'dark' ? 'dark' : 'light';
        document.body.setAttribute('data-theme', themePref);

        if (elements.themeColorMeta) {
            elements.themeColorMeta.setAttribute('content', themePref === 'dark' ? '#1e140a' : '#eee6d8');
        }
        if (elements.themeToggleBtn) {
            const isDark = themePref === 'dark';
            elements.themeToggleBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
            elements.themeToggleBtn.replaceChildren(createIcon(isDark ? 'sun' : 'moon'));
        }
    }

    function initThemeToggle() {
        applyTheme(themePref);
        if (!elements.themeToggleBtn) return;

        elements.themeToggleBtn.addEventListener('click', () => {
            const nextTheme = themePref === 'dark' ? 'light' : 'dark';
            localStorage.setItem('oshowani_theme', nextTheme);
            applyTheme(nextTheme);
            announce(`Switched to ${nextTheme} mode`);
        });
    }

    // ===================== Dandelion Seeds (Photorealistic Sprites) =====================

    let dandelionCanvas = null;
    let dandelionCtx = null;
    let dandelionList = [];
    let dandelionRaf = 0;
    let dandelionSprites = { light: [], dark: [] };
    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

    function createDandelionSprite({ isDark, blurPx, tiltAngle, openness }) {
        const size = 220;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const c = canvas.getContext('2d');

        const cx = size * 0.5;
        const hubY = size * 0.44;
        const acheneTopY = size * 0.72;
        const acheneBotY = size * 0.84;
        const pappusRadius = size * 0.29 * openness;

        c.save();
        if (blurPx > 0 && 'filter' in c) {
            c.filter = `blur(${blurPx}px)`;
        }

        // 1. Soft sunlit halo inside the gossamer dome
        const halo = c.createRadialGradient(cx - 4, hubY - pappusRadius * 0.35, 2, cx, hubY - pappusRadius * 0.25, pappusRadius * 1.15);
        if (isDark) {
            halo.addColorStop(0, 'rgba(255, 240, 200, 0.22)');
            halo.addColorStop(0.5, 'rgba(255, 218, 155, 0.08)');
            halo.addColorStop(1, 'rgba(255, 210, 140, 0)');
        } else {
            halo.addColorStop(0, 'rgba(255, 252, 245, 0.42)');
            halo.addColorStop(0.55, 'rgba(255, 246, 230, 0.16)');
            halo.addColorStop(1, 'rgba(255, 246, 230, 0)');
        }
        c.fillStyle = halo;
        c.beginPath();
        c.arc(cx, hubY - pappusRadius * 0.25, pappusRadius * 1.15, 0, Math.PI * 2);
        c.fill();

        // 2. Build 3D Fibonacci-distributed pappus bristles (78 silky strands)
        const numStrands = 78;
        const golden = Math.PI * (3 - Math.sqrt(5));
        const strands = [];
        const cosTilt = Math.cos(tiltAngle);
        const sinTilt = Math.sin(tiltAngle);

        for (let i = 0; i < numStrands; i++) {
            const frac = (i + 0.5) / numStrands;
            // Cup distribution from upright center (~12deg) to flaring outer crown (~86deg)
            const polar = 0.20 + Math.sqrt(frac) * 1.28;
            const azimuth = golden * i + (i % 3) * 0.07;

            const lenJitter = 0.88 + ((i * 37) % 19) / 19 * 0.22;
            const r = pappusRadius * lenJitter;

            const sx = Math.sin(polar) * Math.cos(azimuth);
            const sy = -Math.cos(polar); // upward parachute dome
            const sz = Math.sin(polar) * Math.sin(azimuth);

            // Tilt slightly in 3D around X axis for natural camera perspective
            const ry = sy * cosTilt - sz * sinTilt;
            const rz = sy * sinTilt + sz * cosTilt;

            strands.push({
                x: sx * r,
                y: ry * r,
                z: rz,
                curveAmp: (Math.sin(i * 2.1) * 0.14 + 0.08) * r,
                seed: i
            });
        }

        // Back-to-front painter sort for true 3D depth
        strands.sort((a, b) => a.z - b.z);

        // 3. Draw gossamer strands with tapered gradient & micro-barbules
        c.lineCap = 'round';
        for (let i = 0; i < strands.length; i++) {
            const st = strands[i];
            const depth = (st.z + 1) * 0.5; // 0 = far back, 1 = front
            const endX = cx + st.x;
            const endY = hubY + st.y;
            const ctrlX = cx + st.x * 0.44;
            const ctrlY = hubY + st.y * 0.62 - Math.abs(st.curveAmp) * 0.28;

            // Delicate warm shadow pass in light mode so white silk pops off parchment
            if (!isDark) {
                c.beginPath();
                c.moveTo(cx, hubY);
                c.quadraticCurveTo(ctrlX + 0.6, ctrlY + 0.8, endX + 0.6, endY + 0.8);
                c.strokeStyle = `rgba(92, 66, 38, ${(0.08 + depth * 0.14).toFixed(3)})`;
                c.lineWidth = 0.55 + depth * 0.35;
                c.stroke();
            }

            // Silky strand gradient: luminous ivory hub -> translucent tip (zero tip blobs)
            const grad = c.createLinearGradient(cx, hubY, endX, endY);
            if (isDark) {
                const a0 = (0.38 + depth * 0.52).toFixed(3);
                const a1 = (0.20 + depth * 0.35).toFixed(3);
                grad.addColorStop(0, `rgba(255, 246, 224, ${a0})`);
                grad.addColorStop(0.55, `rgba(255, 250, 240, ${a1})`);
                grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            } else {
                const a0 = (0.55 + depth * 0.40).toFixed(3);
                const a1 = (0.35 + depth * 0.42).toFixed(3);
                grad.addColorStop(0, `rgba(255, 253, 248, ${a0})`);
                grad.addColorStop(0.52, `rgba(250, 244, 232, ${a1})`);
                grad.addColorStop(0.85, `rgba(180, 148, 108, ${(0.12 + depth * 0.16).toFixed(3)})`);
                grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
            }

            c.beginPath();
            c.moveTo(cx, hubY);
            c.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
            c.strokeStyle = grad;
            c.lineWidth = 0.45 + depth * 0.42;
            c.stroke();

            // Subtle feathered micro-barbules on foreground strands
            if (depth > 0.52 && st.seed % 2 === 0) {
                const steps = 4;
                for (let k = 1; k <= steps; k++) {
                    const t = 0.28 + (k / steps) * 0.56;
                    const omt = 1 - t;
                    const bx = omt * omt * cx + 2 * omt * t * ctrlX + t * t * endX;
                    const by = omt * omt * hubY + 2 * omt * t * ctrlY + t * t * endY;
                    const ang = Math.atan2(endY - hubY, endX - cx);
                    const bLen = (3.2 - k * 0.45);
                    for (const side of [-1, 1]) {
                        const bAng = ang + side * 0.65;
                        c.beginPath();
                        c.moveTo(bx, by);
                        c.lineTo(bx + Math.cos(bAng) * bLen, by + Math.sin(bAng) * bLen);
                        c.strokeStyle = isDark
                            ? `rgba(255, 248, 230, ${(0.14 * depth).toFixed(3)})`
                            : `rgba(255, 252, 246, ${(0.28 * depth).toFixed(3)})`;
                        c.lineWidth = 0.35;
                        c.stroke();
                    }
                }
            }
        }

        // 4. Slender beak (rostrum) connecting achene to pappus hub
        const beakGrad = c.createLinearGradient(cx, hubY, cx, acheneTopY);
        if (isDark) {
            beakGrad.addColorStop(0, 'rgba(255, 240, 208, 0.88)');
            beakGrad.addColorStop(0.5, 'rgba(218, 178, 126, 0.78)');
            beakGrad.addColorStop(1, 'rgba(176, 128, 76, 0.90)');
        } else {
            beakGrad.addColorStop(0, 'rgba(166, 134, 96, 0.85)');
            beakGrad.addColorStop(0.5, 'rgba(132, 98, 60, 0.82)');
            beakGrad.addColorStop(1, 'rgba(104, 70, 36, 0.95)');
        }
        c.beginPath();
        c.moveTo(cx - 0.65, hubY);
        c.lineTo(cx + 0.65, hubY);
        c.lineTo(cx + 1.0, acheneTopY);
        c.lineTo(cx - 1.0, acheneTopY);
        c.closePath();
        c.fillStyle = beakGrad;
        c.fill();

        // Specular highlight hairline along the lit side of the beak
        c.beginPath();
        c.moveTo(cx - 0.4, hubY + 2);
        c.lineTo(cx - 0.6, acheneTopY - 2);
        c.strokeStyle = isDark ? 'rgba(255, 248, 230, 0.38)' : 'rgba(255, 246, 228, 0.48)';
        c.lineWidth = 0.5;
        c.stroke();

        // 5. Silky pappus collar / crown hub
        const hubGrad = c.createRadialGradient(cx - 0.6, hubY - 0.5, 0.4, cx, hubY, 4.4);
        hubGrad.addColorStop(0, '#fffdf7');
        hubGrad.addColorStop(0.55, isDark ? 'rgba(248, 228, 192, 0.92)' : 'rgba(240, 226, 200, 0.95)');
        hubGrad.addColorStop(1, 'rgba(180, 144, 100, 0)');
        c.fillStyle = hubGrad;
        c.beginPath();
        c.arc(cx, hubY, 4.4, 0, Math.PI * 2);
        c.fill();

        // 6. Botanical ribbed achene (tapered teardrop seed hull)
        const acheneH = acheneBotY - acheneTopY;
        const acheneW = 4.4;
        const acheneGrad = c.createLinearGradient(cx - acheneW, acheneTopY, cx + acheneW, acheneTopY);
        if (isDark) {
            acheneGrad.addColorStop(0, '#d8aa6e');
            acheneGrad.addColorStop(0.38, '#a8743c');
            acheneGrad.addColorStop(1, '#583718');
        } else {
            acheneGrad.addColorStop(0, '#b98349');
            acheneGrad.addColorStop(0.35, '#865627');
            acheneGrad.addColorStop(1, '#43270d');
        }

        c.beginPath();
        c.moveTo(cx, acheneTopY - 1.5);
        c.bezierCurveTo(
            cx + acheneW * 1.15, acheneTopY + acheneH * 0.25,
            cx + acheneW * 0.9, acheneBotY - acheneH * 0.15,
            cx, acheneBotY
        );
        c.bezierCurveTo(
            cx - acheneW * 0.9, acheneBotY - acheneH * 0.15,
            cx - acheneW * 1.15, acheneTopY + acheneH * 0.25,
            cx, acheneTopY - 1.5
        );
        c.closePath();
        c.fillStyle = acheneGrad;
        c.fill();

        // Subtle longitudinal seed ribs & tiny shoulder spicules
        c.strokeStyle = isDark ? 'rgba(255, 228, 180, 0.28)' : 'rgba(255, 232, 198, 0.26)';
        c.lineWidth = 0.55;
        for (const offset of [-1.4, 0.2]) {
            c.beginPath();
            c.moveTo(cx + offset * 0.5, acheneTopY + 3);
            c.quadraticCurveTo(cx + offset * 1.4, acheneTopY + acheneH * 0.5, cx + offset * 0.4, acheneBotY - 3);
            c.stroke();
        }

        c.restore();
        return canvas;
    }

    function buildDandelionSprites() {
        const variants = [
            { blurPx: 0, tiltAngle: 0.30, openness: 1.00 },
            { blurPx: 0, tiltAngle: 0.42, openness: 0.92 },
            { blurPx: 0.6, tiltAngle: 0.24, openness: 1.04 },
            { blurPx: 1.4, tiltAngle: 0.36, openness: 0.95 }
        ];
        dandelionSprites = {
            light: variants.map((v) => createDandelionSprite({ ...v, isDark: false })),
            dark: variants.map((v) => createDandelionSprite({ ...v, isDark: true }))
        };
    }

    class DandelionSeed {
        constructor(w, h, initial) {
            this.w = w;
            this.h = h;
            this.reset(initial);
        }
        reset(initial) {
            // Assign depth tier: 0-1 sharp foreground, 2 mid-ground, 3 soft bokeh background
            const tierRoll = Math.random();
            this.variant = tierRoll < 0.35 ? 0 : tierRoll < 0.65 ? 1 : tierRoll < 0.85 ? 2 : 3;
            const depthScale = this.variant <= 1 ? 0.52 + Math.random() * 0.34
                : this.variant === 2 ? 0.40 + Math.random() * 0.22
                : 0.32 + Math.random() * 0.22;

            this.x = Math.random() * this.w;
            this.y = initial ? Math.random() * this.h : -110;
            this.scale = depthScale;
            this.fallSpeed = 0.20 + depthScale * 0.34 + Math.random() * 0.14;
            this.angle = (Math.random() - 0.5) * 0.36;
            this.rotPhase = Math.random() * Math.PI * 2;
            this.swayAmp = 0.7 + Math.random() * 1.2;
            this.swaySpeed = 0.008 + Math.random() * 0.009;
            this.swayPhase = Math.random() * Math.PI * 2;
            this.spinPhase = Math.random() * Math.PI * 2;
            this.spinSpeed = 0.007 + Math.random() * 0.008;
            this.drift = (Math.random() - 0.5) * 0.18;
            this.opacity = this.variant === 3
                ? 0.45 + Math.random() * 0.25
                : 0.68 + Math.random() * 0.28;
            this.t = Math.random() * 1000;
        }
        update() {
            this.t++;
            const breeze = Math.sin(this.t * this.swaySpeed + this.swayPhase);
            const gust = Math.cos(this.t * 0.0035 + this.rotPhase) * 0.14;
            this.y += this.fallSpeed + Math.sin(this.t * 0.014 + this.swayPhase) * 0.05;
            this.x += breeze * this.swayAmp * 0.22 + this.drift + gust;
            this.angle = breeze * 0.26 + Math.sin(this.t * 0.005 + this.rotPhase) * 0.14;
            if (this.y > this.h + 120) this.reset(false);
            if (this.x < -120) this.x = this.w + 100;
            if (this.x > this.w + 120) this.x = -100;
        }
        draw(ctx, isDark) {
            const bank = isDark ? dandelionSprites.dark : dandelionSprites.light;
            const sprite = bank[this.variant];
            if (!sprite) return;

            // Subtle 3D yaw foreshortening as seed rotates gently in the breeze
            const yawScale = 0.88 + 0.12 * Math.cos(this.t * this.spinSpeed + this.spinPhase);
            const drawW = sprite.width * this.scale * yawScale;
            const drawH = sprite.height * this.scale;

            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.rotate(this.angle);
            ctx.globalAlpha = this.opacity;
            ctx.drawImage(sprite, -drawW * 0.5, -drawH * 0.52, drawW, drawH);
            ctx.restore();
        }
    }

    function drawDandelionFrame() {
        if (!dandelionCtx || !dandelionCanvas) return;
        dandelionCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        const isDark = document.body.getAttribute('data-theme') !== 'light';
        dandelionList.forEach((d) => {
            if (!reducedMotionQuery.matches) d.update();
            d.draw(dandelionCtx, isDark);
        });
    }

    function animateDandelions() {
        if (document.hidden || reducedMotionQuery.matches) {
            dandelionRaf = 0;
            return;
        }
        drawDandelionFrame();
        dandelionRaf = requestAnimationFrame(animateDandelions);
    }

    function startDandelionLoop() {
        if (dandelionRaf) cancelAnimationFrame(dandelionRaf);
        if (reducedMotionQuery.matches) {
            drawDandelionFrame();
            return;
        }
        if (!document.hidden) {
            dandelionRaf = requestAnimationFrame(animateDandelions);
        }
    }

    function resizeDandelionCanvas() {
        if (!dandelionCanvas) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = window.innerWidth;
        const cssH = window.innerHeight;
        dandelionCanvas.width = Math.round(cssW * dpr);
        dandelionCanvas.height = Math.round(cssH * dpr);
        dandelionCanvas.style.width = cssW + 'px';
        dandelionCanvas.style.height = cssH + 'px';
        if (dandelionCtx) dandelionCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        dandelionList.forEach((d) => { d.w = cssW; d.h = cssH; });
        if (reducedMotionQuery.matches) drawDandelionFrame();
    }

    function initDandelions() {
        buildDandelionSprites();
        dandelionCanvas = document.createElement('canvas');
        dandelionCanvas.id = 'dandelion-canvas';
        dandelionCanvas.setAttribute('aria-hidden', 'true');
        document.body.prepend(dandelionCanvas);
        dandelionCtx = dandelionCanvas.getContext('2d');
        resizeDandelionCanvas();

        for (let i = 0; i < 18; i++) {
            dandelionList.push(new DandelionSeed(window.innerWidth, window.innerHeight, true));
        }

        window.addEventListener('resize', resizeDandelionCanvas, { passive: true });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) {
                cancelAnimationFrame(dandelionRaf);
                dandelionRaf = 0;
            } else {
                startDandelionLoop();
            }
        });
        reducedMotionQuery.addEventListener('change', startDandelionLoop);
        startDandelionLoop();
    }

    // ===================== iOS Keyboard Fix =====================

    function setupIOSKeyboardFix() {
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        if (!isIOS || !window.visualViewport) return;
        const container = document.querySelector('.app-container');
        const update = () => {
            const vv = window.visualViewport;
            if (container) {
                container.style.height = vv.height + 'px';
                container.style.top = vv.offsetTop + 'px';
                container.style.bottom = 'auto';
            }
            requestAnimationFrame(() => scrollToBottom(false));
        };
        window.visualViewport.addEventListener('resize', update);
        window.visualViewport.addEventListener('scroll', update);
        update();
    }

    // ===================== Service Worker =====================

    function registerServiceWorker() {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('./sw.js').catch(console.error);
        }
    }

    // ===================== Send / Regenerate Message =====================

    function buildPayloadContents(historyWithPendingUser) {
        const MAX_TAIL = 20;
        let selected = historyWithPendingUser;
        if (selected.length > MAX_TAIL + 2) {
            selected = [
                ...selected.slice(0, 2),
                ...selected.slice(-MAX_TAIL)
            ];
        }

        return selected.map((entry) => ({
            role: entry.role,
            parts: [{ text: stripLegacyLangTag(entry.parts?.[0]?.text || '') }]
        }));
    }

    async function requestOshoReply(historyWithPendingUser) {
        const currentLang = sanitizeLanguage(localStorage.getItem('oshowani_language') || 'Auto');
        const contentsToSend = buildPayloadContents(historyWithPendingUser);

        const res = await fetch(PROXY_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                messages: contentsToSend,
                language: currentLang,
                memoryFacts: getMemory()
            })
        });

        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            throw new Error(err?.error?.message || `API Error ${res.status}`);
        }

        const data = await res.json();
        return data?.candidates?.[0]?.content?.parts?.[0]?.text || '...silence speaks louder than words.';
    }

    async function executeTurn(cleanText, { appendUserDOM = true } = {}) {
        if (!cleanText || isGenerating) return;
        if (cleanText.length > MAX_MESSAGE_CHARS) {
            setTemporaryStatus(`Max ${MAX_MESSAGE_CHARS} characters`);
            announce(`Message exceeds ${MAX_MESSAGE_CHARS} characters.`);
            return;
        }

        isGenerating = true;
        elements.sendBtn.disabled = true;
        clearTimeout(statusResetTimer);
        elements.statusText.textContent = 'Reflecting...';
        removeStarterPrompts();

        if (appendUserDOM) {
            addMessageToDOM(cleanText, true);
        }

        const userEntry = { role: 'user', parts: [{ text: cleanText }] };
        showTypingIndicator();

        try {
            const reply = await requestOshoReply([...conversationHistory, userEntry]);

            removeTypingIndicator();
            conversationHistory.push(userEntry);
            conversationHistory.push({ role: 'model', parts: [{ text: reply }] });
            updateChatHistory(activeChatId, conversationHistory);

            addMessageToDOM(reply, false, { showActions: true, isLatestReply: true });
            extractAndSaveMemory(cleanText);
        } catch (err) {
            removeTypingIndicator();
            const errorBubble = addMessageToDOM(
                `Something has interrupted the discourse. ${err.message}`,
                false,
                {
                    isError: true,
                    onRetry: () => {
                        if (isGenerating) return;
                        errorBubble.remove();
                        executeTurn(cleanText, { appendUserDOM: false });
                    }
                }
            );
            console.error('Oshowani error:', err);
        } finally {
            isGenerating = false;
            elements.sendBtn.disabled = false;
            elements.statusText.textContent = 'Online';
            renderHistoryList();
            scrollToBottom(false);
        }
    }

    function sendMessageText(rawText) {
        const text = String(rawText || '').trim();
        if (!text || isGenerating) return;
        executeTurn(text, { appendUserDOM: true });
    }

    function handleSend() {
        const text = elements.messageInput.value.trim();
        if (!text || isGenerating) return;
        if (text.length > MAX_MESSAGE_CHARS) {
            setTemporaryStatus(`Max ${MAX_MESSAGE_CHARS} characters`);
            announce(`Message exceeds ${MAX_MESSAGE_CHARS} characters.`);
            return;
        }
        elements.messageInput.value = '';
        elements.messageInput.style.height = 'auto';
        sendMessageText(text);
    }

    async function handleRegenerate(regenBtn) {
        if (isGenerating || conversationHistory.length < 4) return;
        const lastEntry = conversationHistory[conversationHistory.length - 1];
        const prevUser = conversationHistory[conversationHistory.length - 2];
        if (lastEntry?.role !== 'model' || prevUser?.role !== 'user') return;

        const lastMsgEl = regenBtn.closest('.message');

        // Roll back the last model+user turn cleanly and re-query without duplicating user bubble
        const savedBackup = conversationHistory.slice(-2);
        conversationHistory = conversationHistory.slice(0, -2);
        if (lastMsgEl) lastMsgEl.remove();

        isGenerating = true;
        elements.sendBtn.disabled = true;
        clearTimeout(statusResetTimer);
        elements.statusText.textContent = 'Reflecting...';
        showTypingIndicator();

        try {
            const reply = await requestOshoReply([...conversationHistory, prevUser]);
            removeTypingIndicator();
            conversationHistory.push(prevUser);
            conversationHistory.push({ role: 'model', parts: [{ text: reply }] });
            updateChatHistory(activeChatId, conversationHistory);
            addMessageToDOM(reply, false, { showActions: true, isLatestReply: true });
        } catch (err) {
            removeTypingIndicator();
            // Restore previous turn on regenerate failure so user does not lose it
            conversationHistory.push(...savedBackup);
            renderConversation();
            addMessageToDOM(`Could not reflect again. ${err.message}`, false, { isError: true });
        } finally {
            isGenerating = false;
            elements.sendBtn.disabled = false;
            elements.statusText.textContent = 'Online';
            renderHistoryList();
            scrollToBottom(false);
        }
    }

    // ===================== Event Listeners =====================

    function setupEventListeners() {
        elements.sendBtn.addEventListener('click', handleSend);

        elements.messageInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
            }
        });

        elements.messageInput.addEventListener('input', function () {
            this.style.height = 'auto';
            this.style.height = Math.min(this.scrollHeight, 120) + 'px';
            if (!this.value.trim()) this.style.height = 'auto';
        });

        elements.settingsBtn.addEventListener('click', showSettingsModal);
        elements.closeSettingsBtn.addEventListener('click', hideSettingsModal);
        elements.saveSettingsBtn.addEventListener('click', saveSettings);

        if (elements.openPrivacyBtn) {
            elements.openPrivacyBtn.addEventListener('click', openPrivacyModal);
        }
        if (elements.closePrivacyBtn) {
            elements.closePrivacyBtn.addEventListener('click', closePrivacyModal);
        }

        if (elements.clearDataBtn) {
            elements.clearDataBtn.addEventListener('click', async () => {
                const confirmed = await openConfirmDialog({
                    title: 'Clear All Data?',
                    description: 'This permanently deletes all saved discourses, seeker memory, and preferences from this device.',
                    confirmLabel: 'Clear Everything'
                });
                if (!confirmed) return;

                localStorage.removeItem('oshowani_chats');
                localStorage.removeItem('oshowani_memory');
                localStorage.removeItem('oshowani_language');
                localStorage.removeItem('oshowani_theme');

                languagePref = 'Auto';
                elements.languageSelect.value = 'Auto';
                applyTheme('light');
                hideSettingsModal();
                startNewChat();
                setTemporaryStatus('All local data cleared');
                announce('All local data cleared');
            });
        }

        elements.historyBtn.addEventListener('click', openHistorySidebar);
        elements.closeHistoryBtn.addEventListener('click', closeHistorySidebar);
        elements.historySidebar.addEventListener('close', () => {
            elements.historyBtn.setAttribute('aria-expanded', 'false');
        });
        elements.newChatBtn.addEventListener('click', startNewChat);

        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPrompt = e;
            setTimeout(() => {
                if (elements.installBanner) elements.installBanner.classList.add('show');
            }, 3000);
        });

        elements.installBtn.addEventListener('click', async () => {
            elements.installBanner.classList.remove('show');
            if (deferredPrompt) {
                deferredPrompt.prompt();
                await deferredPrompt.userChoice;
                deferredPrompt = null;
            }
        });

        elements.closeInstallBtn.addEventListener('click', () => {
            elements.installBanner.classList.remove('show');
        });
    }

    // ===================== Init =====================

    function init() {
        registerServiceWorker();
        initThemeToggle();
        setupDialogLightDismiss();
        setupDrawerSwipeToClose();
        setupEventListeners();
        setupIOSKeyboardFix();

        if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone) {
            elements.installBanner.style.display = 'none';
        }

        const chats = getAllChats();
        if (chats.length > 0) {
            loadChat(chats[0].id);
        } else {
            startNewChat();
        }

        initDandelions();

        if (typeof window.hideSplash === 'function') {
            window.hideSplash();
        }
    }

    document.addEventListener('DOMContentLoaded', init);
}());
