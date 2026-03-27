"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, Zap, MessageSquare, Radio } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { generateLiveKitToken, checkIsHost } from "./actions";
import { LiveAudioRoom } from "@/components/livekit/audio-room";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LiveBoard } from "@/components/board/live-board";
import { PresentationView } from "@/components/presentation/presentation-view";
import { CommentsSidebar } from "@/components/comments/comments-sidebar";
import { useSessionState } from "@/hooks/use-session-state";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export default function SessionPage() {
  const { slug } = useParams() as { slug: string };
  const router = useRouter();
  
  const [loading, setLoading] = useState(true);
  const [sessionData, setSessionData] = useState<any>(null);
  
  const [lkToken, setLkToken] = useState<string | null>(null);
  const [isHost, setIsHost] = useState(false);
  const [participantId, setParticipantId] = useState<string>("");
  const [userName, setUserName] = useState("");

  const [guestName, setGuestName] = useState("");
  const [needsNamePrompt, setNeedsNamePrompt] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [unreadComments, setUnreadComments] = useState(0);
  const commentsOpenRef = useRef(false);
  commentsOpenRef.current = commentsOpen;
  
  const supabase = createClient();
  const serverUrl = process.env.NEXT_PUBLIC_LIVEKIT_URL || process.env.LIVEKIT_URL || "wss://liveboard-app-whf1q79s.livekit.cloud";

  // Shared session state — roomId uses sessionData.id when available
  const roomId = sessionData?.id || slug;
  const { 
    state: sessionState, 
    setActiveMode, 
    setCurrentSlide, 
    setPresentationState,
    setMicPermission, 
    connected: stateConnected 
  } = useSessionState(roomId, isHost);

  // Stable callback for new remote comments — increments unread when sidebar is closed
  const handleNewComment = useCallback(() => {
    if (!commentsOpenRef.current) {
      setUnreadComments((prev) => prev + 1);
    }
  }, []);

  useEffect(() => {
    async function loadSession() {
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("slug", slug)
        .single();
        
      if (error || !data) {
        if (error?.message?.includes("relation") || error?.code === "42P01") {
          console.warn("Table does not exist, using mock data for demo.");
          setSessionData({ id: "test", slug, title: "Mock Session", status: "live", active_tab: "board" });
        } else {
          router.push("/");
          return;
        }
      } else {
        setSessionData(data);
      }

      try {
        const { isHost } = await checkIsHost(slug);
        if (isHost) {
          setIsHost(true);
          setUserName("Host");
          const result = await generateLiveKitToken(slug, "Host");
          if (result.token) {
            setLkToken(result.token);
            setParticipantId(result.userName || "Host");
          }
        } else {
          setIsHost(false);
          const savedGuest = sessionStorage.getItem(`liveboard_guest_${slug}`);
          if (savedGuest) {
            try {
              const result = await generateLiveKitToken(slug, savedGuest);
              setLkToken(result.token);
              setUserName(result.userName || savedGuest);
              setParticipantId(result.userName || savedGuest);
              setNeedsNamePrompt(false);
            } catch (err) {
              setNeedsNamePrompt(true);
            }
          } else {
            setNeedsNamePrompt(true);
          }
        }
      } catch (err) {
        console.error("Failed to fetch host status", err);
      }
      
      setLoading(false);
    }
    loadSession();
  }, [slug, supabase, router]);

  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (needsNamePrompt) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-background p-4">
        <div className="max-w-md w-full border rounded-xl p-8 bg-card shadow-lg text-center space-y-6">
          <div className="flex justify-center mb-2">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
              <Zap className="h-6 w-6" />
            </div>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Join Live Session</h1>
          <p className="text-muted-foreground">{sessionData?.title ? `Join "${sessionData.title}"` : 'Enter your name to watch the live session'}</p>
          
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!guestName.trim()) return;
            setLoading(true);
            setNeedsNamePrompt(false);
            try {
              const result = await generateLiveKitToken(slug, guestName.trim());
              setLkToken(result.token);
              setIsHost(result.isHost);
              setUserName(result.userName || guestName.trim());
              setParticipantId(result.userName || guestName.trim());
              sessionStorage.setItem(`liveboard_guest_${slug}`, guestName.trim());
            } catch (err) {
              console.error(err);
              setNeedsNamePrompt(true);
            }
            setLoading(false);
          }} className="space-y-4 pt-4">
            <Input 
              value={guestName} 
              onChange={(e) => setGuestName(e.target.value)} 
              placeholder="Your Name (e.g., John Doe)" 
              required
              autoFocus
              className="text-center"
              maxLength={30}
            />
            <Button type="submit" className="w-full" disabled={!guestName.trim() || loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Join as Viewer"}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  const activeMode = sessionState.activeMode;

  return (
    <div className="h-screen w-full bg-background text-foreground flex flex-col overflow-hidden">
      {/* Session Header */}
      <header className="h-14 border-b bg-card flex items-center px-4 justify-between gap-4 shrink-0">
        <div className="font-semibold truncate max-w-[200px] md:max-w-md flex items-center gap-4">
          <span className="flex items-center gap-2">
            {sessionData?.title || slug}
            <button 
              className="p-1 hover:bg-muted rounded-md text-muted-foreground transition-colors cursor-pointer"
              onClick={() => {
                navigator.clipboard.writeText(window.location.href);
                alert("Session link copied to clipboard!");
              }}
              title="Copy session link"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
            </button>
          </span>

          {/* Host: Tab Switcher */}
          {isHost ? (
            <Tabs value={activeMode} onValueChange={(v) => setActiveMode(v as "board" | "presentation")} className="hidden sm:block">
              <TabsList className="h-9">
                <TabsTrigger value="board">Whiteboard</TabsTrigger>
                <TabsTrigger value="presentation">Presentation</TabsTrigger>
              </TabsList>
            </Tabs>
          ) : (
            <div className="live-indicator">
              <Radio className="h-3 w-3" />
              <span>LIVE</span>
            </div>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          {lkToken ? (
            <div className="w-full max-w-[400px]">
              <LiveAudioRoom 
                token={lkToken} 
                serverUrl={serverUrl} 
                isHost={isHost}
                micAllowed={isHost || sessionState.micPermissions[participantId] === true}
                participantId={participantId}
                onGrantMic={isHost ? (pid: string) => setMicPermission(pid, true) : undefined}
                onRevokeMic={isHost ? (pid: string) => setMicPermission(pid, false) : undefined}
                micPermissions={isHost ? sessionState.micPermissions : undefined}
              />
            </div>
          ) : (
            <div className="text-sm text-destructive">Audio disconnected</div>
          )}

          {/* Comments toggle with unread badge */}
          <div className="relative">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={() => {
                const newOpen = !commentsOpen;
                setCommentsOpen(newOpen);
                if (newOpen) setUnreadComments(0);
              }}
            >
              <MessageSquare className="h-4 w-4" />
            </Button>
            {unreadComments > 0 && (
              <span className="unread-badge">
                {unreadComments > 99 ? "99+" : unreadComments}
              </span>
            )}
          </div>
        </div>
      </header>
      
      {/* Host Mobile Tabs */}
      {isHost && (
        <div className="sm:hidden border-b p-2">
          <Tabs value={activeMode} onValueChange={(v) => setActiveMode(v as "board" | "presentation")} className="w-full">
            <TabsList className="w-full grid grid-cols-2">
              <TabsTrigger value="board">Whiteboard</TabsTrigger>
              <TabsTrigger value="presentation">Presentation</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      )}

      {/* Viewer: mode indicator bar */}
      {!isHost && (
        <div className="h-8 border-b bg-muted/30 flex items-center justify-center text-xs text-muted-foreground gap-2">
          <span className="font-medium">
            {activeMode === "board" ? "📋 Whiteboard" : "📊 Presentation"}
          </span>
          <span className="text-muted-foreground/60">— Controlled by host</span>
        </div>
      )}
      
      {/* Main Workspace — both panels always mounted, visibility toggled via CSS */}
      <div className="flex-1 flex overflow-hidden">
        <main className="flex-1 relative bg-muted/20">
          {/* Whiteboard — always mounted, hidden when not active */}
          <div
            className="absolute inset-0"
            style={{ display: activeMode === "board" ? "block" : "none" }}
          >
            <LiveBoard roomId={roomId} isHost={isHost} />
          </div>

          {/* Presentation — always mounted, hidden when not active */}
          <div
            className="absolute inset-0"
            style={{ display: activeMode === "presentation" ? "flex" : "none" }}
          >
            <PresentationView 
              roomId={roomId} 
              isHost={isHost} 
              presentationState={sessionState.presentation}
              initialPage={sessionState.currentSlide}
              initialPages={sessionState.numPages}
              onPresentationChange={(p, page, pages) => {
                setPresentationState(p, pages);
                setCurrentSlide(page);
              }}
            />
          </div>
        </main>

        {/* Comments Sidebar */}
        <CommentsSidebar
          roomId={roomId}
          userName={userName || "Anonymous"}
          isOpen={commentsOpen}
          onClose={() => setCommentsOpen(false)}
          onNewComment={handleNewComment}
        />
      </div>
    </div>
  );
}
