import { useEffect, useRef } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import { ProjectComposition } from '../components/ProjectComposition';
import type { Project } from '../projects/schema';
export function SyncedPlayer({ project, urls, frame, onFrame }: { project: Project; urls: Record<string,string>; frame: number; onFrame: (frame:number)=>void }) {
  const player = useRef<PlayerRef>(null);
  useEffect(() => { const current=player.current; if (!current) return; const update=(event:{detail:{frame:number}})=>onFrame(event.detail.frame); current.addEventListener('frameupdate',update); return ()=>current.removeEventListener('frameupdate',update); },[onFrame]);
  useEffect(() => { const current=player.current; if (current && current.getCurrentFrame() !== frame) current.seekTo(frame); },[frame]);
  return <Player ref={player} component={ProjectComposition} inputProps={{project,assetUrls:urls}} durationInFrames={project.composition.durationInFrames} compositionWidth={project.composition.width} compositionHeight={project.composition.height} fps={project.composition.fps} controls loop style={{width:'100%',maxWidth:270}} />;
}
