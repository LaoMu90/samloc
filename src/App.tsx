import { useCallback, useState } from 'react';
import { ChipRequestModal } from './components/ChipRequestModal';
import { GameTable } from './components/GameTable';
import { HistoryModal } from './components/HistoryModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { LobbyView } from './components/LobbyView';
import { RoundSummaryModal } from './components/RoundSummaryModal';
import { RulesModal } from './components/RulesModal';
import { TitleScreen } from './components/TitleScreen';
import { useGameSocket } from './hooks/useGameSocket';
import { soundEngine } from './utils/soundEngine';

export default function App() {
  const socket = useGameSocket();

  const [muted, setMuted] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showChipModal, setShowChipModal] = useState(false);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleOpenLeaderboard = useCallback(() => {
    socket.fetchLeaderboard();
    setShowLeaderboard(true);
  }, [socket]);

  const handleOpenHistory = useCallback(() => {
    socket.fetchHistory(socket.roomState?.id);
    setShowHistory(true);
  }, [socket]);

  return (
    <>
      {!socket.auth ? (
        <TitleScreen
          connected={socket.connected}
          errorBanner={socket.errorBanner}
          muted={muted}
          onToggleMute={handleToggleMute}
          onEnterLobby={socket.login}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenHistory={handleOpenHistory}
          onOpenRules={() => setShowRules(true)}
        />
      ) : !socket.roomState ? (
        <LobbyView
          playerName={socket.auth.playerName}
          rooms={socket.rooms}
          errorBanner={socket.errorBanner}
          muted={muted}
          onClearError={socket.clearError}
          onToggleMute={handleToggleMute}
          onRefreshRooms={socket.refreshRooms}
          onCreateRoom={socket.createRoom}
          onJoinRoom={socket.joinRoom}
          onOpenLeaderboard={handleOpenLeaderboard}
          onOpenHistory={handleOpenHistory}
          onOpenRules={() => setShowRules(true)}
          onLogout={socket.logoutToTitle}
        />
      ) : (
        <>
          <GameTable
            room={socket.roomState}
            errorBanner={socket.errorBanner}
            muted={muted}
            onClearError={socket.clearError}
            onToggleMute={handleToggleMute}
            onLeaveRoom={() => {
              setShowChipModal(false);
              socket.leaveRoom();
            }}
            onAddBot={socket.addBot}
            onRemoveBot={socket.removeBot}
            onStartGame={socket.startGame}
            onDecideBaoSam={socket.decideBaoSam}
            onPlayCards={socket.playCards}
            onPassTurn={socket.passTurn}
            onOpenChipModal={() => setShowChipModal(true)}
            onOpenLeaderboard={handleOpenLeaderboard}
            onOpenHistory={handleOpenHistory}
            onResolveChipRequest={socket.resolveChipRequest}
          />

          {socket.roomState.phase === 'ROUND_SUMMARY' && socket.roomState.lastRoundResult && (
            <RoundSummaryModal
              room={socket.roomState}
              onStartNextRound={socket.startGame}
              onOpenChipModal={() => setShowChipModal(true)}
              onOpenHistory={handleOpenHistory}
            />
          )}

          {showChipModal && (
            <ChipRequestModal
              room={socket.roomState}
              onRequestChips={socket.requestChips}
              onResolveChipRequest={socket.resolveChipRequest}
              onClose={() => setShowChipModal(false)}
            />
          )}
        </>
      )}

      {showLeaderboard && (
        <LeaderboardModal
          entries={socket.leaderboard}
          currentPlayerName={socket.auth?.playerName}
          onRefresh={socket.fetchLeaderboard}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {showHistory && (
        <HistoryModal
          matches={socket.history}
          currentRoomId={socket.roomState?.id}
          onRefresh={socket.fetchHistory}
          onClose={() => setShowHistory(false)}
        />
      )}

      {showRules && <RulesModal onClose={() => setShowRules(false)} />}
    </>
  );
}
