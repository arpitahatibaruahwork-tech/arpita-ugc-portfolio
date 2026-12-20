import { useEffect, useState, type ReactNode } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Entry } from "../../lib/seed";

export type AdminEntry = Entry & { thumbnailPath: string | null };
export const thumbnailBucket = "portfolio-work-thumbnails";

export function isWork(entry: Entry) {
  return entry.kind === "reel" || entry.kind === "post";
}

function WorkThumbnail({ db, path }: { db: SupabaseClient; path: string | null }) {
  const [preview, setPreview] = useState<{ path: string; url: string } | null>(null);

  useEffect(() => {
    if (!path) return;
    let active = true;
    let objectUrl: string | undefined;

    async function loadThumbnail(path: string) {
      const { data, error } = await db.storage.from(thumbnailBucket).download(path);
      if (active && !error && data) {
        objectUrl = URL.createObjectURL(data);
        setPreview({ path, url: objectUrl });
      }
    }

    void loadThumbnail(path).catch(() => {
      if (active) setPreview(null);
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [db, path]);

  return (
    <div className="admin-work-thumbnail">
      {preview && preview.path === path ? (
        <img src={preview.url} alt="" onError={() => setPreview(null)} />
      ) : (
        <span>No thumbnail</span>
      )}
    </div>
  );
}

export default function WorkList({
  db,
  entries,
  busy,
  move,
  actions,
}: {
  db: SupabaseClient;
  entries: AdminEntry[];
  busy: boolean;
  move: (from: number, to: number) => void;
  actions: (entry: AdminEntry) => ReactNode;
}) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);

  function endDrag() {
    setDragIndex(null);
    setDropIndex(null);
  }

  return (
    <ol className="admin-list admin-work-list" aria-label="Instagram entries">
      {entries.map((entry, index) => {
        const kind = entry.kind === "reel" ? "Reel" : "Post";
        const title = entry.title.trim() || `Untitled ${kind}`;
        return (
          <li
            key={entry.id}
            className="admin-item admin-work-item"
            data-drop-edge={dropIndex === index && dragIndex !== null ? (dragIndex > index ? "top" : "bottom") : undefined}
            onDragOver={(event) => {
              if (busy || dragIndex === null || dragIndex === index) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setDropIndex(index);
            }}
            onDrop={(event) => {
              if (dragIndex === null) return;
              event.preventDefault();
              if (!busy) move(dragIndex, index);
              endDrag();
            }}
          >
            <div className="admin-work-identity">
              <span
                className="admin-work-handle"
                title="Drag to reorder"
                aria-hidden="true"
                draggable={!busy && entries.length > 1}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", entry.id);
                  setDragIndex(index);
                }}
                onDragEnd={endDrag}
              >
                ⋮⋮
              </span>
              <WorkThumbnail db={db} path={entry.thumbnailPath} />
              <div className="admin-work-label">
                <strong>{title}</strong>
                <small>{kind} · {entry.status}</small>
                <a href={entry.url} target="_blank" rel="noreferrer">Open Instagram ↗</a>
              </div>
            </div>
            <div className="admin-work-controls">
              <div className="admin-actions" role="group" aria-label={`Reorder ${title}`}>
                <button
                  type="button"
                  aria-label={`Move ${title} up`}
                  title="Move up"
                  disabled={busy || index === 0}
                  onClick={() => move(index, index - 1)}
                >↑</button>
                <button
                  type="button"
                  aria-label={`Move ${title} down`}
                  title="Move down"
                  disabled={busy || index === entries.length - 1}
                  onClick={() => move(index, index + 1)}
                >↓</button>
              </div>
              {actions(entry)}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
