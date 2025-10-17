import React, { useEffect, useRef, useState } from 'react';
import Board from './components/Board';

const WS = 'ws://localhost:8080';

export default function App() {
  const wsRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [role, setRole] = useState(null); 
  const [board, setBoard] = useState(Array(25).fill(0));
  const [status, setStatus] = useState('Disconnected');
  const [gameOver, setGameOver] = useState(false);
  const [winner, setWinner] = useState(null);
  const [winningLine, setWinningLine] = useState(null);
  const [pending, setPending] = useState({}); 

  useEffect(() => {
    const ws = new WebSocket(WS);
    wsRef.current = ws;
    ws.onopen = () => { setConnected(true); setStatus('Connected. Waiting assignment...'); };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'PLAYER_ASSIGNED') {
        setRole(msg.player);
        setBoard(msg.board || Array(25).fill(0));
        setStatus(msg.player === 'ODD' ? 'You are ODD' : 'You are EVEN');
      } else if (msg.type === 'UPDATE') {
        
        setBoard(prev => {
          const copy = prev.slice();
          copy[msg.square] = msg.value;
          return copy;
        });
      
        setPending(prev => {
          const c = { ...prev };
          delete c[msg.square];
          return c;
        });
      } else if (msg.type === 'UPDATE_FULL') {
        setBoard(msg.board);
        setGameOver(false);
        setWinner(null);
        setWinningLine(null);
        setPending({});
      } else if (msg.type === 'GAME_OVER') {
        setGameOver(true);
        setWinner(msg.winner || null);
        setWinningLine(msg.winningLine || null);
        if (msg.reason === 'opponent_disconnected') {
          setStatus('Opponent disconnected — game ended');
        } else {
          setStatus(msg.winner ? `${msg.winner} wins!` : 'Game over');
        }
      } else if (msg.type === 'INFO') {
        setStatus(msg.message || '');
      } else if (msg.type === 'ERROR') {
        setStatus('Error: ' + (msg.message || ''));
      }
    };
    ws.onclose = () => { setConnected(false); setStatus('Disconnected'); };
    return () => ws.close();
  }, []);

  function sendIncrement(idx) {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setStatus('Not connected');
      return;
    }
    if (gameOver) {
      setStatus('Game over. No more moves.');
      return;
    }
    wsRef.current.send(JSON.stringify({ type: 'INCREMENT', square: idx }));
  }

  function handleCellClick(idx) {

    sendIncrement(idx);
  }

  function resetLocal() {
    setBoard(Array(25).fill(0));
    setGameOver(false);
    setWinner(null);
    setWinningLine(null);
    setPending({});
    setStatus('Reset locally (server not reset)');
  }

  return (
    <div>
      <h2>Odd/Even 5x5 Multiplayer</h2>
      <div className="controls">
        <strong>Status:</strong> {status} <br/>
        <strong>Connected:</strong> {connected ? 'Yes' : 'No'} <br/>
        <strong>Your role:</strong> {role || '-'} <br/>
        <button onClick={() => wsRef.current && wsRef.current.send(JSON.stringify({ type:'GET_BOARD' }))}>Sync board</button>
        <button onClick={resetLocal} style={{marginLeft:8}}>Local reset (dev)</button>
        <button
  onClick={() => wsRef.current && wsRef.current.send(JSON.stringify({ type: 'RESTART' }))}
  style={{ marginLeft: 8 }}
>
  Restart game (server)
</button>

      </div>

      <Board board={board} onClick={handleCellClick} highlightLine={winningLine} pendingMap={pending} />

      <div className="status">
        {gameOver ? (
          winner ? <div><b>Game Over:</b> {winner} wins!</div> : <div><b>Game Over:</b> ended (opponent disconnected)</div>
        ) : <div><b>Game running</b> — click any square to increment</div>}
      </div>

      <div style={{marginTop:12}}>
        <small>Note: UI uses optimistic local increment (yellow) but server is authoritative. Server will broadcast true value via UPDATE.</small>
      </div>
    </div>
  );
}
