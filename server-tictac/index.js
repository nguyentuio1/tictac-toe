const WebSocket = require('ws');
const { v4: uuidv4 } = require('uuid');

const PORT = 8080;
const wss = new WebSocket.Server({ port: PORT });
console.log(`WS server listening on ws://localhost:${PORT}`);


const SIZE = 5; 
const CELLS = SIZE * SIZE; 
const LINES = [
  // rows
  [0,1,2,3,4],[5,6,7,8,9],[10,11,12,13,14],[15,16,17,18,19],[20,21,22,23,24],
  // cols
  [0,5,10,15,20],[1,6,11,16,21],[2,7,12,17,22],[3,8,13,18,23],[4,9,14,19,24],
  // diags
  [0,6,12,18,24],[4,8,12,16,20]
];

let clients = new Map(); 
let game = {
  board: Array(CELLS).fill(0),
  players: { ODD: null, EVEN: null }, 
  started: false,
  gameOver: false,
  winner: null,
  winningLine: null,
  currentTurn: 'ODD'
};

function broadcast(obj) {
  const s = JSON.stringify(obj);
  for (let ws of wss.clients) {
    if (ws.readyState === WebSocket.OPEN) ws.send(s);
  }
}

function sendTo(ws, obj) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj));
}

function checkWinForRole(role) {
  const isOdd = role === 'ODD';
  for (let line of LINES) {
    let count = 0;
    for (let idx of line) {
      const val = game.board[idx];
      if (val === 0) {
        count = 0;
        break; 
      }
      
      if (isOdd && val % 2 !== 0) count++;
      if (!isOdd && val % 2 === 0) count++;
    }
    if (count === SIZE) return line; 
  }
  return null;
}


wss.on('connection', (ws) => {
  const id = uuidv4();
  clients.set(ws, { id, role: null });
  console.log('client connected', id);

 
  if (!game.players.ODD) {
    game.players.ODD = ws;
    clients.get(ws).role = 'ODD';
    sendTo(ws, { type: 'PLAYER_ASSIGNED', player: 'ODD', board: game.board });
    sendTo(ws, { type: 'INFO', message: 'You are ODD. Waiting for opponent...' });
  } else if (!game.players.EVEN) {
  game.players.EVEN = ws;
  clients.get(ws).role = 'EVEN';


  game.board = Array(CELLS).fill(0);
  game.started = true;
  game.gameOver = false;
  game.winner = null;
  game.winningLine = null;
  game.currentTurn = 'ODD';

  sendTo(ws, { type: 'PLAYER_ASSIGNED', player: 'EVEN', board: game.board });
  broadcast({ type: 'INFO', message: 'Both players connected. Game starts! ODD goes first.' });
  broadcast({ type: 'UPDATE_FULL', board: game.board });
}
 else {
    
    sendTo(ws, { type: 'ERROR', message: 'Game already has two players. Spectators not supported.' });
    ws.close();
    return;
  }

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch(e) {
      sendTo(ws, { type: 'ERROR', message: 'Invalid JSON' });
      return;
    }

    if (msg.type === 'RESTART') {
      
      game = {
        board: Array(CELLS).fill(0),
        players: game.players, 
        started: true,
        gameOver: false,
        winner: null,
        winningLine: null,
        currentTurn: 'ODD'
      };
      broadcast({ type: 'UPDATE_FULL', board: game.board });
      broadcast({ type: 'INFO', message: 'Game restarted!' });
      return;
    }

    if (game.gameOver) {
      
      if (msg.type === 'INCREMENT') {
        sendTo(ws, { type: 'ERROR', message: 'Game is over' });
      }
      return;
    }

    const client = clients.get(ws);
    if (!client) return;

    if (msg.type === 'INCREMENT') {
  
  if (!game.players.ODD || !game.players.EVEN) {
    sendTo(ws, { type: 'ERROR', message: 'Waiting for opponent to join...' });
    return;
  }

  
  if (!game.started) {
    game.started = true;
    game.currentTurn = 'ODD'; 
    broadcast({ type: 'INFO', message: 'Game started! ODD goes first.' });
  }

 
  if (game.gameOver) {
    sendTo(ws, { type: 'ERROR', message: 'Game is over' });
    return;
  }

  const idx = Number(msg.square);
  if (!Number.isInteger(idx) || idx < 0 || idx >= CELLS) {
    sendTo(ws, { type: 'ERROR', message: 'Invalid square index' });
    return;
  }

  const client = clients.get(ws);
  const playerRole = client?.role;
  if (!playerRole) {
    sendTo(ws, { type: 'ERROR', message: 'You are not assigned a role' });
    return;
  }

  
  if (playerRole !== game.currentTurn) {
    sendTo(ws, { type: 'ERROR', message: `Not your turn! (${game.currentTurn}'s turn)` });
    return;
  }


  if (game.board[idx] !== 0) {
    sendTo(ws, { type: 'ERROR', message: 'Cell already occupied' });
    return;
  }

  
  game.board[idx] = game.board[idx] + 1;

  
  broadcast({ type: 'UPDATE', square: idx, value: game.board[idx] });

 
  const oddLine = checkWinForRole('ODD');
  const evenLine = checkWinForRole('EVEN');
  if (oddLine || evenLine) {
    game.gameOver = true;
    game.winner = oddLine ? 'ODD' : 'EVEN';
    game.winningLine = oddLine || evenLine;
    broadcast({
      type: 'GAME_OVER',
      winner: game.winner,
      winningLine: game.winningLine
    });
    return;
  }

 
  game.currentTurn = game.currentTurn === 'ODD' ? 'EVEN' : 'ODD';
  broadcast({ type: 'INFO', message: `${game.currentTurn}'s turn` });
}

    else if (msg.type === 'GET_BOARD') {
      sendTo(ws, { type: 'UPDATE_FULL', board: game.board });
    }
    else {
      sendTo(ws, { type: 'ERROR', message: 'Unknown message type' });
    }
  });

  ws.on('close', () => {
    console.log('client disconnected', id);
    const info = clients.get(ws);
    if (info && info.role) {
     
      if (!game.gameOver) {
        game.gameOver = true;
        
        broadcast({ type: 'GAME_OVER', winner: null, reason: 'opponent_disconnected' });
      }
      
      if (info.role === 'ODD') game.players.ODD = null;
      if (info.role === 'EVEN') game.players.EVEN = null;
    }
    clients.delete(ws);

    
    if (!game.players.ODD && !game.players.EVEN) {
      game = {
        board: Array(CELLS).fill(0),
        players: { ODD: null, EVEN: null },
        started: false,
        gameOver: false,
        winner: null,
        winningLine: null
      };
      console.log('Game reset (both players gone)');
    }
  });
});
