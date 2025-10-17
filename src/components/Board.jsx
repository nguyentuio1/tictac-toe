import React from 'react';

export default function Board({ board, onClick, highlightLine, pendingMap }) {
  const size = 5;
  return (
    <div className="grid" style={{ gridTemplateColumns: `repeat(${size}, 56px)` }}>
      {board.map((val, idx) => {
        const cls = ['cell'];
        cls.push(val % 2 === 0 ? 'even' : 'odd');
        if (pendingMap && pendingMap[idx]) cls.push('pending');
        const inHighlight = highlightLine && highlightLine.includes(idx);
        return (
          <div
            key={idx}
            className={cls.join(' ') + (inHighlight ? ' line-highlight' : '')}
            onClick={() => onClick(idx)}>
            {val}
          </div>
        );
      })}
    </div>
  );
}
