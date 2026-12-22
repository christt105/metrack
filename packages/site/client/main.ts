import { backdrop } from './backdrop.js';
import { collage } from './collage.js';
import type { CollageData } from './CollageData.js';
import { comments } from './comments.js';
import { filters } from './filters.js';
import { statsYears } from './statsYears.js';
import { wrappedMasonry } from './wrappedMasonry.js';
import { wrappedImage } from './wrappedImage.js';

const dataElement = document.getElementById('site-data');
const data: { banners?: string[] } & Partial<CollageData> = dataElement
  ? JSON.parse(dataElement.textContent)
  : {};

backdrop(data.banners || []);
filters();
statsYears();
collage(data);
wrappedImage(data);
wrappedMasonry();
void comments();
