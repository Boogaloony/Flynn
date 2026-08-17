import { useState } from "react";
import type { ChildProfile } from "../../engine/types";
import { getRepo } from "../../db";
import { exportChild, importChild } from "../../db/backup";

export function BackupPanel(props: { profile: ChildProfile }) {
  const [message, setMessage] = useState("");

  const doExport = async () => {
    const json = await exportChild(await getRepo(), props.profile.id);
    const blob = new Blob([json], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${props.profile.name}-learning-backup.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMessage("Backup downloaded.");
  };

  const doImport = async (file: File) => {
    try {
      const p = await importChild(await getRepo(), await file.text());
      setMessage(`Restored profile "${p.name}". Reopen the profile to load it.`);
    } catch (e) {
      setMessage(`Import failed: ${e instanceof Error ? e.message : e}`);
    }
  };

  return (
    <div className="card stack" style={{ maxWidth: 520 }}>
      <b>Backup & restore</b>
      <p>All learning data stays on this computer (§23). Export a backup file to move to another computer.</p>
      <button className="big-btn" onClick={doExport}>⬇ Export backup</button>
      <label className="setting">
        Restore from file
        <input
          type="file"
          accept=".json"
          onChange={(e) => {
            if (e.target.files?.[0]) doImport(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {message && <div>{message}</div>}
    </div>
  );
}
