import Fuse from 'fuse.js';

/**
 * 建立 emoji 搜尋函式。
 * 與 worker 本體分開，才能在 Node 測試中直接載入（worker 依賴 self／postMessage）。
 * 回傳純文字（"name: emoji"）陣列，最多 7 筆；關鍵字為空或不是字串時回傳空陣列。
 */
export function createEmojiSearch(emojiData) {
    const fuse = new Fuse(emojiData, {
        keys: ['name', 'zh_name'],
        threshold: 0.3,
        includeScore: true,
        includeMatches: true,
        minMatchCharLength: 2,
        shouldSort: true,
        findAllMatches: true,
    });
    return (keyword) => {
        if (typeof keyword !== 'string' || keyword.length === 0) return [];
        return fuse.search(keyword, { limit: 7 }).map(({ item }) => `${item.name}: ${item.emoji}`);
    };
}
