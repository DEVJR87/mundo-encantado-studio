/**
 * Agente 7 — Motor Modular de Pós-Produção & Acabamento Cinematográfico 3D
 * Arquitetura dividida em submódulos especializados para manter alta performance e zero monólitos:
 *  - ./agent7/musicCatalog.ts           -> 14 Trilhas Instrumentais Polifónicas & Mixagem WebAudio
 *  - ./agent7/subtitleRenderer.ts       -> 8 Estilos de Legendas de Alta Retenção (Canvas + Preview HTML 1:1)
 *  - ./agent7/particlesAndTransitions.ts -> 8 Estilos de Partículas 3D, 6 Transições e Câmara Dinâmica
 *  - ./agent7/sfxCatalog.ts             -> Efeitos Sonoros Contextuais (SFX) por Cena e Emoção
 */

export {
  MUSIC_THEMES_POOL,
  MUSIC_MOOD_OPTIONS,
  resolveMusicThemeForProject,
  playLiveMusicThemeSample,
  stopLiveMusicThemeSample,
  type MusicThemeDefinition,
} from "./agent7/musicCatalog";

export {
  getSavedCustomMusicTracks,
  saveCustomMusicTrackToLibrary,
  removeCustomMusicTrackFromLibrary,
  resolveRealSoundtrackAudioBuffer,
  scheduleRealSoundtrackInOfflineContext,
  type SavedCustomMusicTrack,
} from "./agent7/realMusicStudioEngine";

export {
  SUBTITLE_STYLE_OPTIONS,
  EMOTION_KEYWORDS,
  getSubtitleBadgePalette,
  drawHighRetentionSubtitles,
  type BadgeVisualPalette,
} from "./agent7/subtitleRenderer";

export {
  PARTICLE_STYLE_OPTIONS,
  TRANSITION_STYLE_OPTIONS,
  computeDynamicCameraTransform,
  drawContextualParticles,
  drawTakeTransitionOverlay,
} from "./agent7/particlesAndTransitions";

export {
  triggerContextualTakeSFX,
  triggerTransitionSFX,
  playLiveTransitionSfxSample,
} from "./agent7/sfxCatalog";

export { drawProceduralAnimated3DScene } from "./agent7/proceduralPuppetRenderer";

export {
  WATERMARK_POSITION_OPTIONS,
  getCachedOfficialChannelLogo,
  preloadOfficialChannelLogo,
  drawCinematicLensAndGodRays,
  drawOfficialChannelLogoWatermark,
  drawCharacterIntroLowerThird,
  drawFinalTakeAnimatedCtaCard,
  drawRetentionGoldProgressBar,
} from "./agent7/studioBroadcastOverlays";
