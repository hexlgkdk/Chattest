import { useState, useEffect, useRef, useCallback } from "react";

// ── Constants ────────────────────────────────────────────────────────
const EMOJIS = ["😀","😂","😍","🥺","😎","🤔","🔥","❤️","👍","🎉","✨","💀","😭","🤣","😊","🥰","😏","🙌","💯","🚀","👀","💬","🎶","🌈","⚡","🌙","🫶","💥","🤯","😤"];
const APP_NAME = "mathhelpchatroom";

// ── LocalStorage DB ──────────────────────────────────────────────────
const DB = {
  getUsers: () => JSON.parse(localStorage.getItem("mhc_users") || "{}"),
  saveUsers: u => localStorage.setItem("mhc_users", JSON.stringify(u)),
  getRooms: () => JSON.parse(localStorage.getItem("mhc_rooms") || "[]"),
  saveRooms: r => localStorage.setItem("mhc_rooms", JSON.stringify(r)),
  getMessages: id => JSON.parse(localStorage.getItem(`mhc_msg_${id}`) || "[]"),
  saveMessages: (id, m) => localStorage.setItem(`mhc_msg_${id}`, JSON.stringify(m)),
  getGameState: id => JSON.parse(localStorage.getItem(`mhc_game_${id}`) || "null"),
  saveGameState: (id, s) => localStorage.setItem(`mhc_game_${id}`, JSON.stringify(s)),
  getSession: () => localStorage.getItem("mhc_session"),
  setSession: u => localStorage.setItem("mhc_session", u),
  clearSession: () => localStorage.removeItem("mhc_session"),
};

const uid = () => Math.random().toString(36).slice(2, 9);
const ts = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// ══════════════════════════════════════════════════════════════════════
// CHESS ENGINE
// ══════════════════════════════════════════════════════════════════════
const INIT_BOARD = () => {
  const b = Array(8).fill(null).map(() => Array(8).fill(null));
  const order = ['R','N','B','Q','K','B','N','R'];
  for(let c=0;c<8;c++){
    b[0][c]={t:order[c],p:'b'};
    b[1][c]={t:'P',p:'b'};
    b[6][c]={t:'P',p:'w'};
    b[7][c]={t:order[c],p:'w'};
  }
  return b;
};

const pieceSymbol = (t,p) => {
  const map={R:{w:'♖',b:'♜'},N:{w:'♘',b:'♞'},B:{w:'♗',b:'♝'},Q:{w:'♕',b:'♛'},K:{w:'♔',b:'♚'},P:{w:'♙',b:'♟'}};
  return map[t]?.[p] || '';
};

