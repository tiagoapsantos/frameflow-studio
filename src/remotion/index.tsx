import { Composition, registerRoot } from 'remotion';
import { ProjectComposition } from '../components/ProjectComposition';
import { parseProject } from '../projects/schema';
import storybook from '../../public/projects/storybook/project.json';

const project = parseProject(storybook);
function Root() {
  return <Composition id="FrameFlowProject" component={ProjectComposition} defaultProps={{ project }} width={project.composition.width} height={project.composition.height} fps={project.composition.fps} durationInFrames={project.composition.durationInFrames} calculateMetadata={({ props }) => { const valid = parseProject(props.project); return { props: { project: valid }, ...valid.composition }; }} />;
}
registerRoot(Root);
