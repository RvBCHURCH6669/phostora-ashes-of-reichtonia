import json from '../../data/story.json';

/** Every number of the story chapters. The values themselves are in data/story.json. */
export const story = json;
/** A pair from the data, such as the shortest and longest wait. */
export const pair = (list: readonly number[]): [number, number] => [list[0]!, list[1]!];
