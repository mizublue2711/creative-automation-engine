import React from 'react';
import { CarouselSlide } from '../../../configs/schemas/GraphicProps.schema';
import { SlideCover } from '../slides/SlideCover';
import { SlideOutfit } from '../slides/SlideOutfit';
import { SlideOutro } from '../slides/SlideOutro';

export const InstagramCarouselSlideRenderer: React.FC<CarouselSlide> = (props) => {
  switch (props.type) {
    case 'cover':
      return <SlideCover {...props} />;
    case 'outfit':
      return <SlideOutfit {...props} />;
    case 'outro':
      return <SlideOutro {...props} />;
  }
};

