/* Scott OS — behaviour for the workspace, cast and pocket screens.
 * Plain browser JavaScript, no build step. Each block only runs when its
 * markup is on the page. */
(function () {
  'use strict';

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'style') node.style.cssText = attrs[k];
      else if (k === 'text') node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  /* ---------- Review decision state ---------- */
  var STATUS = {
    held: { label: 'Held for approval', short: 'Held', bg: '#3A2E12', fg: '#F2C76B', border: '#5A4517' },
    approved: { label: 'Approved · sent', short: 'Sent', bg: '#143524', fg: '#7FE0A6', border: '#245C3D' },
    editing: { label: 'Editing', short: 'Editing', bg: '#172032', fg: '#A9C8FF', border: '#3A4A6B' },
    rolled: { label: 'Rolled back to draft', short: 'Rolled back', bg: '#26292E', fg: '#C5CAD2', border: '#3A3F47' }
  };

  var BASE_RECORDS = [
    { seq: 41, type: 'AGENT_TURN', hash: '9c2e71', what: 'Draft written from the incident log', who: 'Ikenna · Writer · driver model' },
    { seq: 42, type: 'TOOL_CALL', hash: '4ab0f3', what: 'fs.read incident-log.md', who: 'June · Red-teamer' },
    { seq: 43, type: 'TOOL_RESULT', hash: 'e17d58', what: 'Three findings, ranked by harm', who: 'June · planner model loaded from SSD' },
    { seq: 44, type: 'MODEL_RECEIPT', hash: '70b9a2', what: 'Planner unloaded', who: 'Router' },
    { seq: 45, type: 'AGENT_TURN', hash: 'b3f61c', what: 'Paragraph one edited', who: 'Kaveri · Editor · driver model' },
    { seq: 46, type: 'TOOL_CALL', hash: '2d84ee', what: 'mail.send proposed', who: 'Kaveri · held by policy' }
  ];
  var LAST_RECORD = {
    held: { seq: 47, type: 'HELD', hash: 'pending', what: 'Waiting for your approval', who: 'Policy · external send' },
    approved: { seq: 47, type: 'TOOL_RESULT', hash: '5ac913', what: 'Sent. Receipt signed.', who: 'You approved · mail.send' },
    editing: { seq: 47, type: 'HELD', hash: 'pending', what: 'You are editing the card', who: 'Nothing has been sent' },
    rolled: { seq: 47, type: 'CHECKPOINT', hash: '0f7b26', what: 'Restored the draft from #41', who: 'You rolled back · nothing sent' }
  };
  var TONES = { AGENT_TURN: '#A9C8FF', TOOL_CALL: '#E6E8EB', TOOL_RESULT: '#7FE0A6', MODEL_RECEIPT: '#B4BAC3', HELD: '#F2C76B', CHECKPOINT: '#C5CAD2', INTENT: '#E3B5E8' };

  var currentDecision = 'held';
  var intentRecords = []; // newest last; written by the intent box

  function renderTimeline(list, decision) {
    var records = BASE_RECORDS.concat([LAST_RECORD[decision]], intentRecords).reverse();
    list.textContent = '';
    records.forEach(function (r, i) {
      var li = el('li', { class: 'record' }, [
        el('div', { class: 'record__head' }, [
          el('span', { style: 'color:' + TONES[r.type], text: r.type }),
          el('span', { class: 'muted', text: '#' + r.seq + ' · ' + r.hash })
        ]),
        el('div', { class: 'record__what', text: r.what }),
        el('div', { class: 'small muted', text: r.who })
      ]);
      if (i === 0) li.style.borderColor = r.type === 'INTENT' ? '#5A3F5E' : STATUS[decision].border;
      list.appendChild(li);
    });
  }

  function setDecision(card, decision) {
    var s = STATUS[decision];
    currentDecision = decision;
    var pill = card.querySelector('[data-status-pill]');
    pill.textContent = card.hasAttribute('data-compact') ? s.short : s.label;
    pill.style.background = s.bg;
    pill.style.color = s.fg;
    card.style.borderColor = s.border;
    var timeline = document.querySelector('[data-timeline]');
    if (timeline) renderTimeline(timeline, decision);
  }

  document.querySelectorAll('[data-review-card]').forEach(function (card) {
    setDecision(card, 'held');
    card.querySelectorAll('[data-decision]').forEach(function (btn) {
      btn.addEventListener('click', function () { setDecision(card, btn.getAttribute('data-decision')); });
    });
  });

  /* ---------- Intent box: typed or spoken ---------- */
  var INTENT_KEY = 'scottos.intent';

  // Short, stable content hash for timeline entries (FNV-1a, 24 bits shown).
  function shortHash(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return ('000000' + (h & 0xffffff).toString(16)).slice(-6);
  }

  function readStored() {
    try { return JSON.parse(localStorage.getItem(INTENT_KEY)); } catch (e) { return null; }
  }
  function store(intent) {
    try { localStorage.setItem(INTENT_KEY, JSON.stringify(intent)); } catch (e) { /* private mode: page still works */ }
  }

  var titleEl = document.querySelector('[data-intent-title]');
  var timelineEl = document.querySelector('[data-timeline]');
  var feedEl = document.querySelector('[data-feed]');

  // Show an intent set earlier, on this screen or the other one.
  var stored = readStored();
  if (stored && stored.text && titleEl) titleEl.textContent = stored.text;

  function setIntent(text, via) {
    var intent = { text: text, via: via, at: Date.now() };
    store(intent);

    if (titleEl) titleEl.textContent = text;
    if (timelineEl) {
      var seq = 48 + intentRecords.length;
      intentRecords.push({ seq: seq, type: 'INTENT', hash: shortHash(seq + ':' + text), what: text, who: 'You · ' + via });
      renderTimeline(timelineEl, currentDecision);
      return 'Intent set. Logged as #' + seq + '.';
    }
    if (feedEl) {
      feedEl.insertBefore(el('li', { class: 'card feed-item stack', style: 'gap:2px;border-color:#5A3F5E' }, [
        el('div', { class: 'spread' }, [
          el('span', { style: 'font-weight:500', text: 'You' }),
          el('span', { class: 'small', style: 'color:#E3B5E8', text: 'just now' })
        ]),
        el('div', { class: 'muted', style: 'font-size:13px', text: 'New intent: ' + text })
      ]), feedEl.firstChild);
      return 'Sent. The workspace shows it next time it opens.';
    }
    return 'Intent saved.';
  }

  var Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  document.querySelectorAll('[data-intent-form]').forEach(function (form) {
    var input = form.querySelector('input');
    var speak = form.querySelector('[data-speak]');
    var status = form.querySelector('[data-intent-status]');
    var hint = status ? status.textContent : '';
    var spoken = false;
    var recog = null;
    var listening = false;

    function say(msg) { if (status) status.textContent = msg; }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = input.value.trim().replace(/\s+/g, ' ');
      if (!text) { say('Type or say an intent first.'); input.focus(); return; }
      if (listening && recog) recog.stop();
      say(setIntent(text, spoken ? 'spoken' : 'typed'));
      input.value = '';
      spoken = false;
    });
    input.addEventListener('input', function () {
      spoken = false;
      if (status && status.textContent !== hint) say(hint);
    });

    if (!speak) return;

    if (!Recognition) {
      speak.addEventListener('click', function () {
        say('Voice input isn’t supported in this browser. Try Chrome, Edge or Safari, or type instead.');
        input.focus();
      });
      return;
    }

    function setListening(on) {
      listening = on;
      speak.setAttribute('aria-pressed', on ? 'true' : 'false');
      speak.setAttribute('aria-label', on ? 'Stop listening' : 'Speak');
    }

    speak.addEventListener('click', function () {
      if (listening) { recog.stop(); return; }

      recog = new Recognition();
      recog.lang = document.documentElement.lang || 'en-US';
      recog.interimResults = true;
      recog.continuous = false;
      var before = input.value.trim();
      var heard = '';

      recog.onstart = function () { setListening(true); say('Listening… click the mic again to stop.'); };
      recog.onresult = function (ev) {
        heard = '';
        for (var i = 0; i < ev.results.length; i++) heard += ev.results[i][0].transcript;
        input.value = (before ? before + ' ' : '') + heard.trim();
        spoken = true;
      };
      recog.onerror = function (ev) {
        var msg = {
          'not-allowed': 'Microphone access was blocked. Allow it in the browser’s site settings, or type instead.',
          'service-not-allowed': 'Microphone access was blocked. Allow it in the browser’s site settings, or type instead.',
          'no-speech': 'Didn’t hear anything. Try again.',
          'audio-capture': 'No microphone found.',
          'network': 'Voice input needs a network connection in this browser.'
        }[ev.error];
        if (msg) say(msg);
        heard = heard || '';
      };
      recog.onend = function () {
        setListening(false);
        if (heard.trim()) { say('Got it. Press Enter to ' + (titleEl ? 'set' : 'send') + ' it, or edit it first.'); }
        else if (status && /^Listening/.test(status.textContent)) { say(hint); }
        input.focus();
      };

      try { recog.start(); } catch (e) { setListening(false); say('Couldn’t start the microphone. Try again.'); }
    });
  });

  /* ---------- Approval level dial ---------- */
  document.querySelectorAll('[data-approval-dial]').forEach(function (dial) {
    var buttons = dial.querySelectorAll('button');
    buttons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        buttons.forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      });
    });
  });

  /* ---------- Cast ---------- */
  var PEOPLE = [
    { name: 'June Mott', mark: 'JM', from: 'Spring Valley, Nevada', mind: 'Models any mind as a strategy and finds where stated reasons and real drivers part.', card: 'Red-teamer', brain: 'Planner', trust: 0.30, note: 'Lowest of the nine. Keeps a pencil ledger on everyone.', tint: '#2A2416', ink: '#F2C76B' },
    { name: 'Mateo Quispe Mamani', mark: 'MQ', from: 'Pomata, now Lima', mind: 'Sees inside machines. Talks very little and answers by fixing the thing.', card: 'Architect', brain: 'Daily driver', trust: 0.55, note: 'Rose after three working sessions on a detector board.', tint: '#14241C', ink: '#7FE0A6' },
    { name: 'Kaveri Raghunathan', mark: 'KR', from: 'Madurai, now Chennai', mind: 'Hears structure in everything and hears when it goes flat.', card: 'Editor', brain: 'Daily driver', trust: 0.50, note: 'Not yet tested. Has not placed your raga.', tint: '#172032', ink: '#A9C8FF' },
    { name: 'Dev Brooks', mark: 'DB', from: 'Atlanta, now Oakland', mind: 'Tests everything on a cracked phone on a night bus. Asks what it is for and who it is for.', card: 'Critic', brain: 'Watcher', trust: 0.62, note: 'Highest of the nine at first meeting.', tint: '#241A24', ink: '#E3B5E8' },
    { name: 'Ikenna Nwachukwu', mark: 'IN', from: 'Enugu, now Lagos', mind: 'Words have tastes and counts. Talks too much and knows it.', card: 'Writer', brain: 'Daily driver', trust: 0.50, note: 'Not yet tested.', tint: '#24201A', ink: '#E8C9A0' },
    { name: 'Maren Lindholm', mark: 'ML', from: 'Copenhagen, now Tokyo', mind: 'Looks for a long time. Judges nothing until the coffee beside it has gone cold.', card: 'Critic', brain: 'Planner', trust: 0.50, note: 'Not yet tested. Said: show me tomorrow.', tint: '#1E2124', ink: '#D2D6DC' }
  ];

  function trustColor(t) { return t < 0.35 ? '#E8B44C' : t < 0.6 ? '#8FB8FF' : '#5FCF8E'; }

  var castGrid = document.querySelector('[data-cast]');
  if (castGrid) {
    PEOPLE.forEach(function (p) {
      var trust = p.trust.toFixed(2);
      castGrid.appendChild(el('article', { class: 'card card--lg agent' }, [
        el('div', { class: 'row gap-12', style: 'align-items:center;flex-wrap:nowrap' }, [
          el('div', { class: 'avatar', 'aria-hidden': 'true', style: 'background:' + p.tint + ';color:' + p.ink, text: p.mark }),
          el('div', { class: 'stack', style: 'min-width:0' }, [
            el('h2', { style: 'font-size:16px;font-weight:600', text: p.name }),
            el('div', { class: 'muted', style: 'font-size:13px', text: p.from })
          ])
        ]),
        el('div', { style: 'color:var(--text-2)', text: p.mind }),
        el('div', { class: 'row gap-6' }, [
          el('span', { class: 'pill pill--blue', text: 'Wearing: ' + p.card }),
          el('span', { class: 'pill pill--plain', text: 'Runs on: ' + p.brain })
        ]),
        el('div', { class: 'stack gap-6' }, [
          el('div', { class: 'spread small muted' }, [
            el('span', { text: 'Trust in you' }),
            el('span', { class: 'mono', text: trust })
          ]),
          el('div', { class: 'meter', role: 'img', 'aria-label': 'Trust ' + trust + ' out of 1' }, [
            el('div', { style: 'width:' + Math.round(p.trust * 100) + '%;background:' + trustColor(p.trust) })
          ]),
          el('div', { class: 'small muted', text: p.note })
        ]),
        el('div', { class: 'row gap-8 push-down' }, [
          el('button', { type: 'button', class: 'btn btn--light', text: 'Swap card' }),
          el('button', { type: 'button', class: 'btn', style: 'padding:0 16px', text: 'Open folder' })
        ])
      ]));
    });
  }
})();
