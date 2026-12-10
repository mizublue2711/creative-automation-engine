import React from 'react';
import { CalculateMetadataFunction, Composition, Still } from 'remotion';
import { MasterCommercial } from './video/compositions/MasterCommercial';
import { AsoStoreHeader } from './graphic/compositions/AsoStoreHeader';
import { InstagramCarouselSlideRenderer } from './graphic/compositions/InstagramCarousel';
import { VideoProps, VideoPropsSchema } from '../configs/schemas/VideoProps.schema';
import { AsoHeaderPropsSchema, CarouselSlideSchema } from '../configs/schemas/GraphicProps.schema';

import exampleVideoConfig from '../configs/examples/example_video.json';
import exampleAsoHeaderConfig from '../configs/examples/example_aso_header.json';
import exampleIgCarouselConfig from '../configs/examples/example_ig_carousel.json';

const calculateVideoMetadata: CalculateMetadataFunction<VideoProps> = ({ props }) => {
  return {
    durationInFrames: props.durationInFrames ?? exampleVideoConfig.durationInFrames,
    fps: props.fps ?? exampleVideoConfig.fps ?? 30,
  };
};

export const Root: React.FC = () => {
  return (
    <>
      {/* BRAND-AGNOSTIC COMMERCIAL: 9:16 (1080x1920) — override via --props=./brands/<brand_id>/configs/video_master.json */}
      <Composition
        id="MasterCommercial-9x16"
        component={MasterCommercial}
        durationInFrames={exampleVideoConfig.durationInFrames}
        fps={exampleVideoConfig.fps}
        width={1080}
        height={1920}
        schema={VideoPropsSchema}
        calculateMetadata={calculateVideoMetadata}
        defaultProps={{
          ...(exampleVideoConfig as VideoProps),
          aspectRatio: '9:16',
        }}
      />

      {/* BRAND-AGNOSTIC COMMERCIAL: 4:5 (1080x1350) */}
      <Composition
        id="MasterCommercial-4x5"
        component={MasterCommercial}
        durationInFrames={exampleVideoConfig.durationInFrames}
        fps={exampleVideoConfig.fps}
        width={1080}
        height={1350}
        schema={VideoPropsSchema}
        calculateMetadata={calculateVideoMetadata}
        defaultProps={{
          ...(exampleVideoConfig as VideoProps),
          aspectRatio: '4:5',
        }}
      />

      {/* BRAND-AGNOSTIC COMMERCIAL: 1:1 (1080x1080) */}
      <Composition
        id="MasterCommercial-1x1"
        component={MasterCommercial}
        durationInFrames={exampleVideoConfig.durationInFrames}
        fps={exampleVideoConfig.fps}
        width={1080}
        height={1080}
        schema={VideoPropsSchema}
        calculateMetadata={calculateVideoMetadata}
        defaultProps={{
          ...(exampleVideoConfig as VideoProps),
          aspectRatio: '1:1',
        }}
      />

      {/* GRAPHIC SUITE: ASO STORE HEADER (3840x1646) — override via --props=./brands/<brand_id>/configs/aso_header.json */}
      <Still
        id="AsoStoreHeader"
        component={AsoStoreHeader}
        width={3840}
        height={1646}
        schema={AsoHeaderPropsSchema}
        defaultProps={exampleAsoHeaderConfig as any}
      />

      {/* GRAPHIC SUITE: 6 INSTAGRAM CAROUSEL SLIDES (1080x1350) */}
      {exampleIgCarouselConfig.slides.map((slide, index) => (
        <Still
          key={slide.id}
          id={`InstagramCarousel-Slide${index + 1}`}
          component={InstagramCarouselSlideRenderer}
          width={1080}
          height={1350}
          schema={CarouselSlideSchema}
          defaultProps={slide as any}
        />
      ))}
    </>
  );
};
