'use strict';

(() => {
  const maxEncodedLength = 64 * 1024;
  const maxDecodedBytes = 64 * 1024;
  const content = document.getElementById('content') || document.querySelector('main');

  function element(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function appendText(node, text, linkLabel) {
    // Links originate in public feeds. Render text literally and accept HTTPS only.
    const expression = /https:\/\/[^\s<>"'，。；（）【】]+/giu;
    let last = 0;
    for (const match of text.matchAll(expression)) {
      let url;
      try { url = new URL(match[0]); } catch { continue; }
      if (url.protocol !== 'https:' || url.username || url.password) continue;
      node.append(document.createTextNode(text.slice(last, match.index)));
      const link = element('a', '', linkLabel || url.hostname);
      link.href = url.href;
      link.rel = 'noopener noreferrer';
      node.append(link);
      last = match.index + match[0].length;
    }
    node.append(document.createTextNode(text.slice(last)));
    return node;
  }

  function labelAndValue(line) {
    const index = line.indexOf('　');
    return index < 0 ? ['', line] : [line.slice(0, index), line.slice(index + 1)];
  }

  function disclosure(label) {
    const group = element('details');
    group.append(element('summary', '', label));
    return group;
  }

  function field(list, label, value) {
    const row = element('div', 'field');
    if (label) row.append(element('dt', '', label));
    row.append(appendText(element('dd'), value));
    list.append(row);
  }

  function sections(text) {
    const items = [{ title: '', lines: [] }];
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const header = /^【([^】]+)】$/.exec(line);
      if (header) items.push({title: header[1], lines: []});
      else items[items.length - 1].lines.push(line);
    }
    return items;
  }

  function coinSection(coin) {
    const panel = element('section', 'panel');
    panel.append(element('h2', '', coin.title));
    const levelMatch = /^近端支撑\s+(.+?)\s+近端压力\s+(.+)$/.exec(coin.lines[1] || '');
    if (levelMatch) {
      const levels = element('div', 'levels');
      ['近端支撑', '近端压力'].forEach((label, index) => {
        const column = element('div', 'level');
        column.append(element('span', '', label), element('strong', '', levelMatch[index + 1]));
        levels.append(column);
      });
      panel.append(levels);
    }
    const trend = element('dl', 'trend');
    const entries = new Map(['技术指标', '资金与盘口', '策略与风险', '数据来源与缺口'].map(label => [label, []]));
    for (const line of coin.lines.slice(levelMatch ? 2 : 1)) {
      const [label, value] = labelAndValue(line);
      if (label === '短线趋势') { field(trend, label, value); continue; }
      let group = '技术指标';
      if (/数据来源|缺失数据|数据缺口/.test(label)) group = '数据来源与缺口';
      else if (/入场|止损|止盈|策略|计划|判断依据|风险比/.test(label)) group = '策略与风险';
      else if (/盘口|持仓|费率|资金|多空|独立观察|行情明细|相对强弱/.test(line.split('　')[0])) group = '资金与盘口';
      entries.get(group).push([label, value]);
    }
    panel.append(trend);
    for (const [label, rows] of entries) {
      if (!rows.length) continue;
      const group = disclosure(label);
      const fields = element('dl', 'fields');
      for (const [name, value] of rows) field(fields, name, value);
      group.append(fields);
      panel.append(group);
    }
    return panel;
  }

  function newsSection(items) {
    const panel = element('section', 'panel');
    panel.append(element('h2', '', '市场消息'));
    for (const item of items) {
      const group = disclosure(item.title);
      group.open = /政策|宏观/.test(item.title);
      let story = null;
      let pendingSource = '';
      for (const line of item.lines) {
        const [label, value] = labelAndValue(line);
        if (line === '核对来源') { pendingSource = line; continue; }
        if (/^https:\/\//i.test(value) && (!label || label === '核对来源')) {
          const caption = label || pendingSource || '查看原文';
          (story || group).append(appendText(element('span', 'sources'), value, caption));
          pendingSource = '';
        } else if (label) {
          story = element('article', 'story');
          story.append(element('div', 'topic', label), appendText(element('h3'), value));
          group.append(story);
        } else if (!story) {
          group.append(appendText(element('p', 'news-lead'), value));
        } else {
          const css = /来源日期|来源月份|北京时间|媒体报道|·|\d{2}-\d{2} \d{2}:|网页核验缓存|取近|优先选取/.test(value) ? 'meta' : '';
          story.append(appendText(element('p', css), value));
        }
      }
      panel.append(group);
    }
    return panel;
  }

  function report(title, items, coins) {
    const [asof, conclusion, ...notes] = items[0].lines;
    const panels = coins.map(coinSection);
    const labels = coins.map(c => c.title.split(' ')[0]);
    const news = items.slice(1).filter(s => !coins.includes(s));
    if (news.length) { panels.push(newsSection(news)); labels.push('消息'); }
    content.append(element('p', 'masthead', title.split(' · ')[0]), element('p', 'date', asof),
                   element('h1', '', conclusion || title));
    const quotes = element('div', 'quotes');
    for (const coin of coins) {
      const symbol = coin.title.split(' ')[0];
      const [price, venue, status] = (coin.lines[0] || '').split('　');
      const tile = element('div', 'quote');
      tile.append(element('div', 'symbol', symbol), element('strong', 'price', price.replace(/\s*USDT$/, '')),
                  element('span', 'unit', 'USDT'), element('div', 'meta', [venue,status].filter(Boolean).join(' · ')));
      quotes.append(tile);
    }
    content.append(quotes);
    const reasons = notes.filter(line => !/^(BTC|ETH)　[0-9,.]+ USDT/.test(line));
    if (reasons.length === 1 && reasons[0].length <= 42) {
      content.append(element('p', 'overview-note', reasons[0]));
    } else if (reasons.length) {
      const reasoning = disclosure('查看本轮判断依据');
      reasoning.className = 'reasoning';
      for (const line of reasons) {
        const [name,value] = labelAndValue(line);
        const paragraph = element('p', 'overview-note');
        if (name) paragraph.append(element('strong', '', name + '　'));
        paragraph.append(document.createTextNode(value));
        reasoning.append(paragraph);
      }
      content.append(reasoning);
    }
    const nav = element('nav', 'nav');
    nav.setAttribute('aria-label', '行情详报分区');
    const buttons = labels.map((label, index) => {
      const button = element('button', '', label);
      button.type = 'button';
      panels[index].id = 'report-panel-' + index;
      button.setAttribute('aria-controls', panels[index].id);
      button.setAttribute('aria-pressed', String(index === 0));
      panels[index].hidden = index !== 0;
      button.addEventListener('click', () => {
        buttons.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === index)); panels[i].hidden = i !== index; });
      });
      return button;
    });
    nav.append(...buttons);
    content.append(nav, ...panels);
  }

  function alertFields(lines) {
    const fields = element('div', 'alert-fields');
    for (const line of lines) {
      const [label, value] = labelAndValue(line);
      if (!label) {
        fields.append(appendText(element('p'), line));
        continue;
      }
      const row = element('dl', 'alert-row');
      const compact = label.length <= 8 && value.length <= 19;
      if (compact) row.classList.add('compact');
      const amount = /^[+−-]?[\d,.]+\s*(%|U?SDT|ETH|BTC|倍|万|万 USDT)?$/.test(value);
      row.append(element('dt', '', label), appendText(element('dd', amount ? 'amount' : '', ''), value));
      fields.append(row);
    }
    return fields;
  }

  function alertDetail(title, items) {
    const [timestamp, conclusion, ...notes] = items[0].lines;
    const article = element('article', 'alert');
    const heading = element('header');
    const severity = /^\[(P[0-3])\]\s*(.+)$/.exec(title);
    if (severity) heading.append(element('span', 'priority', severity[1]));
    heading.append(element('span', 'date', labelAndValue(timestamp)[1]));
    article.append(heading, element('h1', '', severity ? severity[2] : title),
                   appendText(element('p', 'alert-lead'), conclusion));
    if (notes.length) article.append(alertFields(notes));
    const panel = element('div', 'panel');
    for (const item of items.slice(1)) {
      const collapsible = /^(数据依据|来源与说明|计算口径|数据来源)$/.test(item.title);
      const section = collapsible ? disclosure(item.title) : element('section');
      if (!collapsible) section.append(element('h2', '', item.title));
      section.append(alertFields(item.lines));
      panel.append(section);
    }
    if (panel.childElementCount) article.append(panel);
    content.append(article);
  }

  function display(title, message) {
    document.title = title;
    content.replaceChildren();
    const items = sections(message);
    if (items[0].lines[0]?.startsWith('事件时间　') && items[0].lines[1]) {
      alertDetail(title, items);
      return;
    }
    const coins = items.filter(s => /^(BTC|ETH) 永续合约$/.test(s.title) && s.lines.length);
    if (coins.length && items[0].lines.length >= 2) { report(title, items, coins); return; }
    content.append(element('h1', '', title));
    const plain = element('div', 'plain');
    for (const paragraph of message.split(/\n\s*\n/)) plain.append(appendText(element('p'), paragraph));
    content.append(plain);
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
