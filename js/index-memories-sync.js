    (() => {
      const url = 'https://cctlzqlchijwrxrxnmmm.supabase.co';
      const key = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdGx6cWxjaGlqd3J4cnhubW1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MDg1NTksImV4cCI6MjA5OTQ4NDU1OX0.5cEM69NsRjiN2d1XqzFcqVmSp8Db0AqxRr6wLJmm5Yc';
      const db = window.supabase ? window.supabase.createClient(url, key) : null;
      const $ = id => document.getElementById(id);
      const toast = m => { if (typeof showToast === 'function') showToast(m); else window.alert(m); };
      const visitor = localStorage.luTogetherId || (localStorage.luTogetherId = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())));
      const today = () => new Date().toISOString().slice(0,10);
      let touchTimer, touchChannel, bothOnline = false, wordleGame = null;

      function pulseTouch(text='thinking of you ♥') {
        const btn = $('touchHeartBtn');
        if (btn) btn.classList.add('pulsing');
        toast(text);
        setTimeout(() => { if (btn) btn.classList.remove('pulsing'); }, 2600);
      }
      $('touchHeartBtn').addEventListener('contextmenu', e => e.preventDefault());
      $('touchHeartBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); touchTimer=setTimeout(async()=>{ if (!db) return toast('Connect Supabase first.'); await db.from('touch_events').insert({sender_id:visitor}); pulseTouch('sent across the distance ♥'); },550); });
      ['pointerup','pointerleave','pointercancel'].forEach(e=>$('touchHeartBtn').addEventListener(e,()=>clearTimeout(touchTimer)));

      function openGame(view) { document.querySelectorAll('#gamesWall .game-view').forEach(v=>v.classList.add('hidden')); $('gameChooser').classList.add('hidden'); $(view).classList.remove('hidden'); }
      $('chooseReaction').addEventListener('click',()=>{openGame('reactionView'); loadScores();});
      $('chooseWordle').addEventListener('click',()=>{openGame('wordleView'); loadWordle();});

      let reactionReady=false;
      $('reactionStartBtn').addEventListener('click',async()=>{
        if (!bothOnline) return toast('This round needs both of you online.');
        if (!db) return toast('Connect Supabase first.');
        const target=new Date(Date.now()+2000+Math.random()*3000).toISOString();
        await db.from('reaction_games').upsert({id:1,target_at:target,started_by:visitor,updated_at:new Date().toISOString()});
      });
      function runReaction(row) { const delay=Math.max(0,new Date(row.target_at)-Date.now()); reactionReady=false; $('reactionTarget').classList.remove('ready'); $('reactionTarget').textContent='wait for it…'; setTimeout(()=>{reactionReady=true;$('reactionTarget').classList.add('ready');$('reactionTarget').textContent='TAP!';},delay); }
      $('reactionTarget').addEventListener('click',async()=>{ if(!reactionReady||!db)return; reactionReady=false; const ms=Date.now()-Number($('reactionTarget').dataset.target||Date.now()); $('reactionTarget').classList.remove('ready'); $('reactionTarget').textContent=`${ms} ms!`; await db.from('reaction_scores').insert({player_id:visitor,score_ms:Math.max(0,ms)}); loadScores(); });
      async function loadScores(){ if(!db)return; const {data}=await db.from('reaction_scores').select('*').order('score_ms').limit(5); $('reactionScores').textContent=data&&data.length ? 'Best reactions: '+data.map((s,i)=>`${i+1}. ${s.score_ms}ms`).join(' · ') : 'No scores yet — start a round.'; }

      let wordlePlayer=localStorage.luWordlePlayer==='M'?'M':'J';
      const wordleToggle=$('wordleAuthorToggle');
      function setWordlePlayer(player){wordlePlayer=player;localStorage.luWordlePlayer=player;wordleToggle.dataset.author=player==='J'?'1':'2';}
      setWordlePlayer(wordlePlayer);
      wordleToggle.addEventListener('click',()=>setWordlePlayer(wordlePlayer==='J'?'M':'J'));
      function wordleMarks(answer, guess) { const marks=Array(5).fill('absent'), remaining=answer.split(''); guess.split('').forEach((letter,i)=>{if(letter===answer[i]){marks[i]='correct';remaining[i]=null;}}); guess.split('').forEach((letter,i)=>{if(marks[i]!=='correct'){const at=remaining.indexOf(letter);if(at!==-1){marks[i]='present';remaining[at]=null;}}}); return marks; }
      function wordleConfetti(){const box=$('wordleGrid').getBoundingClientRect(), colors=['#ff6f91','#ffc75f','#82e0aa','#7fd8ff','#c39bff'];for(let i=0;i<28;i++){const bit=document.createElement('span');bit.className='confetti-piece';bit.style.background=colors[i%colors.length];bit.style.width='7px';bit.style.height='5px';bit.style.left=(box.left+box.width/2)+'px';bit.style.top=(box.top+box.height/2)+'px';const a=Math.random()*Math.PI*2,d=45+Math.random()*130;bit.style.setProperty('--cx',(Math.cos(a)*d)+'px');bit.style.setProperty('--cy',(Math.sin(a)*d+80)+'px');bit.style.setProperty('--crot',(Math.random()*720-360)+'deg');document.body.append(bit);setTimeout(()=>bit.remove(),1800);}}
      function drawWordle() { const grid=$('wordleGrid'); grid.innerHTML=''; const active=wordleGame&&wordleGame.round_active!==false, attempts=active&&wordleGame?(wordleGame.guesses||[]):[]; for(let row=0;row<6;row++) for(let col=0;col<5;col++){const tile=document.createElement('span');tile.className='wordle-tile'; const guess=attempts[row]||''; tile.textContent=guess[col]||''; if(guess) tile.classList.add(wordleMarks(wordleGame.answer,guess)[col]); grid.append(tile);} const j=wordleGame&&wordleGame.j_wins||0,m=wordleGame&&wordleGame.m_wins||0;$('wordleJScore').textContent=`J · ${j} win${j===1?'':'s'}`;$('wordleMScore').textContent=`M · ${m} win${m===1?'':'s'}`;if(!wordleGame||!active){$('wordleStatus').textContent=`${wordlePlayer} can set the next five-letter word.`;$('wordleNewGameBtn').classList.add('hidden');return;} const last=attempts[attempts.length-1], setter=wordleGame.setter||'J', guesser=setter==='J'?'M':'J', finished=last===wordleGame.answer||attempts.length>=6; $('wordleNewGameBtn').classList.toggle('hidden',!finished); $('wordleStatus').textContent=last===wordleGame.answer?`🎉 ${wordleGame.winner||guesser} won by solving it!` :attempts.length>=6?`No point this round — the word was “${wordleGame.answer.toUpperCase()}”.`:`${setter} sets the word · ${guesser} guesses · ${6-attempts.length} left.`; }
      async function loadWordle(){if(!db)return;const {data}=await db.from('wordle_games').select('*').eq('id',1).maybeSingle();wordleGame=data;drawWordle();}
      $('wordleSetBtn').addEventListener('click',async()=>{const answer=$('wordleAnswer').value.trim().toLowerCase();if(!/^[a-z]{5}$/.test(answer))return toast('Please use one five-letter word.');if(!db)return toast('Connect Supabase first.');const wins=wordleGame||{};const {error}=await db.from('wordle_games').upsert({id:1,answer,setter:wordlePlayer,winner:null,guesses:[],round_active:true,j_wins:wins.j_wins||0,m_wins:wins.m_wins||0,updated_at:new Date().toISOString()});if(error)return toast('Run the updated Wordle SQL first.');$('wordleAnswer').value='';setWordlePlayer(wordlePlayer==='J'?'M':'J');loadWordle();});
      $('wordleGuessBtn').addEventListener('click',async()=>{const guess=$('wordleGuess').value.trim().toLowerCase();if(!/^[a-z]{5}$/.test(guess))return toast('Enter a five-letter word.');if(!db||!wordleGame||wordleGame.round_active===false)return toast('Set a word first.');const guesses=wordleGame.guesses||[],guesser=wordleGame.setter==='J'?'M':'J';if(wordlePlayer!==guesser)return toast(`${guesser} is the guesser for this round — switch the toggle first.`);if(guesses.length>=6||guesses[guesses.length-1]===wordleGame.answer)return toast('Set a new word to play again.');const solved=guess===wordleGame.answer,finalGuess=guesses.length===5,patch={guesses:[...guesses,guess],updated_at:new Date().toISOString()};if(solved){patch.winner=guesser;patch.j_wins=(wordleGame.j_wins||0)+(guesser==='J'?1:0);patch.m_wins=(wordleGame.m_wins||0)+(guesser==='M'?1:0);}const {error}=await db.from('wordle_games').update(patch).eq('id',1);if(error)return toast('Could not save that guess.');$('wordleGuess').value='';if(solved||finalGuess)wordleConfetti();loadWordle();});
      $('wordleNewGameBtn').addEventListener('click',async()=>{if(!db||!wordleGame)return;const {error}=await db.from('wordle_games').update({guesses:[],winner:null,round_active:false,updated_at:new Date().toISOString()}).eq('id',1);if(error)return toast('Could not start the new round.');$('wordleAnswer').value='';$('wordleGuess').value='';loadWordle();setTimeout(()=>$('wordleAnswer').focus(),50);});

      let combo=[]; document.addEventListener('keydown',e=>{if(['INPUT','TEXTAREA'].includes(e.target.tagName))return;combo.push(e.key.toLowerCase());combo=combo.slice(-10);if(combo.join('')==='arrowuparrowuparrowdownarrowdownarrowleftarrowrightarrowleftarrowrightba'||combo.join('')==='iloveyou'){$('secretNote').classList.add('show');setTimeout(()=>$('secretNote').classList.remove('show'),3500);}});
      if(db){ loadWordle(); const presence=db.channel('together-game-presence',{config:{presence:{key:visitor}}}); presence.on('presence',{event:'sync'},()=>{bothOnline=Object.keys(presence.presenceState()).length>=2; $('reactionStatus').textContent=bothOnline?'Both here — start when you are ready.':'Both of you need to be here to start.';}); presence.subscribe(async status=>{if(status==='SUBSCRIBED') await presence.track({online_at:new Date().toISOString()});}); touchChannel=db.channel('together-live').on('postgres_changes',{event:'INSERT',schema:'public',table:'touch_events'},p=>{if(p.new.sender_id!==visitor)pulseTouch('a touch just arrived ♥');}).on('postgres_changes',{event:'*',schema:'public',table:'reaction_games'},p=>{ $('reactionTarget').dataset.target=new Date(p.new.target_at).getTime();runReaction(p.new);}).on('postgres_changes',{event:'*',schema:'public',table:'wordle_games'},loadWordle).subscribe();}
    })();
    