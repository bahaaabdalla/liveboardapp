"use client";

import { useEffect, useState } from "react";
import { Tldraw, useEditor } from "tldraw";
import "tldraw/tldraw.css";
import { useSupabaseSync } from "./use-supabase-sync";

interface LiveBoardProps {
  roomId: string;
  isHost: boolean;
}

export function LiveBoard({ roomId, isHost }: LiveBoardProps) {
  // `isReadonly` locks the board interactions when we're a viewer
  // `persistenceKey` binds the board state to an IndexedDB store so the host doesn't wipe it on refresh
  // `pointer-events-none` completely locks the interaction for viewers, forbidding even panning/zooming
  return (
    <div className={`w-full h-full relative tldraw-container ${!isHost ? "pointer-events-none" : ""}`}>
      <Tldraw
        persistenceKey={roomId}
        hideUi={!isHost}
        components={{
          InFrontOfTheCanvas: () => <BoardSyncMonitor roomId={roomId} isHost={isHost} />
        }}
      />
    </div>
  );
}

// Inner component to access the `editor` hook context provided by `<Tldraw/>`
function BoardSyncMonitor({ roomId, isHost }: { roomId: string, isHost: boolean }) {
  const editor = useEditor();
  const { isSynced } = useSupabaseSync(roomId, isHost);

  useEffect(() => {
    // Force read-only if not host
    editor.updateInstanceState({ isReadonly: !isHost });
  }, [editor, isHost]);

  // Optionally show a subtle indicator if synced
  return (
    <div className="absolute bottom-4 left-4 p-2 bg-background/80 rounded border shadow-sm text-xs text-muted-foreground flex items-center gap-2 pointer-events-none">
      <div className={`h-2 w-2 rounded-full ${isSynced ? "bg-emerald-500" : "bg-destructive animate-pulse"}`} />
      {isSynced ? "Board synced" : "Connecting..."}
    </div>
  );
}
