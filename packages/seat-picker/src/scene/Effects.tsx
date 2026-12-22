import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

/**
 * Ambient occlusion first: soft shading where surfaces meet (seat cushions,
 * the gaps between seats, step corners), at half resolution to stay cheap.
 * Then soft bloom on things that emit light (step LEDs, exit signs, sconces,
 * the booth port): only colors pushed above 1.0 pass its threshold. The
 * composer turns off the renderer's tone mapping, so it is the last pass.
 */
export function Effects() {
  return (
    <EffectComposer multisampling={4} enableNormalPass={false}>
      <N8AO halfRes quality="medium" aoRadius={0.45} distanceFalloff={0.5} intensity={2.4} />
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.85} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
