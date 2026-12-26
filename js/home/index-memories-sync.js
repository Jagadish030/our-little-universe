    (() => {
      const url = 'https://cctlzqlchijwrxrxnmmm.supabase.co';
      const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdGx6cWxjaGlqd3J4cnhubW1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MDg1NTksImV4cCI6MjA5OTQ4NDU1OX0.5cEM69NsRjiN2d1XqzFcqVmSp8Db0AqxRr6wLJmm5Yc';
      const db = window.supabase ? window.supabase.createClient(url, key) : null;
      const $ = id => document.getElementById(id);
      const toast = m => { if (typeof showToast === 'function') showToast(m); else window.alert(m); };
      const visitor = localStorage.luTogetherId || (localStorage.luTogetherId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())));
      const today = () => new Date().toISOString().slice(0,10);
      // Only for the few tables still waiting for the "only us" rule (see dbFor in index-games.js).
      window.oluOpenDb = db;


      let combo=[]; document.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA'].includes(e.target.tagName))return;combo.push(e.key.toLowerCase());combo=combo.slice(-10);if(combo.join('')==='arrowuparrowuparrowdownarrowdownarrowleftarrowrightarrowleftarrowrightba'||combo.join('')==='iloveyou'){$('secretNote').classList.add('show');setTimeout(()=>$('secretNote').classList.remove('show'),3500);}});
    })();
    