'use strict';

(() => {
  const maxEncodedLength = 64 * 1024;
  const maxDecodedBytes = 64 * 1024;
  const heading = document.getElementById('title');
  const body = document.getElementById('body');

  function display(title, message) {
    heading.textContent = title;
    body.textContent = message;
  }

  function decompress(encoded) {
    if (encoded.length > maxEncodedLength || encoded.length % 4 === 1) throw new Error();
    const raw = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    const input = Uint8Array.from(raw, ch => ch.charCodeAt(0));
    // Explicit zlib mode validates the checksum. Abort oversized output while inflating.
    const inflater = new pako.Inflate({ windowBits: 15, chunkSize: 8192 });
    const parts = [];
    let size = 0;
    inflater.onData = chunk => {
      size += chunk.byteLength;
      if (size > maxDecodedBytes) throw new Error();
      parts.push(chunk);
    };
    inflater.push(input, true);
    if (inflater.err || !inflater.ended || !size) throw new Error();
    const output = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      output.set(part, offset);
      offset += part.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(output);
  }

  function showMessage() {
    // Some WeChat links append a redirect marker or sharing parameters to the fragment.
    const fragment = location.hash.slice(1)
      .replace(/#wechat_redirect$/, '')
      .replace(/[?&](?:from=(?:singlemessage|groupmessage|timeline)|isappinstalled=[01])(?:&(?:from=(?:singlemessage|groupmessage|timeline)|isappinstalled=[01]))*$/, '');
    if (!fragment || fragment === 'wechat_redirect') {
      display('此链接没有提醒内容', '请从微信里打开原始提醒卡片。');
      return;
    }
    try {
      const match = /^v1\.([A-Za-z0-9_-]+)$/.exec(fragment);
      if (!match) throw new Error();
      const message = JSON.parse(decompress(match[1]));
      if (!message || typeof message.t !== 'string' || typeof message.b !== 'string' || !message.t.trim()) throw new Error();
      display(message.t, message.b);
    } catch {
      display('无法读取这条提醒', '请重新打开微信中的原始卡片，或复制完整链接后再试。');
    }
  }

  window.addEventListener('hashchange', showMessage);
  showMessage();
})();
