export type AnimationLayer = {
  id: string;
  label: string;
  kind: 'background' | 'shape' | 'text';
  color: string;
  text?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  animation: {
    startFrame: number;
    endFrame: number;
    fromX: number;
    fromY: number;
    fromOpacity: number;
  };
};