function ChessGame({ gameState, onMove, myColor }) {
  const [selected, setSelected] = useState(null);
  const [board, setBoard] = useState(gameState.board);
  const [turn, setTurn] = useState(gameState.turn || 'w');
  const [status, setStatus] = useState('');

  useEffect(() => {
    setBoard(gameState.board);
    setTurn(gameState.turn || 'w');
    setStatus(gameState.status || '');
  }, [gameState]);

  const isMyTurn = myColor === turn;

  const getLegalMoves = (b, row, col) => {
    const piece = b[row][col];
    if (!piece) return [];
    const moves = [];
    const inBounds = (r,c) => r>=0&&r<8&&c>=0&&c<8;
    const isEmpty = (r,c) => inBounds(r,c)&&!b[r][c];
    const isEnemy = (r,c) => inBounds(r,c)&&b[r][c]&&b[r][c].p!==piece.p;
    const addIfValid = (r,c) => { if(isEmpty(r,c)||isEnemy(r,c)) moves.push([r,c]); };
    const slide = (dr,dc) => { let r=row+dr,c=col+dc; while(inBounds(r,c)){ if(b[r][c]){if(b[r][c].p!==piece.p)moves.push([r,c]);break;} moves.push([r,c]);r+=dr;c+=dc;} };

    switch(piece.t) {
      case 'P': {
        const dir = piece.p==='w'?-1:1;
        const start = piece.p==='w'?6:1;
        if(isEmpty(row+dir,col)) { moves.push([row+dir,col]); if(row===start&&isEmpty(row+2*dir,col)) moves.push([row+2*dir,col]); }
        if(isEnemy(row+dir,col-1)) moves.push([row+dir,col-1]);
        if(isEnemy(row+dir,col+1)) moves.push([row+dir,col+1]);
        break;
      }
      case 'N': [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]].forEach(([dr,dc])=>addIfValid(row+dr,col+dc)); break;
      case 'B': [[-1,-1],[-1,1],[1,-1],[1,1]].forEach(([dr,dc])=>slide(dr,dc)); break;
      case 'R': [[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr,dc])=>slide(dr,dc)); break;
      case 'Q': [[-1,-1],[-1,1],[1,-1],[1,1],[-1,0],[1,0],[0,-1],[0,1]].forEach(([dr,dc])=>slide(dr,dc)); break;
      case 'K': [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]].forEach(([dr,dc])=>addIfValid(row+dr,col+dc)); break;
    }
    return moves;
  };

  const handleClick = (row, col) => {
    if (!isMyTurn) return;
    const piece = board[row][col];
    if (selected) {
      const [sr, sc] = selected;
      const moves = getLegalMoves(board, sr, sc);
      if (moves.some(([r,c])=>r===row&&c===col)) {
        const nb = board.map(r=>[...r]);
        nb[row][col] = nb[sr][sc];
        // Pawn promotion
        if(nb[row][col].t==='P'&&(row===0||row===7)) nb[row][col]={...nb[row][col],t:'Q'};
        nb[sr][sc] = null;
        const nextTurn = turn==='w'?'b':'w';
        // Check if king captured (simplified win condition)
        let wK=false,bK=false;
        nb.forEach(r=>r.forEach(c=>{if(c?.t==='K'){if(c.p==='w')wK=true;else bK=true;}}));
        const newStatus = !wK?'b wins':!bK?'w wins':'';
        onMove({ board: nb, turn: nextTurn, status: newStatus });
        setSelected(null);
      } else if (piece && piece.p === myColor) {
        setSelected([row, col]);
      } else {
        setSelected(null);
      }
    } else if (piece && piece.p === myColor) {
      setSelected([row, col]);
    }
  };

  const legalMoves = selected ? getLegalMoves(board, selected[0], selected[1]) : [];
  const isLegal = (r,c) => legalMoves.some(([lr,lc])=>lr===r&&lc===c);

  return (
    <div style={gS.chessWrap}>
      <div style={gS.chessInfo}>
        <span style={gS.turnBadge}>{status || (isMyTurn ? "⚡ Your turn" : "⏳ Opponent's turn")}</span>
        <span style={gS.colorBadge}>You: {myColor==='w'?'♔ White':'♚ Black'}</span>
      </div>
      <div style={gS.board}>
        {board.map((row, ri) => row.map((cell, ci) => {
          const isLight = (ri+ci)%2===0;
          const isSel = selected&&selected[0]===ri&&selected[1]===ci;
          const isLeg = isLegal(ri,ci);
          return (
            <div key={`${ri}-${ci}`} onClick={() => handleClick(ri,ci)}
              style={{...gS.square, background: isSel?'#f6f669':isLeg?(isLight?'#cdd26a':'#aaa23a'):isLight?'#f0d9b5':'#b58863', cursor: isMyTurn?'pointer':'default'}}>
              {cell && <span style={{fontSize:ci===0&&ri===0?28:28,lineHeight:1,userSelect:'none',filter:cell.p==='w'?'drop-shadow(0 1px 2px rgba(0,0,0,.5))':'none'}}>{pieceSymbol(cell.t,cell.p)}</span>}
              {isLeg && !cell && <div style={gS.dot}/>}
            </div>
          );
        }))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// POOL (BILLIARDS) GAME
// ══════════════════════════════════════════════════════════════════════
function PoolGame({ gameState, onMove, myColor }) {
  const canvasRef = useRef(null);
  const stateRef = useRef(null);
  const animRef = useRef(null);
  const [shooting, setShooting] = useState(false);
  const [power, setPower] = useState(50);
  const [angle, setAngle] = useState(0);
  const [myTurn, setMyTurn] = useState(gameState.turn === myColor);
  const [message, setMessage] = useState('');

  const W = 600, H = 300;

  const initBalls = () => {
    const balls = [];
    // Cue ball
    balls.push({ id:0, x:150, y:150, vx:0, vy:0, color:'#fff', pocketed:false, player:null });
    // Rack
    const colors1 = ['#f4d03f','#2980b9','#c0392b','#8e44ad','#e67e22','#27ae60','#a04000'];
    const colors2 = ['#f39c12','#1abc9c','#e74c3c','#9b59b6','#d35400','#16a085','#7d3c98'];
    let id=1;
    const startX=400,startY=150,gap=22;
    for(let row=0;row<5;row++){
      for(let col=0;col<=row;col++){
        const color = id<=7?colors1[id-1]:id===8?'#111':colors2[id-8]||'#888';
        balls.push({id,x:startX+row*gap,y:startY-row*gap/2+col*gap,vx:0,vy:0,color,pocketed:false,player:id<=7?1:id===8?null:2,solid:id<=7});
        id++;
      }
    }
    return balls;
  };

  useEffect(() => {
    if (!gameState.balls) {
      stateRef.current = { balls: initBalls(), turn: myColor, p1Type: null, p2Type: null };
    } else {
      stateRef.current = { ...gameState };
    }
    setMyTurn(stateRef.current.turn === myColor);
    draw();
  }, [gameState]);

  const pockets = [{x:16,y:16},{x:W/2,y:10},{x:W-16,y:16},{x:16,y:H-16},{x:W/2,y:H-10},{x:W-16,y:H-16}];

  const draw = () => {
    const canvas = canvasRef.current;
    if(!canvas) return;
    const ctx = canvas.getContext('2d');
    const balls = stateRef.current?.balls || [];
    // Table
    ctx.fillStyle='#1a6b3a';ctx.fillRect(0,0,W,H);
    ctx.fillStyle='#155929';ctx.fillRect(10,10,W-20,H-20);
    // Rail
    ctx.strokeStyle='#5c3317';ctx.lineWidth=10;ctx.strokeRect(5,5,W-10,H-10);
    // Pockets
    pockets.forEach(p=>{ctx.beginPath();ctx.arc(p.x,p.y,14,0,Math.PI*2);ctx.fillStyle='#000';ctx.fill();});
    // Balls
    balls.forEach(b=>{
      if(b.pocketed)return;
      ctx.beginPath();ctx.arc(b.x,b.y,10,0,Math.PI*2);
      ctx.fillStyle=b.color;ctx.fill();
      ctx.strokeStyle='rgba(0,0,0,.3)';ctx.lineWidth=1;ctx.stroke();
      if(b.id===8){ctx.fillStyle='#fff';ctx.font='bold 9px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('8',b.x,b.y);}
      // Stripe indicator
      if(!b.solid&&b.id>8&&b.id!==0){ctx.beginPath();ctx.arc(b.x,b.y,5,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill();}
    });
    // Aim line
    if(myTurn && !shooting){
      const cue = balls[0];
      if(cue&&!cue.pocketed){
        const rad=angle*Math.PI/180;
        ctx.beginPath();ctx.moveTo(cue.x,cue.y);
        ctx.lineTo(cue.x-Math.cos(rad)*100,cue.y-Math.sin(rad)*100);
        ctx.strokeStyle='rgba(255,255,255,.4)';ctx.lineWidth=1;ctx.setLineDash([4,4]);ctx.stroke();ctx.setLineDash([]);
      }
    }
  };

  useEffect(() => { draw(); }, [angle, myTurn]);

  const shoot = () => {
    if(!myTurn||shooting) return;
    setShooting(true);
    const balls = stateRef.current.balls;
    const cue = balls[0];
    if(!cue||cue.pocketed){setShooting(false);return;}
    const rad=angle*Math.PI/180;
    const spd=(power/100)*18;
    cue.vx=-Math.cos(rad)*spd;
    cue.vy=-Math.sin(rad)*spd;
    const simulate = () => {
      let moving = false;
      balls.forEach(b=>{
        if(b.pocketed)return;
        b.x+=b.vx;b.y+=b.vy;
        b.vx*=0.985;b.vy*=0.985;
        if(Math.abs(b.vx)<0.05)b.vx=0;
        if(Math.abs(b.vy)<0.05)b.vy=0;
        if(b.vx!==0||b.vy!==0)moving=true;
        // Walls
        if(b.x<20){b.x=20;b.vx*=-0.8;}
        if(b.x>W-20){b.x=W-20;b.vx*=-0.8;}
        if(b.y<20){b.y=20;b.vy*=-0.8;}
        if(b.y>H-20){b.y=H-20;b.vy*=-0.8;}
        // Pockets
        pockets.forEach(p=>{if(Math.hypot(b.x-p.x,b.y-p.y)<16){b.pocketed=true;b.vx=0;b.vy=0;}});
        // Ball collisions
        balls.forEach(b2=>{
          if(b2===b||b.pocketed||b2.pocketed)return;
          const dx=b2.x-b.x,dy=b2.y-b.y,dist=Math.hypot(dx,dy);
          if(dist<20&&dist>0){
            const nx=dx/dist,ny=dy/dist;
            const overlap=(20-dist)/2;b.x-=nx*overlap;b.y-=ny*overlap;b2.x+=nx*overlap;b2.y+=ny*overlap;
            const rv=(b.vx-b2.vx)*nx+(b.vy-b2.vy)*ny;
            if(rv>0){b.vx-=rv*nx;b.vy-=rv*ny;b2.vx+=rv*nx;b2.vy+=rv*ny;}
          }
        });
      });
      draw();
      if(moving){animRef.current=requestAnimationFrame(simulate);}
      else{
        setShooting(false);
        setMyTurn(false);
        const nextTurn=myColor==='w'?'b':'w';
        onMove({...stateRef.current,balls:balls.map(b=>({...b})),turn:nextTurn});
      }
    };
    animRef.current=requestAnimationFrame(simulate);
  };

  return (
    <div style={gS.poolWrap}>
      <div style={gS.chessInfo}>
        <span style={gS.turnBadge}>{myTurn?"⚡ Your shot":"⏳ Opponent shooting"}</span>
        {message&&<span style={{color:'#f4d03f',fontSize:13}}>{message}</span>}
      </div>
      <canvas ref={canvasRef} width={W} height={H} style={{borderRadius:8,border:'8px solid #5c3317',maxWidth:'100%'}}/>
      {myTurn&&!shooting&&(
        <div style={gS.poolControls}>
          <label style={gS.poolLabel}>Angle: {angle}°
            <input type="range" min={0} max={360} value={angle} onChange={e=>setAngle(+e.target.value)} style={gS.slider}/>
          </label>
          <label style={gS.poolLabel}>Power: {power}%
            <input type="range" min={5} max={100} value={power} onChange={e=>setPower(+e.target.value)} style={gS.slider}/>
          </label>
          <button style={gS.shootBtn} onClick={shoot}>🎱 SHOOT</button>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// UNO GAME
// ══════════════════════════════════════════════════════════════════════
const UNO_COLORS = ['red','blue','green','yellow'];
const UNO_VALUES = ['0','1','2','3','4','5','6','7','8','9','Skip','Rev','+2'];
const WILD_VALUES = ['Wild','Wild+4'];

const makeUnoDeck = () => {
  const deck = [];
  UNO_COLORS.forEach(c=>{
    UNO_VALUES.forEach(v=>{
      deck.push({color:c,value:v,id:uid()});
      if(v!=='0') deck.push({color:c,value:v,id:uid()});
    });
  });
  WILD_VALUES.forEach(v=>{ for(let i=0;i<4;i++) deck.push({color:'black',value:v,id:uid()}); });
  return deck.sort(()=>Math.random()-.5);
};

const unoCardColor = c => ({red:'#e74c3c',blue:'#2980b9',green:'#27ae60',yellow:'#f1c40f',black:'#2c3e50'}[c]||'#888');

function UnoCard({card, onClick, small, selectable}) {
  if(!card) return null;
  const bg = unoCardColor(card.color);
  return (
    <div onClick={onClick} style={{...gS.unoCard, ...(small?gS.unoCardSmall:{}), background:bg, cursor:selectable?'pointer':'default', transform: selectable?'translateY(-4px)':'none', boxShadow:selectable?'0 4px 16px rgba(0,0,0,.5)':'0 2px 4px rgba(0,0,0,.3)'}}>
      <span style={gS.unoValue}>{card.value}</span>
    </div>
  );
}

function UnoGame({ gameState, onMove, myColor }) {
  const [selected, setSelected] = useState(null);
  const [wildColor, setWildColor] = useState(null);
  const [showWild, setShowWild] = useState(false);
  const isMyTurn = gameState.turn === myColor;
  const myHand = myColor==='w' ? gameState.hand1 : gameState.hand2;
  const oppHandCount = myColor==='w' ? (gameState.hand2||[]).length : (gameState.hand1||[]).length;
  const top = gameState.discard?.[gameState.discard.length-1];

  const canPlay = (card) => {
    if(!top) return true;
    if(card.color==='black') return true;
    if(gameState.wildColor && card.color===gameState.wildColor) return true;
    return card.color===top.color || card.value===top.value;
  };

  const playCard = (card) => {
    if(!isMyTurn) return;
    if(!canPlay(card)) return;
    if(card.color==='black'){ setSelected(card); setShowWild(true); return; }
    doPlay(card, null);
  };

  const doPlay = (card, wc) => {
    const myHandKey = myColor==='w'?'hand1':'hand2';
    const oppHandKey = myColor==='w'?'hand2':'hand1';
    let newHand = [...myHand].filter(c=>c.id!==card.id);
    let newDeck = [...(gameState.deck||[])];
    let newDiscard = [...(gameState.discard||[]), card];
    let oppHand = [...(gameState[oppHandKey]||[])];
    let nextTurn = myColor==='w'?'b':'w';
    let effect = '';
    // Effects
    if(card.value==='Skip'||card.value==='Rev'){nextTurn=myColor;effect='skip';}
    if(card.value==='+2'){for(let i=0;i<2;i++){if(newDeck.length===0)newDeck=newDiscard.splice(0,newDiscard.length-1).sort(()=>Math.random()-.5);oppHand.push(newDeck.pop());}nextTurn=myColor;}
    if(card.value==='Wild+4'){for(let i=0;i<4;i++){if(newDeck.length===0)newDeck=newDiscard.splice(0,newDiscard.length-1).sort(()=>Math.random()-.5);oppHand.push(newDeck.pop());}nextTurn=myColor;}
    const winner = newHand.length===0 ? myColor : null;
    onMove({...gameState,[myHandKey]:newHand,[oppHandKey]:oppHand,deck:newDeck,discard:newDiscard,turn:nextTurn,wildColor:wc||null,winner,effect});
    setSelected(null);setShowWild(false);
  };

  const drawCard = () => {
    if(!isMyTurn) return;
    let deck=[...(gameState.deck||[])];
    let discard=[...(gameState.discard||[])];
    if(deck.length===0){deck=discard.splice(0,discard.length-1).sort(()=>Math.random()-.5);}
    const card=deck.pop();
    const myHandKey=myColor==='w'?'hand1':'hand2';
    onMove({...gameState,[myHandKey]:[...myHand,card],deck,discard,turn:myColor==='w'?'b':'w'});
  };

  if(gameState.winner){
    return <div style={gS.winScreen}><span style={{fontSize:48}}>🎉</span><p style={{fontSize:24,fontWeight:800}}>{gameState.winner===myColor?'You Win!':'Opponent Wins!'}</p></div>;
  }

  return (
    <div style={gS.unoWrap}>
      <div style={gS.chessInfo}>
        <span style={gS.turnBadge}>{isMyTurn?"⚡ Your turn":"⏳ Opponent's turn"}</span>
        <span style={{color:'#aaa',fontSize:13}}>Opp: {oppHandCount} cards</span>
      </div>
      {/* Opponent hand (face down) */}
      <div style={gS.unoOppHand}>
        {Array(Math.min(oppHandCount,10)).fill(0).map((_,i)=>(
          <div key={i} style={{...gS.unoCard,...gS.unoCardSmall,background:'#2c3e50',border:'2px solid #34495e',transform:`rotate(${(i-5)*3}deg)`}}><span style={{color:'#fff',fontWeight:800,fontSize:10}}>UNO</span></div>
        ))}
      </div>
      {/* Play area */}
      <div style={gS.unoPlayArea}>
        <div style={{textAlign:'center'}}>
          <p style={{color:'#aaa',fontSize:11,marginBottom:4}}>TOP CARD</p>
          <UnoCard card={top} small={false}/>
          {gameState.wildColor&&<p style={{color:unoCardColor(gameState.wildColor),fontSize:12,marginTop:4}}>Color: {gameState.wildColor}</p>}
        </div>
        <button style={gS.drawBtn} onClick={drawCard} disabled={!isMyTurn}>
          📤 Draw
        </button>
      </div>
      {/* Wild color picker */}
      {showWild&&(
        <div style={gS.wildPicker}>
          <p style={{color:'#fff',marginBottom:8,fontWeight:700}}>Choose color:</p>
          <div style={{display:'flex',gap:8}}>
            {UNO_COLORS.map(c=>(
              <button key={c} onClick={()=>doPlay(selected,c)} style={{...gS.colorPick,background:unoCardColor(c)}}>{c}</button>
            ))}
          </div>
        </div>
      )}
      {/* My hand */}
      <div style={gS.unoHand}>
        {myHand.map(card=>(
          <UnoCard key={card.id} card={card} small={true} selectable={isMyTurn&&canPlay(card)} onClick={()=>isMyTurn&&playCard(card)}/>
        ))}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// POKER GAME (Texas Hold'em, 2-player)
// ══════════════════════════════════════════════════════════════════════
const SUITS = ['♠','♥','♦','♣'];
const RANKS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const suitColor = s => (s==='♥'||s==='♦')?'#e74c3c':'#2c3e50';

const makePokerDeck = () => {
  const deck=[];
  SUITS.forEach(s=>RANKS.forEach(r=>deck.push({suit:s,rank:r,id:uid()})));
  return deck.sort(()=>Math.random()-.5);
};

const rankVal = r => RANKS.indexOf(r);
const handRank = (cards) => {
  if(cards.length<5) return {rank:0,name:'High Card'};
  const sorted=[...cards].sort((a,b)=>rankVal(b.rank)-rankVal(a.rank));
  const ranks=sorted.map(c=>c.rank);const suits=sorted.map(c=>c.suit);
  const vals=ranks.map(rankVal);
  const counts={};ranks.forEach(r=>counts[r]=(counts[r]||0)+1);
  const countVals=Object.values(counts).sort((a,b)=>b-a);
  const isFlush=suits.every(s=>s===suits[0]);
  const isStraight=vals.every((v,i)=>i===0||vals[i-1]-v===1)||JSON.stringify(vals)===JSON.stringify([12,3,2,1,0]);
  if(isFlush&&isStraight&&vals[0]===12) return {rank:9,name:'Royal Flush'};
  if(isFlush&&isStraight) return {rank:8,name:'Straight Flush'};
  if(countVals[0]===4) return {rank:7,name:'Four of a Kind'};
  if(countVals[0]===3&&countVals[1]===2) return {rank:6,name:'Full House'};
  if(isFlush) return {rank:5,name:'Flush'};
  if(isStraight) return {rank:4,name:'Straight'};
  if(countVals[0]===3) return {rank:3,name:'Three of a Kind'};
  if(countVals[0]===2&&countVals[1]===2) return {rank:2,name:'Two Pair'};
  if(countVals[0]===2) return {rank:1,name:'One Pair'};
  return {rank:0,name:'High Card'};
};

function PokerCard({card,hidden}) {
  if(hidden) return <div style={{...gS.pCard,background:'#1a237e',border:'2px solid #3949ab'}}><span style={{color:'#fff',fontSize:18}}>🂠</span></div>;
  return (
    <div style={gS.pCard}>
      <span style={{color:suitColor(card.suit),fontWeight:800,fontSize:13,lineHeight:1}}>{card.rank}</span>
      <span style={{color:suitColor(card.suit),fontSize:16}}>{card.suit}</span>
    </div>
  );
}

function PokerGame({ gameState, onMove, myColor }) {
  const isMyTurn = gameState.turn === myColor;
  const myHand = myColor==='w'?gameState.hand1:gameState.hand2;
  const community = gameState.community||[];
  const pot = gameState.pot||0;
  const myBet = myColor==='w'?gameState.bet1:gameState.bet2;
  const oppBet = myColor==='w'?gameState.bet2:gameState.bet1;
  const myChips = myColor==='w'?gameState.chips1:gameState.chips2;
  const [raiseAmt, setRaiseAmt] = useState(20);
  const phase = gameState.phase||'preflop';

  const allMyCards = [...(myHand||[]),...community].filter(Boolean);
  const myHandRank = allMyCards.length>=5 ? handRank(allMyCards.slice(0,5)) : null;

  const action = (type, amount=0) => {
    let gs = {...gameState};
    const myBetKey=myColor==='w'?'bet1':'bet2';
    const myChipsKey=myColor==='w'?'chips1':'chips2';
    const oppBetKey=myColor==='w'?'bet2':'bet1';
    const nextTurn=myColor==='w'?'b':'w';

    if(type==='fold'){
      onMove({...gs,winner:nextTurn,phase:'showdown',message:`${myColor==='w'?'White':'Black'} folded`});
      return;
    }
    if(type==='call'){
      const diff=Math.max(0,(gs[oppBetKey]||0)-(gs[myBetKey]||0));
      const actual=Math.min(diff,gs[myChipsKey]||0);
      gs[myBetKey]=(gs[myBetKey]||0)+actual;gs[myChipsKey]-=actual;gs.pot=(gs.pot||0)+actual;
    }
    if(type==='raise'){
      gs[myBetKey]=(gs[myBetKey]||0)+amount;gs[myChipsKey]-=amount;gs.pot=(gs.pot||0)+amount;
    }
    if(type==='check'){}

    // Advance phase if bets match
    const newOppBet=gs[oppBetKey]||0;const newMyBet=gs[myBetKey]||0;
    if(newMyBet>=newOppBet||type==='check'){
      if(phase==='preflop'){gs.phase='flop';gs.community=gs.deck.splice(0,3);gs.bet1=0;gs.bet2=0;gs.turn=gs.dealer==='w'?'b':'w';}
      else if(phase==='flop'){gs.phase='turn';gs.community=[...gs.community,gs.deck.splice(0,1)[0]];gs.bet1=0;gs.bet2=0;gs.turn=gs.dealer==='w'?'b':'w';}
      else if(phase==='turn'){gs.phase='river';gs.community=[...gs.community,gs.deck.splice(0,1)[0]];gs.bet1=0;gs.bet2=0;gs.turn=gs.dealer==='w'?'b':'w';}
      else if(phase==='river'){
        // Showdown
        const h1=[...gs.hand1,...gs.community].slice(0,5);
        const h2=[...gs.hand2,...gs.community].slice(0,5);
        const r1=handRank(h1),r2=handRank(h2);
        const winner=r1.rank>r2.rank?'w':r2.rank>r1.rank?'b':'tie';
        if(winner==='tie'){gs.chips1+=gs.pot/2;gs.chips2+=gs.pot/2;}
        else if(winner==='w'){gs.chips1+=gs.pot;}
        else{gs.chips2+=gs.pot;}
        gs.winner=winner;gs.phase='showdown';
        gs.message=`${winner==='tie'?'Tie!':winner==='w'?'White wins':'Black wins'} — ${winner==='w'?r1.name:r2.name}`;
      }
    } else { gs.turn=nextTurn; }
    onMove(gs);
  };

  const newGame = () => {
    const deck=makePokerDeck();
    onMove({deck,hand1:deck.splice(0,2),hand2:deck.splice(0,2),community:[],pot:30,bet1:10,bet2:20,chips1:(gameState.chips1||500)-10,chips2:(gameState.chips2||500)-20,turn:'w',dealer:'b',phase:'preflop',winner:null,message:''});
  };

  if(gameState.winner){
    return (
      <div style={gS.winScreen}>
        <span style={{fontSize:40}}>🃏</span>
        <p style={{fontSize:20,fontWeight:800,margin:'8px 0'}}>{gameState.message}</p>
        <p style={{color:'#aaa',fontSize:13}}>Your chips: {myChips}</p>
        <button style={gS.shootBtn} onClick={newGame}>New Hand</button>
      </div>
    );
  }

  return (
    <div style={gS.pokerWrap}>
      <div style={gS.chessInfo}>
        <span style={gS.turnBadge}>{isMyTurn?"⚡ Your turn":"⏳ Opponent"}</span>
        <span style={{color:'#f1c40f',fontSize:13}}>💰 Pot: {pot} | My chips: {myChips}</span>
      </div>
      {/* Opponent */}
      <div style={gS.pokerRow}>
        <span style={{color:'#888',fontSize:12,marginRight:8}}>Opp ({myColor==='w'?gameState.chips2:gameState.chips1} chips):</span>
        {(myColor==='w'?gameState.hand2:gameState.hand1)?.map((c,i)=><PokerCard key={i} card={c} hidden={phase!=='showdown'}/>)}
      </div>
      {/* Community */}
      <div style={gS.communityRow}>
        <p style={{color:'#888',fontSize:11,marginBottom:4}}>COMMUNITY — {phase.toUpperCase()}</p>
        <div style={{display:'flex',gap:6}}>
          {[0,1,2,3,4].map(i=>community[i]?<PokerCard key={i} card={community[i]}/>:<div key={i} style={{...gS.pCard,background:'rgba(255,255,255,.05)',border:'1px dashed #333'}}/>)}
        </div>
      </div>
      {/* My hand */}
      <div style={gS.pokerRow}>
        <span style={{color:'#aaa',fontSize:12,marginRight:8}}>You ({myChips}):</span>
        {myHand?.map((c,i)=><PokerCard key={i} card={c}/>)}
        {myHandRank&&<span style={{color:'#f1c40f',fontSize:11,marginLeft:8}}>{myHandRank.name}</span>}
      </div>
      {/* Actions */}
      {isMyTurn&&(
        <div style={gS.pokerActions}>
          <button style={gS.pokerBtn} onClick={()=>action('fold')}>Fold</button>
          <button style={gS.pokerBtn} onClick={()=>action('call')}>Call {Math.max(0,oppBet-myBet)}</button>
          <button style={gS.pokerBtn} onClick={()=>action('check')}>Check</button>
          <div style={{display:'flex',alignItems:'center',gap:6}}>
            <input type="number" min={10} max={myChips} value={raiseAmt} onChange={e=>setRaiseAmt(+e.target.value)} style={{...gS.inp,width:60,padding:'6px',marginBottom:0}}/>
            <button style={gS.pokerBtn} onClick={()=>action('raise',raiseAmt)}>Raise</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// GAME STYLES
// ══════════════════════════════════════════════════════════════════════
const gS = {
  // Chess
  chessWrap:{display:'flex',flexDirection:'column',alignItems:'center',gap:12,padding:16},
  chessInfo:{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap',justifyContent:'center'},
  turnBadge:{background:'#ff6b35',padding:'4px 12px',borderRadius:20,fontSize:12,fontWeight:700},
  colorBadge:{background:'#1e1e2a',padding:'4px 12px',borderRadius:20,fontSize:12},
  board:{display:'grid',gridTemplateColumns:'repeat(8,1fr)',width:320,height:320,border:'4px solid #8B6914',borderRadius:4},
  square:{display:'flex',alignItems:'center',justifyContent:'center',fontSize:28,position:'relative'},
  dot:{width:12,height:12,borderRadius:'50%',background:'rgba(0,0,0,.2)',position:'absolute'},
  // Pool
  poolWrap:{display:'flex',flexDirection:'column',alignItems:'center',gap:12,padding:16},
  poolControls:{display:'flex',gap:16,alignItems:'center',flexWrap:'wrap',justifyContent:'center',background:'#141418',padding:12,borderRadius:10},
  poolLabel:{color:'#ccc',fontSize:13,display:'flex',flexDirection:'column',gap:4},
  slider:{width:120,accentColor:'#ff6b35'},
  shootBtn:{background:'#ff6b35',border:'none',borderRadius:8,color:'#fff',fontWeight:800,padding:'10px 20px',cursor:'pointer',fontSize:14},
  // UNO
  unoWrap:{display:'flex',flexDirection:'column',alignItems:'center',gap:12,padding:16,minHeight:400},
  unoCard:{width:52,height:76,borderRadius:8,display:'flex',alignItems:'center',justifyContent:'center',border:'2px solid rgba(255,255,255,.3)',flexShrink:0,transition:'transform .15s'},
  unoCardSmall:{width:40,height:56,fontSize:12},
  unoValue:{color:'#fff',fontWeight:900,fontSize:14,textShadow:'0 1px 3px rgba(0,0,0,.5)',textAlign:'center'},
  unoOppHand:{display:'flex',gap:-8,justifyContent:'center',minHeight:60,paddingBottom:8},
  unoPlayArea:{display:'flex',gap:24,alignItems:'center',justifyContent:'center',padding:'12px 0'},
  unoHand:{display:'flex',gap:4,flexWrap:'wrap',justifyContent:'center',maxWidth:480},
  drawBtn:{background:'#141418',border:'2px solid #ff6b35',color:'#ff6b35',borderRadius:8,padding:'10px 20px',cursor:'pointer',fontWeight:700,fontSize:13},
  wildPicker:{background:'#141418',border:'1px solid #2a2a35',borderRadius:12,padding:16,textAlign:'center'},
  colorPick:{width:60,height:36,border:'none',borderRadius:8,cursor:'pointer',fontWeight:700,fontSize:12,color:'#fff',textTransform:'capitalize'},
  winScreen:{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:12,padding:40,textAlign:'center'},
  // Poker
  pokerWrap:{display:'flex',flexDirection:'column',gap:12,padding:16},
  pokerRow:{display:'flex',alignItems:'center',gap:6,padding:'8px 0'},
  communityRow:{padding:'8px 0',borderTop:'1px solid #1e1e26',borderBottom:'1px solid #1e1e26'},
  pCard:{width:44,height:60,background:'#fff',borderRadius:6,display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',gap:2,boxShadow:'0 2px 8px rgba(0,0,0,.3)',flexShrink:0},
  pokerActions:{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',paddingTop:8},
  pokerBtn:{background:'#1e1e2a',border:'1px solid #ff6b35',color:'#ff6b35',borderRadius:8,padding:'8px 14px',cursor:'pointer',fontWeight:700,fontSize:13},
  inp:{background:'#0d0d0f',border:'1px solid #2a2a35',borderRadius:8,color:'#fff',padding:'10px 14px',fontSize:14,fontFamily:'inherit',outline:'none'},
};

// ══════════════════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════════════════
export default function App() {
  const [page, setPage] = useState("auth");
  const [currentUser, setCurrentUser] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);

  useEffect(() => {
    const saved = DB.getSession();
    if (saved) { setCurrentUser(saved); setPage("lobby"); }
    setRooms(DB.getRooms());
  }, []);

  const login = (username) => { DB.setSession(username); setCurrentUser(username); setRooms(DB.getRooms()); setPage("lobby"); };
  const logout = () => { DB.clearSession(); setCurrentUser(null); setActiveRoom(null); setPage("auth"); };

  const createRoom = (name, type, password, category) => {
    const room = { id: uid(), name, type, password: password||"", creator: currentUser, created: Date.now(), category };
    const updated = [...DB.getRooms(), room];
    DB.saveRooms(updated); setRooms(updated);
  };

  const joinRoom = (room, password) => {
    if (room.type === "private" && room.password !== password) return false;
    setActiveRoom(room); setPage("room"); return true;
  };

  const leaveRoom = () => { setActiveRoom(null); setPage("lobby"); setRooms(DB.getRooms()); };

  return (
    <div style={S.shell}>
      <style>{css}</style>
      {page === "auth" && <AuthPage onLogin={login} />}
      {page === "lobby" && <LobbyPage user={currentUser} rooms={rooms} onCreate={createRoom} onJoin={joinRoom} onLogout={logout} />}
      {page === "room" && <RoomPage user={currentUser} room={activeRoom} onLeave={leaveRoom} />}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// AUTH
// ══════════════════════════════════════════════════════════════════════
function AuthPage({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const submit = () => {
    setError("");
    if (!username.trim() || !password.trim()) return setError("All fields required");
    const users = DB.getUsers();
    if (mode === "signup") {
      if (users[username]) return setError("Username taken");
      users[username] = { password, uploads: [] };
      DB.saveUsers(users); onLogin(username);
    } else {
      if (!users[username] || users[username].password !== password) return setError("Invalid credentials");
      onLogin(username);
    }
  };

  return (
    <div style={S.authWrap}>
      <div style={S.authCard} className="fade-in">
        <div style={S.logoRow}>
          <span style={S.logoGlyph}>∑</span>
          <div><div style={S.logoMain}>{APP_NAME}</div><div style={S.logoSub}>where math meets play</div></div>
        </div>
        <div style={S.tabs}>
          {["login","signup"].map(m=>(
            <button key={m} onClick={()=>{setMode(m);setError("");}} style={{...S.tab,...(mode===m?S.tabActive:{})}}>{m==="login"?"Sign In":"Sign Up"}</button>
          ))}
        </div>
        <input style={S.inp} placeholder="Username" value={username} onChange={e=>setUsername(e.target.value)} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        <input style={S.inp} placeholder="Password" type="password" value={password} onChange={e=>setPassword(e.target.value)} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        {error && <p style={S.err}>{error}</p>}
        <button style={S.btn} className="btn-glow" onClick={submit}>{mode==="login"?"ENTER →":"CREATE ACCOUNT →"}</button>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// LOBBY
// ══════════════════════════════════════════════════════════════════════
const ROOM_CATEGORIES = [
  { id:'chat', label:'💬 Chat', desc:'General chatroom' },
  { id:'chess', label:'♟ Chess', desc:'Play chess vs someone' },
  { id:'pool', label:'🎱 Pool', desc:'8-ball billiards' },
  { id:'uno', label:'🃏 UNO', desc:'Classic card game' },
  { id:'poker', label:'🂱 Poker', desc:"Texas Hold'em" },
];

function LobbyPage({ user, rooms, onCreate, onJoin, onLogout }) {
  const [showCreate, setShowCreate] = useState(false);
  const [joinModal, setJoinModal] = useState(null);
  const [joinPw, setJoinPw] = useState("");
  const [joinErr, setJoinErr] = useState("");
  const [rName, setRName] = useState("");
  const [rType, setRType] = useState("open");
  const [rPw, setRPw] = useState("");
  const [rCat, setRCat] = useState("chat");
  const [cErr, setCErr] = useState("");
  const [filter, setFilter] = useState("all");

  const handleCreate = () => {
    if (!rName.trim()) return setCErr("Room name required");
    if (rType === "private" && !rPw.trim()) return setCErr("Password required");
    onCreate(rName.trim(), rType, rPw.trim(), rCat);
    setRName(""); setRType("open"); setRPw(""); setCErr(""); setShowCreate(false);
  };

  const handleJoin = (room) => {
    if (room.type === "open") { onJoin(room, ""); return; }
    setJoinModal(room); setJoinPw(""); setJoinErr("");
  };

  const filtered = filter === "all" ? rooms : rooms.filter(r => r.category === filter);

  const catIcon = (id) => ROOM_CATEGORIES.find(c=>c.id===id)?.label.split(' ')[0] || '💬';

  return (
    <div style={S.lobbyWrap}>
      <header style={S.header}>
        <div style={S.logoRow}>
          <span style={S.logoGlyph}>∑</span>
          <span style={S.logoMain}>{APP_NAME}</span>
        </div>
        <div style={S.headerRight}>
          <span style={S.userBadge}>@{user}</span>
          <button style={S.ghostBtn} onClick={onLogout}>Logout</button>
        </div>
      </header>

      <main style={S.lobbyMain}>
        {/* Filter tabs */}
        <div style={S.filterRow}>
          <button style={{...S.filterBtn,...(filter==='all'?S.filterActive:{})}} onClick={()=>setFilter('all')}>All</button>
          {ROOM_CATEGORIES.map(c=>(
            <button key={c.id} style={{...S.filterBtn,...(filter===c.id?S.filterActive:{})}} onClick={()=>setFilter(c.id)}>{c.label}</button>
          ))}
        </div>

        <div style={S.lobbyTop}>
          <h2 style={S.sectionTitle}>ROOMS <span style={S.countBadge}>{filtered.length}</span></h2>
          <button style={S.btn} className="btn-glow" onClick={()=>setShowCreate(v=>!v)}>
            {showCreate ? "✕ Cancel" : "+ New Room"}
          </button>
        </div>

        {showCreate && (
          <div style={S.createPanel} className="slide-down">
            <h3 style={S.panelTitle}>Create a Room</h3>
            <input style={S.inp} placeholder="Room name…" value={rName} onChange={e=>setRName(e.target.value)}/>
            {/* Category */}
            <div style={S.catGrid}>
              {ROOM_CATEGORIES.map(c=>(
                <button key={c.id} onClick={()=>setRCat(c.id)} style={{...S.catBtn,...(rCat===c.id?S.catBtnActive:{})}}>
                  <span style={{fontSize:20}}>{c.label.split(' ')[0]}</span>
                  <span style={{fontSize:11}}>{c.label.split(' ')[1]}</span>
                </button>
              ))}
            </div>
            <div style={S.radioRow}>
              {["open","private"].map(t=>(
                <label key={t} style={S.radioLabel}>
                  <input type="radio" name="rtype" checked={rType===t} onChange={()=>setRType(t)} style={{accentColor:"#00c9a7"}}/>
                  <span style={S.radioText}>{t==="open"?"🌐 Open":"🔒 Private"}</span>
                </label>
              ))}
            </div>
            {rType==="private"&&<input style={S.inp} placeholder="Set password…" value={rPw} onChange={e=>setRPw(e.target.value)}/>}
            {cErr&&<p style={S.err}>{cErr}</p>}
            <button style={S.btn} className="btn-glow" onClick={handleCreate}>CREATE ROOM</button>
          </div>
        )}

        <div style={S.roomGrid}>
          {filtered.length===0&&(
            <div style={S.emptyState}><span style={{fontSize:48}}>🏕️</span><p>No rooms yet. Create the first one!</p></div>
          )}
          {filtered.map(room=>(
            <div key={room.id} style={S.roomCard} className="room-card">
              <div style={S.roomCardTop}>
                <span style={S.roomCatIcon}>{catIcon(room.category||'chat')}</span>
                <span style={{...S.roomBadge,...(room.type==='private'?{color:'#ff6b35',borderColor:'#ff6b35'}:{})}}>{room.type==='private'?'🔒 Private':'🌐 Open'}</span>
              </div>
              <h3 style={S.roomName}>{room.name}</h3>
              <p style={S.roomMeta}>by @{room.creator} · {ROOM_CATEGORIES.find(c=>c.id===room.category)?.label||'Chat'}</p>
              <button style={S.joinBtn} onClick={()=>handleJoin(room)}>JOIN →</button>
            </div>
          ))}
        </div>
      </main>

      {joinModal&&(
        <div style={S.modalOverlay} onClick={()=>setJoinModal(null)}>
          <div style={S.modal} onClick={e=>e.stopPropagation()} className="fade-in">
            <h3 style={S.panelTitle}>🔒 Private Room</h3>
            <p style={{color:'#aaa',marginBottom:16}}>Enter password for <strong style={{color:'#fff'}}>{joinModal.name}</strong></p>
            <input style={S.inp} type="password" placeholder="Password…" value={joinPw} onChange={e=>setJoinPw(e.target.value)} onKeyDown={e=>e.key==="Enter"&&(()=>{const ok=onJoin(joinModal,joinPw);if(!ok)setJoinErr("Wrong password");else setJoinModal(null);})()}/>
            {joinErr&&<p style={S.err}>{joinErr}</p>}
            <button style={S.btn} className="btn-glow" onClick={()=>{const ok=onJoin(joinModal,joinPw);if(!ok)setJoinErr("Wrong password");else setJoinModal(null);}}>ENTER</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// ROOM PAGE (Chat + Games)
// ══════════════════════════════════════════════════════════════════════
function RoomPage({ user, room, onLeave }) {
  const [messages, setMessages] = useState(() => DB.getMessages(room.id));
  const [text, setText] = useState("");
  const [showEmoji, setShowEmoji] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [uploadTab, setUploadTab] = useState("upload");
  const [gameState, setGameState] = useState(() => DB.getGameState(room.id));
  const [challenge, setChallenge] = useState(null); // pending game challenge
  const [view, setView] = useState("chat"); // chat | game
  const [myGameColor, setMyGameColor] = useState(null);
  const bottomRef = useRef(null);
  const fileRef = useRef(null);
  const isGameRoom = room.category && room.category !== 'chat';

  const getUserUploads = useCallback(() => {
    const users = DB.getUsers();
    return users[user]?.uploads || [];
  }, [user]);
  const [myUploads, setMyUploads] = useState(getUserUploads);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages]);

  // Polling
  useEffect(() => {
    const iv = setInterval(() => {
      const msgs = DB.getMessages(room.id);
      setMessages(msgs);
      // Check for game challenges / game state updates
      const gs = DB.getGameState(room.id);
      setGameState(gs);
      if(gs?.challenge && gs.challenge.to === user && !gs.challenge.accepted) {
        setChallenge(gs.challenge);
      }
      if(gs?.active && !gs.challenge) {
        // Determine my color from stored assignment
        if(gs.players) {
          if(gs.players.w === user) setMyGameColor('w');
          else if(gs.players.b === user) setMyGameColor('b');
        }
      }
    }, 1200);
    return () => clearInterval(iv);
  }, [room.id, user]);

  const sendMsg = (content, type="text") => {
    if(!content) return;
    const msg = { id: uid(), user, content, type, time: ts() };
    const updated = [...DB.getMessages(room.id), msg];
    DB.saveMessages(room.id, updated);
    setMessages(updated);
    setText(""); setShowEmoji(false);
  };

  const handleFile = (e) => {
    const file = e.target.files[0]; if(!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target.result;
      const users = DB.getUsers();
      const uploads = users[user]?.uploads || [];
      const entry = { id: uid(), name: file.name, data: dataUrl, type: file.type };
      uploads.push(entry);
      users[user].uploads = uploads;
      DB.saveUsers(users);
      setMyUploads([...uploads]);
      sendMsg(dataUrl, "image");
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const sendFromLibrary = (upload) => { sendMsg(upload.data, "image"); setShowUpload(false); };

  // Game challenge
  const sendChallenge = () => {
    const myColor = Math.random()<.5?'w':'b';
    const oppColor = myColor==='w'?'b':'w';
    const ch = { from: user, to: '?', fromColor: myColor, id: uid() };
    let initState = { challenge: ch, players: {[myColor]: user}, active: false };
    DB.saveGameState(room.id, initState);
    setMyGameColor(myColor);
    sendMsg(`⚔️ ${user} challenged everyone to a game of ${room.category}! Click "Accept Challenge" to play.`, 'system');
  };

  const acceptChallenge = () => {
    const gs = DB.getGameState(room.id);
    if(!gs?.challenge) return;
    const ch = gs.challenge;
    const myColor = ch.fromColor==='w'?'b':'w';
    setMyGameColor(myColor);
    const players = {...gs.players, [myColor]: user};
    // Init game state
    let gameInit = { players, challenge: null, active: true };
    if(room.category==='chess') gameInit = {...gameInit, board: INIT_BOARD(), turn: 'w', status: ''};
    if(room.category==='uno') {
      const deck = makeUnoDeck();
      const hand1=deck.splice(0,7),hand2=deck.splice(0,7);
      const firstCard = deck.find(c=>c.color!=='black');
      const di = deck.indexOf(firstCard); deck.splice(di,1);
      gameInit = {...gameInit, deck, hand1, hand2, discard:[firstCard], turn:'w', wildColor:null, winner:null};
    }
    if(room.category==='poker') {
      const deck=makePokerDeck();
      gameInit = {...gameInit, deck,hand1:deck.splice(0,2),hand2:deck.splice(0,2),community:[],pot:30,bet1:10,bet2:20,chips1:490,chips2:480,turn:'w',dealer:'b',phase:'preflop',winner:null};
    }
    if(room.category==='pool') {
      gameInit = {...gameInit, balls: null, turn: myColor};
    }
    DB.saveGameState(room.id, gameInit);
    setGameState(gameInit);
    setChallenge(null);
    setView('game');
    sendMsg(`🎮 ${user} accepted the challenge! Game starting...`, 'system');
  };

  const onGameMove = (newState) => {
    const gs = DB.getGameState(room.id);
    DB.saveGameState(room.id, {...gs, ...newState});
    setGameState({...gs,...newState});
  };

  const catIcon = {chess:'♟',pool:'🎱',uno:'🃏',poker:'🂱',chat:'💬'}[room.category]||'💬';

  return (
    <div style={S.roomWrap}>
      <header style={S.roomHeader}>
        <button style={S.backBtn} onClick={onLeave}>← Back</button>
        <div style={S.roomHeaderMid}>
          <span style={{fontSize:18}}>{catIcon}</span>
          <span style={S.roomHeaderName}>{room.name}</span>
          <span style={S.roomTypePill}>{room.type}</span>
        </div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          {isGameRoom && (
            <>
              <button style={{...S.tabToggle,...(view==='chat'?S.tabToggleActive:{})}} onClick={()=>setView('chat')}>💬</button>
              <button style={{...S.tabToggle,...(view==='game'?S.tabToggleActive:{})}} onClick={()=>setView('game')}>{catIcon}</button>
            </>
          )}
          <span style={S.userBadge}>@{user}</span>
        </div>
      </header>

      <div style={S.roomBody}>
        {/* GAME VIEW */}
        {view==='game'&&isGameRoom&&(
          <div style={S.gameArea}>
            {/* Challenge / Accept */}
            {!gameState?.active&&!challenge&&(
              <div style={S.challengeBox}>
                <span style={{fontSize:40}}>{catIcon}</span>
                <p style={{color:'#aaa',margin:'8px 0 16px'}}>Challenge someone in this room to {room.category}!</p>
                <button style={S.btn} className="btn-glow" onClick={sendChallenge}>⚔️ Send Challenge</button>
              </div>
            )}
            {!gameState?.active&&gameState?.challenge&&gameState.challenge.from!==user&&(
              <div style={S.challengeBox}>
                <span style={{fontSize:40}}>⚔️</span>
                <p style={{color:'#fff',fontWeight:700,margin:'8px 0 4px'}}>{gameState.challenge.from} challenges you!</p>
                <p style={{color:'#aaa',fontSize:13,marginBottom:16}}>Game: {room.category}</p>
                <button style={S.btn} className="btn-glow" onClick={acceptChallenge}>✅ Accept Challenge</button>
              </div>
            )}
            {!gameState?.active&&gameState?.challenge&&gameState.challenge.from===user&&(
              <div style={S.challengeBox}>
                <span style={{fontSize:40}}>⏳</span>
                <p style={{color:'#aaa',margin:'8px 0'}}>Waiting for opponent to accept...</p>
              </div>
            )}
            {/* Active Games */}
            {gameState?.active&&myGameColor&&(
              <>
                {room.category==='chess'&&<ChessGame gameState={gameState} onMove={onGameMove} myColor={myGameColor}/>}
                {room.category==='pool'&&<PoolGame gameState={gameState} onMove={onGameMove} myColor={myGameColor}/>}
                {room.category==='uno'&&<UnoGame gameState={gameState} onMove={onGameMove} myColor={myGameColor}/>}
                {room.category==='poker'&&<PokerGame gameState={gameState} onMove={onGameMove} myColor={myGameColor}/>}
              </>
            )}
            {gameState?.active&&!myGameColor&&(
              <div style={S.challengeBox}><p style={{color:'#888'}}>👀 Spectating (game in progress)</p></div>
            )}
          </div>
        )}

        {/* CHAT VIEW */}
        {(view==='chat'||!isGameRoom)&&(
          <>
            <div style={S.messages}>
              {messages.length===0&&<div style={S.emptyChat}><span style={{fontSize:40}}>💬</span><p>Say something!</p></div>}
              {messages.map(msg=>(
                <div key={msg.id} style={{...S.msgRow,...(msg.user===user?S.msgMine:{})}}>
                  {msg.type==='system'?(
                    <div style={S.sysMsgBubble}>{msg.content}</div>
                  ):(
                    <div style={{...S.msgBubble,...(msg.user===user?S.msgBubbleMine:{})}}>
                      {msg.user!==user&&<span style={S.msgUser}>@{msg.user}</span>}
                      {msg.type==='text'&&<span style={S.msgText}>{msg.content}</span>}
                      {msg.type==='image'&&<img src={msg.content} alt="shared" style={S.msgImg}/>}
                      <span style={S.msgTime}>{msg.time}</span>
                    </div>
                  )}
                </div>
              ))}
              <div ref={bottomRef}/>
            </div>

            {showEmoji&&(
              <div style={S.emojiPicker} className="slide-up">
                {EMOJIS.map(e=>(<button key={e} style={S.emojiBtn} onClick={()=>{setText(t=>t+e);setShowEmoji(false);}}>{e}</button>))}
              </div>
            )}

            {showUpload&&(
              <div style={S.uploadPanel} className="slide-up">
                <div style={S.uploadTabs}>
                  <button style={{...S.uploadTab,...(uploadTab==='upload'?S.uploadTabActive:{})}} onClick={()=>setUploadTab('upload')}>Upload</button>
                  <button style={{...S.uploadTab,...(uploadTab==='library'?S.uploadTabActive:{})}} onClick={()=>setUploadTab('library')}>Library ({myUploads.length})</button>
                </div>
                {uploadTab==='upload'&&(
                  <div style={S.uploadDrop} onClick={()=>fileRef.current?.click()}>
                    <span style={{fontSize:32}}>📁</span>
                    <p style={{color:'#aaa',margin:'6px 0 0',fontSize:13}}>Click to upload image or GIF</p>
                    <input ref={fileRef} type="file" accept="image/*,.gif" style={{display:'none'}} onChange={handleFile}/>
                  </div>
                )}
                {uploadTab==='library'&&(
                  <div style={S.mediaGrid}>
                    {myUploads.length===0&&<p style={{color:'#888',gridColumn:'1/-1'}}>No uploads yet</p>}
                    {myUploads.map(up=>(
                      <div key={up.id} style={S.mediaThumb} onClick={()=>sendFromLibrary(up)}>
                        <img src={up.data} alt={up.name} style={S.thumbImg}/>
                        <span style={S.thumbLabel}>{up.name.slice(0,10)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div style={S.inputBar}>
              <button style={S.iconBtn} onClick={()=>{setShowEmoji(v=>!v);setShowUpload(false);}}>😀</button>
              <button style={S.iconBtn} onClick={()=>{setShowUpload(v=>!v);setShowEmoji(false);}}>🖼️</button>
              <input style={S.chatInp} placeholder="Type a message…" value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>e.key==="Enter"&&sendMsg(text)}/>
              <button style={S.sendBtn} className="btn-glow" onClick={()=>sendMsg(text)}>➤</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════
// STYLES
// ══════════════════════════════════════════════════════════════════════
const S = {
  shell:{ minHeight:"100vh", background:"#080a0f", fontFamily:"'Outfit',sans-serif", color:"#fff" },
  // Auth
  authWrap:{ minHeight:"100vh", display:"flex", alignItems:"center", justifyContent:"center", background:"radial-gradient(ellipse at 30% 60%, #0d2b1e 0%, #080a0f 65%)" },
  authCard:{ background:"#0f1318", border:"1px solid #1e2630", borderRadius:20, padding:"40px 36px", width:"100%", maxWidth:380, boxShadow:"0 0 80px rgba(0,201,167,.06)" },
  logoRow:{ display:"flex", alignItems:"center", gap:12, marginBottom:6 },
  logoGlyph:{ fontSize:36, color:"#00c9a7", fontWeight:900, lineHeight:1 },
  logoMain:{ fontSize:18, fontWeight:800, letterSpacing:1, color:"#fff" },
  logoSub:{ display:"none" },
  tabs:{ display:"flex", gap:2, background:"#080a0f", borderRadius:8, padding:4, marginBottom:20, marginTop:16 },
  tab:{ flex:1, padding:"8px 0", background:"transparent", border:"none", color:"#556", fontWeight:700, fontSize:12, letterSpacing:1, cursor:"pointer", borderRadius:6, transition:"all .2s" },
  tabActive:{ background:"#00c9a7", color:"#000" },
  inp:{ width:"100%", padding:"12px 14px", background:"#0a0e14", border:"1px solid #1e2630", borderRadius:10, color:"#fff", fontSize:14, marginBottom:12, boxSizing:"border-box", outline:"none", fontFamily:"inherit" },
  btn:{ width:"100%", padding:"13px", background:"#00c9a7", border:"none", borderRadius:10, color:"#000", fontWeight:800, fontSize:13, letterSpacing:1, cursor:"pointer", marginTop:4, fontFamily:"inherit" },
  err:{ color:"#ff4d6d", fontSize:13, margin:"-4px 0 10px" },
  // Lobby
  lobbyWrap:{ minHeight:"100vh", display:"flex", flexDirection:"column" },
  header:{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"14px 24px", borderBottom:"1px solid #12181f", background:"#0a0d12" },
  headerRight:{ display:"flex", alignItems:"center", gap:12 },
  userBadge:{ background:"#0d1a16", padding:"5px 12px", borderRadius:20, fontSize:12, color:"#00c9a7", fontWeight:700, border:"1px solid #00c9a720" },
  ghostBtn:{ background:"transparent", border:"1px solid #1e2630", borderRadius:8, color:"#556", padding:"6px 12px", cursor:"pointer", fontSize:12 },
  lobbyMain:{ flex:1, maxWidth:960, width:"100%", margin:"0 auto", padding:"24px 16px" },
  filterRow:{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:18 },
  filterBtn:{ background:"#0f1318", border:"1px solid #1e2630", borderRadius:20, padding:"6px 14px", color:"#667", fontSize:12, cursor:"pointer", fontWeight:600, transition:"all .2s" },
  filterActive:{ background:"#0d1a16", borderColor:"#00c9a7", color:"#00c9a7" },
  lobbyTop:{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 },
  sectionTitle:{ fontSize:18, fontWeight:800, letterSpacing:2, color:"#ccc" },
  countBadge:{ background:"#00c9a7", color:"#000", borderRadius:6, padding:"2px 8px", fontSize:12, marginLeft:8 },
  createPanel:{ background:"#0f1318", border:"1px solid #1e2630", borderRadius:14, padding:22, marginBottom:20 },
  panelTitle:{ fontWeight:800, letterSpacing:1, marginBottom:14, fontSize:15, color:"#ccc" },
  catGrid:{ display:"grid", gridTemplateColumns:"repeat(5,1fr)", gap:6, marginBottom:14 },
  catBtn:{ background:"#0a0d12", border:"1px solid #1e2630", borderRadius:8, padding:"10px 4px", cursor:"pointer", color:"#888", display:"flex", flexDirection:"column", alignItems:"center", gap:2, fontSize:12, transition:"all .2s" },
  catBtnActive:{ borderColor:"#00c9a7", color:"#00c9a7", background:"#0d1a16" },
  radioRow:{ display:"flex", gap:20, marginBottom:14 },
  radioLabel:{ display:"flex", alignItems:"center", gap:8, cursor:"pointer" },
  radioText:{ fontSize:13, color:"#aaa" },
  roomGrid:{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))", gap:14 },
  roomCard:{ background:"#0f1318", border:"1px solid #1a2030", borderRadius:14, padding:"18px", display:"flex", flexDirection:"column", gap:6, transition:"all .2s" },
  roomCardTop:{ display:"flex", justifyContent:"space-between", alignItems:"center" },
  roomCatIcon:{ fontSize:24 },
  roomBadge:{ fontSize:10, border:"1px solid #2a3040", borderRadius:4, padding:"2px 7px", color:"#667", letterSpacing:1, textTransform:"uppercase" },
  roomName:{ fontSize:16, fontWeight:800, margin:"2px 0 0" },
  roomMeta:{ color:"#445", fontSize:11, marginBottom:6 },
  joinBtn:{ marginTop:"auto", background:"transparent", border:"1px solid #00c9a7", color:"#00c9a7", borderRadius:8, padding:"8px 14px", cursor:"pointer", fontWeight:700, fontSize:12, letterSpacing:1, transition:"all .2s" },
  emptyState:{ gridColumn:"1/-1", textAlign:"center", color:"#445", padding:40, display:"flex", flexDirection:"column", alignItems:"center", gap:12 },
  modalOverlay:{ position:"fixed", inset:0, background:"rgba(0,0,0,.75)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:100 },
  modal:{ background:"#0f1318", border:"1px solid #1e2630", borderRadius:18, padding:30, width:"100%", maxWidth:340 },
  // Room
  roomWrap:{ display:"flex", flexDirection:"column", height:"100vh" },
  roomHeader:{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"10px 16px", borderBottom:"1px solid #12181f", background:"#0a0d12", flexShrink:0 },
  backBtn:{ background:"transparent", border:"none", color:"#00c9a7", cursor:"pointer", fontSize:13, fontWeight:700, padding:"6px 8px" },
  roomHeaderMid:{ display:"flex", alignItems:"center", gap:8 },
  roomHeaderName:{ fontWeight:800, fontSize:15, letterSpacing:.5 },
  roomTypePill:{ fontSize:10, background:"#0d1a16", border:"1px solid #00c9a720", color:"#00c9a7", borderRadius:10, padding:"2px 8px" },
  tabToggle:{ background:"#0f1318", border:"1px solid #1e2630", borderRadius:8, padding:"5px 10px", cursor:"pointer", fontSize:16, color:"#556" },
  tabToggleActive:{ borderColor:"#00c9a7", background:"#0d1a16" },
  roomBody:{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" },
  // Game area
  gameArea:{ flex:1, overflowY:"auto", display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"flex-start", background:"#080a0f" },
  challengeBox:{ display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:8, padding:48, textAlign:"center", flex:1 },
  // Chat
  messages:{ flex:1, overflowY:"auto", padding:"16px 14px", display:"flex", flexDirection:"column", gap:10 },
  emptyChat:{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", gap:10, color:"#334" },
  msgRow:{ display:"flex", justifyContent:"flex-start" },
  msgMine:{ justifyContent:"flex-end" },
  msgBubble:{ maxWidth:"72%", background:"#12181f", borderRadius:"4px 14px 14px 14px", padding:"9px 13px", display:"flex", flexDirection:"column", gap:3 },
  msgBubbleMine:{ background:"#0d2b1e", borderRadius:"14px 4px 14px 14px" },
  sysMsgBubble:{ background:"#0d1a16", border:"1px solid #00c9a720", borderRadius:20, padding:"6px 16px", fontSize:12, color:"#00c9a7", margin:"0 auto" },
  msgUser:{ fontSize:10, color:"#00c9a7", fontWeight:700, letterSpacing:.5 },
  msgText:{ fontSize:14, lineHeight:1.45, color:"#ddd", wordBreak:"break-word" },
  msgImg:{ maxWidth:230, maxHeight:190, borderRadius:8, display:"block" },
  msgTime:{ fontSize:9, color:"#334", alignSelf:"flex-end" },
  emojiPicker:{ display:"flex", flexWrap:"wrap", gap:4, padding:12, background:"#0f1318", borderTop:"1px solid #12181f", maxHeight:150, overflowY:"auto" },
  emojiBtn:{ background:"transparent", border:"none", fontSize:20, cursor:"pointer", padding:3 },
  uploadPanel:{ background:"#0f1318", borderTop:"1px solid #12181f", padding:12, maxHeight:240, display:"flex", flexDirection:"column" },
  uploadTabs:{ display:"flex", gap:6, marginBottom:10 },
  uploadTab:{ flex:1, padding:"6px 0", background:"transparent", border:"1px solid #1e2630", borderRadius:7, color:"#556", fontSize:11, fontWeight:700, cursor:"pointer" },
  uploadTabActive:{ borderColor:"#00c9a7", color:"#00c9a7" },
  uploadDrop:{ flex:1, border:"2px dashed #1e2630", borderRadius:10, display:"flex", flexDirection:"column", alignItems:"center", justifyContent:"center", cursor:"pointer", padding:16 },
  mediaGrid:{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(72px,1fr))", gap:6, overflowY:"auto" },
  mediaThumb:{ cursor:"pointer", borderRadius:7, overflow:"hidden", border:"2px solid #1e2630", background:"#080a0f", display:"flex", flexDirection:"column", alignItems:"center", padding:3, gap:3 },
  thumbImg:{ width:"100%", height:54, objectFit:"cover", borderRadius:5 },
  thumbLabel:{ fontSize:9, color:"#556", textAlign:"center" },
  inputBar:{ display:"flex", alignItems:"center", gap:8, padding:"10px 12px", borderTop:"1px solid #12181f", background:"#0a0d12", flexShrink:0 },
  iconBtn:{ background:"transparent", border:"none", fontSize:20, cursor:"pointer", padding:3, lineHeight:1 },
  chatInp:{ flex:1, background:"#12181f", border:"1px solid #1e2630", borderRadius:22, padding:"9px 15px", color:"#fff", fontSize:14, outline:"none", fontFamily:"inherit" },
  sendBtn:{ background:"#00c9a7", border:"none", borderRadius:"50%", width:38, height:38, color:"#000", fontSize:16, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 },
};

const css = `
@import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;700;800;900&display=swap');
* { margin:0; padding:0; box-sizing:border-box; }
::-webkit-scrollbar{width:3px}::-webkit-scrollbar-track{background:transparent}::-webkit-scrollbar-thumb{background:#1e2630;border-radius:4px}
.fade-in{animation:fadeIn .3s ease}
@keyframes fadeIn{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
.slide-down{animation:slideDown .25s ease}
@keyframes slideDown{from{opacity:0;transform:translateY(-10px)}to{opacity:1;transform:translateY(0)}}
.slide-up{animation:slideUp .2s ease}
@keyframes slideUp{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}
.btn-glow:hover{box-shadow:0 0 24px rgba(0,201,167,.35);transform:translateY(-1px);transition:all .2s}
.room-card:hover{border-color:#00c9a730;transform:translateY(-2px);box-shadow:0 8px 28px rgba(0,201,167,.05)}
`;
