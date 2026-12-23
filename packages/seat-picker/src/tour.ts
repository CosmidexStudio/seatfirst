/**
 * The hall as a backdrop: public entry point for the scroll-driven tour and the
 * hall with a picture on its screen, and the walk to a seat. Separate from index.ts so a page with one
 * of these doesn't load the picker, and the other way round.
 */
export { HallTour } from './tour/HallTour';
export type { HallTourProps } from './tour/HallTour';
export { HallScreening } from './tour/HallScreening';
export type { HallScreeningProps } from './tour/HallScreening';
export type { PictureSlide, SlideLook } from './tour/slides';
export { HallWalk } from './way/HallWalk';
export type { HallWalkProps } from './way/HallWalk';
