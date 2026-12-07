// Sound effects and music for the easter egg «Hü, Ross!» (app/(auth)/stable.tsx).
// The files are synthesised by scripts/horse-sounds.py (own sounds, no licences).
// expo-audio is already used for voice capture; no new library.
// Audio must never break the game: every call into the player is guarded.

import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef } from 'react';

export type HorseSound = 'chomp' | 'give' | 'combo' | 'neigh' | 'compost' | 'over' | 'record';

const SOURCES: Record<HorseSound | 'music', number> = {
  music: require('../../assets/sounds/horse/music.m4a'),
  chomp: require('../../assets/sounds/horse/chomp.m4a'),
  give: require('../../assets/sounds/horse/give.m4a'),
  combo: require('../../assets/sounds/horse/combo.m4a'),
  neigh: require('../../assets/sounds/horse/neigh.m4a'),
  compost: require('../../assets/sounds/horse/compost.m4a'),
  over: require('../../assets/sounds/horse/over.m4a'),
  record: require('../../assets/sounds/horse/record.m4a'),
};

const MUSIC_VOLUME = 0.45;

type Players = Record<HorseSound | 'music', AudioPlayer>;

function safely(action: () => unknown) {
  try {
    const result = action();
    if (result instanceof Promise) result.catch(() => undefined);
  } catch {
    // Ignore: a missing sound is better than a crashed game.
  }
}

function setRate(player: AudioPlayer, rate: number) {
  // No pitch correction on purpose: faster also means higher, like a galloping music box.
  player.shouldCorrectPitch = false;
  player.setPlaybackRate(rate);
}

export interface HorseSounds {
  /** Plays a sound from the start; rate changes speed and pitch (combo jingle). */
  play(name: HorseSound, rate?: number): void;
  startMusic(): void;
  stopMusic(): void;
  /** Music playback rate, see musicRate() in src/domain/horseGame.ts. */
  setTempo(rate: number): void;
}

export function useHorseSounds(enabled: boolean): HorseSounds {
  const players = useRef<Players | null>(null);
  const on = useRef(enabled);
  const musicWanted = useRef(false);
  const tempo = useRef(1);

  useEffect(() => {
    // Respect the iPhone's silent switch and do not stop music from other apps.
    safely(() => setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }));
    const created = Object.fromEntries(
      Object.entries(SOURCES).map(([name, source]) => [name, createAudioPlayer(source)]),
    ) as Players;
    safely(() => {
      created.music.loop = true;
      created.music.volume = MUSIC_VOLUME;
    });
    players.current = created;
    return () => {
      players.current = null;
      Object.values(created).forEach((player) => safely(() => player.remove()));
    };
  }, []);

  // Muting pauses the music right away; unmuting resumes it if a game is running.
  useEffect(() => {
    on.current = enabled;
    const music = players.current?.music;
    if (!music) return;
    if (!enabled) safely(() => music.pause());
    else if (musicWanted.current) safely(() => music.play());
  }, [enabled]);

  const play = useCallback((name: HorseSound, rate = 1) => {
    const player = players.current?.[name];
    if (!player || !on.current) return;
    safely(() => {
      setRate(player, rate);
      player.seekTo(0);
      player.play();
    });
  }, []);

  const startMusic = useCallback(() => {
    musicWanted.current = true;
    tempo.current = 1;
    const music = players.current?.music;
    if (!music) return;
    safely(() => {
      setRate(music, 1);
      music.seekTo(0);
      if (on.current) music.play();
    });
  }, []);

  const stopMusic = useCallback(() => {
    musicWanted.current = false;
    const music = players.current?.music;
    if (music) safely(() => music.pause());
  }, []);

  const setTempo = useCallback((rate: number) => {
    const music = players.current?.music;
    if (!music || Math.abs(rate - tempo.current) < 0.01) return;
    tempo.current = rate;
    safely(() => setRate(music, rate));
  }, []);

  return useMemo(() => ({ play, startMusic, stopMusic, setTempo }), [play, startMusic, stopMusic, setTempo]);
}
