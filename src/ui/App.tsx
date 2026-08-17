import { useEffect, useState } from "react";
import type { ChildProfile } from "../engine/types";
import type { LearningEngine } from "../engine/engine";
import { getRepo } from "../db";
import { loadEngine, migrateProfile } from "../app/store";
import { audio } from "../app/audio";
import { ProfileScreen } from "./ProfileScreen";
import { ChildHome } from "./ChildHome";
import { GamesScreen } from "./GamesScreen";
import { PlaySession } from "./PlaySession";
import { ParentArea } from "./ParentArea";

type Screen =
  | { name: "profiles" }
  | { name: "home"; profile: ChildProfile; engine: LearningEngine }
  | { name: "games"; profile: ChildProfile; engine: LearningEngine }
  | {
      name: "play";
      profile: ChildProfile;
      engine: LearningEngine;
      reward: boolean;
      subject?: string;
      category?: string;
      contrast?: { a: string; b: string };
    }
  | { name: "parent"; profile: ChildProfile; engine: LearningEngine };

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: "profiles" });
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    getRepo()
      .then(() => setReady(true))
      .catch((e) => setStorageError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (storageError) {
    return (
      <div className="screen" style={{ justifyContent: "center" }}>
        <div className="title">Storage problem</div>
        <div className="subtitle">
          The learning database could not be opened, so nothing can be saved.
          Please restart the app; if this keeps happening, reinstall it.
        </div>
        <div className="card" style={{ maxWidth: 520 }}>{storageError}</div>
      </div>
    );
  }

  if (!ready) return <div className="screen"><div className="title">Loading…</div></div>;

  const openChild = async (profile: ChildProfile) => {
    audio.setEnabled(profile.settings.audioEnabled);
    await migrateProfile(profile);
    const engine = await loadEngine(profile);
    setScreen({ name: "home", profile, engine });
  };

  switch (screen.name) {
    case "profiles":
      return <ProfileScreen onSelect={openChild} />;
    case "home": {
      // always construct screens explicitly — spreading the previous screen
      // leaks stale game filters (subject/category/contrast) into new ones
      const base = { profile: screen.profile, engine: screen.engine };
      return (
        <ChildHome
          profile={screen.profile}
          engine={screen.engine}
          onPlay={() => setScreen({ name: "play", ...base, reward: false })}
          onGames={() => setScreen({ name: "games", ...base })}
          onReward={() => setScreen({ name: "play", ...base, reward: true })}
          onContrast={(a, b) =>
            setScreen({ name: "play", ...base, reward: false, contrast: { a, b } })
          }
          onParent={() => setScreen({ name: "parent", ...base })}
          onExit={() => setScreen({ name: "profiles" })}
        />
      );
    }
    case "games": {
      const base = { profile: screen.profile, engine: screen.engine };
      return (
        <GamesScreen
          profile={screen.profile}
          engine={screen.engine}
          onPick={(filter) =>
            setScreen({
              name: "play",
              ...base,
              reward: false,
              subject: filter.subject,
              category: filter.category,
            })
          }
          onBack={() => setScreen({ name: "home", ...base })}
        />
      );
    }
    case "play":
      return (
        <PlaySession
          key={`${screen.subject ?? "all"}-${screen.category ?? ""}-${screen.contrast ? "contrast" : ""}`}
          profile={screen.profile}
          engine={screen.engine}
          rewardMode={screen.reward}
          subject={screen.subject}
          category={screen.category}
          contrastPair={screen.contrast}
          onExit={() =>
            setScreen({ name: "home", profile: screen.profile, engine: screen.engine })
          }
        />
      );
    case "parent":
      return (
        <ParentArea
          profile={screen.profile}
          engine={screen.engine}
          onExit={() => openChild(screen.profile)}
        />
      );
  }
}
