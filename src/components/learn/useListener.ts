"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Endpointer } from "@/lib/endpointer";
import { concat, resample } from "@/lib/resample";

// The microphone, always open while the app runs, with an endpointer deciding when an answer starts and
// ends. Frames only become an utterance while `listening` is true (a card is showing and the mic is on).

const FRAME_MS = 20;

type Options = { sensitivity: number; onUtterance: (pcm16k: Float32Array) => void };

export function useListener({ sensitivity, onUtterance }: Options) {
  const [state, setState] = useState<"off" | "starting" | "on" | "denied" | "error">("off");
  const [speaking, setSpeaking] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const epRef = useRef(new Endpointer({ frameMs: FRAME_MS, sensitivity }));
  const listeningRef = useRef(false);
  const levelRef = useRef<HTMLElement | null>(null);
  const cbRef = useRef(onUtterance);

  useEffect(() => {
    cbRef.current = onUtterance;
  }, [onUtterance]);
  useEffect(() => {
    epRef.current.opts.sensitivity = sensitivity;
  }, [sensitivity]);

  const setListening = useCallback((on: boolean) => {
    listeningRef.current = on;
    if (!on) setSpeaking(false);
  }, []);

  const start = useCallback(async () => {
    if (ctxRef.current) return true;
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const ctx = new AudioContext();
      await ctx.audioWorklet.addModule("/listen-worklet.js");
      const src = ctx.createMediaStreamSource(stream);
      const tap = new AudioWorkletNode(ctx, "tap");
      const mute = ctx.createGain();
      mute.gain.value = 0;
      src.connect(tap).connect(mute).connect(ctx.destination);
      const frameLen = Math.round((ctx.sampleRate * FRAME_MS) / 1000);
      let acc = new Float32Array(0);
      tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
        const merged = new Float32Array(acc.length + e.data.length);
        merged.set(acc);
        merged.set(e.data, acc.length);
        let off = 0;
        while (merged.length - off >= frameLen) {
          const frame = merged.subarray(off, off + frameLen);
          off += frameLen;
          const ev = epRef.current.push(frame.slice(), listeningRef.current);
          if (levelRef.current) levelRef.current.style.setProperty("--level", epRef.current.level.toFixed(3));
          if (ev?.type === "start") setSpeaking(true);
          else if (ev?.type === "drop") setSpeaking(false);
          else if (ev?.type === "end") {
            setSpeaking(false);
            cbRef.current(resample(concat(ev.frames), ctx.sampleRate, 16000));
          }
        }
        acc = merged.slice(off);
      };
      ctxRef.current = ctx;
      streamRef.current = stream;
      setState("on");
      return true;
    } catch (e) {
      setState(e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError") ? "denied" : "error");
      return false;
    }
  }, []);

  /** Plays a 16 kHz recording back (your last attempt). */
  const play = useCallback((pcm: Float32Array) => {
    const ctx = ctxRef.current ?? new AudioContext();
    const buf = ctx.createBuffer(1, pcm.length, 16000);
    buf.copyToChannel(new Float32Array(pcm), 0);
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.connect(ctx.destination);
    s.start();
  }, []);

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    ctxRef.current?.close();
  }, []);

  /** Attach to the element whose --level CSS variable should follow the microphone level. */
  const bindLevel = useCallback((el: HTMLElement | null) => {
    levelRef.current = el;
  }, []);

  return { state, speaking, start, setListening, play, bindLevel };
}
