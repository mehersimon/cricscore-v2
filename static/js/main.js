// CricScore JS — lean & fast
'use strict';

const CS = {
  ballLog: [],
  isAdmin: false,
  pollTimer: null,

  init() {
    this.isAdmin = document.body.dataset.admin === 'true';
    this.initNav();
    if (document.getElementById('score-display')) {
      if (!this.isAdmin) this.startPolling();
    }
    if (document.getElementById('lb-root')) this.loadLeaderboard();
  },

  // ── Hamburger nav ───────────────────────────────────────
  initNav() {
    const burger = document.getElementById('nav-burger');
    const drawer = document.getElementById('nav-drawer');
    if (!burger || !drawer) return;
    burger.addEventListener('click', () => {
      const open = burger.classList.toggle('open');
      drawer.classList.toggle('open', open);
      document.body.style.overflow = open ? 'hidden' : '';
    });
    drawer.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        burger.classList.remove('open');
        drawer.classList.remove('open');
        document.body.style.overflow = '';
      });
    });
  },

  // ── Toast ────────────────────────────────────────────────
  toast(msg, type = 'ok', ms = 3000) {
    let el = document.getElementById('cs-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'cs-toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.className = `toast ${type}`;
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), ms);
  },

  // ── Ball track ───────────────────────────────────────────
  addBall(ev) {
    const track = document.getElementById('ball-track');
    if (!track) return;
    this.ballLog.push(ev);

    // Over separator
    const valid = this.ballLog.filter(b => b !== 'wide' && b !== 'no_ball');
    if (valid.length > 0 && valid.length % 6 === 0 && ev !== 'wide' && ev !== 'no_ball') {
      const sep = document.createElement('div');
      sep.className = 'over-sep';
      track.appendChild(sep);
    }

    const dot = document.createElement('div');
    const cls = { wicket:'W', wide:'Wd', no_ball:'Nb' };
    const k = cls[ev] ?? ev;
    dot.className = `ball-dot bd${k}`;
    dot.textContent = k;
    track.appendChild(dot);
    track.scrollLeft = track.scrollWidth;
  },

  // ── Update score display ─────────────────────────────────
  updateScore(d) {
    const q = id => document.getElementById(id);
    if (q('score-display')) {
      q('score-display').textContent = `${d.score}/${d.wickets}`;
      q('score-display').classList.add('flash');
      setTimeout(() => q('score-display')?.classList.remove('flash'), 500);
    }
    if (q('overs-val')) q('overs-val').textContent = d.overs + ' / ' + (d.max_overs || '');
    if (q('rr-val'))    q('rr-val').textContent    = d.run_rate;
    if (q('extras-val'))q('extras-val').textContent = d.extras;
    if (d.innings === 2 && d.target) {
      const rn = q('runs-needed');
      if (rn) rn.textContent = Math.max(0, d.target - d.score);
    }
    if (d.bat_stats) {
      if (q('bat-name'))  q('bat-name').textContent  = d.bat_stats.name;
      if (q('bat-runs'))  q('bat-runs').textContent  = d.bat_stats.runs;
      if (q('bat-balls')) q('bat-balls').textContent = d.bat_stats.balls;
      if (q('bat-sr'))    q('bat-sr').textContent    = d.bat_stats.sr;
      if (q('bat-fours')) q('bat-fours').textContent = d.bat_stats.fours;
    }
  },

  // ── Send ball event ──────────────────────────────────────
  async sendEvent(ev) {
    const bat = document.getElementById('batsman-select')?.value;
    const bwl = document.getElementById('bowler-select')?.value;
    if (!bat || !bwl) { this.toast('⚠ Select batsman & bowler', 'err'); return; }

    document.querySelectorAll('.ev-btn').forEach(b => b.disabled = true);
    try {
      const res = await fetch('/add_event', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({event_type: ev, batsman_id: bat, bowler_id: bwl})
      });
      const d = await res.json();
      if (d.error) { this.toast('❌ ' + d.error, 'err'); return; }

      this.addBall(ev);
      this.updateScore(d);

      const msgs = {'4':'🔵 FOUR!', '6':'🟡 SIX! 🎉', 'wicket':'🔴 WICKET!', 'wide':'🟠 Wide', 'no_ball':'🟠 No Ball'};
      if (msgs[ev]) this.toast(msgs[ev], ev === 'wicket' ? 'err' : ev === '6' ? 'info' : 'ok');

      if (d.status === 'innings_end') {
        this.toast('🏁 ' + d.message, 'info', 5000);
        setTimeout(() => location.reload(), 2500);
      }
      if (d.status === 'match_end') this.showResult(d.result);

    } catch { this.toast('Connection error', 'err'); }
    finally { document.querySelectorAll('.ev-btn').forEach(b => b.disabled = false); }
  },

  // ── Match result ─────────────────────────────────────────
  showResult(result) {
    const box = document.getElementById('result-container');
    if (box) box.innerHTML = `<div class="result-banner"><div style="font-size:1.8rem;margin-bottom:8px">🏆</div><div class="result-text">${result}</div><div class="muted ui small mt05">MATCH COMPLETE</div></div>`;
    this.toast('🏆 ' + result, 'info', 8000);
    for (let i = 0; i < 25; i++) setTimeout(() => this.confetti(), i * 90);
  },

  confetti() {
    const c = document.createElement('div');
    const cols = ['#00e676','#ffc107','#ff5252','#40c4ff','#ff9100'];
    c.style.cssText = `position:fixed;top:-8px;left:${Math.random()*100}%;width:7px;height:7px;background:${cols[Math.random()*cols.length|0]};border-radius:${Math.random()>0.5?'50%':'2px'};animation:cfall ${1+Math.random()}s ease forwards;z-index:9998;pointer-events:none`;
    document.body.appendChild(c);
    setTimeout(() => c.remove(), 2200);
  },

  // ── Polling (public) ─────────────────────────────────────
  startPolling() {
    const poll = async () => {
      try {
        const r = await fetch('/api/match_state');
        const d = await r.json();
        if (!d.error) {
          const q = id => document.getElementById(id);
          if (q('score-display')) q('score-display').textContent = `${d.score}/${d.wickets}`;
          if (q('overs-val')) q('overs-val').textContent = d.overs + ' / ' + d.max_overs;
          if (q('rr-val')) q('rr-val').textContent = d.run_rate;
          if (q('extras-val')) q('extras-val').textContent = d.extras;
        }
      } catch {}
    };
    this.pollTimer = setInterval(poll, 6000);
  },

  // ── Reset match ──────────────────────────────────────────
  async resetMatch() {
    if (!confirm('Reset current match? This cannot be undone.')) return;
    const r = await fetch('/reset_match', {method:'POST'});
    const d = await r.json();
    if (d.status === 'ok') { this.toast('Match reset', 'ok'); setTimeout(() => location.href = '/dashboard', 900); }
  },

  // ── Delete match ─────────────────────────────────────────
  async deleteMatch(id) {
    if (!confirm('Delete this match permanently?')) return;
    try {
      const r = await fetch(`/delete_match/${id}`, {method:'POST'});
      const d = await r.json();
      if (d.status === 'ok') {
        const row = document.getElementById(`mr-${id}`);
        if (row) { row.style.cssText += ';opacity:0;transform:translateX(20px);transition:.3s'; setTimeout(() => { row.remove(); this.checkEmpty(); }, 320); }
        this.toast('Deleted', 'ok');
      } else this.toast('Error: ' + d.error, 'err');
    } catch { this.toast('Error', 'err'); }
  },

  checkEmpty() {
    const list = document.getElementById('matches-list');
    if (list && list.children.length === 0) {
      list.outerHTML = '<div class="empty"><span class="ei">📋</span><p>No matches yet</p></div>';
    }
  },

  async clearAll() {
    if (!confirm('Delete ALL match records permanently?\n\nThis clears all history, players, and stats.')) return;
    const r = await fetch('/clear_all_matches', {method:'POST'});
    const d = await r.json();
    if (d.status === 'ok') { this.toast('All cleared', 'ok'); setTimeout(() => location.reload(), 800); }
    else this.toast('Error', 'err');
  },

  // ── Leaderboard ──────────────────────────────────────────
  async loadLeaderboard() {
    const root = document.getElementById('lb-root');
    if (!root) return;
    try {
      const r = await fetch('/api/leaderboard');
      const d = await r.json();

      const batHTML = d.batsmen.length ? d.batsmen.map((b, i) => `
        <div class="lb-item">
          <div class="lb-rank ${['r1','r2','r3'][i]||''}">${i+1}</div>
          <div class="lb-info"><div class="lb-name">${b.player_name}</div><div class="lb-team">${b.team_name} • ${b.fours||0}×4 ${b.sixes||0}×6</div></div>
          <div class="lb-val">${b.runs}</div>
        </div>`).join('') : '<div class="empty" style="padding:1.5rem"><span class="ei" style="font-size:1.8rem">🏏</span><p class="small muted">No data</p></div>';

      const bwlHTML = d.bowlers.length ? d.bowlers.map((b, i) => `
        <div class="lb-item">
          <div class="lb-rank ${['r1','r2','r3'][i]||''}">${i+1}</div>
          <div class="lb-info"><div class="lb-name">${b.player_name}</div><div class="lb-team">${b.team_name}</div></div>
          <div class="lb-val col-r">${b.wickets}W</div>
        </div>`).join('') : '<div class="empty" style="padding:1.5rem"><span class="ei" style="font-size:1.8rem">🎯</span><p class="small muted">No data</p></div>';

      const hisHTML = d.history.length ? d.history.map(m => `
        <div class="rm-item mb05">
          <div class="flex-sb" style="flex-wrap:wrap;gap:.5rem">
            <div>
              <div class="mh-teams">${m.team1} <span class="sep">vs</span> ${m.team2}</div>
              <div style="font-family:var(--font-ui);font-size:.83rem;color:var(--green);margin-top:3px">${m.result}</div>
            </div>
            <div style="text-align:right">
              <div style="font-family:var(--font-ui);font-size:.82rem">${m.team1}: ${m.team1_score}/${m.team1_wickets}</div>
              <div class="muted small">${m.team2}: ${m.team2_score}/${m.team2_wickets}</div>
            </div>
          </div>
          <div class="muted" style="font-size:.72rem;margin-top:4px;font-family:var(--font-ui)">${m.created_at||''}</div>
        </div>`).join('') : '<div class="empty"><span class="ei">📋</span><p>No completed matches yet</p></div>';

      root.innerHTML = `
        <div class="g2 mb15">
          <div class="card">
            <div class="card-head"><span class="card-title">⚡ Top Batsmen</span></div>
            <div class="card-body">${batHTML}</div>
          </div>
          <div class="card">
            <div class="card-head"><span class="card-title">🎯 Top Bowlers</span></div>
            <div class="card-body">${bwlHTML}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-head"><span class="card-title">📋 Match History</span></div>
          <div class="card-body">${hisHTML}</div>
        </div>`;
    } catch { root.innerHTML = '<div class="empty"><span class="ei">⚠️</span><p>Failed to load</p></div>'; }
  },

  // ── Player input builder (dashboard) ────────────────────
  playerInputsVisible: false,

  togglePlayerInputs() {
    this.playerInputsVisible = !this.playerInputsVisible;
    const sec = document.getElementById('pi-sec');
    const btn = document.getElementById('pi-btn');
    sec.style.display = this.playerInputsVisible ? 'block' : 'none';
    btn.textContent = this.playerInputsVisible ? '▲ Hide Player Names' : '✏️ Enter Player Names (Optional)';
    if (this.playerInputsVisible) this.buildPlayerInputs();
  },

  buildPlayerInputs() {
    const fmt = document.querySelector('input[name="format"]:checked')?.value || 'real';
    const count = fmt === 'real' ? 11 : 9;
    const t1 = document.getElementById('team1')?.value.trim() || 'Team 1';
    const t2 = document.getElementById('team2')?.value.trim() || 'Team 2';
    document.getElementById('pi-t1-lbl').textContent = `🏏 ${t1}`;
    document.getElementById('pi-t2-lbl').textContent = `🏏 ${t2}`;

    const build = (cid, prefix, tn) => {
      const c = document.getElementById(cid);
      const ex = {};
      c.querySelectorAll('input').forEach(i => ex[i.name] = i.value);
      c.innerHTML = '';
      for (let i = 1; i <= count; i++) {
        const key = `${prefix}_player_${i}`;
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:7px;margin-bottom:6px';
        row.innerHTML = `<span style="font-family:var(--font-display);font-size:.6rem;color:var(--g1);width:16px;text-align:right;flex-shrink:0">${i}</span>
          <input type="text" name="${key}" value="${ex[key]||''}" class="form-input" style="padding:8px 11px;font-size:.87rem" placeholder="${tn} Player ${i}" maxlength="40">`;
        c.appendChild(row);
      }
    };
    build('pi-t1', 'team1', t1);
    build('pi-t2', 'team2', t2);
  },

  updatePlayerLabels() {
    if (!this.playerInputsVisible) return;
    const t1 = document.getElementById('team1')?.value.trim() || 'Team 1';
    const t2 = document.getElementById('team2')?.value.trim() || 'Team 2';
    const l1 = document.getElementById('pi-t1-lbl');
    const l2 = document.getElementById('pi-t2-lbl');
    if (l1) l1.textContent = `🏏 ${t1}`;
    if (l2) l2.textContent = `🏏 ${t2}`;
    document.querySelectorAll('#pi-t1 input').forEach((inp, i) => { inp.placeholder = `${t1} Player ${i+1}`; });
    document.querySelectorAll('#pi-t2 input').forEach((inp, i) => { inp.placeholder = `${t2} Player ${i+1}`; });
  }
};

document.addEventListener('DOMContentLoaded', () => CS.init());
