import { useState } from "react";

/**
 * §15: no accidental child access to parent functions. A randomised sum so
 * button-mashing (or memorising one answer) doesn't get through.
 */
export function ParentGate(props: { onPass: () => void; onCancel: () => void }) {
  const [q] = useState(() => ({
    a: 3 + Math.floor(Math.random() * 7),
    b: 3 + Math.floor(Math.random() * 7),
  }));
  const [val, setVal] = useState("");

  const check = () => {
    if (Number(val.trim()) === q.a + q.b) props.onPass();
    else setVal("");
  };

  return (
    <div className="screen" style={{ justifyContent: "center" }}>
      <div className="title">Grown-ups only</div>
      <div className="subtitle">
        What is {q.a} + {q.b}?
      </div>
      <div className="row">
        <input
          type="number"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && check()}
          autoFocus
          style={{ width: 120 }}
        />
        <button className="big-btn" style={{ minWidth: 0 }} onClick={check}>
          Open
        </button>
        <button className="big-btn quiet" onClick={props.onCancel}>
          Back
        </button>
      </div>
    </div>
  );
}
