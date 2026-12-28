import React, { useRef, useState } from 'react';
import { Minus, X, Delete, GripHorizontal } from 'lucide-react';

interface ScientificCalculatorProps {
  open: boolean;
  onClose: () => void;
}

function factorial(n: number): number {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) return NaN;
  if (n > 170) return Infinity;
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function safeEvalExpression(expr: string, isDeg: boolean): number {
  // Strictly sanitize tokens and evaluate via safe recursive-descent parser (no eval / new Function)
  const replaced = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, String(Math.PI))
    .replace(/(?<![a-zA-Z])e(?![a-zA-Z0-9])/g, String(Math.E));

  const tokens: string[] = [];
  let i = 0;
  while (i < replaced.length) {
    const ch = replaced[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < replaced.length && /[0-9.]/.test(replaced[i])) {
        num += replaced[i++];
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let id = '';
      while (i < replaced.length && /[a-zA-Z0-9]/.test(replaced[i])) {
        id += replaced[i++];
      }
      tokens.push(id);
      continue;
    }
    if ('+-*/^()%!'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    return NaN;
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (v: number) => (isDeg ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (isDeg ? (v * 180) / Math.PI : v);

  function parseExpression(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%' || peek() === 'mod') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left /= right;
      else left %= right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      const exp = parsePower();
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix(): number {
    let val = parsePrimary();
    while (peek() === '!') {
      consume();
      val = factorial(val);
    }
    return val;
  }

  function parsePrimary(): number {
    const tok = peek();
    if (!tok) return NaN;

    if (tok === '(') {
      consume();
      const v = parseExpression();
      if (peek() === ')') consume();
      return v;
    }

    if (/^[0-9.]+$/.test(tok)) {
      consume();
      return Number(tok);
    }

    if (/^[a-zA-Z]/.test(tok)) {
      consume();
      const arg = parsePrimary();
      switch (tok) {
        case 'sin':
          return Math.sin(toRad(arg));
        case 'cos':
          return Math.cos(toRad(arg));
        case 'tan':
          return Math.tan(toRad(arg));
        case 'asin':
          return fromRad(Math.asin(arg));
        case 'acos':
          return fromRad(Math.acos(arg));
        case 'atan':
          return fromRad(Math.atan(arg));
        case 'sinh':
          return Math.sinh(arg);
        case 'cosh':
          return Math.cosh(arg);
        case 'tanh':
          return Math.tanh(arg);
        case 'ln':
          return Math.log(arg);
        case 'log':
          return Math.log10(arg);
        case 'log2':
          return Math.log2(arg);
        case 'sqrt':
          return Math.sqrt(arg);
        case 'cbrt':
          return Math.cbrt(arg);
        case 'exp':
          return Math.exp(arg);
        case 'abs':
          return Math.abs(arg);
        default:
          return NaN;
      }
    }

    return NaN;
  }

  const out = parseExpression();
  if (pos < tokens.length) return NaN;
  return out;
}

function formatResult(num: number): string {
  if (!Number.isFinite(num)) return 'Error';
  if (Math.abs(num) < 1e-12) return '0';
  const rounded = Number(num.toPrecision(12));
  return String(rounded);
}

export const ScientificCalculator: React.FC<ScientificCalculatorProps> = ({ open, onClose }) => {
  const [expr, setExpr] = useState('');
  const [display, setDisplay] = useState('0');
  const [memory, setMemory] = useState<number>(0);
  const [isDeg, setIsDeg] = useState(true);
  const [minimized, setMinimized] = useState(false);
  const [pos, setPos] = useState({ x: Math.max(24, window.innerWidth - 410), y: 84 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  if (!open) return null;

  const startDrag = (e: React.PointerEvent) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onDrag = (e: React.PointerEvent) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nx = Math.min(Math.max(8, dragRef.current.origX + dx), window.innerWidth - 180);
    const ny = Math.min(Math.max(8, dragRef.current.origY + dy), window.innerHeight - 60);
    setPos({ x: nx, y: ny });
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const append = (val: string) => {
    setExpr((prev) => {
      const next = prev + val;
      setDisplay(next || '0');
      return next;
    });
  };

  const applyUnary = (fn: (x: number) => number) => {
    const base = expr ? safeEvalExpression(expr, isDeg) : Number(display);
    const out = formatResult(fn(base));
    setExpr(out === 'Error' ? '' : out);
    setDisplay(out);
  };

  const evaluate = () => {
    if (!expr) return;
    const res = formatResult(safeEvalExpression(expr, isDeg));
    setDisplay(res);
    setExpr(res === 'Error' ? '' : res);
  };

  const currentNumber = (): number => {
    const v = expr ? safeEvalExpression(expr, isDeg) : Number(display);
    return Number.isFinite(v) ? v : 0;
  };

  const clearAll = () => {
    setExpr('');
    setDisplay('0');
  };

  const backspace = () => {
    setExpr((prev) => {
      const next = prev.slice(0, -1);
      setDisplay(next || '0');
      return next;
    });
  };

  const btnBase =
    'h-8 text-[11px] font-medium rounded border transition-colors select-none cursor-pointer flex items-center justify-center active:scale-[0.98]';
  const btnSci = `${btnBase} bg-[#EDF2F7] hover:bg-[#DFE7F0] border-slate-300 text-slate-800`;
  const btnNum = `${btnBase} bg-white hover:bg-slate-50 border-slate-300 text-slate-900 font-semibold font-mono`;
  const btnOp = `${btnBase} bg-[#E2ECF7] hover:bg-[#CFE0F3] border-[#B6CBE3] text-[#1A4F8B] font-semibold`;
  const btnMem = `${btnBase} bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-700`;

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 w-[364px] bg-[#F8FAFC] border border-slate-400 rounded-md shadow-xl overflow-hidden select-none"
      onKeyDown={(e) => {
        // Strictly block keyboard input inside virtual calculator per GATE specification
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {/* Draggable Title Bar */}
      <div
        onPointerDown={startDrag}
        onPointerMove={onDrag}
        onPointerUp={endDrag}
        className="flex items-center justify-between px-3 py-1.5 bg-[#1E3A5F] text-white cursor-move"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <GripHorizontal className="w-3.5 h-3.5 opacity-80" />
          <span>Scientific Calculator</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            aria-label="Minimize calculator"
            className="p-1 hover:bg-white/15 rounded"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculator"
            className="p-1 hover:bg-red-500/80 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-2.5 space-y-2">
          {/* Read-only LCD Display (no direct keyboard input) */}
          <div className="bg-white border border-slate-300 rounded px-2.5 py-2 text-right">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-500 mb-0.5">
              <span>{memory !== 0 ? `M: ${formatResult(memory)}` : 'M: —'}</span>
              <span>{isDeg ? 'DEG' : 'RAD'} · On-screen buttons only</span>
            </div>
            <div className="font-mono text-lg font-semibold text-slate-900 truncate min-h-[28px]">
              {display}
            </div>
          </div>

          {/* Angle & Memory row */}
          <div className="grid grid-cols-6 gap-1">
            <button
              type="button"
              onClick={() => setIsDeg(true)}
              className={`${btnBase} ${isDeg ? 'bg-[#1A4F8B] text-white border-[#1A4F8B]' : 'bg-white text-slate-700 border-slate-300'}`}
            >
              Deg
            </button>
            <button
              type="button"
              onClick={() => setIsDeg(false)}
              className={`${btnBase} ${!isDeg ? 'bg-[#1A4F8B] text-white border-[#1A4F8B]' : 'bg-white text-slate-700 border-slate-300'}`}
            >
              Rad
            </button>
            <button type="button" onClick={() => setMemory(0)} className={btnMem}>
              MC
            </button>
            <button
              type="button"
              onClick={() => {
                const v = formatResult(memory);
                setExpr(v);
                setDisplay(v);
              }}
              className={btnMem}
            >
              MR
            </button>
            <button type="button" onClick={() => setMemory(currentNumber())} className={btnMem}>
              MS
            </button>
            <button
              type="button"
              onClick={() => setMemory((m) => m + currentNumber())}
              className={btnMem}
            >
              M+
            </button>
          </div>

          {/* Scientific keypad */}
          <div className="grid grid-cols-6 gap-1">
            <button type="button" onClick={() => append('sin(')} className={btnSci}>
              sin
            </button>
            <button type="button" onClick={() => append('cos(')} className={btnSci}>
              cos
            </button>
            <button type="button" onClick={() => append('tan(')} className={btnSci}>
              tan
            </button>
            <button type="button" onClick={() => append('(')} className={btnSci}>
              (
            </button>
            <button type="button" onClick={() => append(')')} className={btnSci}>
              )
            </button>
            <button type="button" onClick={clearAll} className={`${btnBase} bg-red-600 hover:bg-red-700 border-red-700 text-white font-semibold`}>
              C
            </button>

            <button type="button" onClick={() => append('asin(')} className={btnSci}>
              sin⁻¹
            </button>
            <button type="button" onClick={() => append('acos(')} className={btnSci}>
              cos⁻¹
            </button>
            <button type="button" onClick={() => append('atan(')} className={btnSci}>
              tan⁻¹
            </button>
            <button type="button" onClick={() => append('π')} className={btnSci}>
              π
            </button>
            <button type="button" onClick={() => append('e')} className={btnSci}>
              e
            </button>
            <button type="button" onClick={backspace} className={`${btnBase} bg-amber-100 hover:bg-amber-200 border-amber-300 text-amber-900`}>
              <Delete className="w-3.5 h-3.5" />
            </button>

            <button type="button" onClick={() => append('sinh(')} className={btnSci}>
              sinh
            </button>
            <button type="button" onClick={() => append('cosh(')} className={btnSci}>
              cosh
            </button>
            <button type="button" onClick={() => append('tanh(')} className={btnSci}>
              tanh
            </button>
            <button type="button" onClick={() => append('ln(')} className={btnSci}>
              ln
            </button>
            <button type="button" onClick={() => append('log(')} className={btnSci}>
              log₁₀
            </button>
            <button type="button" onClick={() => append('log2(')} className={btnSci}>
              log₂
            </button>

            <button type="button" onClick={() => applyUnary((x) => x * x)} className={btnSci}>
              x²
            </button>
            <button type="button" onClick={() => applyUnary((x) => x * x * x)} className={btnSci}>
              x³
            </button>
            <button type="button" onClick={() => append('^')} className={btnSci}>
              xʸ
            </button>
            <button type="button" onClick={() => append('sqrt(')} className={btnSci}>
              √x
            </button>
            <button type="button" onClick={() => append('cbrt(')} className={btnSci}>
              ∛x
            </button>
            <button type="button" onClick={() => applyUnary((x) => 1 / x)} className={btnSci}>
              1/x
            </button>

            <button type="button" onClick={() => append('exp(')} className={btnSci}>
              eˣ
            </button>
            <button type="button" onClick={() => append('10^')} className={btnSci}>
              10ˣ
            </button>
            <button type="button" onClick={() => append('7')} className={btnNum}>
              7
            </button>
            <button type="button" onClick={() => append('8')} className={btnNum}>
              8
            </button>
            <button type="button" onClick={() => append('9')} className={btnNum}>
              9
            </button>
            <button type="button" onClick={() => append('/')} className={btnOp}>
              ÷
            </button>

            <button type="button" onClick={() => append('!')} className={btnSci}>
              n!
            </button>
            <button type="button" onClick={() => append('mod')} className={btnSci}>
              mod
            </button>
            <button type="button" onClick={() => append('4')} className={btnNum}>
              4
            </button>
            <button type="button" onClick={() => append('5')} className={btnNum}>
              5
            </button>
            <button type="button" onClick={() => append('6')} className={btnNum}>
              6
            </button>
            <button type="button" onClick={() => append('*')} className={btnOp}>
              ×
            </button>

            <button type="button" onClick={() => setMemory((m) => m - currentNumber())} className={btnMem}>
              M-
            </button>
            <button type="button" onClick={() => applyUnary((x) => -x)} className={btnSci}>
              +/−
            </button>
            <button type="button" onClick={() => append('1')} className={btnNum}>
              1
            </button>
            <button type="button" onClick={() => append('2')} className={btnNum}>
              2
            </button>
            <button type="button" onClick={() => append('3')} className={btnNum}>
              3
            </button>
            <button type="button" onClick={() => append('-')} className={btnOp}>
              −
            </button>

            <button type="button" onClick={() => append('abs(')} className={btnSci}>
              |x|
            </button>
            <button type="button" onClick={() => append('0')} className={`${btnNum} col-span-2`}>
              0
            </button>
            <button type="button" onClick={() => append('.')} className={btnNum}>
              .
            </button>
            <button
              type="button"
              onClick={evaluate}
              className={`${btnBase} bg-[#1E7E34] hover:bg-[#19692C] border-[#19692C] text-white font-bold`}
            >
              =
            </button>
            <button type="button" onClick={() => append('+')} className={btnOp}>
              +
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
