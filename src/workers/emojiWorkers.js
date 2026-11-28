import EMOJI from '../static/emoji.json';
import { createEmojiSearch } from './emojiSearch.mjs';

// emoji 資料只維護 src/static/emoji.json 一份，打包時由 rollup 內聯。
const search = createEmojiSearch(EMOJI);

self.addEventListener('message', (event) => {
    self.postMessage(search(event.data));
});
