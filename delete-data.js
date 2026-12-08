(function () {
    'use strict';

    const btn = document.getElementById('clear-browser-data-btn');
    const status = document.getElementById('clear-status');
    if (!btn || !status) return;

    btn.addEventListener('click', () => {
        const keys = ['oshowani_chats', 'oshowani_memory', 'oshowani_language', 'oshowani_theme'];
        keys.forEach((key) => localStorage.removeItem(key));
        status.textContent = 'All local Oshowani chats, memory, and preferences have been erased from this browser.';
        btn.disabled = true;
    });
}());
